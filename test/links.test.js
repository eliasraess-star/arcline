/** Links that bring back a position: src/chess/links.js */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { Library } from '../src/chess/library.js';
import {
  atlas,
  createMap,
  dice,
  finish,
  median,
  milliseconds,
  moves,
  play,
  randomGame,
  rows,
  SLOW,
  test,
} from './chess-helpers.js';

const createLibrary = () => Library.create({ json: atlas, data: createMap({}), Chess });
const { encode, decode, parse } = createLibrary();
const isPromotion = (san) => san.includes('=');
const restored = (link) => {
  const { line, ply, problem } = decode(link);
  assert.strictEqual(problem, null, link);
  return { line, ply };
};

await test('short lines stay readable', () => {
  assert.strictEqual(encode(moves('e4 c5 Nf3'), 2), 'e4.c5.Nf3~2');
  assert.strictEqual(encode(moves('e4 c5 Nf3'), 3), 'e4.c5.Nf3');
  assert.strictEqual(encode(moves('e4 c5 Nf3')), 'e4.c5.Nf3');
  assert.strictEqual(encode(moves('f3 e5 g4 Qh4#'), 4), 'f3.e5.g4.Qh4');
  assert.strictEqual(encode(moves('a4 b5 axb5 a6 bxa6 c5 a7 d6 axb8=N')).slice(-6), '.axb8N');
  assert.strictEqual(encode([], 0), '');
  assert.strictEqual(encode(['e4'], 0), 'e4~0');
});

await test('links of the first version keep working', () => {
  const expected = { line: moves('e4 c5 Nf3'), ply: 2 };
  assert.deepStrictEqual(restored('#e4.c5.Nf3~2'), expected);
  assert.deepStrictEqual(restored('#f3.e5.g4.Qh4'), { line: moves('f3 e5 g4 Qh4#'), ply: 4 });
  assert.deepStrictEqual(restored('#e4~0'), { line: ['e4'], ply: 0 });
  const promotion = '#a4.b5.axb5.a6.bxa6.c5.a7.d6.axb8=N.Nf6~9';
  assert.deepStrictEqual(restored(promotion).line.slice(8), ['axb8=N', 'Nf6']);
  // it had no short form, so long games came as readable links too
  const long = randomGame(300, dice(4));
  const old = `${long.map((san) => san.replace(/[+#]/g, '')).join('.')}~77`;
  assert.deepStrictEqual(restored(old), { line: long, ply: 77 });
});

await test('messengers may encode it, put it in a sentence or add their own parameters', () => {
  const long = randomGame(80, dice(8));
  for (const [link, expected] of [
    ['e4.c5.Nf3~2', { line: moves('e4 c5 Nf3'), ply: 2 }],
    [encode(long, 33), { line: long, ply: 33 }],
  ]) {
    for (const written of [
      link,
      `#${link}`,
      ` #${link}\n`,
      `#${link.replace('~', '%7E')}`,
      `#${link.replace('~', '%7e')}`,
      `#${link.replace('~', '%257E')}`,
      `%23${link.replace('~', '%7E')}`,
      `#${link.replace(/\./g, '%2E')}`,
      `#${encodeURIComponent(encodeURIComponent(link))}`,
      `#${link}?fbclid=IwAR0abc`,
      `#${link}&utm_source=x`,
      ...[...'.,)!?»">*_~', ').', '…', '\u200b'].map((sign) => `#${link}${sign}`),
    ]) {
      assert.deepStrictEqual(restored(written), expected, written);
    }
    const sentence = `Look (https://eliasraess-star.github.io/arcline/#${link}). Nice!`;
    assert.deepStrictEqual(parse(sentence), { ...expected, problem: null });
  }
});

await test('what is not a link of ours', () => {
  for (const text of [
    '',
    ' ',
    '#',
    '##',
    '#~',
    '#~3',
    '#.',
    '#e5',
    '#E4',
    '#nf3',
    '#dragon',
    '#top',
    '#2026',
    '#__proto__',
    '#%',
    '#%zz',
    '#%E0%A4%A',
    '#e4%ZZc5',
    '#e4 c5',
    `#${'e4.'.repeat(4000)}`,
    null,
    undefined,
    5,
    {},
    [],
  ]) {
    assert.strictEqual(decode(text), null, String(text).slice(0, 40));
  }
});

await test('a damaged readable link shows what is left and says so', () => {
  for (const [link, line] of [
    ['#e4.Ke7', 'e4'],
    ['#e4.c5.Nf9.d6', 'e4 c5'],
    ['#e4..c5', 'e4'],
    ['#e4.c5~3', 'e4 c5'], // the end was cut off, the number shows it
    ['#e4.c5~x', 'e4 c5'],
    ['#e4.c5~1~1', 'e4 c5'],
    ['#e4.c5~99999', 'e4 c5'],
    ['#e4.c5 Nf3.d6', 'e4 c5'],
    ['#d4.d5.Nf3.Nf6.Nd2', 'd4 d5 Nf3 Nf6'], // two knights
  ]) {
    const result = decode(link);
    assert.deepStrictEqual(result.line, moves(line), link);
    assert.strictEqual(result.ply, result.line.length);
    assert.strictEqual(result.problem.code, 'cut');
    assert.match(result.problem.message, /^This link is incomplete\. The first .* on the board\.$/);
  }
  assert.strictEqual(
    decode('#e4.c5.Nf3.xx').problem.message,
    'This link is incomplete. The first 2 moves are on the board.',
  );
});

