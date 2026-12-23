/** The map of openings: data/atlas.json and src/chess/openings.js */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { fenPosition } from '../src/chess/position.js';
import {
  atlas,
  createMap,
  dice,
  edges,
  finish,
  median,
  milliseconds,
  moves,
  play,
  rows,
  SLOW,
  test,
  visitMap,
} from './chess-helpers.js';

const { names, P } = atlas;
const map = createMap({}); // without popularity and evaluations, see popularity.test.js
const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6';
const see = (line, ply) => map.describe(moves(line), ply);
const plain = (text) => text.replace(/\u00a0/g, ' ');
const ownName = (id) => (P[id][1] < 0 ? null : names[P[id][1]].slice(4));
const nameAt = (id) => (id === 0 ? null : ownName(id) || ownName(P[id][2]));

await test('the numbers of positions and names', () => {
  assert.strictEqual(rows.length, 3865);
  assert.strictEqual(P.length, 8059);
  assert.strictEqual(names.length, 3332);
  assert.strictEqual(new Set(names.map((name) => name.slice(4))).size, 3177);
  assert.strictEqual(new Set(P.map((entry) => entry[0])).size, 8059);
  assert.strictEqual(P[map.find(play('e4 c5 Nf3'))][3], 304);
});

await test('every row of the source files appears with its name and ECO code', () => {
  let ends = 0;
  let mates = 0;
  for (const { line, name, eco } of rows) {
    const view = map.describe(line);
    const at = line.join(' ');
    assert.deepStrictEqual(
      [view.name, view.eco, view.postEco, view.soft],
      [name, eco, eco, false],
      at,
    );
    assert(!view.stops.some((stop) => stop.current && stop.ply !== line.length), at);
    if (view.routes.length) assert.strictEqual(view.note, '', at);
    else if (view.note === 'Checkmate') mates++;
    else {
      assert.strictEqual(view.note, 'End of the line', at);
      ends++;
    }
  }
  assert(ends > 0 && mates > 0);
  return `${rows.length} rows, ${ends} ends of a line, ${mates} mates`;
});

/* ---------- Rules for all positions, calculated a second time in another way ---------- */
const fens = []; // the first four fields of the FEN of every position

await test('all positions: key, legal moves, weight, order, name, short name', () => {
  const namedAhead = (id) => {
    const seen = new Set([id]);
    const open = [id];
    let count = 0;
    while (open.length) {
      for (const { to } of edges[open.pop()]) {
        if (seen.has(to)) continue;
        seen.add(to);
        if (P[to][1] >= 0) count++;
        open.push(to);
      }
    }
    return count;
  };
  const family = (name) => name.split(/[:,]/)[0].trim();
  const expectedLabel = (name, current, siblings) => {
    const cut = Math.max(name.lastIndexOf(':'), name.lastIndexOf(','));
    const tail = name.slice(cut + 1).trim();
    if (name === current) return cut < 0 ? 'Main line' : tail;
    if (current !== null && family(name) === family(current)) return tail;
    return siblings > 1 ? tail : family(name);
  };
  let ways = 0;
  const visited = visitMap((id, game) => {
    fens[id] = fenPosition(game.fen());
    assert.strictEqual(map.find(game), id, fens[id]);
    const routes = map.routes(game);
    assert.deepStrictEqual(
      new Set(routes.map((route) => `${route.san}:${route.id}`)),
      new Set(edges[id].map((edge) => `${edge.san}:${edge.to}`)),
      fens[id],
    );
    const order = edges[id].map((edge) => edge.san);
    routes.forEach((route, i) => {
      ways++;
      const { name, label, weight, move, share, games, kind, engine } = route;
      assert.strictEqual(route.index, i);
      assert.strictEqual(name, nameAt(route.id));
      assert(/^[A-E]\d\d$/.test(route.eco));
      assert.strictEqual(weight, namedAhead(route.id) + (ownName(route.id) ? 1 : 0));
      assert(weight >= 1);
      assert.deepStrictEqual([route.from, route.to, route.san], [move.from, move.to, move.san]);
      assert.deepStrictEqual([share, games, kind, engine], [null, null, 'theory', false]);
      const before = routes[i - 1];
      if (before) assert(before.weight >= weight);
      if (before && before.weight === weight) {
        assert(order.indexOf(before.san) < order.indexOf(route.san));
      }
      const siblings = routes.filter((other) => family(other.name) === family(name)).length;
      assert.strictEqual(label, expectedLabel(name, nameAt(id), siblings), fens[id]);
      assert(label.trim() && !/[:,|]/.test(label), label);
    });
  });
  assert.strictEqual(visited, 8059);
  assert.strictEqual(namedAhead(0), 3865);
  return `${ways} ways`;
});

