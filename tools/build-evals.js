/**
 * Lets a full Stockfish rate the map and writes data/evals.json, so that nobody has to wait for
 * an engine while browsing openings. Two jobs:
 *
 *   node tools/build-evals.js map   <engine> <progress.jsonl> [processes]
 *   node tools/build-evals.js moves <engine> <progress.jsonl> [processes]
 *
 * `map` rates all positions of data/atlas.json. `moves` adds the often played moves that leave the
 * map; it needs data/popularity.json, which in turn needs the result of `map`. The engine is a
 * binary or the file stockfish-19-single.js of the npm package `stockfish`.
 *
 * Both may be interrupted: the progress file grows block by block, the next run only works out
 * what is missing. Everything is rated to the same depth first, then deeper where noise could
 * spoil the grade of a move. docs/data.md describes the format.
 */
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { createEvaluations, MAX_CENTIPAWNS } from '../src/chess/evaluations.js';
import { winningChance } from '../src/chess/grading.js';
import { playSan } from '../src/chess/play-san.js';
import { createPopularity } from '../src/chess/popularity.js';
import { DIGITS, squareIndex } from '../src/chess/position.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEPTH = 15;
const DEEP = 18;
const BLOCK = 40; // positions that share a hash table
const DOUBTFUL = [4, 7]; // losses, in per cent of winning chances, around the grade 'inaccuracy'

const [job, engine, progress, processes = 2] = process.argv.slice(2);
if (!['map', 'moves'].includes(job) || !progress) {
  throw new Error('See the first lines of this file for the usage');
}
const readJson = (file) => JSON.parse(readFileSync(path.join(ROOT, 'data', file), 'utf8'));
const { P } = readJson('atlas.json');
const edges = P.map((entry) =>
  entry[4]
    ? entry[4].split(' ').map((edge) => {
        const cut = edge.lastIndexOf(':');
        return { san: edge.slice(0, cut), to: Number(edge.slice(cut + 1)) };
      })
    : [],
);

/* ---------- Positions ---------- */
// key → {fen, over}. The order is that of a depth-first walk: neighbours share the hash table
const positions = new Map();
const describe = (game) => ({
  fen: game.fen(),
  over: game.in_checkmate() ? { mate: 0 } : game.in_draw() ? { cp: 0 } : null,
});
function visitMap(see) {
  const seen = new Set();
  const game = new Chess();
  (function visit(id) {
    seen.add(id);
    see(id, game);
    for (const { san, to } of edges[id]) {
      if (seen.has(to)) continue;
      if (!playSan(game, san)) throw new Error(`${san} in ${game.fen()}`);
      visit(to);
      game.undo();
    }
  })(0);
}

/* ---------- Progress ---------- */
const results = [new Map(), new Map()]; // per pass: key → {cp | mate, best}
let engineName = '';
for (const row of existsSync(progress) ? readFileSync(progress, 'utf8').split('\n') : []) {
  if (!row) continue;
  const [pass, key, result] = JSON.parse(row);
  if (pass === 'name') engineName = key;
  else results[pass].set(key, result);
}
const note = (rows) =>
  appendFileSync(progress, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));

