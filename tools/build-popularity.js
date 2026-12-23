/**
 * Counts how often every move of the opening map is really played and writes data/popularity.json.
 *
 *   node tools/build-popularity.js count 2026-11 1000000 counts.json
 *   node tools/build-popularity.js pack counts.json
 *
 * `count` takes games from many places of one month of the open Lichess database until enough of
 * them have passed the filter below. Only the counts are kept, not the games. It may be interrupted:
 * the next run goes on with the places that are missing. `pack` turns the counts into the small
 * file of the site; it needs data/evals.json. docs/data.md has the details.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { Chess } from 'chess.js';
import { createEvaluations } from '../src/chess/evaluations.js';
import { playSan } from '../src/chess/play-san.js';
import { COMMON, MIN_GAMES, MIN_MOVES } from '../src/chess/popularity.js';
import { trueKey } from '../src/chess/position.js';
import { gamesFrom, sizeOfMonth } from './lichess-games.js';

const ROOT = path.resolve(import.meta.dirname, '..');

/* ---------- Which games count ---------- */
const MIN_RATING = 1800;
const MIN_SECONDS = 180; // Lichess calls a game blitz from here on: base time + 40 × increment
const FILTER = `Rated standard games, both players rated ${MIN_RATING} or more, blitz or slower (base time + 40 × increment of at least ${MIN_SECONDS} seconds, or correspondence), no bots`;

const LAST_PLY = 36; // the longest line of the map
const DETOUR = 6; // a game that has left the map for this many half-moves is not followed any further
const CACHE = 400000; // positions kept in memory
const PLACES = 64; // samples taken from the month
const AT_ONCE = 2; // downloads

function isCounted(tag, head) {
  if (!(tag('WhiteElo') >= MIN_RATING && tag('BlackElo') >= MIN_RATING)) return false;
  if (head.includes('Title "BOT"') || head.includes('[FEN ')) return false;
  const control = tag('TimeControl');
  if (control === '-') return true;
  const [base, increment] = control.split('+').map(Number);
  return base + 40 * increment >= MIN_SECONDS;
}

/* ---------- The map ---------- */
const readFile = (file) => JSON.parse(readFileSync(file, 'utf8'));
const readJson = (file) => readFile(path.join(ROOT, file));
const edges = readJson('data/atlas.json').P.map((entry) =>
  entry[4]
    ? entry[4].split(' ').map((edge) => {
        const cut = edge.lastIndexOf(':');
        return { san: edge.slice(0, cut), to: Number(edge.slice(cut + 1)) };
      })
    : [],
);

/** Calls `see(id, game)` once for every position of the map */
function visitMap(see) {
  const seen = new Set();
  const game = new Chess();
  (function visit(id) {
    seen.add(id);
    see(id, game);
    for (const { san, to } of edges[id]) {
      if (seen.has(to)) continue;
      playSan(game, san);
      visit(to);
      game.undo();
    }
  })(0);
}

/* ---------- Counting ---------- */
/**
 * Follows games through the map. The way from position to position is worked out only once.
 * @param {object} counted what an earlier run has counted: key → move → games
 */
function createCounter(counted) {
  const table = new Map(); // key → move → games. Positions noted in two ways share one key
  visitMap((id, position) => {
    const key = trueKey(position);
    table.set(key, new Map(Object.entries(counted[key] || {})));
  });
  const cache = new Map(); // key → {fen, moves: played text → {san, node}, tally, visits}
  const game = new Chess();
  const enter = () => {
    const key = trueKey(game);
    let node = cache.get(key);
    if (!node) {
      node = { fen: game.fen(), moves: new Map(), tally: table.get(key) || null, visits: 0 };
      cache.set(key, node);
    }
    return node;
  };
  const start = enter();

  function step(node, text) {
    let way = node.moves.get(text);
    if (!way) {
      game.load(node.fen);
      const move = playSan(game, text);
      if (!move) return null;
      way = { san: move.san, node: enter() };
      node.moves.set(text, way);
    }
    return way;
  }

  /** Forgets positions off the map that hardly any game has reached */
  function tidy() {
    const rare = (node) => !node.tally && node.visits < 3;
    for (const [key, node] of cache) {
      if (rare(node)) cache.delete(key);
      else for (const [text, way] of node.moves) if (rare(way.node)) node.moves.delete(text);
    }
    for (const node of cache.values()) node.visits = 0;
  }

  function add(moves) {
    let node = start;
    let away = 0;
    for (const text of moves) {
      const way = step(node, text);
      if (!way) return false;
      if (node.tally) node.tally.set(way.san, (node.tally.get(way.san) || 0) + 1);
      node = way.node;
      node.visits++;
      away = node.tally ? 0 : away + 1;
      if (away >= DETOUR) break;
    }
    if (cache.size > CACHE) tidy();
    return true;
  }
  /** key → move → games, only what was reached at all */
  const result = () =>
    Object.fromEntries(
      [...table]
        .filter(([, tally]) => tally.size)
        .map(([k, tally]) => [k, Object.fromEntries(tally)]),
    );
  return { add, result };
}