/* ---------- The short form ---------- */
await test('long games: letters and digits only, two per half-move', () => {
  const game = randomGame(200, dice(5));
  const link = encode(game, 120);
  assert.match(link, /^2[A-Za-z0-9]+$/);
  assert.strictEqual(link.length, 8 + 2 * game.length);
  assert.deepStrictEqual(restored(link), { line: game, ply: 120 });
  assert.strictEqual(encode(game.slice(0, 30)).split('.').length, 30);
  assert.strictEqual(encode(game.slice(0, 31))[0], '2');
});

await test('round trip: many random games, each at several places', () => {
  let plies = 0;
  const promotions = { Q: 0, R: 0, B: 0, N: 0 };
  let castlings = 0;
  const random = dice(21);
  for (let k = 0; k < 250; k++) {
    const wishes = { prefer: k % 5 ? 'p' : 'b', promoteTo: 'qrbn'[k % 4] };
    const game = randomGame(10 + Math.floor(random() * 170), random, wishes);
    plies += game.length;
    for (const san of game) {
      if (isPromotion(san)) promotions[san[san.indexOf('=') + 1]]++;
      if (san[0] === 'O') castlings++;
    }
    for (const ply of [0, Math.floor(random() * game.length), game.length]) {
      const link = encode(game, ply);
      assert.strictEqual(encodeURIComponent(link).replace(/%7E/g, '~'), link);
      assert.deepStrictEqual(restored(`#${link}`), { line: game, ply }, link);
    }
  }
  for (const [piece, count] of Object.entries(promotions)) assert(count > 40, `${piece} ${count}`);
  assert(castlings > 20);
  return `250 games, ${plies} half-moves, promotions ${JSON.stringify(promotions)}, ${castlings} castlings`;
});

await test('round trip: 600 half-moves, everything beyond is left out', () => {
  const shuffle = [];
  for (let i = 0; shuffle.length < 700; i++) {
    shuffle.push(...moves(i % 2 ? 'Nc3 Nc6 Nb1 Nb8' : 'Nf3 Nf6 Ng1 Ng8'));
  }
  const most = shuffle.slice(0, 600);
  assert.deepStrictEqual(restored(encode(most, 599)), { line: most, ply: 599 });
  assert.deepStrictEqual(restored(encode(shuffle, 650)), { line: most, ply: 600 });
  assert(encode(shuffle).length < 1300);
  const random = dice(77);
  for (let k = 0; k < 4; k++) {
    let game = [];
    while (game.length < 600) game = randomGame(600, random, { peaceful: true });
    assert.deepStrictEqual(restored(encode(game, 300)), { line: game, ply: 300 });
  }
});

await test('round trip: every named position of the map', () => {
  for (const { line } of rows) assert.deepStrictEqual(restored(encode(line)).line, line);
  return `${rows.length} lines`;
});

await test('every kind of damage to the short form is noticed', () => {
  const game = randomGame(60, dice(9));
  const link = encode(game, 40);
  const random = dice(10);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const isNoticed = (text) => {
    const result = decode(text);
    return result === null || result.problem !== null;
  };
  for (const wrong of [link.toLowerCase(), link.toUpperCase(), link.replace(/./, '3')]) {
    assert(isNoticed(wrong));
  }
  let missed = 0;
  for (let i = 1; i < link.length; i++) {
    const other = letters[Math.floor(random() * 62)];
    if (other !== link[i] && !isNoticed(link.slice(0, i) + other + link.slice(i + 1))) missed++;
    if (!isNoticed(link.slice(0, i) + link.slice(i + 1))) missed++;
    if (link[i] !== link[i - 1]) {
      const swapped = link.slice(0, i - 1) + link[i] + link[i - 1] + link.slice(i + 1);
      if (!isNoticed(swapped)) missed++;
    }
  }
  assert.strictEqual(missed, 0);
  assert.strictEqual(decode(link.replace(/./, '3')).problem.code, 'unreadable');
  assert.match(decode(link.replace(/./, '3')).problem.message, /newer version/);
});

await test('a short link that was cut off keeps the moves that are left', () => {
  const game = randomGame(60, dice(12));
  const link = encode(game, 60);
  for (const length of [link.length - 1, 80, 41, 10]) {
    const { line, ply, problem } = decode(link.slice(0, length));
    const left = Math.floor((length - 8) / 2);
    assert.deepStrictEqual([line, ply], [game.slice(0, left), left]);
    assert.strictEqual(problem.code, 'cut');
  }
  assert.strictEqual(decode(link.slice(0, 9)).problem.code, 'unreadable');
});

await test('speed: only the new move is worked out while somebody plays on', () => {
  const game = randomGame(300, dice(14), { peaceful: true });
  const library = createLibrary();
  const first = milliseconds(() => library.encode(game.slice(0, 200)));
  const next = [];
  for (let i = 201; i < 260; i++) next.push(milliseconds(() => library.encode(game.slice(0, i))));
  const link = library.encode(game);
  const read = milliseconds(() => library.decode(link));
  assert(first < 60 * SLOW && median(next) < 4 * SLOW && read < 100 * SLOW, `${first} ${read}`);
  play(game);
  return `200 half-moves ${first.toFixed(0)} ms, the next one ${median(next).toFixed(1)} ms, reading ${game.length} ${read.toFixed(0)} ms`;
});

finish();
