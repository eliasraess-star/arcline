/** Writing PGN, and reading it again: src/chess/write-pgn.js */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { Library } from '../src/chess/library.js';
import {
  allNames,
  atlas,
  createMap,
  dice,
  finish,
  moves,
  play,
  randomGame,
  rows,
  test,
} from './chess-helpers.js';

const map = createMap({});
const { parse, pgn, search, encode, decode } = Library.create({ json: atlas, data: map, Chess });
const numbered = (list) => list.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ');
const german = (text) =>
  text.replace(/[NBRQ]/g, (piece) => ({ N: 'S', B: 'L', R: 'T', Q: 'D' })[piece]);

const random = dice(11);
const games = Array.from({ length: 24 }, (_, k) =>
  randomGame(20 + Math.floor(random() * 110), random, {
    prefer: 'p',
    promoteTo: 'qrbn'[k % 4],
  }),
);
games.push(randomGame(400, random, { peaceful: true }));
for (const text of [
  'f3 e5 g4 Qh4#',
  'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
  'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6',
  'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8',
  'a4 b5 axb5 a6 bxa6 c5 a7 d6 axb8=N',
  'e4 Nf6 e5 d5 exd6',
]) {
  games.push(moves(text));
}

await test('round trip: all named lines through PGN', () => {
  const lines = rows.filter((_, i) => i % 3 === 0);
  for (const { line: list, eco, name } of lines) {
    const text = pgn(list);
    assert.deepStrictEqual(parse(text), { line: list, problem: null }, text);
    assert(text.includes(`\n[ECO "${eco}"]\n[Opening "${name}"]\n\n1. `), text);
  }
  return `${lines.length} lines`;
});

const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6';
/* ---------- PGN ---------- */
const GAME = '[Event "x"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 {good} Nc6 3. Bc4 1-0';
const GRADES = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
/** Made-up ratings for a line, some are missing */
const rate = (line, seed) => {
  const random = dice(seed);
  return line.map(() =>
    random() < 0.15
      ? null
      : {
          grade: GRADES[Math.floor(random() * 5)],
          score:
            random() < 0.15
              ? { mate: Math.floor(random() * 19) - 9 }
              : { cp: Math.floor(random() * 1200) - 600 },
          best: null,
        },
  );
};

await test('round trip: random games, with and without evaluations', () => {
  let plies = 0;
  let promotions = 0;
  games.forEach((line, i) => {
    plies += line.length;
    promotions += line.filter((s) => s.includes('=')).length;
    assert.deepStrictEqual(parse(line.join(' ')), { line, problem: null });
    assert.deepStrictEqual(decode(encode(line, line.length >> 1)), {
      line,
      ply: line.length >> 1,
      problem: null,
    });
    const plain = pgn(line);
    const rated = pgn(line, { ratings: rate(line, i + 1) });
    assert.deepStrictEqual(parse(plain), { line, problem: null });
    assert.deepStrictEqual(parse(rated), { line, problem: null });
    if (line.length < 70 || i > 25) {
      const game = new Chess();
      assert(game.load_pgn(rated), 'chess.js cannot read it');
      assert.deepStrictEqual(game.history(), line); // read independently
      const uci = play(line)
        .history({ verbose: true })
        .map((m) => m.from + m.to + (m.promotion || ''))
        .join(' ');
      if (i % 3 === 0) assert.deepStrictEqual(parse(uci), { line, problem: null });
      if (i % 3 === 1) {
        assert.deepStrictEqual(parse(german(numbered(line))), { line, problem: null });
      }
    }
    for (const row of (plain + rated).split('\n')) {
      assert(row.length <= 80 && row === row.trim(), row);
    }
  });
  assert(promotions > 10);
  return `${games.length} games, ${plies} half-moves, ${promotions} promotions`;
});