/** 0 32 16 48 8 …: wherever the count is stopped, its places lie all over the month. n: a power of 2 */
function spread(n) {
  const digits = Math.log2(n);
  const turned = (i) => [...i.toString(2).padStart(digits, '0')].reverse().join('');
  return Array.from({ length: n }, (_, i) => parseInt(turned(i), 2));
}

async function count(month, wanted, file) {
  const state = existsSync(file)
    ? readFile(file)
    : { month, filter: FILTER, games: 0, places: [], positions: {} };
  if (state.month !== month) throw new Error(`${file} belongs to ${state.month}`);
  const counter = createCounter(state.positions);
  const size = sizeOfMonth(month);
  const share = Math.ceil(wanted / PLACES);
  const missing = spread(PLACES).filter((place) => !state.places.includes(place));

  /** All games of one place are fetched before they are counted, so a lost connection spoils nothing */
  async function take(place) {
    const games = [];
    for await (const moves of gamesFrom(
      month,
      Math.floor((size * place) / PLACES),
      isCounted,
      LAST_PLY,
    )) {
      if (moves.length) games.push(moves);
      if (games.length >= share) break;
    }
    return games;
  }
  async function work() {
    for (let place; (place = missing.shift()) !== undefined;) {
      let games = null;
      for (let attempt = 1; !games; attempt++) {
        try {
          games = await take(place);
        } catch (error) {
          if (attempt > 5) throw error;
          console.log(`Place ${place}, attempt ${attempt}: ${error.message}`);
        }
      }
      for (const moves of games) if (counter.add(moves)) state.games++;
      state.places.push(place);
      state.positions = counter.result();
      writeFileSync(file, JSON.stringify(state));
      console.log(`${state.places.length} of ${PLACES} places, ${state.games} games`);
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}

/* ---------- Packing ---------- */
const roughly = (n) => Number(n.toPrecision(3));

/** Row of a position in the file, see src/chess/popularity.js */
function row(id, tally, first) {
  const total = Object.values(tally).reduce((sum, n) => sum + n, 0);
  if (total < MIN_GAMES) return '';
  const share = (san) => Math.round((1000 * (tally[san] || 0)) / total);
  const named = edges[id].map((edge) => edge.san);
  const others = Object.keys(tally)
    .filter((san) => !named.includes(san))
    .filter((san) => (share(san) >= 1000 * COMMON && tally[san] >= MIN_MOVES) || san === first)
    .sort((a, b) => tally[b] - tally[a])
    .map((san) => `${san}:${share(san)}`);
  return [roughly(total), ...named.map(share), ...others].join(' ');
}

function pack(file) {
  const { month, filter, games, positions } = readFile(file);
  const evaluations = createEvaluations(readJson('data/evals.json'));
  const rows = [];
  visitMap((id, game) => {
    const best = evaluations.at(id).move;
    const move = best && game.move(best);
    if (move) game.undo();
    rows[id] = row(id, positions[trueKey(game)] || {}, move ? move.san : '');
  });
  const text = JSON.stringify({
    source: 'https://database.lichess.org (CC0)',
    month,
    filter,
    games,
    positions: rows.join(';'),
  });
  writeFileSync(path.join(ROOT, 'data/popularity.json'), text);
  const size = (bytes) => `${(bytes.length / 1024).toFixed(1)} KB`;
  console.log(
    `popularity.json: ${games} games, ${rows.filter(Boolean).length} of ${rows.length} positions, ${size(text)}, compressed ${size(gzipSync(text))}`,
  );
}

const [job, ...args] = process.argv.slice(2);
if (job === 'count' && args.length === 3) await count(args[0], Number(args[1]), args[2]);
else if (job === 'pack' && args.length === 1) pack(args[0]);
else throw new Error('See the first lines of this file for the usage');
