/** Texts that try to break or to slow down whatever reads them */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { Library } from '../src/chess/library.js';
import {
  allNames,
  atlas,
  createMap,
  dice,
  finish,
  milliseconds,
  play,
  randomGame,
  SLOW,
  test,
} from './chess-helpers.js';

const { parse, search, decode } = Library.create({ json: atlas, data: createMap({}), Chess });

const long = randomGame(400, dice(11), { peaceful: true });

await test('huge texts are read quickly', () => {
  const SIZE = 2e5;
  const rep = (text) => text.repeat(Math.ceil(SIZE / text.length)).slice(0, SIZE);
  const texts = [
    rep(' '),
    rep('\n'),
    rep('('),
    `1. e4 ${rep('(')}`,
    `1. e4 ${rep(')')}`,
    rep('{'),
    `1. e4 ${rep('{}')}`,
    rep('['),
    rep('[%'),
    `1. e4 ${rep('[%clk ')}`,
    rep('[A "'),
    `${rep('[A "x\n')}"]`,
    rep('[A "b"]'),
    rep('1. '),
    rep('1.1'),
    rep('1'),
    rep('\n1. '),
    rep('lorem ipsum '),
    rep('a'),
    rep('e4 '),
    rep('1. e4 '),
    rep('x1. e4 '),
    `1. e4 ${rep('$1 ')}`,
    `1. e4 ${rep('- ')}`,
    rep(';\n'),
    rep('[E "x"]\n\n1. e4 e5 2. Nf3 *\n\n'),
    rep('[E "x"]\n\n*\n\n'),
    rep('<div onclick="x()">'),
    rep('\ud83d\ude00'),
    rep('\ud83d'),
    rep('%41'),
    rep('%25'),
    rep('#e4'),
    `#${rep('e4.')}`,
    rep('://a#'),
    `1. e4 ${rep('(1. d4 {a)} d5) ')}`,
    rep('.'),
    rep('"'),
    rep('1/2'),
    rep('0-0-'),
    rep('ä'),
    rep('Nf3'),
    rep('e4d5'),
    long.join(' '),
    long.map((san) => `${san} {${'k '.repeat(150)}} (${'e4 (d4) '.repeat(20)})`).join(' '),
    '<img src=x onerror=alert(1)>',
    '"><script>1. e4 e5 2. Nf3</script>',
  ];
  const times = { parse: 0, search: 0 };
  const timed = (name, job) => {
    let result = null;
    const time = milliseconds(() => (result = job()));
    times[name] = Math.max(times[name], time);
    return result;
  };
  for (const text of texts) {
    const game = timed('parse', () => parse(text));
    if (game) play(game.line); // only real moves ever come out
    for (const hit of timed('search', () => search(text))) assert(allNames.includes(hit.name));
    decode(text);
  }
  assert(times.parse < 300 * SLOW && times.search < 300 * SLOW, JSON.stringify(times));
  return `${texts.length} texts, parse at most ${times.parse.toFixed(0)} ms, search at most ${times.search.toFixed(0)} ms`;
});

await test('deep brackets and long comments', () => {
  const nested = `1. e4 ${'('.repeat(1e5)}${')'.repeat(1e5)} e5`;
  assert.deepStrictEqual(parse(nested).line, ['e4', 'e5']);
  const commented = long.map((san) => `${san} {${'k '.repeat(150)}}`).join(' ');
  assert.deepStrictEqual(parse(commented).line, long);
});

finish();