/* ---------- Views ---------- */
await test('what a view consists of', () => {
  const view = see('e4 c5 Nf3');
  assert.strictEqual(view.name, 'Sicilian Defense');
  assert.strictEqual(view.eco, 'B27');
  assert.strictEqual(view.moves, '1.\u00a0e4 c5 2.\u00a0Nf3');
  assert.deepStrictEqual([view.soft, view.note, view.canBack], [false, '', true]);
  assert.deepStrictEqual(
    Object.keys(view).sort(),
    'canBack eco moves name note postEco routes soft stops'.split(' '),
  );
  const najdorf = see(NAJDORF);
  assert.strictEqual(najdorf.name, 'Sicilian Defense: Najdorf Variation');
  assert.strictEqual(najdorf.eco, 'B90');
  assert.strictEqual(plain(najdorf.moves), '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6');
});

await test('the seven lines of the menu are on the map and end where they should', () => {
  const expected = {
    'Najdorf Sicilian': ['B90', 'Sicilian Defense: Najdorf Variation', NAJDORF],
    'Italian Game': ['C50', 'Italian Game', 'e4 e5 Nf3 Nc6 Bc4'],
    'Ruy Lopez': ['C60', 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
    "Queen's Gambit Declined": ['D30', "Queen's Gambit Declined", 'd4 d5 c4 e6'],
    'Caro-Kann': ['B12', 'Caro-Kann Defense', 'e4 c6 d4 d5'],
    "King's Indian": [
      'E70',
      "King's Indian Defense: Normal Variation",
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
    ],
    'London System': ['D02', "Queen's Pawn Game: London System", 'd4 d5 Nf3 Nf6 Bf4'],
  };
  assert.deepStrictEqual(
    map.LINES.map((line) => line.name),
    Object.keys(expected),
  );
  for (const line of map.LINES) {
    const [eco, name, text] = expected[line.name];
    assert.deepStrictEqual(line.moves, moves(text));
    line.moves.forEach((_, i) => assert(map.describe(line.moves, i).routes.length, line.name));
    const view = map.describe(line.moves);
    assert.deepStrictEqual([view.eco, view.name], [eco, name]);
  }
});

await test('the starting position', () => {
  const { routes, ...view } = see('');
  assert.deepStrictEqual(view, {
    eco: '',
    name: 'Starting position',
    soft: false,
    moves: '',
    note: '',
    stops: [],
    canBack: false,
    postEco: '',
  });
  assert.strictEqual(routes.length, 20);
  assert.strictEqual(routes[0].san, 'e4');
  assert.strictEqual(map.nameOf(0), null);
  assert.strictEqual(map.nameOf(-1), null);
  assert.strictEqual(map.source, null);
});

/* ---------- Transpositions ---------- */
await test('the same position by another order of moves', () => {
  assert.strictEqual(
    map.find(play('d4 Nf6 c4 e6 Nf3 d5 Nc3')),
    map.find(play('c4 e6 Nc3 d5 d4 Nf6 Nf3')),
  );
  const one = see('d4 Nf6 c4 g6 Nc3 d5');
  const other = see('c4 Nf6 Nc3 g6 d4 d5');
  assert.strictEqual(one.name, 'Grünfeld Defense');
  assert.deepStrictEqual([other.name, other.eco], [one.name, one.eco]);
  // the en passant square d3 stands in one of the two, so both are on the map
  assert.notStrictEqual(map.find(play('Nf3 d5 d4')), map.find(play('d4 d5 Nf3')));
  assert.strictEqual(map.find(play('Nf3 d5 d4 Nf6')), map.find(play('d4 d5 Nf3 Nf6')));
});

await test('an en passant square that nobody can use does not matter', () => {
  for (const [line, eco, name] of [
    ['Nf3 c5 e4', 'B27', 'Sicilian Defense'],
    ['d4 e6 c4 d5', 'D30', "Queen's Gambit Declined"],
    ['c4 c6 d4 d5', 'D10', 'Slav Defense'],
    ['Nf3 Nf6 c4 g6 d4', 'E60', "King's Indian Defense: Normal Variation, King's Knight Variation"],
    ['Nc3 e5 e4', 'C25', 'Vienna Game'],
  ]) {
    const game = play(line);
    const view = see(line);
    const strict = P.findIndex((entry) => entry[0] === map.key(game));
    assert.strictEqual(strict, -1, `${line}: the key itself stays strict`);
    assert.deepStrictEqual([view.soft, view.eco, view.name], [false, eco, name], line);
    assert.deepStrictEqual(map.routes(game), view.routes);
    const stop = { ply: moves(line).length, name, eco, current: true };
    assert.deepStrictEqual(view.stops[view.stops.length - 1], stop);
    for (const route of view.routes.slice(0, 3)) {
      assert.strictEqual(map.find(play(`${line} ${route.san}`)), route.id);
    }
  }
  assert.deepStrictEqual(see('Nf3 c5 e4').routes, see('e4 c5 Nf3').routes);
});

await test('an en passant square that can be used makes a different position', () => {
  // On the board Black may capture d4xe3 en passant. Without that right it is the Morphy Gambit
  const played = play('Nf3 c5 d4 cxd4 e4');
  assert(played.moves().includes('dxe3'));
  assert.strictEqual(see('e4 c5 d4 cxd4 Nf3').name, 'Sicilian Defense: Morphy Gambit');
  assert.strictEqual(map.find(played), -1);
  assert.strictEqual(see('Nf3 c5 d4 cxd4 e4').soft, true);
  // The other way round: g4xh3 is only possible in the Australian Gambit of the map
  const stored = 'e4 e5 f4 exf4 Nf3 g5 Bc4 g4 h4';
  const late = 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Bc4';
  assert.strictEqual(see(stored).name, "King's Gambit Accepted: Australian Gambit");
  assert(play(stored).moves().includes('gxh3') && !play(late).moves().includes('gxh3'));
  assert.strictEqual(map.find(play(late)), -1);
  // Different positions that happen to have the hash of one on the map
  for (const line of [
    'a3 e5 b3 d5 c3 Nf6 g3',
    'e4 c5 Nf3 g6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Be3 Bg7 Be2 Nc6 Qd2 O-O O-O-O Bg4',
  ]) {
    assert.strictEqual(map.find(play(line)), -1, line);
    assert.strictEqual(see(line).soft, true);
  }
});

await test('moves that lead back to the map without being on it', () => {
  const strict = new Map(fens.map((fen, id) => [fen, id]));
  const loose = new Map(); // without the en passant square → positions
  fens.forEach((fen, id) => {
    const key = fen.split(' ').slice(0, 3).join(' ');
    loose.set(key, [...(loose.get(key) || []), id]);
  });
  const boards = new Set(fens.map((fen) => fen.split(' ')[0]));
  const captures = (game) => game.moves({ verbose: true }).some((move) => move.flags === 'e');
  let count = 0;
  for (let id = 0; id < fens.length; id += 5) {
    const game = new Chess(`${fens[id]} 0 1`);
    const known = new Set(edges[id].map((edge) => edge.san));
    for (const move of game.moves({ verbose: true })) {
      if (known.has(move.san)) continue;
      game.move(move);
      const fen = fenPosition(game.fen());
      if (boards.has(fen.split(' ')[0])) {
        const found = map.find(game);
        const twins = (loose.get(fen.split(' ').slice(0, 3).join(' ')) || []).filter(
          (twin) => !captures(new Chess(`${fens[twin]} 0 1`)),
        );
        if (strict.has(fen)) assert.strictEqual(found, strict.get(fen), fen);
        else if (!twins.length || captures(game)) assert.strictEqual(found, -1, fen);
        else assert(twins.includes(found), fen);
        if (found >= 0) count++;
      }
      game.undo();
    }
  }
  assert(count > 150, String(count));
  return `${count} moves in a fifth of the positions`;
});

/* ---------- Beside the map and at the end ---------- */
await test('leaving the map and coming back', () => {
  const off = see(`${NAJDORF} a3 h6 h3 h5`);
  assert.deepStrictEqual(
    [off.soft, off.eco, off.name, off.postEco, off.note, off.canBack],
    [true, 'Off the map', 'Sicilian Defense: Najdorf Variation', 'B90', '', true],
  );
  assert.deepStrictEqual(off.routes, []);
  assert.strictEqual(off.stops.find((stop) => stop.current).ply, 10);
  const line = moves('b4 d5 Nf3 Nf6 Bb2'); // unknown after 2... Nf6, known again after 3. Bb2
  const before = map.describe(line, 4);
  const back = map.describe(line, 5);
  assert.deepStrictEqual([before.soft, back.soft], [true, false]);
  assert.strictEqual(before.name, map.describe(line, 3).name);
  assert.strictEqual(back.name, 'Polish Opening, with d5');
  assert.deepStrictEqual(back.routes, see('b4 d5 Bb2 Nf6 Nf3').routes);
  assert(!back.stops.some((stop) => stop.ply === 4));
  const home = see('Nf3 Nf6 Ng1 Ng8');
  assert.deepStrictEqual([home.name, home.eco, home.routes.length], ['Starting position', '', 20]);
});

await test('end of the line, mate, draw', () => {
  const end = see('e4 e6 Bb5');
  assert.deepStrictEqual(
    [end.note, end.name, end.soft, end.routes],
    ['End of the line', 'French Defense: Bird Invitation', false, []],
  );
  const mate = see('f3 e5 g4 Qh4');
  assert.deepStrictEqual([mate.note, mate.routes], ['Checkmate', []]);
  assert.strictEqual(mate.name, "Barnes Opening: Fool's Mate");
  assert(mate.moves.endsWith('Qh4#'));
  const off = see('e4 e5 Bc4 a6 Qh5 a5 Qxf7#');
  assert.deepStrictEqual([off.note, off.soft, off.eco], ['Checkmate', true, 'Off the map']);
  const stalemate =
    'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6';
  assert.strictEqual(see(stalemate).note, 'Draw');
  const repetition = 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8';
  assert.deepStrictEqual([see(repetition).note, see(repetition).routes], ['Draw', []]);
  assert.strictEqual(see(repetition, 7).note, '');
  assert.strictEqual(see(repetition, 4).note, '');
});

await test('the stops of a line stay when somebody goes back', () => {
  const line = moves(NAJDORF);
  const named = line
    .map((_, i) => i + 1)
    .filter((ply) => P[map.find(play(line.slice(0, ply)))][1] >= 0);
  const full = map.describe(line).stops;
  assert.deepStrictEqual(
    full.map((stop) => stop.ply),
    named,
  );
  const withoutCurrent = (stops) => stops.map(({ ply, name, eco }) => [ply, name, eco]);
  for (let ply = 0; ply <= line.length; ply++) {
    const view = map.describe(line, ply);
    assert.deepStrictEqual(withoutCurrent(view.stops), withoutCurrent(full));
    const current = view.stops.filter((stop) => stop.current).map((stop) => stop.ply);
    assert.deepStrictEqual(current, named.filter((stop) => stop <= ply).slice(-1));
    assert.strictEqual(moves(plain(view.moves)).length, ply);
    const fresh = map.describe(line.slice(0, ply));
    assert.deepStrictEqual([view.routes, view.name], [fresh.routes, fresh.name]);
  }
});

await test('a view does not depend on what was asked before', () => {
  const random = dice(7);
  let line = [];
  let ply = 0;
  for (let i = 0; i < 300; i++) {
    const game = play(line.slice(0, ply));
    const all = game.moves();
    const what = random();
    if (what < 0.15 && ply) ply = Math.floor(random() * (line.length + 1));
    else if (what < 0.2 || !all.length || line.length > 60) {
      line = [];
      ply = 0;
    } else {
      const route = random() < 0.7 && map.pickRandom(map.routes(game), random);
      const san = route ? route.san : all[Math.floor(random() * all.length)];
      if (line[ply] !== san) line = [...line.slice(0, ply), san];
      ply++;
    }
    const other = createMap({});
    assert.deepStrictEqual(map.describe(line, ply), other.describe(line, ply), line.join(' '));
  }
  assert.throws(() => see('e4 e5 Ke3'), /Illegal move Ke3 at ply 3/);
  assert.strictEqual(see('e4 e5 Nf3').soft, false); // still works afterwards
});

await test('speed', () => {
  const steps = [];
  const cold = [];
  for (const { line } of rows.filter((_, i) => i % 40 === 0)) {
    const fresh = createMap({});
    for (let ply = 1; ply <= line.length; ply++) {
      steps.push(milliseconds(() => fresh.describe(line.slice(0, ply))));
    }
    cold.push(milliseconds(() => createMap({}).describe(line)));
  }
  const long = [];
  for (let i = 0; long.length < 200; i++) {
    long.push(...moves(i % 2 ? 'Nc3 Nc6 Nb1 Nb8' : 'Nf3 Nf6 Ng1 Ng8'));
  }
  const jump = milliseconds(() => map.describe(long));
  assert(median(steps) < 10 * SLOW && jump < 150 * SLOW, `${median(steps)}, ${jump}`);
  return `one move ${median(steps).toFixed(1)} ms, a whole line ${median(cold).toFixed(1)} ms, 200 half-moves ${jump.toFixed(0)} ms`;
});

finish();
