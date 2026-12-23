/** How often moves are played: data/popularity.json and what the map makes of it */
import assert from 'node:assert';
import { createEvaluations } from '../src/chess/evaluations.js';
import { COMMON, createPopularity, MIN_GAMES, PLAYED } from '../src/chess/popularity.js';
import {
  createMap,
  edges,
  evals,
  finish,
  moves,
  popularity,
  readText,
  test,
  visitMap,
} from './chess-helpers.js';

const counted = createPopularity(popularity);
const sansOf = (id) => edges[id].map(({ san }) => san);
const map = createMap();
const at = (line) => map.describe(moves(line)).routes;
const byShare = (routes) => routes.map(({ san }) => san);

await test('the file says where its numbers come from', () => {
  assert.match(popularity.source, /lichess\.org.*CC0/);
  assert.match(popularity.month, /^20\d\d-\d\d$/);
  assert.match(popularity.filter, /1800/);
  assert(popularity.games >= 100_000, `only ${popularity.games} games`);
  const size = readText('data/popularity.json').length / 1024;
  assert(size < 160, `${size} KB`);
  return `${popularity.games} games of ${popularity.month}, ${size.toFixed(0)} KB`;
});

await test('every position: legal moves, shares that add up, enough games', () => {
  let known = 0;
  visitMap((id, game) => {
    const entry = counted.at(id, sansOf(id));
    if (!entry) return;
    known++;
    assert(entry.games >= MIN_GAMES);
    const legal = new Set(game.moves());
    let sum = 0;
    for (const [san, share] of entry.shares) {
      assert(legal.has(san), `${san} in ${game.fen()}`);
      assert(share >= 0 && share <= 1);
      sum += share;
    }
    assert(sum <= 1.02, `${sum} in ${game.fen()}`);
  });
  assert(known > 2000, `only ${known} positions`);
  return `${known} positions with numbers`;
});

await test('the start and the main openings look like chess', () => {
  assert.deepEqual(byShare(at('')).slice(0, 2), ['e4', 'd4']);
  assert.deepEqual(byShare(at('e4')).slice(0, 2).sort(), ['c5', 'e5']);
  assert.equal(at('e4 e5 Nf3')[0].san, 'Nc6');
  assert.equal(at('d4 d5')[0].san, 'c4');
  assert(at('e4').find(({ san }) => san === 'c6').share > 0.05, 'the Caro-Kann is popular');
  const [e4] = at('');
  assert(e4.share > 0.4 && e4.share < 0.75, `1. e4 in ${e4.share}`);
});

await test('most played first; played, theory and Stockfish are kept apart', () => {
  const engine = createEvaluations(evals);
  let theory = 0;
  let unnamed = 0;
  let stars = 0;
  let starNotFirst = 0;
  visitMap((id, game, line) => {
    const { routes } = map.describe(line);
    const stated = routes.filter(({ share }) => share !== null);
    assert(stated.length === 0 || stated.length === routes.length);
    routes.forEach((route, i) => {
      assert.equal(route.index, i);
      if (i && route.share !== null) assert(routes[i - 1].share >= route.share);
      assert.equal(route.kind, route.share >= PLAYED ? 'played' : 'theory');
      if (route.kind === 'theory') theory++;
      if (route.name || route.engine) return;
      unnamed++;
      assert(route.share >= COMMON, `${line.join(' ')} ${route.san}`);
    });
    const starred = routes.filter((route) => route.engine);
    const first = engine.at(id).move;
    assert.equal(starred.length, first ? 1 : 0, game.fen());
    if (!first) return;
    stars++;
    assert.deepEqual([starred[0].from, starred[0].to], [first.from, first.to]);
    if (starred[0].index > 0) starNotFirst++;
  });
  assert(starNotFirst > 100, 'the star is a sign of its own, not a copy of the most played move');
  return `${theory} theory, ${unnamed} without a name, star elsewhere in ${starNotFirst} of ${stars}`;
});

await test('without numbers the map still works', () => {
  const bare = createMap({ evals });
  const { routes } = bare.describe(['e4']);
  assert(routes.length > 5 && routes.every(({ share }) => share === null));
});

finish();
