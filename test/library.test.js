// Prüft src/library.js: Suche, Partien lesen, Links, PGN.   node test/library.test.js
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { Data } from '../src/chess/openings.js';
import { Library } from '../src/chess/library.js';
const ROOT = path.resolve(import.meta.dirname, '..');
const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/atlas.json'), 'utf8'));
const { names, P } = json;
const D = Data.create(json, Chess);
const make = () => Library.create({ json, data: D, Chess });
const L = make();

let failed = 0;
const now = () => Number(process.hrtime.bigint()) / 1e6;
const test = (title, fn) => {
  const t = now();
  let note = '';
  try {
    note = fn() || '';
  } catch (e) {
    failed++;
    process.exitCode = 1;
    console.log(`FEHLER  ${title}\n${e.stack || e}`);
    return;
  }
  console.log(`ok  ${title}${note ? `  [${note}]` : ''}  ${(now() - t).toFixed(0)} ms`);
};
const M = (s) => (s ? s.split(' ') : []);
const play = (line) => {
  const g = new Chess();
  for (const m of line) assert(g.move(m), `illegal: ${m} in ${line.join(' ')}`);
  return g;
};
const line = (t) => {
  const r = L.parse(t);
  if (r) assert.deepStrictEqual(Object.keys(r), ['line']);
  return r && r.line.join(' ');
};
const numbered = (l) => l.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)).join(' ');
const german = (s) => s.replace(/[NBRQ]/g, (c) => ({ N: 'S', B: 'L', R: 'T', Q: 'D' })[c]);
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const p95 = (a) => a.sort((x, y) => x - y)[Math.floor(a.length * 0.95)];
const random = (seed) => () =>
  (seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 2 ** 32;

const rows = [];
for (const f of 'abcde') {
  for (const r of fs
    .readFileSync(path.join(ROOT, 'data/openings', `${f}.tsv`), 'utf8')
    .trim()
    .split('\n')
    .slice(1)) {
    const [eco, name, pgn] = r.split('\t');
    rows.push({
      eco,
      name,
      line: pgn
        .replace(/\d+\.+\s*/g, '')
        .trim()
        .split(/\s+/),
    });
  }
}
const all = [...new Set(names.map((n) => n.slice(4)))];

// Zufallspartien, gern mit Umwandlungen: Bauern ziehen öfter
const games = [];
{
  const rnd = random(11);
  for (let k = 0; k < 26; k++) {
    const g = new Chess();
    const l = [];
    for (let n = k < 24 ? 20 + Math.floor(rnd() * 110) : 400; l.length < n;) {
      const all = g.moves();
      const pawns = all.filter((s) => /^[a-h]/.test(s));
      const pool = pawns.length && rnd() < 0.45 ? pawns : all;
      if (!all.length) break;
      const s = pool[Math.floor(rnd() * pool.length)];
      g.move(s);
      l.push(s);
    }
    games.push(l);
  }
}
for (const s of [
  'f3 e5 g4 Qh4#',
  'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
  'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6',
  'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8',
  'a4 b5 axb5 a6 bxa6 c5 a7 d6 axb8=N',
  'e4 Nf6 e5 d5 exd6',
]) {
  games.push(M(s));
}

/* ---------- Suche ---------- */
// Jeder Treffer hält, was er verspricht: gleicher Name und ECO-Code auf dem Brett, eigene Stellung, richtige id
const edges = P.map(
  (p) =>
    new Map(
      p[4]
        ? p[4].split(' ').map((e) => {
            const [san, to] = e.split(':');
            return [san, +to];
          })
        : [],
    ),
);
const walk = (l) => l.reduce((id, s) => (id === undefined ? id : edges[id].get(s)), 0);
const checked = new Set();
function hits(q) {
  const list = L.search(q);
  assert(Array.isArray(list) && list.length <= 40, q);
  assert.strictEqual(new Set(list.map((h) => h.name)).size, list.length, `Name doppelt: ${q}`);
  for (const [i, h] of list.entries()) {
    assert.deepStrictEqual(Object.keys(h), ['id', 'eco', 'name', 'moves']);
    if (i > 9 && i % 4) continue;
    const k = `${h.id} ${h.moves.join(' ')}`;
    if (checked.has(k)) continue;
    checked.add(k);
    assert.strictEqual(names[P[h.id][1]], `${h.eco}|${h.name}`, q);
    const v = D.describe(h.moves); // wirft bei einem verbotenen Zug
    assert.deepStrictEqual(
      [v.name, v.eco, v.soft],
      [h.name, h.eco, false],
      `${q} → ${h.moves.join(' ')}`,
    );
    const id = walk(h.moves);
    assert.strictEqual(id === undefined ? D.find(play(h.moves)) : id, h.id, q);
    assert(v.stops.length && v.stops[v.stops.length - 1].ply === h.moves.length);
  }
  return list;
}

const S = 'Sicilian Defense';
const QGD = "Queen's Gambit Declined";
const QGA = "Queen's Gambit Accepted";
const KID = "King's Indian Defense";
const IT = 'Italian Game';
const CK = 'Caro-Kann Defense';
const FIRST = [
  // Namen
  ['najdorf', `${S}: Najdorf Variation`, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['sicilian', S, 'e4 c5'],
  ['queens gambit', "Queen's Gambit", 'd4 d5 c4'],
  ["Queen's Gambit", "Queen's Gambit"],
  ['queen’s gambit declined', QGD, 'd4 d5 c4 e6'],
  ['queens gambit accepted', QGA, 'd4 d5 c4 dxc4'],
  ['QUEENS GAMBIT', "Queen's Gambit"],
  ['king gambit', "King's Gambit", 'e4 e5 f4'],
  ['caro kann', CK, 'e4 c6'],
  ['caro-kann', CK],
  ['carokann', CK],
  ['carro kan', CK],
  ['karo kann', CK],
  ['dragon', `${S}: Dragon Variation`, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'],
  ['sicilian dragon yugoslav', `${S}: Dragon Variation, Yugoslav Attack`],
  ['yugoslav dragon', `${S}: Dragon Variation, Yugoslav Attack`],
  ['accelerated dragon', `${S}: Accelerated Dragon`, 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6'],
  ['french', 'French Defense', 'e4 e6'],
  ['winawer', 'French Defense: Winawer Variation'],
  ['slav', 'Slav Defense', 'd4 d5 c4 c6'],
  ['semi slav', 'Semi-Slav Defense'],
  ['meran', 'Semi-Slav Defense: Meran Variation'],
  ['ruy lopez', 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ['ruy lopez berlin', 'Ruy Lopez: Berlin Defense'],
  ['berlin', 'Ruy Lopez: Berlin Defense'],
  ['marshall', 'Ruy Lopez: Marshall Attack'],
  ['evans', `${IT}: Evans Gambit`, 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4'],
  ['fried liver', `${IT}: Two Knights Defense, Fried Liver Attack`],
  ['giuoco piano', `${IT}: Giuoco Piano`],
  ['traxler', `${IT}: Two Knights Defense, Traxler Counterattack`],
  ['kings indian', KID],
  ['nimzo', 'Nimzo-Indian Defense', 'd4 Nf6 c4 e6 Nc3 Bb4'],
  ['nimzoindian', 'Nimzo-Indian Defense'],
  ['grunfeld', 'Grünfeld Defense'],
  ['Grünfeld', 'Grünfeld Defense'],
  ['gruenfeld', 'Grünfeld Defense'],
  ['reti', 'Réti Opening', 'Nf3 d5 c4'],
  ['london', 'London System'],
  ['stafford', "Petrov's Defense: Stafford Gambit"],
  ['bongcloud', 'Bongcloud Attack', 'e4 e5 Ke2'],
  ['fools mate', "Barnes Opening: Fool's Mate"],
  ['kan', `${S}: Kan Variation`],
  ['english attack', `${S}: Najdorf Variation, English Attack`],
  ['open sicilian', `${S}: Open`],
  ['alapin', `${S}: Alapin Variation`],
  ['smith morra', `${S}: Smith-Morra Gambit`, 'e4 c5 d4'],
  ['benko', 'Benko Gambit'],
  ['tromp', 'Trompowsky Attack'],
  ['modern', 'Modern Defense'],
  ['tarrasch', 'Tarrasch Defense'],
  ['polish with d5', 'Polish Opening, with d5'],
  ['4 knights', 'Four Knights Game'],
  ['150 attack', 'Pirc Defense: 150 Attack'],
  ['counter gambit falkbeer', "King's Gambit Declined: Falkbeer Countergambit"],
  // Verwechselte Gattungswörter, halbe Wörter, Abkürzungen, andere Namen, Deutsch
  ['london opening', 'London System'],
  ['scotch opening', 'Scotch Game'],
  ['scotch op', 'Scotch Game'],
  ['italian opening', IT],
  ['french defence', 'French Defense'],
  ['the dragon', `${S}: Dragon Variation`],
  ['sic naj', `${S}: Najdorf Variation`],
  ['queens gam', "Queen's Gambit"],
  ['qgd', QGD],
  ['qga', QGA],
  ['kid', KID],
  ['spanish', 'Ruy Lopez'],
  ['petroff', "Petrov's Defense", 'e4 e5 Nf3 Nf6'],
  ['russian', "Petrov's Defense"],
  ['sizilianische verteidigung', S],
  ['damengambit', "Queen's Gambit"],
  ['drachen', `${S}: Dragon Variation`],
  ['spanische partie', 'Ruy Lopez'],
  ['läuferspiel', "Bishop's Opening"],
  ['volga gambit', 'Benko Gambit'],
  ['französisch', 'French Defense'],
  // Tippfehler
  ['najdrof', `${S}: Najdorf Variation`],
  ['sicillian najdorf', `${S}: Najdorf Variation`],
  ['sicilain najdrof', `${S}: Najdorf Variation`],
  ['kings indain', KID],
  ['queens gambot', "Queen's Gambit"],
  ['scandanavian', 'Scandinavian Defense', 'e4 d5'],
  ['trompovsky', 'Trompowsky Attack'],
  // ECO
  ['B90', `${S}: Najdorf Variation`],
  ['b90', `${S}: Najdorf Variation`],
  ['b9', `${S}: Najdorf Variation`],
  ['C50', IT],
  ['e61', KID],
  ['B96', `${S}: Najdorf Variation`, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4'],
  ['b90 english', `${S}: Najdorf Variation, English Attack`],
  // Zugfolgen
  ['e4 c5', S, 'e4 c5'],
  ['1.e4 c5 2.Nf3', S, 'e4 c5 Nf3'],
  ['1. e4 c5 2. Nf3 d6', `${S}: Modern Variations`, 'e4 c5 Nf3 d6'],
  ['Sf3', 'Zukertort Opening', 'Nf3'],
  ['nf3', 'Zukertort Opening', 'Nf3'],
  ['e4 e5 sf3 sc6 lb5', 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ['e4', "King's Pawn Game", 'e4'],
  ['E4', "King's Pawn Game", 'e4'],
  ['b4', 'Polish Opening', 'b4'],
  ['e2e4 e7e6', 'French Defense', 'e4 e6'],
  ['1.d4 Nf6 2.c4 e6 3.Nc3 Bb4', 'Nimzo-Indian Defense'],
  ['bb5', 'Ruy Lopez'],
  ['e4 c5 n', S, 'e4 c5 Nf3'],
  ['1.e4 c5 2.', S, 'e4 c5'],
  ['1.', "King's Pawn Game", 'e4'],
  ['1.d', "Queen's Pawn Game", 'd4'],
  // Zugfolge und Wörter
  ['e4 c5 najdorf', `${S}: Najdorf Variation`],
  ['1.e4 e5 evans', `${IT}: Evans Gambit`],
  ['najdorf be3', `${S}: Najdorf Variation, English Attack`],
];
test(`Suche: ${FIRST.length} Eingaben, der erste Treffer`, () => {
  const wrong = [];
  for (const [q, name, moves] of FIRST) {
    const h = hits(q)[0];
    if (!h || h.name !== name || (moves && h.moves.join(' ') !== moves)) {
      wrong.push(`${q} → ${h ? `${h.name} (${h.moves.join(' ')})` : 'nichts'}`);
    }
  }
  assert.deepStrictEqual(wrong, []);
});

test('Suche: das Erwartete steht weit oben', () => {
  for (const [q, top, ...want] of [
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
    const got = hits(q)
      .slice(0, top)
      .map((h) => h.name);
    for (const w of want) assert(got.includes(w), `${q}: ${w} fehlt in ${got.join(' | ')}`);
  }
});

test('Suche: genaue Treffer vor ungefähren, Hauptvarianten vor Nebenästen, kurze Namen vor langen', () => {
  const plain = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f']/g, '');
  for (const q of ['kan', 'dragon', 'slav', 'benoni', 'english', 'king', 'open']) {
    // gleiches Gewicht oder mehr: genau vor angefangen
    const l = hits(q).map((h) => ({
      w: P[h.id][3],
      exact: new RegExp(`(^|[^a-z])${q}s?($|[^a-z])`).test(plain(h.name)),
    }));
    assert(l[0].exact, q);
    l.forEach((h, i) => {
      if (!h.exact) assert(!l.slice(i + 1).some((x) => x.exact && x.w > h.w), q);
    });
  }
  for (const f of [
    S,
    'Ruy Lopez',
    'French Defense',
    CK,
    KID,
    IT,
    'English Opening',
    "King's Gambit",
    'Dutch Defense',
    'Slav Defense',
  ]) {
    assert.strictEqual(
      hits(f.split(/ (Def|Gam|Open)/)[0].toLowerCase())[0].name.split(':')[0],
      f === IT ? IT : f.startsWith("King's") ? hits(f.split(/ (Def|Gam|Open)/)[0])[0].name : f,
    );
  }
  // Unter Namen, die nur Anhängsel des ersten sind, kommt der kurze zuerst
  for (const q of [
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
    const l = hits(q).map((h) => h.name);
    for (const x of l) {
      assert(!l.some((y, i) => x.startsWith(`${y}, `) && i > l.indexOf(x) && i > 4), q);
    }
    assert(!l.some((x) => l[0].startsWith(`${x},`)), q);
  }
});

test(`Suche: jeder der ${all.length} Namen findet sich selbst zuerst`, () => {
  const by = new Map();
  for (const r of rows) {
    const k = `${r.eco}|${r.name}`;
    by.has(k) ? by.get(k).push(r.line.join(' ')) : by.set(k, [r.line.join(' ')]);
  }
  let same = 0;
  for (const n of all) {
    const h = L.search(n)[0] || {};
    assert.strictEqual(h.name, n);
    if (by.get(`${h.eco}|${h.name}`).includes(h.moves.join(' '))) same++;
  }
  assert(same / all.length > 0.85, `übliche Zugfolge nur ${same}`); // sonst eine Zugumstellung über bekanntere Stellungen
  for (const [q, m] of [
    ['semi slav', 'd4 d5 c4 e6 Nc3 c6 Nf3 Nf6'],
    ['qgd exchange variation', 'd4 d5 c4 e6 Nc3 Nf6 cxd5'],
    ['closed ruy lopez', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'],
    ['benko gambit', 'd4 Nf6 c4 c5 d5 b5'],
  ]) {
    assert.strictEqual(hits(q)[0].moves.join(' '), m);
  }
  const rnd = random(3);
  let exact = 0;
  let n = 0;
  for (const name of all.filter((_, i) => i % 16 === 0)) {
    // klein, ohne Akzente, Wörter durcheinander
    const w = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f']/g, '')
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    for (let i = w.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [w[i], w[j]] = [w[j], w[i]];
    }
    const at = hits(w.join(' ')).findIndex((h) => h.name === name);
    n++;
    assert(at >= 0 || w.length > 16, name);
    if (!at) exact++;
  }
  assert(exact / n > 0.75);
  return `${same} mit der Zugfolge der Quelle; Wörter durcheinander: ${exact} von ${n} zuerst`;
});

test('Suche: ein Tippfehler an jeder Stelle', () => {
  let n = 0;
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
    const forms = new Set();
    for (let i = 0; i < word.length; i++) {
      forms.add(word.slice(0, i) + word.slice(i + 1));
      forms.add(`${word.slice(0, i)}x${word.slice(i + 1)}`);
      forms.add(`${word.slice(0, i)}x${word.slice(i)}`);
      if (i) forms.add(word.slice(0, i - 1) + word[i] + word[i - 1] + word.slice(i + 1));
    }
    for (const f of forms) {
      n++;
      assert.strictEqual((L.search(f)[0] || {}).name, name, f);
    }
  }
  for (const q of ['asdfgh', 'xqzw', 'najdorf xqzwv', 'qqq', 'zzzz zzzz']) {
    assert.deepStrictEqual(L.search(q), [], q);
  } // Unsinn bleibt leer
  return `${n} Schreibweisen`;
});

test('Suche: alle ECO-Codes', () => {
  const by = {};
  for (const n of names) {
    const c = n.slice(0, 3);
    (by[c] = by[c] || new Set()).add(n.slice(4));
  }
  for (const [code, set] of Object.entries(by)) {
    const l = (+code[2] % 5 ? L.search : hits)(code);
    assert.strictEqual(l.length, Math.min(40, set.size), code);
    assert(
      l.every((h) => h.eco === code),
      code,
    );
  }
  for (const c of ['a0', 'B9', 'e9', 'D0', 'c5', 'e5']) {
    assert(
      hits(c).every((h) => h.eco.startsWith(c.toUpperCase())),
      c,
    );
  }
  assert.deepStrictEqual(
    L.search('b99')
      .map((h) => h.eco)
      .filter((e) => e !== 'B99'),
    [],
  );
  return `${Object.keys(by).length} Codes`;
});

test('Suche: Zugfolgen aus den Quelldateien, auch deutsch, klein und nummeriert', () => {
  let n = 0;
  rows.forEach((r, i) => {
    if (i % 7) return;
    n++;
    const forms = [
      r.line.join(' '),
      numbered(r.line),
      german(numbered(r.line)).replace(/\. /g, '.'),
      r.line.join(' ').toLowerCase(),
    ];
    const h = L.search(forms[(i / 7) % 4])[0];
    assert(h, forms[(i / 7) % 4]);
    assert.deepStrictEqual(
      [h.eco, h.name, h.moves.join(' ')],
      [r.eco, r.name, r.line.join(' ')],
      forms[(i / 7) % 4],
    );
  });
  const deep = hits('d4 d5 c4');
  assert(deep.every((h) => h.moves.slice(0, 3).join(' ') === 'd4 d5 c4') && deep.length === 40); // Fortsetzungen beginnen mit dem Getippten
  assert.strictEqual(hits('Nf3 c5 e4')[0].name, S);
  assert.strictEqual(hits('Nf3 c5 e4')[0].moves.join(' '), 'Nf3 c5 e4'); // Zugumstellung behält die eigene Folge
  const off = hits('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 a3 h5');
  assert.deepStrictEqual(
    off.map((h) => h.name),
    [`${S}: Najdorf Variation`],
  ); // neben der Karte: der letzte Name
  assert.strictEqual(
    hits('[Event "x"]\n[White "y"]\n\n1. e4 {gut} e5 2. Nf3 Nc6 3. Bb5 *')[0].name,
    'Ruy Lopez',
  );
  assert.strictEqual(hits('https://example.org/#e4.c6~1')[0].name, CK);
  return `${n} Zeilen`;
});

test('Suche: leer und Unfug', () => {
  for (const q of [
    '',
    '   ',
    '\n',
    '...',
    '!?',
    '-',
    '(',
    null,
    undefined,
    42,
    {},
    [],
    '\u200b',
    '0-0',
    '\ud83d',
  ]) {
    assert.deepStrictEqual(L.search(q), [], String(q));
  }
  for (const q of [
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
    hits(q);
  }
  const a = L.search('dragon');
  a[0].moves.push('x');
  a.length = 0;
  assert.strictEqual(L.search('dragon')[0].moves.length, 10); // Ergebnisse gehören dem Aufrufer
  const X = make();
  assert.deepStrictEqual(X.search('najdorf'), L.search('najdorf'));
});

test('Suche: Tempo', () => {
  const cold = Array.from({ length: 5 }, () => {
    const X = make();
    const t = now();
    X.search('n');
    return now() - t;
  });
  const t = [];
  for (const q of [
    'sicilian najdorf english attack',
    'queens gambit declined exchange',
    'e4 c5 nf3 d6 d4 cxd4 nxd4 nf6 nc3 a6 be3 e5',
    'carro kan advance',
    'nimzovich larsen atack',
    'B90',
    'sicilian asdfgh',
    '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O',
  ]) {
    for (let i = 1; i <= q.length; i++) {
      t.push(
        Math.min(
          ...[1, 2, 3].map(() => {
            const a = now();
            L.search(q.slice(0, i));
            return now() - a;
          }),
        ),
      );
    }
  } // der kleinste von drei Läufen, damit fremde Last nicht stört
  const m = med(t);
  const p = p95(t);
  assert(m < 5 && p < 10 && Math.min(...cold) < 200);
  return `pro Taste ${m.toFixed(1)} ms, 95 % unter ${p.toFixed(1)} ms, Index beim ersten Mal ${med(
    cold,
  ).toFixed(0)} ms`;
});

/* ---------- Partien lesen ---------- */
const LICHESS = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abcd1234"]
[Date "2024.01.05"]
[White "Eins"]
[Black "Zwei"]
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
const NAJ = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6';
const IG = 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6';

test('Partie: Exporte von lichess und chess.com, mehrere Partien', () => {
  assert.strictEqual(line(LICHESS), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(CHESSCOM), 'f3 e5 g4 Qh4#');
  assert.strictEqual(line(LICHESS + CHESSCOM), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(CHESSCOM + LICHESS), 'f3 e5 g4 Qh4#');
  assert.strictEqual(line(LICHESS.replace(/\n/g, '\r')), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(LICHESS.replace(/\n/g, ' ')), `${IG} d3 O-O c3 d6`); // Zeilenumbrüche verloren
  assert.strictEqual(line(LICHESS.replace(/\n/g, '')), `${IG} d3 O-O c3 d6`); // wie ein einzeiliges Feld sie schluckt
  assert.strictEqual(
    line(LICHESS.replace(/"/g, (_, i) => (i % 2 ? '“' : '”'))),
    `${IG} d3 O-O c3 d6`,
  ); // «kluge» Anführungszeichen
  assert.strictEqual(line(`\ufeff${LICHESS}`), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line(`Schau mal:\n\n${LICHESS}`), `${IG} d3 O-O c3 d6`);
  assert.strictEqual(line('1. e4 e5 2. Nf3 *\n\n1. d4 d5 *'), 'e4 e5 Nf3');
  assert.strictEqual(line('1. e4 e5 2. Nf3\n1. d4 d5'), 'e4 e5 Nf3');
  assert.strictEqual(line('[Event "a"]\n\n1. e4 e5\n\n[Event "b"]\n\n1. d4 *'), 'e4 e5');
  assert.strictEqual(line('[Event "leer"]\n\n*\n\n[Event "b"]\n\n1. d4 d5 *'), 'd4 d5');
});

test('Partie: Schreibweisen', () => {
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
    '1. e4 (1. d4 d5 (1... Nf6 {a ) b} 2. c4)) 1... e5 2. Nf3 {[%clk 0:01:02]} Nc6 ; Kommentar 3. d4\n3. Bc4 Bc5 4. O-O Nf6 5. d3',
    '1. e4 e5\n% versteckte Zeile 2. d4\n2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 1/2-1/2',
    '1.\u00a0e4 e5 2.\u00a0Nf3 Nc6 3.\u00a0Bc4 Bc5 4.\u00a0O-O Nf6 5.\u00a0d3',
    '1. e4 1... e5 2. Nf3 2... Nc6 3. Bc4 3... Bc5 4. O-O 4... Nf6 5. d3',
    '1… e4 e5 2… Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3',
    'Meine Partie: 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 1-0',
    '1 e4 0.3s e5 1.2s 2 Nf3 +0.25 Nc6 3 Bc4 Bc5 4 O-O Nf6 5 d3',
    'e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3',
    'https://eliasraess-star.github.io/arcline/#e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3',
    'Schau (file:///C:/x/index.html#e4.e5.Nf3.Nc6.Bc4.Bc5.O-O.Nf6.d3%7E4).',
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
    line('[Event "Schweiz"]\n\n1. e4 e5 2. Sf3 Sc6 3. Lb5 a6 4. Lxc6 dxc6 5. Sxe5 Dd4'),
    'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4',
  );
  assert.strictEqual(line('1. e4 Nf6 2. e5 d5 3. exd6 e.p. e5'), 'e4 Nf6 e5 d5 exd6 e5');
  assert.strictEqual(
    line('1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Nbd7 5. cxd5 exd5 6. Nxd5 Nxd5 7. Bxd8 Bb4+ 8. Qd2'),
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2',
  );
  assert.strictEqual(line('1.f3 e5 2.g4 Dh4 matt'), 'f3 e5 g4 Qh4#'); // SAN wie chess.js, mit Schach und Matt
  assert.strictEqual(line('e4 e5 Nf3 d6 Bb5 Nd7'), 'e4 e5 Nf3 d6 Bb5+ Nd7');
  assert.strictEqual(line('e4 e5 d4 Nf6 Nc3 Bb4 Nge2'), 'e4 e5 d4 Nf6 Nc3 Bb4 Ne2'); // gefesselter Springer: Nge2 ist überbestimmt
  assert.strictEqual(line('d4 d5 Nf3 Nf6 Nd2'), 'd4 d5 Nf3 Nf6'); // Nbd2 oder Nfd2? Mehrdeutig zählt nicht
  return `${same.length} Schreibweisen derselben Partie`;
});

test('Partie: Abbruch bei einem unlesbaren Zug', () => {
  for (const [t, want] of [
    ['1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Zz9 d6', 'e4 e5 Nf3 Nc6 Bb5 a6'],
    ['1. e4 e5 2. Ke4', 'e4 e5'],
    ['e4 e5 Ke3', 'e4 e5'],
    ['[Event "x"]\n\n1. e4 kaputt', 'e4'],
    ['1. e4 e5 2. Nf3 {offen', 'e4 e5 Nf3'],
    ['1. e4 e5 2. Nf3 (2. f4', 'e4 e5 Nf3'],
    ['1. e4 e5 2. Nf3 -- 3. Bc4', 'e4 e5 Nf3'],
    ['1. e4 c5 2. Nf3 d6 und dann weiss ich nicht mehr', 'e4 c5 Nf3 d6'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 usw', 'e4 e5 Nf3 Nc6 Bb5 a6'],
    ['1. e4 e5 2. Nxf3', 'e4 e5'],
  ]) {
    assert.strictEqual(line(t), want, t);
  }
  for (const t of [
    '1. Ke2 e5',
    '1. e5',
    '[Event "x"]\n\n1. kaputt',
    '12. Nf3 Nc6 13. Bb5 a6',
    '[Event "x"]\n\n*',
    '[Event "x"]',
  ]) {
    assert.strictEqual(L.parse(t), null, t);
  }
});

test('Partie: andere Ausgangsstellung oder andere Regeln', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const odd = 'rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  for (const h of [
    `[SetUp "1"]\n[FEN "${odd}"]`,
    `[FEN "${odd}"]`,
    '[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n[SetUp "1"]',
    '[SetUp "1"]',
    '[Variant "Atomic"]',
    '[Variant "Crazyhouse"]',
    '[Variant "Antichess"]',
  ]) {
    assert.strictEqual(L.parse(`[Event "x"]\n${h}\n\n1. e4 *`), null, h);
  }
  assert.strictEqual(L.parse(`Siehe:\n[Event "x"]\n[FEN "${odd}"]\n\n1. e4 Nc6 2. d4 *`), null);
  for (const h of [
    `[SetUp "1"]\n[FEN "${start}"]`,
    '[SetUp "0"]',
    '[Variant "Standard"]',
    `[Variant "From Position"]\n[FEN "${start}"]`,
  ]) {
    assert.strictEqual(line(`[Event "x"]\n${h}\n\n1. e4 *`), 'e4', h);
  }
  assert.strictEqual(line(`1. d4 d5 *\n\n[Event "x"]\n[FEN "${odd}"]\n\n1. e4 *`), 'd4 d5'); // die FEN gehört zur zweiten Partie
});

test('Partie: ein Suchwort ist nie eine Partie', () => {
  assert.strictEqual(line('e4'), 'e4');
  assert.strictEqual(line('Sf3'), 'Nf3');
  assert.strictEqual(line('1.d4'), 'd4');
  assert.strictEqual(line('e4 c5'), 'e4 c5');
  const words = new Set(
    all
      .join(' ')
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .filter((w) => !/^[kqrbn]?[a-h]?x?[a-h][1-8]$/.test(w)),
  );
  for (const w of words) {
    for (const t of [w, w[0] && w[0].toUpperCase() + w.slice(1)]) {
      assert.strictEqual(L.parse(t), null, t);
    }
  }
  for (const n of all) assert.strictEqual(L.parse(n), null, n);
  for (const [q] of FIRST) {
    if (/[a-z]{5}|^[a-e]\d+$/i.test(q) && !/^(b4|e4)$/.test(q)) {
      assert.strictEqual(L.parse(q), null, q);
    }
  }
  const codes = new Set(names.map((n) => n.slice(0, 3)));
  for (const c of codes) {
    assert.strictEqual(L.parse(c), null, c);
    assert.strictEqual(L.parse(c.toLowerCase()), null, c);
  }
  for (const t of [
    'e4 dragon',
    'e4 c5 dragon',
    'c4 slav',
    'e4 b90',
    '1.e4 najdorf',
    'E4',
    'B4',
    '',
    ' ',
    '.',
    '?',
    '1',
    '1.',
    '42',
    '1-0',
    '*',
    '0-0',
    'hallo welt',
    'https://lichess.org/abcd1234',
    'https://example.org/#top',
    'a',
    '<b>e4</b>',
    null,
    undefined,
    7,
    {},
    [],
    ['e4'],
  ]) {
    assert.strictEqual(L.parse(t), null, String(t));
  }
  return `${words.size} Wörter, ${all.length} Namen, ${codes.size} Codes`;
});

test('Partie: höchstens 600 Halbzüge', () => {
  const l = [];
  for (let i = 0; l.length < 700; i++) {
    l.push(...['Nf3 Nf6 Ng1 Ng8', 'Nc3 Nc6 Nb1 Nb8'][i % 2].split(' '));
  }
  assert.strictEqual(L.parse(l.join(' ')).line.length, 600);
  assert.deepStrictEqual(L.parse(numbered(l)).line, l.slice(0, 600));
  const d = L.decode(L.encode(l, 650));
  assert.deepStrictEqual([d.line.length, d.ply], [600, 600]);
});

test('Partie: bösartige und riesige Eingaben', () => {
  const N = 2e5;
  const rep = (s) => s.repeat(Math.ceil(N / s.length)).slice(0, N);
  const big = games.find((g) => g.length === 400) || games[0];
  const T = [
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
    big.join(' '),
    big.map((s) => `${s} {${'k '.repeat(150)}} (${'e4 (d4) '.repeat(20)})`).join(' '),
    '<img src=x onerror=alert(1)>',
    '"><script>1. e4 e5 2. Nf3</script>',
  ];
  let worst = 0;
  let slow = 0;
  for (const t of T) {
    let a = now();
    const r = L.parse(t);
    worst = Math.max(worst, now() - a);
    if (r) play(r.line); // was herauskommt, sind immer nur echte Züge
    a = now();
    for (const h of L.search(t)) assert(all.includes(h.name));
    slow = Math.max(slow, now() - a);
    L.decode(t);
  }
  assert.strictEqual(L.parse(`1. e4 ${'('.repeat(1e5)}${')'.repeat(1e5)} e5`).line.length, 2);
  assert.strictEqual(
    L.parse(big.map((s) => `${s} {${'k '.repeat(150)}}`).join(' ')).line.length,
    big.length,
  );
  assert(worst < 300, `parse ${worst}`);
  assert(slow < 300, `search ${slow}`);
  return `${T.length} Texte, parse höchstens ${worst.toFixed(
    0,
  )} ms, search höchstens ${slow.toFixed(0)} ms`;
});

/* ---------- Link ---------- */
test('Link: Form, Prozent-Kodierung, Satzzeichen, Unsinn', () => {
  assert.strictEqual(L.encode(M('e4 c5 Nf3'), 2), 'e4.c5.Nf3~2');
  assert.strictEqual(L.encode(M('e4 c5 Nf3'), 3), 'e4.c5.Nf3');
  assert.strictEqual(L.encode(M('f3 e5 g4 Qh4#'), 4), 'f3.e5.g4.Qh4');
  assert.strictEqual(L.encode([], 0), '');
  assert.strictEqual(L.encode(['e4'], 0), 'e4~0');
  assert.strictEqual(L.encode(['e4']), 'e4');
  const want = { line: M('e4 c5 Nf3'), ply: 2 };
  for (const h of [
    'e4.c5.Nf3~2',
    '#e4.c5.Nf3~2',
    '#e4.c5.Nf3%7E2',
    '#e4.c5.Nf3%7e2',
    '#e4.c5.Nf3%257E2',
    '%23e4.c5.Nf3%7E2',
    '#e4%2Ec5%2ENf3~2',
    ...['.', ',', ')', '!', '?', '»', '"', '>', ').', '*', ' ', '\n', '\u200b'].map(
      (x) => `#e4.c5.Nf3~2${x}`,
    ),
  ]) {
    assert.deepStrictEqual(L.decode(h), want, h);
  }
  assert.deepStrictEqual(L.decode('#f3.e5.g4.Qh4'), { line: M('f3 e5 g4 Qh4#'), ply: 4 });
  assert.deepStrictEqual(L.decode('#e4.c5.Nf3).'), { line: want.line, ply: 3 });
  assert.deepStrictEqual(L.decode('#e4~0'), { line: ['e4'], ply: 0 });
  for (const h of [
    '',
    ' ',
    '#',
    '##',
    '#~',
    '#~3',
    '#.',
    '#e5',
    '#dragon',
    '#e4.Ke7',
    '#e4..c5',
    '#e4.c5~3',
    '#e4.c5~x',
    '#e4.c5~-1',
    '#e4.c5~1~1',
    '#e4.c5~1.5',
    '#e4.c5~99999',
    '#%',
    '#%zz',
    '#%E0%A4%A',
    '#e4%ZZc5',
    '#e4 c5',
    '#e4.c5<b>',
    '#E4',
    '#nf3',
    '#__proto__',
    '#d4.d5.Nf3.Nf6.Nd2',
    null,
    undefined,
    5,
    {},
    [],
  ]) {
    assert.strictEqual(L.decode(h), null, String(h));
  }
});

test(`Rundreise: alle ${rows.length} benannten Stellungen, Link und PGN`, () => {
  // Zeilen, die in einer längeren stecken, reisen als deren Halbzug mit
  const long = new Set(rows.map((r) => r.line.join(' ')));
  for (const r of rows) {
    for (let k = 1; k < r.line.length; k++) long.delete(r.line.slice(0, k).join(' '));
  }
  const plies = new Map([...long].map((s) => [s, []]));
  const owner = new Map();
  for (const s of long) {
    const l = M(s);
    for (let k = 1; k <= l.length; k++) owner.set(l.slice(0, k).join(' '), s);
  }
  for (const r of rows) plies.get(owner.get(r.line.join(' '))).push(r.line.length);
  const leaf = new Map(rows.map((r) => [r.line.join(' '), r]));
  let n = 0;
  for (const [s, list] of plies) {
    const l = M(s);
    for (const ply of [list[n % list.length]]) {
      const h = L.encode(l, ply);
      assert(/^[A-Za-z0-9.~=-]+$/.test(h) && encodeURI(h) === h);
      assert.deepStrictEqual(L.decode(`#${h}`), { line: l, ply }, h);
    }
    for (const ply of list) {
      assert.strictEqual(
        L.encode(l, ply),
        l.join('.').replace(/[+#]/g, '') + (ply < l.length ? `~${ply}` : ''),
      );
    }
    n += list.length;
    const t = L.pgn(l);
    const r = leaf.get(s);
    assert.deepStrictEqual(L.parse(t), { line: l }, s);
    assert(t.includes(`\n[ECO "${r.eco}"]\n[Opening "${r.name}"]\n\n1. `), s);
  }
  assert.strictEqual(n, rows.length);
  return `${plies.size} ganze Linien`;
});

/* ---------- PGN ---------- */
const GRADES = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
const rate = (l, seed) => {
  const rnd = random(seed);
  return l.map(() =>
    rnd() < 0.15
      ? null
      : {
          grade: GRADES[Math.floor(rnd() * 5)],
          score:
            rnd() < 0.15
              ? { mate: Math.floor(rnd() * 19) - 9 }
              : { cp: Math.floor(rnd() * 1200) - 600 },
          best: null,
        },
  );
};
test('Rundreise: Zufallspartien, mit und ohne Bewertung', () => {
  let plies = 0;
  let promo = 0;
  games.forEach((l, i) => {
    plies += l.length;
    promo += l.filter((s) => s.includes('=')).length;
    assert.deepStrictEqual(L.parse(l.join(' ')), { line: l });
    assert.deepStrictEqual(L.decode(L.encode(l, l.length >> 1)), { line: l, ply: l.length >> 1 });
    const a = L.pgn(l);
    const b = L.pgn(l, { ratings: rate(l, i + 1) });
    assert.deepStrictEqual(L.parse(a), { line: l });
    assert.deepStrictEqual(L.parse(b), { line: l });
    if (l.length < 70 || i > 25) {
      const g = new Chess();
      assert(g.load_pgn(b), 'chess.js liest es nicht');
      assert.deepStrictEqual(g.history(), l); // unabhängig gelesen
      const uci = play(l)
        .history({ verbose: true })
        .map((m) => m.from + m.to + (m.promotion || ''))
        .join(' ');
      if (i % 3 === 0) assert.deepStrictEqual(L.parse(uci), { line: l });
      if (i % 3 === 1) assert.deepStrictEqual(L.parse(german(numbered(l))), { line: l });
    }
    for (const row of (a + b).split('\n')) assert(row.length <= 80 && row === row.trim(), row);
  });
  assert(promo > 10);
  return `${games.length} Partien, ${plies} Halbzüge, ${promo} Umwandlungen`;
});

test('PGN: Köpfe, Zeichen, Bewertungen, Ergebnis', () => {
  const l = M('e4 e5 Nf3 f6 Nxe5 fxe5 Qh5+ Ke7 Qxe5+');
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
  const t = L.pgn(l, { ratings: r });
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
    `[Opening "${D.describe(l).name}"]`,
  ]);
  assert.strictEqual(
    t.split('\n\n')[1].replace(/\n/g, ' ').trim(),
    '1. e4 { [%eval 0.35] } 1... e5 { [%eval 0.40] } 2. Nf3 f6 $4 { [%eval 1.80] } 3. Nxe5 $6 { [%eval 0.00] } 3... fxe5 $2 { [%eval -0.07] } 4. Qh5+ { [%eval #5] } 4... Ke7 { [%eval #-3] } 5. Qxe5+ *',
  );
  assert.strictEqual(L.pgn(M('e4 c5')).split('\n\n')[1], '1. e4 c5 *\n');
  const end = (s) => {
    const t = L.pgn(M(s));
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
    L.pgn(M('f3 e5 g4 Qh4#'), {
      ratings: [
        null,
        null,
        { grade: 'blunder', score: { mate: -1 } },
        { grade: 'best', score: { mate: 0 } },
      ],
    }).includes('2. g4 $4 { [%eval #-1] } 2... Qh4# 0-1'),
  );
  assert(L.pgn(M(`${NAJ} a3 h6 h3 h5`)).includes(`[Opening "${S}: Najdorf Variation"]`)); // neben der Karte gilt der letzte bekannte Name
  const none = L.pgn([]);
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
    assert.strictEqual(L.pgn(l, o), L.pgn(l));
  }
  assert.throws(() => L.pgn(M('e4 Ke7')), /Illegal move Ke7 at ply 2/);
  const wide = Math.max(...all.map((n) => n.length));
  return `längste Kopfzeile ${wide + 12} Zeichen, Züge höchstens 79`;
});

test('Aufrufe stören einander nicht', () => {
  const a = L.pgn(M(NAJ));
  const b = L.search('dragon');
  const c = L.parse(LICHESS);
  const d = D.describe(M(NAJ));
  L.decode('#e4.e5');
  L.search('e4 c5');
  L.parse('d4 d5');
  L.pgn(M('c4'));
  L.search('');
  L.parse('');
  assert.strictEqual(L.pgn(M(NAJ)), a);
  assert.deepStrictEqual(L.search('dragon'), b);
  assert.deepStrictEqual(L.parse(LICHESS), c);
  assert.deepStrictEqual(D.describe(M(NAJ)), d);
});

console.log(failed ? `${failed} FEHLGESCHLAGEN` : 'alle bestanden');