/* ---------- Stockfish ---------- */
async function startEngine() {
  const isScript = engine.endsWith('.js');
  const child = spawn(isScript ? process.execPath : engine, isScript ? [engine] : [], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  let rest = '';
  let listen = () => {};
  let isDone = false;
  child.stdout.on('data', (data) => {
    const lines = (rest + data).split('\n');
    rest = lines.pop();
    for (const line of lines) listen(line.trim());
  });
  child.on('exit', (code) => {
    if (isDone) return;
    console.error(`The engine has stopped: ${code}`);
    process.exit(1);
  });
  const send = (line) => child.stdin.write(`${line}\n`);
  /** Sends a command and waits for the line that begins with `last` */
  const ask = (command, last) =>
    new Promise((resolve) => {
      const lines = [];
      listen = (line) => {
        lines.push(line);
        if (line.startsWith(last)) resolve(lines);
      };
      send(command);
    });
  const greeting = await ask('uci', 'uciok');
  send('setoption name Hash value 64');
  await ask('isready', 'readyok');
  return {
    name: greeting.find((line) => line.startsWith('id name')).slice(8),
    async forget() {
      send('ucinewgame');
      await ask('isready', 'readyok');
    },
    quit() {
      isDone = true;
      send('quit');
    },
    async rate(fen, depth) {
      send(`position fen ${fen}`);
      const lines = await ask(`go depth ${depth}`, 'bestmove');
      const scores = lines.filter((line) => / score /.test(line) && !/bound/.test(line));
      const [, kind, value] = / score (cp|mate) (-?\d+)/.exec(scores.pop());
      const side = fen.split(' ')[1] === 'w' ? 1 : -1;
      return { [kind]: side * value || 0, best: lines.pop().split(' ')[1] };
    },
  };
}

/** Rates `keys` to one depth. Every block begins afresh, so the result does not depend on the split */
async function rateAll(pass, keys, depth) {
  const blocks = [];
  for (let i = 0; i < keys.length; i += BLOCK) {
    const block = keys.slice(i, i + BLOCK);
    if (block.some((key) => !results[pass].has(key))) blocks.push(block);
  }
  const total = blocks.length;
  const began = Date.now();
  const work = async () => {
    const stockfish = await startEngine();
    if (!engineName) note([['name', (engineName = stockfish.name)]]);
    for (let block; (block = blocks.shift());) {
      await stockfish.forget();
      const rows = [];
      for (const key of block) {
        const { fen, over } = positions.get(key);
        const result = over || (await stockfish.rate(fen, depth));
        results[pass].set(key, result);
        rows.push([pass, key, result]);
      }
      note(rows);
      const done = total - blocks.length;
      if (done % 10 === 0 || done === total) {
        const minutes = ((Date.now() - began) / 60000).toFixed(1);
        console.log(`Depth ${depth}: block ${done} of ${total}, ${minutes} min`);
      }
    }
    stockfish.quit();
  };
  await Promise.all(Array.from({ length: Math.min(processes, total) }, work));
}

const resultOf = (key) => results[1].get(key) || results[0].get(key);
const isWhite = (key) => positions.get(key).fen.split(' ')[1] === 'w';
function chanceOf(key) {
  const result = results[0].get(key);
  if (positions.get(key).over && result.mate === 0) return isWhite(key) ? 0 : 100;
  return winningChance(result);
}
function write(evals) {
  const text = JSON.stringify(evals);
  writeFileSync(path.join(ROOT, 'data/evals.json'), text);
  console.log(`evals.json: ${(text.length / 1024).toFixed(1)} KB, ${evals.engine}`);
}

/* ---------- Job 1: all positions of the map ---------- */
async function rateMap() {
  visitMap((id, game) => positions.set(id, describe(game)));
  const ids = [...positions.keys()];
  await rateAll(0, ids, DEPTH);

  // As in src/chess/ratings.js the position after the best move counts too, if it is on the map
  const doubtful = new Set();
  const weight = ({ to }) => P[to][3] + (P[to][1] >= 0 ? 1 : 0);
  for (const id of ids) {
    const side = isWhite(id) ? 1 : -1;
    const { best } = results[0].get(id);
    const game = new Chess(positions.get(id).fen);
    const move =
      best && game.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] });
    const top = move && edges[id].find((edge) => edge.san === move.san);
    const before = side * chanceOf(id);
    const was = top ? Math.min(before, side * chanceOf(top.to)) : before;
    const main = edges[id].reduce((a, b) => (a && weight(a) >= weight(b) ? a : b), null);
    for (const edge of edges[id]) {
      const loss = was - side * chanceOf(edge.to);
      if (edge === top || loss <= DOUBTFUL[0]) continue;
      if (loss < DOUBTFUL[1] || edge === main) {
        for (const key of [id, edge.to, top ? top.to : id]) doubtful.add(key);
      }
    }
  }
  await rateAll(
    1,
    ids.filter((id) => doubtful.has(id) && !positions.get(id).over),
    DEEP,
  );
  const promo = {};
  const pos = P.map((_, id) => pack(id, promo)).join('');
  write({ engine: shortEngineName(), depth: DEPTH, deep: DEEP, pos, promo });
}
const shortEngineName = () => engineName.split(/\s+/).slice(0, 2).join(' ');

/** Four characters per position: two for the score, one each for start and target of the best move */
function pack(id, promo) {
  const { cp, mate, best = 'a1a1' } = resultOf(id); // a1a1: the game is over
  const value = mate
    ? Math.sign(mate) * (MAX_CENTIPAWNS + Math.min(147, Math.abs(mate)))
    : Math.max(-MAX_CENTIPAWNS, Math.min(MAX_CENTIPAWNS, cp || 0));
  if (best[4] && best[4] !== 'q') promo[id] = best[4];
  const digits = [
    (2048 + value) >> 6,
    (2048 + value) & 63,
    squareIndex(best),
    squareIndex(best.slice(2)),
  ];
  return digits.map((digit) => DIGITS[digit]).join('');
}

/* ---------- Job 2: often played moves that leave the map ---------- */
async function rateMoves() {
  const evals = readJson('evals.json');
  const stored = createEvaluations(evals);
  const popularity = createPopularity(readJson('popularity.json'));
  const leaving = []; // {key, id, san}
  visitMap((id, game) => {
    const named = edges[id].map((edge) => edge.san);
    const numbers = popularity.at(id, named);
    for (const san of numbers ? numbers.shares.keys() : []) {
      if (named.includes(san)) continue;
      playSan(game, san);
      const key = `${id} ${san}`;
      positions.set(key, describe(game));
      leaving.push({ key, id, san });
      game.undo();
    }
  });
  const keys = leaving.map((entry) => entry.key);
  await rateAll(0, keys, DEPTH);
  const doubtful = leaving.filter(({ key, id }) => {
    const side = isWhite(key) ? -1 : 1; // the side that has moved
    const loss = side * (winningChance(stored.at(id)) - chanceOf(key));
    return loss > DOUBTFUL[0] && loss < DOUBTFUL[1] && !positions.get(key).over;
  });
  await rateAll(
    1,
    doubtful.map((entry) => entry.key),
    DEEP,
  );
  const rows = new Map();
  for (const { key, id, san } of leaving) {
    const { cp, mate } = resultOf(key);
    const value = mate ? Math.sign(mate) * (MAX_CENTIPAWNS + Math.abs(mate)) : cp || 0;
    rows.set(id, `${rows.get(id) || id} ${san}:${value}`);
  }
  write({ ...evals, moves: [...rows.values()].join('\n') });
  console.log(`${leaving.length} moves that leave the map`);
}

await (job === 'map' ? rateMap() : rateMoves());
