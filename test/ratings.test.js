/** Stockfish's verdicts worked out beforehand (data/evals.json) and the grades made from them */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { createEvaluations } from '../src/chess/evaluations.js';
import { gradeForLoss, leastStep, STEPS, winningChance } from '../src/chess/grading.js';
import { createRatings } from '../src/chess/ratings.js';
import {
  atlas,
  createMap,
  edges,
  evals,
  finish,
  moves,
  readText,
  test,
  visitMap,
} from './chess-helpers.js';

const map = createMap();
const stored = createEvaluations(evals);
const ratings = createRatings({ evals, map, Chess, live: new Map() });
const rated = (line) => ratings.ratings(moves(line));
const grades = (line) => rated(line).map((rating) => rating && rating.grade);
const isFine = (grade) => grade === 'best' || grade === 'good';

await test('the file is complete and small', () => {
  assert.equal(evals.pos.length, 4 * atlas.P.length);
  assert.match(evals.engine, /^Stockfish \d+/);
  assert(evals.depth >= 14 && evals.deep > evals.depth);
  const size = readText('data/evals.json').length / 1024;
  assert(size < 160, `${size} KB`);
  return `${evals.engine}, depth ${evals.depth} and ${evals.deep}, ${size.toFixed(0)} KB`;
});

await test('all positions: the best move is legal, the sign is as White sees it', () => {
  let mates = 0;
  let clear = 0;
  let same = 0;
  visitMap((id, game) => {
    const { move, cp, mate } = stored.at(id);
    if (!move) {
      assert.equal(game.moves().length, 0, game.fen());
      return;
    }
    const played = game.move(move);
    assert(played, `${move.from}${move.to} in ${game.fen()}`);
    const winning = played.color === 'w' ? 1 : -1;
    if (mate === winning) {
      mates++;
      assert(game.in_checkmate(), game.fen());
    }
    const next = stored.at(map.find(game));
    if (next && Math.abs(cp) > 100 && next.cp !== undefined) {
      clear++;
      if (cp * next.cp > 0) same++;
    }
    game.undo();
  });
  assert(mates > 0 && clear > 200 && same / clear > 0.98, `${same}/${clear}`);
  return `${mates} mates in one, same sign after the best move in ${same} of ${clear}`;
});

await test('verdicts on moves that leave the map belong to legal moves', () => {
  let count = 0;
  const known = new Map(
    (evals.moves || '').split('\n').map((row) => [Number(row.split(' ')[0]), row]),
  );
  visitMap((id, game) => {
    if (!known.has(id) || !known.get(id)) return;
    const legal = new Set(game.moves());
    const onMap = new Set(edges[id].map(({ san }) => san));
    for (const entry of known.get(id).split(' ').slice(1)) {
      const san = entry.slice(0, entry.lastIndexOf(':'));
      assert(legal.has(san) && !onMap.has(san), `${san} in ${game.fen()}`);
      const { cp, mate } = stored.after(id, san);
      assert(Number.isFinite(cp ?? mate));
      count++;
    }
  });
  return `${count} moves`;
});

await test('every path has a grade, and Stockfish’s choice is always the best move', () => {
  const count = Object.fromEntries(STEPS.map((step) => [step, 0]));
  let missing = 0;
  let mainBad = 0;
  let mains = 0;
  visitMap((id, game, line) => {
    const { routes } = map.describe(line);
    const all = ratings.routes(
      line,
      routes.map(({ san }) => san),
    );
    all.forEach((grade, i) => {
      if (grade === null) {
        // Only a move that leaves the map may have to wait for the engine
        assert(routes[i].id < 0, `${line.join(' ')} ${routes[i].san}`);
        missing++;
        return;
      }
      count[grade]++;
      if (routes[i].engine) assert.equal(grade, 'best', `${line.join(' ')} ${routes[i].san}`);
    });
    if (!routes.length || routes[0].kind !== 'played' || !all[0]) return;
    mains++;
    if (!isFine(all[0])) mainBad++;
  });
  assert(mainBad / mains < 0.12, `${mainBad} of ${mains}`);
  const text = Object.entries(count).map(([grade, n]) => `${n} ${grade}`);
  return `${text.join(', ')}; ${missing} open; most played move not good in ${mainBad} of ${mains}`;
});

await test('examples everybody knows', () => {
  const fool = rated('f3 e5 g4 Qh4#');
  assert.deepEqual(fool[3], { grade: 'best', score: { mate: 0 }, best: null });
  assert.equal(fool[2].grade, 'blunder');
  assert.deepEqual(fool[2].score, { mate: -1 });
  for (const line of [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O',
    'd4 d5 c4 e6 Nc3 Nf6',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
    'e4 c6 d4 d5',
  ]) {
    assert(grades(line).every(isFine), `${line}: ${grades(line)}`);
  }
  for (const { name, moves: line } of map.LINES) {
    const all = ratings.ratings(line);
    assert(
      all.every(({ grade }) => isFine(grade)),
      name,
    );
  }
  for (const line of ['e4 e5 Ke2', 'e4 e5 Nf3 f6', 'g4']) {
    assert(!isFine(grades(line).at(-1)), line);
  }
  assert(rated('e4 e5 Nf3 f6').at(-1).score.cp > 50);
});

await test('losses, mates and decided games', () => {
  assert.deepEqual([0, 4.9, 5, 10, 15].map(gradeForLoss), [
    'good',
    'good',
    'inaccuracy',
    'mistake',
    'blunder',
  ]);
  assert.equal(winningChance({ cp: 0 }), 50);
  assert.equal(winningChance({ mate: 3 }), winningChance({ cp: 1500 }));
  assert.equal(leastStep({ cp: 0 }, { mate: -1 }, 1), 4, 'allows mate');
  assert.equal(leastStep({ cp: 0 }, { mate: 1 }, -1), 4, 'the same for Black');
  assert.equal(leastStep({ mate: 1 }, { cp: 300 }, 1), 4, 'misses mate');
  assert.equal(leastStep({ mate: 3 }, { mate: 2 }, 1), 0, 'mates in time');
  assert.equal(leastStep({ cp: 1500 }, { cp: 800 }, 1), 2, 'gives a rook back while winning');
});

finish();
