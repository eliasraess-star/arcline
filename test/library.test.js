/** Reading pasted games: src/chess/read-game.js, game-reader.js, move-text.js */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { Library } from '../src/chess/library.js';
import { allNames, atlas, createMap, finish, moves, play, test } from './chess-helpers.js';
import { FIRST } from './search-cases.js';

const { parse } = Library.create({ json: atlas, data: createMap({}), Chess });

/** The moves of a text without any problem, as one string. Or null */
const line = (text) => {
  const result = parse(text);
  if (!result) return null;
  assert.strictEqual(result.problem, null, `${text}: ${JSON.stringify(result.problem)}`);
  return result.line.join(' ');
};
const numbered = (list) => list.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ');

const LICHESS = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abcd1234"]
[Date "2024.01.05"]
[White "One"]
[Black "Two"]
[Result "1-0"]
[UTCTime "10:20:30"]
[WhiteElo "1800"]
[Variant "Standard"]
[TimeControl "300+3"]
[ECO "C50"]
[Opening "Italian Game"]
[Termination "Normal"]
[Annotator "lichess.org"]

1. e4 { [%eval 0.17] [%clk 0:05:00] } 1... e5 { [%eval 0.19] [%clk 0:05:00] } 2. Nf3 { [%eval 0.2] } 2... Nc6 3. Bc4 { C50 Italian Game } 3... Bc5
4. O-O Nf6 5. d3?! { (0.00 → -0.61) Inaccuracy. c3 was best. } { [%eval -0.61] } (5. c3 d6 (5... O-O 6. d4 exd4) 6. d4) 5... O-O?? { [%eval #3] } 6. c3 $1 d6 { Black resigns. } 1-0


`;
const CHESSCOM =
  '[Event "Live Chess"]\r\n[Site "Chess.com"]\r\n[Round "-"]\r\n[White "x"]\r\n[Black "y"]\r\n[Result "0-1"]\r\n[CurrentPosition "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3"]\r\n[Termination "y won by checkmate"]\r\n[Link "https://www.chess.com/game/live/1"]\r\n\r\n1. f3 {[%clk 0:09:59.9]} 1... e5 {[%clk 0:09:58.1]} 2. g4 {[%clk 0:09:55]} 2... Qh4# {[%clk 0:09:50]} 0-1\r\n';
const IG = 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6';

await test('exports of Lichess and Chess.com, several games in one text', () => {
  assert.strictEqual(line(LICHESS), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(CHESSCOM), 'f3 e5 g4 Qh4#');
  assert.strictEqual(line(LICHESS + CHESSCOM), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(CHESSCOM + LICHESS), 'f3 e5 g4 Qh4#');
  assert.strictEqual(line(LICHESS.replace(/\n/g, '\r')), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(LICHESS.replace(/\n/g, ' ')), `${IG} d3 O-O c3 d6`); // line breaks lost
  assert.strictEqual(line(LICHESS.replace(/\n/g, '')), `${IG} d3 O-O c3 d6`); // as a field with one row swallows them
  assert.strictEqual(
    line(LICHESS.replace(/"/g, (_, i) => (i % 2 ? '“' : '”'))),
    `${IG} d3 O-O c3 d6`,
  ); // curly quotation marks
  assert.strictEqual(line(`\ufeff${LICHESS}`), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(`Look at this:\n\n${LICHESS}`), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line('1. e4 e5 2. Nf3 *\n\n1. d4 d5 *'), 'e4 e5 Nf3');
  assert.strictEqual(line('1. e4 e5 2. Nf3\n1. d4 d5'), 'e4 e5 Nf3');
  assert.strictEqual(line('[Event "a"]\n\n1. e4 e5\n\n[Event "b"]\n\n1. d4 *'), 'e4 e5');
  assert.strictEqual(line('[Event "empty"]\n\n*\n\n[Event "b"]\n\n1. d4 d5 *'), 'd4 d5');
});

await test('the same game in many spellings', () => {
  const g = `${IG} d3`;
  const same = [
    '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3',
    '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.0-0 Nf6 5.d3',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3',
    '1 e4 e5 2 Nf3 Nc6 3 Bc4 Bc5 4 0-0 Nf6 5 d3',
    '1) e4 e5 2) Nf3 Nc6 3) Bc4 Bc5 4) O-O Nf6 5) d3',
    '1.e4 e5 2.Sf3 Sc6 3.Lc4 Lc5 4.0-0 Sf6 5.d3',
    'e4 e5 nf3 nc6 bc4 bc5 o-o nf6 d3',
    'E4 E5 NF3 NC6 BC4 BC5 O-O NF6 D3',
    'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 d2d3',
    'e2e4,e7e5,g1f3,b8c6,f1c4,f8c5,e1h1,g8f6,d2d3',
    'e2-e4 e7-e5 Ng1-f3 Nb8-c6 Bf1-c4 Bf8-c5 0-0 Ng8-f6 d2-d3',
    '1. e4 e5 2. ♘f3 ♞c6 3. ♗c4 ♝c5 4. O–O ♞f6 5. d3',
    '1.\ne4\ne5\n2.\nNf3\nNc6\n3.\nBc4\nBc5\n4.\nO-O\nNf6\n5.\nd3',
    '1.e4e52.Nf3Nc63.Bc4Bc54.O-ONf65.d3',
    '1. e4! e5!? 2. Nf3!! Nc6 $1 $14 3. Bc4 Bc5 ± 4. O-O = Nf6 += 5. d3',
    '1. e4 (1. d4 d5 (1... Nf6 {a ) b} 2. c4)) 1... e5 2. Nf3 {[%clk 0:01:02]} Nc6 ; comment 3. d4\n3. Bc4 Bc5 4. O-O Nf6 5. d3',
    '1. e4 e5\n% hidden row 2. d4\n2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 1/2-1/2',
    '1.\u00a0e4 e5 2.\u00a0Nf3 Nc6 3.\u00a0Bc4 Bc5 4.\u00a0O-O Nf6 5.\u00a0d3',
    '1. e4 1... e5 2. Nf3 2... Nc6 3. Bc4 3... Bc5 4. O-O 4... Nf6 5. d3',
    '1… e4 e5 2… Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3',
    'My game: 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 1-0',
    '1 e4 0.3s e5 1.2s 2 Nf3 +0.25 Nc6 3 Bc4 Bc5 4 O-O Nf6 5 d3',
    'e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3',
    'https://eliasraess-star.github.io/arcline/#e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3',
    'Look (file:///C:/x/index.html#e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3%7E4).',
    '#e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3~3',
  ];
  for (const t of same) assert.strictEqual(line(t), g, t);
  assert.strictEqual(
    line('1. a4 b5 2. axb5 a6 3. bxa6 c5 4. a7 d6 5. axb8=D'),
    'a4 b5 axb5 a6 bxa6 c5 a7 d6 axb8=Q',
  );
  for (const p of ['axb8=N', 'axb8N', 'axb8(N)', 'a7b8n', 'a7xb8=N', 'axb8S', 'ab8=N', 'axb8=S+']) {
    assert.strictEqual(
      line(`a4 b5 axb5 a6 bxa6 c5 a7 d6 ${p}`),
      'a4 b5 axb5 a6 bxa6 c5 a7 d6 axb8=N',
      p,
    );
  }
  assert.strictEqual(
    line('[Event "German letters"]\n\n1. e4 e5 2. Sf3 Sc6 3. Lb5 a6 4. Lxc6 dxc6 5. Sxe5 Dd4'),
    'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4',
  );
  assert.strictEqual(line('1. e4 Nf6 2. e5 d5 3. exd6 e.p. e5'), 'e4 Nf6 e5 d5 exd6 e5');
  assert.strictEqual(
    line('1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Nbd7 5. cxd5 exd5 6. Nxd5 Nxd5 7. Bxd8 Bb4+ 8. Qd2'),
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2',
  );
  assert.strictEqual(line('1.f3 e5 2.g4 Dh4 matt'), 'f3 e5 g4 Qh4#'); // written like chess.js, with check and mate
  assert.strictEqual(line('e4 e5 Nf3 d6 Bb5 Nd7'), 'e4 e5 Nf3 d6 Bb5+ Nd7');
  assert.strictEqual(line('e4 e5 d4 Nf6 Nc3 Bb4 Nge2'), 'e4 e5 d4 Nf6 Nc3 Bb4 Ne2'); // the other knight is pinned: Nge2 says more than needed
  return `${same.length} spellings`;
});

/* ---------- What is wrong with a text ---------- */
const GAME =
  '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 13. Nf1 Bf8';
const WON = '[Event "x"]\n[Result "1-0"]\n\n';
const ODD = '[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n[SetUp "1"]';
const CHESS960 = '[FEN "nrkbqbrn/pppppppp/8/8/8/8/PPPPPPPP/NRKBQBRN w KQkq - 0 1"]\n[SetUp "1"]';

await test('a problem is explained in plain words, with everything before it on the board', () => {
  const cases = [
    // text, number of half-moves that are left, code, the text in question, message
    [
      `${GAME} 14. Nf9 g6 15. Ng3`,
      26,
      'illegal',
      'Nf9',
      'Move 14, Nf9, is not possible. The 13 moves before it are on the board.',
    ],
    [
      `${GAME} 14. Ng3 Nf9`,
      27,
      'illegal',
      'Nf9',
      'Move 14 for Black, Nf9, is not possible. The moves before it are on the board.',
    ],
    [
      'e4 e5 Ke3',
      2,
      'illegal',
      'Ke3',
      'Move 2, Ke3, is not possible. The move before it is on the board.',
    ],
    [
      '1. e4 e5 2. Nxf3',
      2,
      'illegal',
      'Nxf3',
      'Move 2, Nxf3, is not possible. The move before it is on the board.',
    ],
    [
      '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Zz9 d6',
      6,
      'illegal',
      'Zz9',
      'Move 4, Zz9, is not possible. The 3 moves before it are on the board.',
    ],
    ['1. Ke2 e5', 0, 'illegal', 'Ke2', 'Move 1, Ke2, is not possible from the starting position.'],
    ['1. e5', 0, 'illegal', 'e5', 'Move 1, e5, is not possible from the starting position.'],
    [
      'd4 d5 Nf3 Nf6 Nd2',
      4,
      'illegal',
      'Nd2',
      'Move 3, Nd2, fits more than one piece. The 2 moves before it are on the board.',
    ],
    [
      '1. e4 e5 2. Nf3 -- 3. Bc4',
      3,
      'illegal',
      '--',
      'Move 2 for Black is missing, a turn cannot be skipped. The moves before it are on the board.',
    ],
    [
      `[Event "x"]\n${ODD}\n\n1. e4 Kd7 *`,
      0,
      'position',
      '',
      'This game starts from a position of its own. Arcline only shows games from the usual starting position.',
    ],
    [
      `[Event "x"]\n[Variant "Chess960"]\n${CHESS960}\n\n1. e4 e5 *`,
      0,
      'variant',
      '',
      'This is a game of Chess960, and Arcline only knows standard chess.',
    ],
    [
      '[Event "x"]\n[Variant "Crazyhouse"]\n\n1. e4 e5 2. N@f3 *',
      0,
      'variant',
      '',
      'This is a game of Crazyhouse, and Arcline only knows standard chess.',
    ],
    [
      `${GAME} 14. Ng3 g6 15. b`,
      28,
      'cut',
      'b',
      'The text breaks off in the middle of move 15. Everything before it is on the board.',
    ],
    [
      `${GAME} 14. Ng3 {a comment without e`,
      27,
      'cut',
      '',
      'The text ends in the middle of a comment after move 14. The moves up to there are on the board.',
    ],
    [
      `${WON}${GAME}`,
      26,
      'cut',
      '',
      'The text ends after move 13 without a result, so the end of the game may be missing.',
    ],
    [
      '12. Nf3 Nc6 13. Bb5 a6',
      0,
      'cut',
      '',
      'This text starts at move 12, the moves before it are missing.',
    ],
    [
      '1. e4 c5 2. Nf3 d6 good move 3. d4 cxd4',
      4,
      'unreadable',
      'good',
      'Move 3, “good”, cannot be read. The 2 moves before it are on the board.',
    ],
    ['[Event "x"]\n\n*', 0, 'unreadable', '', 'This game has no moves that can be read.'],
    [
      'lorem ipsum dolor '.repeat(20),
      0,
      'unreadable',
      '',
      'There are no chess moves in this text.',
    ],
    [
      'https://lichess.org/abcd1234',
      0,
      'unreadable',
      '',
      'This is a link to another page. Paste the moves of the game or its PGN instead.',
    ],
  ];
  for (const [text, left, code, move, message] of cases) {
    const result = parse(text);
    assert(result, text);
    assert.deepStrictEqual(result.problem, { code, ply: left, move, message }, text);
    assert.strictEqual(result.line.length, left, text);
    play(result.line);
  }
  return `${cases.length} cases`;
});

await test('no false alarm', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  for (const text of [
    `${WON}${GAME} 1-0`,
    '[Event "x"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4#', // mate needs no result
    '[Event "x"]\n[Result "*"]\n\n1. e4 e5',
    '1. e4 c5 2. Nf3 d6 and then I do not remember', // words behind the game
    'e4 e5 Nf3 Nc6 Bb5 a6 etc',
    '1. e4 c5 2.',
    `[SetUp "1"]\n[FEN "${start}"]\n\n1. e4 *`,
    '[SetUp "0"]\n\n1. e4 *',
    '[Variant "Standard"]\n\n1. e4 *',
    `[Variant "From Position"]\n[FEN "${start}"]\n\n1. e4 *`,
    `[Variant "Chess960"]\n[FEN "${start}"]\n\n1. e4 *`,
    '[Variant "Three-check"]\n\n1. e4 *', // the same rules for the moves
    `1. d4 d5 *\n\n[Event "x"]\n${ODD}\n\n1. e4 *`, // belongs to the second game
  ]) {
    const result = parse(text);
    assert(result && result.line.length, text);
    assert.strictEqual(result.problem, null, `${text}: ${JSON.stringify(result.problem)}`);
  }
});

await test('other rules or another position, wherever the game stands in the text', () => {
  const codeOf = (text) => parse(text).problem.code;
  for (const variant of ['Atomic', 'Antichess', 'Horde', 'Racing Kings', 'Bughouse', 'Chess960']) {
    assert.strictEqual(codeOf(`[Event "x"]\n[Variant "${variant}"]\n\n1. e4 *`), 'variant');
  }
  assert.strictEqual(codeOf('[Event "x"]\n[SetUp "1"]\n\n1. e4 *'), 'position');
  assert.strictEqual(codeOf(`Look:\n[Event "x"]\n${ODD}\n\n1. e4 Kd7 2. e5 *`), 'position');
  assert.strictEqual(codeOf(`[Event "x"]\n${ODD}\n\n1. Kf2 Kd7 *`), 'position');
});

await test('a search word is never a game', () => {
  for (const [text, moveText] of [
    ['e4', 'e4'],
    ['Sf3', 'Nf3'],
    ['1.d4', 'd4'],
    ['e4 c5', 'e4 c5'],
  ]) {
    assert.strictEqual(line(text), moveText);
  }
  const words = new Set(
    allNames
      .join(' ')
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .filter((word) => word && !/^[kqrbn]?[a-h]?x?[a-h][1-8]$/.test(word)),
  );
  for (const word of words) {
    assert.strictEqual(parse(word), null, word);
    assert.strictEqual(parse(word[0].toUpperCase() + word.slice(1)), null, word);
  }
  for (const name of allNames) assert.strictEqual(parse(name), null, name);
  for (const [query] of FIRST) {
    if (/[a-z]{5}|^[a-e]\d+$/i.test(query) && !/^(b4|e4)$/.test(query)) {
      assert.strictEqual(parse(query), null, query);
    }
  }
  const codes = new Set(atlas.names.map((name) => name.slice(0, 3)));
  for (const code of codes) {
    assert.strictEqual(parse(code), null, code);
    assert.strictEqual(parse(code.toLowerCase()), null, code);
  }
  const others =
    'e4 dragon|e4 c5 dragon|c4 slav|e4 b90|1.e4 najdorf|E4|B4|caro can|150 attack|4. knights|2. Nf3||.|?|1|1.|42|1-0|*|0-0|hello world|a|<b>e4</b>';
  for (const text of [...others.split('|'), null, undefined, 7, {}, [], ['e4']]) {
    assert.strictEqual(parse(text), null, String(text));
  }
  return `${words.size} words, ${allNames.length} names, ${codes.size} codes`;
});

await test('at most 600 half-moves', () => {
  const long = [];
  for (let i = 0; long.length < 700; i++) {
    long.push(...moves(i % 2 ? 'Nc3 Nc6 Nb1 Nb8' : 'Nf3 Nf6 Ng1 Ng8'));
  }
  const { line: read, problem } = parse(numbered(long));
  assert.deepStrictEqual(read, long.slice(0, 600));
  assert.strictEqual(problem.code, 'cut');
  assert.strictEqual(
    problem.message,
    'This game is very long. Its first 300 moves are on the board.',
  );
  assert.strictEqual(parse(numbered(long.slice(0, 600))).problem, null);
});

finish();
