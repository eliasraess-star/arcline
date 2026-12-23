/** Finding openings by name, ECO code or moves: src/chess/search*.js */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { Library } from '../src/chess/library.js';
import { distance, FORGIVING, NO_MATCH, SLIP, STRICT } from '../src/chess/search-words.js';
import {
  allNames,
  atlas,
  createMap,
  dice,
  edges,
  finish,
  median,
  milliseconds,
  moves,
  percentile95,
  play,
  rows,
  SLOW,
  test,
} from './chess-helpers.js';
import { CK, FIRST, IT, KID, QGA, QGD, S } from './search-cases.js';

const { names, P } = atlas;
const map = createMap({});
const createLibrary = () => Library.create({ json: atlas, data: map, Chess });
const { search } = createLibrary();
const simple = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f']/g, '');

// Every hit keeps what it promises: its name and ECO code on the board, its own position, its id
const nextBy = edges.map((list) => new Map(list.map(({ san, to }) => [san, to])));
const idAfter = (line) => {
  const id = line.reduce((from, san) => (from === undefined ? from : nextBy[from].get(san)), 0);
  return id === undefined ? map.find(play(line)) : id;
};
const checked = new Set();
function hits(query) {
  const list = search(query);
  assert(Array.isArray(list) && list.length <= 40, query);
  assert.strictEqual(new Set(list.map((hit) => hit.name)).size, list.length, query);
  list.forEach((hit, i) => {
    assert.deepStrictEqual(Object.keys(hit), ['id', 'eco', 'name', 'moves']);
    const key = `${hit.id} ${hit.moves.join(' ')}`;
    if ((i > 9 && i % 4) || checked.has(key)) return;
    checked.add(key);
    assert.strictEqual(names[P[hit.id][1]], `${hit.eco}|${hit.name}`, query);
    assert.strictEqual(idAfter(hit.moves), hit.id, query);
    const view = map.describe(hit.moves);
    assert.deepStrictEqual([view.name, view.eco, view.soft], [hit.name, hit.eco, false], key);
    assert.strictEqual(view.stops[view.stops.length - 1].ply, hit.moves.length);
  });
  return list;
}
const namesFor = (query) => hits(query).map((hit) => hit.name);

await test(`the first hit for ${FIRST.length} searches`, () => {
  const wrong = [];
  for (const [query, name, line] of FIRST) {
    const [hit] = hits(query);
    if (!hit || hit.name !== name || (line && hit.moves.join(' ') !== line)) {
      wrong.push(`${query} → ${hit ? `${hit.name} (${hit.moves.join(' ')})` : 'nothing'}`);
    }
  }
  assert.deepStrictEqual(wrong, []);
});

await test('what somebody expects is near the top', () => {
  for (const [query, top, ...wanted] of [
    [
      'kostic',
      2,
      'Ruy Lopez: Schliemann Defense, Kostić Defense',
      `${IT}: Blackburne-Kostić Gambit`,
    ],
    ['sicilian', 8, `${S}: Najdorf Variation`, `${S}: Dragon Variation`],
    ['queens gambit', 3, QGD, QGA],
    ['dragon', 3, `${S}: Accelerated Dragon`, `${S}: Hyperaccelerated Dragon`],
    [
      'exchange variation',
      6,
      'French Defense: Exchange Variation',
      `${CK}: Exchange Variation`,
      'Ruy Lopez: Exchange Variation',
    ],
    ['gambit', 6, "Queen's Gambit", "King's Gambit", `${IT}: Evans Gambit`],
    [
      'london',
      3,
      "Queen's Pawn Game: London System",
      "Queen's Pawn Game: Accelerated London System",
    ],
    [
      'poisoned pawn',
      2,
      `${S}: Najdorf Variation, Poisoned Pawn Variation`,
      'French Defense: Winawer Variation, Poisoned Pawn Variation',
    ],
    ['e4', 8, S, 'Ruy Lopez', 'French Defense', IT],
    ['d4', 10, "Queen's Gambit", KID, 'Nimzo-Indian Defense'],
    ['nf3', 3, 'Réti Opening', "King's Indian Attack"],
    [
      'caro kann',
      6,
      `${CK}: Advance Variation`,
      `${CK}: Panov Attack`,
      `${CK}: Exchange Variation`,
    ],
    ['E4', 3, 'Nimzo-Indian Defense: Rubinstein System'],
    ['e4 c', 12, S, CK],
    ['indian', 8, 'Indian Defense', KID, 'Nimzo-Indian Defense'],
  ]) {
    const found = namesFor(query).slice(0, top);
    for (const name of wanted) assert(found.includes(name), `${query}: ${found.join(' | ')}`);
  }
});