await test('PGN: head, signs, evaluations, result', () => {
  const l = moves('e4 e5 Nf3 f6 Nxe5 fxe5 Qh5+ Ke7 Qxe5+');
  const r = [
    { grade: 'best', score: { cp: 35 } },
    { grade: 'good', score: { cp: 40 } },
    null,
    { grade: 'blunder', score: { cp: 180 } },
    { grade: 'inaccuracy', score: { cp: 0 } },
    { grade: 'mistake', score: { cp: -7 } },
    { grade: 'good', score: { mate: 5 } },
    { grade: 'good', score: { mate: -3 } },
    { grade: 'best' },
  ];
  const t = pgn(l, { ratings: r });
  const day = new Date();
  const date = [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('.');
  assert.deepStrictEqual(t.split('\n\n')[0].split('\n'), [
    '[Event "Arcline"]',
    '[Site "?"]',
    `[Date "${date}"]`,
    '[Round "?"]',
    '[White "?"]',
    '[Black "?"]',
    '[Result "*"]',
    '[ECO "C40"]',
    `[Opening "${map.describe(l).name}"]`,
  ]);
  assert.strictEqual(
    t.split('\n\n')[1].replace(/\n/g, ' ').trim(),
    '1. e4 { [%eval 0.35] } 1... e5 { [%eval 0.40] } 2. Nf3 f6 $4 { [%eval 1.80] } 3. Nxe5 $6 { [%eval 0.00] } 3... fxe5 $2 { [%eval -0.07] } 4. Qh5+ { [%eval #5] } 4... Ke7 { [%eval #-3] } 5. Qxe5+ *',
  );
  assert.strictEqual(pgn(moves('e4 c5')).split('\n\n')[1], '1. e4 c5 *\n');
  const end = (s) => {
    const t = pgn(moves(s));
    const m = /\[Result "([^"]+)"\]/.exec(t)[1];
    assert(t.endsWith(` ${m}\n`) || t.endsWith(`\n${m}\n`));
    return m;
  };
  assert.strictEqual(end('f3 e5 g4 Qh4#'), '0-1');
  assert.strictEqual(end('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'), '1-0');
  assert.strictEqual(end('e4'), '*');
  assert.strictEqual(end('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8'), '1/2-1/2');
  assert.strictEqual(
    end('e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6'),
    '1/2-1/2',
  );
  assert(
    pgn(moves('f3 e5 g4 Qh4#'), {
      ratings: [
        null,
        null,
        { grade: 'blunder', score: { mate: -1 } },
        { grade: 'best', score: { mate: 0 } },
      ],
    }).includes('2. g4 $4 { [%eval #-1] } 2... Qh4# 0-1'),
  );
  assert(
    pgn(moves(`${NAJDORF} a3 h6 h3 h5`)).includes(
      `[Opening "Sicilian Defense: Najdorf Variation"]`,
    ),
  ); // beside the map the last known name counts
  const none = pgn([]);
  assert(!/ECO|Opening "/.test(none.replace('Arcline', '')));
  assert(none.endsWith('\n\n*\n'));
  for (const o of [
    undefined,
    null,
    {},
    { ratings: null },
    { ratings: [] },
    { ratings: [undefined] },
  ]) {
    assert.strictEqual(pgn(l, o), pgn(l));
  }
  assert.throws(() => pgn(moves('e4 Ke7')), /Illegal move Ke7 at ply 2/);
  const wide = Math.max(...allNames.map((n) => n.length));
  return `longest row of the head ${wide + 12} characters, moves at most 79`;
});

await test('the functions do not disturb each other', () => {
  const a = pgn(moves(NAJDORF));
  const b = search('dragon');
  const c = parse(GAME);
  const d = map.describe(moves(NAJDORF));
  decode('#e4.e5');
  search('e4 c5');
  parse('d4 d5');
  pgn(moves('c4'));
  search('');
  parse('');
  assert.strictEqual(pgn(moves(NAJDORF)), a);
  assert.deepStrictEqual(search('dragon'), b);
  assert.deepStrictEqual(parse(GAME), c);
  assert.deepStrictEqual(map.describe(moves(NAJDORF)), d);
});

finish();