await test('exact words before beginnings, main variations before their branches', () => {
  for (const word of ['kan', 'dragon', 'slav', 'benoni', 'english', 'king', 'open']) {
    const exact = new RegExp(`(^|[^a-z])${word}s?($|[^a-z])`);
    const list = hits(word).map((hit) => ({
      weight: P[hit.id][3],
      isExact: exact.test(simple(hit.name)),
    }));
    assert(list[0].isExact, word);
    list.forEach((hit, i) => {
      const isPassed = list
        .slice(i + 1)
        .some((other) => other.isExact && other.weight > hit.weight);
      assert(hit.isExact || !isPassed, word);
    });
  }
  for (const family of [
    S,
    CK,
    KID,
    IT,
    'Ruy Lopez',
    'French Defense',
    'English Opening',
    "King's Gambit",
    'Dutch Defense',
    'Slav Defense',
  ]) {
    const word = family.split(/ (?:Defense|Opening)/)[0].toLowerCase();
    assert.strictEqual(namesFor(word)[0].split(':')[0], family, word);
  }
  // a name comes before those that only add something to it
  for (const word of [
    'winawer',
    'najdorf',
    'evans',
    'berlin',
    'marshall',
    'meran',
    'stafford',
    'traxler',
    'budapest',
    'fried liver',
  ]) {
    const list = namesFor(word);
    assert(!list.some((name) => list[0].startsWith(`${name},`)), word);
    list.forEach((name, i) => {
      assert(!list.some((other, k) => name.startsWith(`${other}, `) && k > i && k > 4), word);
    });
  }
});

await test(`each of the ${allNames.length} names finds itself first`, () => {
  const linesOf = new Map();
  for (const { eco, name, line } of rows) {
    const key = `${eco}|${name}`;
    linesOf.set(key, [...(linesOf.get(key) || []), line.join(' ')]);
  }
  let asInSource = 0;
  for (const name of allNames) {
    const [hit] = search(name);
    assert(hit && hit.name === name, name);
    if (linesOf.get(`${hit.eco}|${hit.name}`).includes(hit.moves.join(' '))) asInSource++;
  }
  assert(asInSource / allNames.length > 0.85, String(asInSource)); // else through better known positions
  for (const [query, line] of [
    ['semi slav', 'd4 d5 c4 e6 Nc3 c6 Nf3 Nf6'],
    ['qgd exchange variation', 'd4 d5 c4 e6 Nc3 Nf6 cxd5'],
    ['closed ruy lopez', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'],
    ['benko gambit', 'd4 Nf6 c4 c5 d5 b5'],
  ]) {
    assert.strictEqual(hits(query)[0].moves.join(' '), line);
  }
  return `${asInSource} with the moves of the source`;
});

await test('the order of the words does not matter much', () => {
  const random = dice(3);
  const sample = allNames.filter((_, i) => i % 16 === 0);
  let first = 0;
  for (const name of sample) {
    const words = simple(name)
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    for (let i = words.length - 1; i > 0; i--) {
      const k = Math.floor(random() * (i + 1));
      [words[i], words[k]] = [words[k], words[i]];
    }
    const place = namesFor(words.join(' ')).indexOf(name);
    assert(place >= 0 || words.length > 16, name);
    if (!place) first++;
  }
  assert(first / sample.length > 0.75);
  return `${first} of ${sample.length} still first`;
});

await test('one slip anywhere in a word is forgiven, nonsense stays empty', () => {
  let count = 0;
  for (const [word, name] of [
    ['najdorf', `${S}: Najdorf Variation`],
    ['sicilian', S],
    ['scandinavian', 'Scandinavian Defense'],
    ['winawer', 'French Defense: Winawer Variation'],
    ['benoni', 'Benoni Defense'],
    ['scheveningen', `${S}: Scheveningen Variation`],
    ['trompowsky', 'Trompowsky Attack'],
    ['philidor', 'Philidor Defense'],
  ]) {
    const slips = new Set();
    for (let i = 0; i < word.length; i++) {
      const [before, after] = [word.slice(0, i), word.slice(i + 1)];
      slips.add(before + after);
      slips.add(`${before}x${after}`);
      slips.add(`${before}x${word.slice(i)}`);
      if (i) slips.add(word.slice(0, i - 1) + word[i] + word[i - 1] + after);
    }
    for (const slip of slips) {
      count++;
      const [hit] = search(slip);
      assert.strictEqual(hit && hit.name, name, slip);
    }
  }
  for (const query of ['asdfgh', 'xqzw', 'najdorf xqzwv', 'qqq', 'zzzz zzzz', 'xyz', 'jjj kkk']) {
    assert.deepStrictEqual(search(query), [], query);
  }
  return `${count} spellings`;
});

await test('short words: a slip only counts when nothing else is found', () => {
  assert.strictEqual(distance('can', 'kan', STRICT), NO_MATCH);
  assert.strictEqual(distance('can', 'kan', FORGIVING), NO_MATCH);
  assert.strictEqual(distance('can', 'kan', 3), SLIP);
  assert.strictEqual(distance('can', 'kann', 3), SLIP + 3);
  assert.strictEqual(distance('ca', 'ka', 3), NO_MATCH);
  assert(hits('caro can').every((hit) => hit.name.includes('Caro')));
  // 'kan' and 'pin' are really on the map, so nothing similar is mixed in
  for (const query of ['kan', 'pin']) {
    assert(
      namesFor(query).every((name) => simple(name).includes(query)),
      query,
    );
  }
});

await test('all ECO codes', () => {
  const namesOf = new Map();
  for (const full of names) {
    const code = full.slice(0, 3);
    namesOf.set(code, new Set([...(namesOf.get(code) || []), full.slice(4)]));
  }
  for (const [code, set] of namesOf) {
    const list = (code[2] % 5 ? search : hits)(code);
    assert.strictEqual(list.length, Math.min(40, set.size), code);
    assert(
      list.every((hit) => hit.eco === code),
      code,
    );
  }
  for (const half of ['a0', 'B9', 'e9', 'D0', 'c5', 'e5']) {
    assert(
      hits(half).every((hit) => hit.eco.startsWith(half.toUpperCase())),
      half,
    );
  }
  return `${namesOf.size} codes`;
});

await test('moves: as in the source, numbered, in German, in small letters', () => {
  const numbered = (line) => line.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ');
  const german = { N: 'S', B: 'L', R: 'T', Q: 'D' };
  const spellings = [
    (line) => line.join(' '),
    numbered,
    (line) =>
      numbered(line)
        .replace(/[NBRQ]/g, (piece) => german[piece])
        .replace(/\. /g, '.'),
    (line) => line.join(' ').toLowerCase(),
  ];
  const sample = rows.filter((_, i) => i % 7 === 0);
  sample.forEach(({ eco, name, line }, i) => {
    const query = spellings[i % 4](line);
    const [hit] = search(query);
    assert.deepStrictEqual(hit && [hit.eco, hit.name, hit.moves], [eco, name, line], query);
  });
  return `${sample.length} rows`;
});

await test('moves: what follows on them, another order, beside the map, a PGN, a link', () => {
  const deeper = hits('d4 d5 c4');
  assert.strictEqual(deeper.length, 40);
  assert(deeper.every((hit) => hit.moves.slice(0, 3).join(' ') === 'd4 d5 c4'));
  const [transposed] = hits('Nf3 c5 e4');
  assert.deepStrictEqual([transposed.name, transposed.moves], [S, moves('Nf3 c5 e4')]);
  assert.deepStrictEqual(namesFor('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 a3 h5'), [
    `${S}: Najdorf Variation`,
  ]);
  const pgn = '[Event "x"]\n[White "y"]\n\n1. e4 {good} e5 2. Nf3 Nc6 3. Bb5 *';
  assert.strictEqual(namesFor(pgn)[0], 'Ruy Lopez');
  assert.strictEqual(namesFor('https://example.org/#e4.c6~1')[0], CK);
});

await test('nothing and nonsense', () => {
  const empty = ['', '   ', '\n', '...', '!?', '-', '(', '\u200b', '0-0', '\ud83d'];
  for (const query of [...empty, null, undefined, 42, {}, []]) {
    assert.deepStrictEqual(search(query), [], String(query));
  }
  for (const query of [
    '[',
    '\\',
    '.*',
    '(a+)+$',
    '__proto__',
    'constructor',
    'toString',
    '<b>',
    '%',
    'e',
    '1',
    'a b c d e f g h i j k l m n o p q r s t',
    'x'.repeat(5000),
    'e4 '.repeat(5000),
  ]) {
    hits(query);
  }
});

await test('the hits belong to the caller', () => {
  const list = search('dragon');
  list[0].moves.push('x');
  list.length = 0;
  assert.strictEqual(search('dragon')[0].moves.length, 10);
  assert.deepStrictEqual(createLibrary().search('najdorf'), search('najdorf'));
});

await test('speed', () => {
  const cold = Array.from({ length: 5 }, () => {
    const library = createLibrary();
    return milliseconds(() => library.search('n'));
  });
  const keys = [];
  for (const query of [
    'sicilian najdorf english attack',
    'queens gambit declined exchange',
    'e4 c5 nf3 d6 d4 cxd4 nxd4 nf6 nc3 a6 be3 e5',
    'carro kan advance',
    'caro can',
    'nimzovich larsen atack',
    'B90',
    'sicilian asdfgh',
    '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O',
  ]) {
    for (let i = 1; i <= query.length; i++) {
      // the best of three, so that other work on this computer does not count
      const times = [1, 2, 3].map(() => milliseconds(() => search(query.slice(0, i))));
      keys.push(Math.min(...times));
    }
  }
  const [middle, slow] = [median(keys), percentile95(keys)];
  assert(middle < 5 * SLOW && slow < 15 * SLOW && Math.min(...cold) < 200 * SLOW);
  return `per key ${middle.toFixed(1)} ms, 95 % below ${slow.toFixed(1)} ms, the first time ${median(cold).toFixed(0)} ms`;
});

finish();
