// Bibliothek: Eröffnungen suchen, Partien lesen, Links und PGN schreiben.
// Läuft im Browser und in Node, ohne DOM.

const LIMIT = 600; // Halbzüge je Partie
const LONG = 1e6; // so viele Zeichen werden höchstens gelesen
const DEEP = 40;
const HITS = 40; // Suche: der längste Weg der Karte hat 36 Halbzüge; so viele Treffer
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq';
const NAG = { inaccuracy: '$6', mistake: '$2', blunder: '$4' };

/* ---------- Züge lesen ---------- */
// Alle regulären Ausdrücke haften an einer Stelle (y) und sind in der Länge begrenzt: Kein Text kann sie ausbremsen.
// Kein Lookbehind, das kennt Safari erst seit kurzem
const TAG = /\[\s{0,9}([A-Za-z]\w{0,40})\s{1,9}"/y;
const RESULT = /(?:1-0|0-1|1\/2(?:-1\/2)?|\u00bd(?:-\u00bd)?|\*)(?![-\w])/y;
const TIME = /\d{1,3}(?:[.:,]\d{1,3}){1,3}s?(?![-\w])/y; // Uhrzeit oder Bewertung, die beim Kopieren einer Webseite mitkommt
const NUMBER = /(\d{1,3})(?!\d)\s{0,3}([.)\u2026]{1,6})?/y;
const CASTLE = /(?:[0O]-[0O](-[0O])?|OO(O)?)(?!-)/iy;
const PLAIN = /()([a-h])(?:([1-8])?([x:-]?)([a-h]))?([1-8])/iy; // e4 exd5 ed5 e2e4 e2-e4
const PIECE = /([KQRBNSLTDP])([a-h])?([1-8])?([x:-]?)([a-h])([1-8])/iy; // Nf3 Nbd2 R1e2 Ng1-f3 Sf3
const PROMO = /=?\(?([QRBNSLTD])\)?(?![a-h1-8x])/iy;
const GLUED = /\d{1,3}(?!\d)(\s{0,3}[.\u2026])?/y; // «d63.»: Zug und nächste Nummer ohne Zeilenumbruch
const ASIDE = /(?:e\.?\s?p\.?|ch|mate|matt)(?!\w)/iy;
const WORD = /[\p{L}\p{N}]{1,40}/uy;
const TYPE = { k: 'k', q: 'q', r: 'r', b: 'b', n: 'n', p: 'p', s: 'n', l: 'b', t: 'r', d: 'q' }; // auch Springer, Läufer, Turm, Dame
const at = (re, t, i) => {
  re.lastIndex = i;
  return re.exec(t);
};

// Unsichtbares weg, Striche, Anführungszeichen und Figurensymbole vereinheitlichen
const clean = (s) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b-\u200f\u2060\ufe0e\ufe0f\ufeff]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u201c-\u201f\u00ab\u00bb]/g, '"')
    .replace(/\u00d7/g, 'x')
    .replace(
      /[\u2654-\u265f]/g,
      (c) => ['K', 'Q', 'R', 'B', 'N', ''][(c.charCodeAt(0) - 0x2654) % 6],
    );

// Kann die Figur auf leerem Brett dorthin? Ob der Zug wirklich geht, entscheidet chess.js
function reaches(type, dx, dy, up) {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  return type === 'n'
    ? x * y === 2
    : type === 'k'
      ? x < 2 && y < 2
      : type === 'b'
        ? x === y
        : type === 'r'
          ? !x || !y
          : type === 'q'
            ? x === y || !x || !y
            : dy * up > 0 && (x ? x === 1 && y === 1 : y < 3);
}

/* ---------- Wörter ---------- */
const plain = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'\u2018\u2019\u02bc`\u00b4]/g, '')
    .replace(/\u00f8/g, 'o')
    .replace(/\u0142/g, 'l')
    .replace(/\u00df/g, 'ss');
const pieces = (s) =>
  plain(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
// Andere Namen für dasselbe Wort, dazu deutsche Wortstämme
const SAME = `ruy:spanish,spanisch petrovs:petroff,russian,russisch benko:volga,wolga polish:orangutan,sokolsky caro:karo pirc:ufimtsev
 sicilian:sizilian french:franzos italian:italien english:englisch dutch:holland scandinavian:skandinav scotch:schott vienna:wien slav:slaw catalan:katalan
 indian:indisch alekhine:aljechin,alechin nimzowitsch:nimzovich,nimzovitch chigorin:tschigorin,tchigorin sveshnikov:sweschnikow dragon:drachen grunfeld:gruenfeld samisch:saemisch
 defense:defence,verteidigung opening:eroffnung variation:variante attack:angriff game:partie,spiel center:centre accepted:angenommen declined:abgelehnt exchange:abtausch
 advance:vorstoss closed:geschlossen open:offen poisoned:vergiftet knights:springer two:2,zwei three:3,drei four:4,vier`;
const PHRASE = new Map(
  `qg:queens gambit|qgd:queens gambit declined|qga:queens gambit accepted|kg:kings gambit|kga:kings gambit accepted|kgd:kings gambit declined
|kid:kings indian defense|kia:kings indian attack|qid:queens indian defense|nid:nimzo indian defense|bdg:blackmar diemer gambit|qpg:queens pawn game
|damengambit:queens gambit|konigsgambit:kings gambit|konigsindisch:kings indian|damenindisch:queens indian|nimzoindisch:nimzo indian
|vierspringer:four knights|zweispringer:two knights|damenbauer:queens pawn|konigsbauer:kings pawn|lauferspiel:bishops opening`
    .split(/\s*\|/)
    .map((e) => e.split(':')),
);
// Wörter, die man gern verwechselt: «London Opening» meint das London System
const LOOSE = new Map([
  ['defense', 1.5],
  ['opening', 1.5],
  ['system', 1.5],
  ['game', 1.5],
  ['variation', 3],
  ['attack', 3],
  ['main', 3],
  ['line', 3],
  ['the', 0],
  ['and', 0],
  ['chess', 0],
]);

// Höchstens ein Tippfehler: ein Buchstabe zu viel, zu wenig, falsch, oder zwei vertauscht
function near(a, b) {
  const d = a.length - b.length;
  if (d > 1 || d < -1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (d > 0) return a.slice(i + 1) === b.slice(i);
  if (d < 0) return a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}
const NONE = 99;
const TYPO = 40;
// Wie gut passt das getippte Wort q zum Wort w der Karte? 0 = genau, NONE = gar nicht
function grade(q, w, typos) {
  if (q === w || `${q}s` === w || q === `${w}s`) return 0;
  if (w.startsWith(q)) return 4.5;
  if (q.length > 3 && w.includes(q)) return 6;
  if (!typos || q.length < 4) return NONE;
  if (near(q, w)) return TYPO;
  if (q.length > 4) {
    for (const n of [-1, 0, 1]) {
      if (w.length > q.length + n && near(q, w.slice(0, q.length + n))) return TYPO + 3;
    }
  }
  return NONE;
}

function create({ json, data: D, Chess }) {
  const { names, P } = json;
  const game = new Chess();

  // Einen gelesenen Zug auf dem Brett spielen. w = {type|null, file, rank, to, promo, x}. Mehrdeutig oder verboten: null
  function go(w) {
    const me = game.turn();
    const up = me === 'w' ? 1 : -1;
    const tx = w.to.charCodeAt(0);
    const ty = +w.to[1];
    const from = [];
    for (const f of w.file || 'abcdefgh') {
      for (const r of w.rank || '12345678') {
        const p = game.get(f + r);
        if (!p || p.color !== me || f + r === w.to || (w.type && p.type !== w.type)) continue;
        if (w.file && w.rank) {
          // ganzes Startfeld: Rochade auch als «König schlägt Turm»
          const own = p.type === 'k' && game.get(w.to);
          if (own && own.type === 'r' && own.color === me) {
            w = { ...w, to: (w.to[0] > f ? 'g' : 'c') + r };
          }
          from.push(f + r);
        } else if (reaches(p.type, tx - f.charCodeAt(0), ty - r, up)) from.push(f + r);
      }
    }
    const play = (sq) => {
      const m = game.move({ from: sq, to: w.to, promotion: w.promo || 'q' });
      if (m && w.x && !m.captured) {
        game.undo();
        return null;
      }
      return m;
    };
    let hit = null;
    for (const sq of from) {
      const m = play(sq);
      if (!m) continue;
      if (hit) {
        game.undo();
        return null;
      }
      hit = m;
      if (sq === from[from.length - 1]) return m;
      game.undo();
    }
    return hit && play(hit.from);
  }

  // Was könnte an dieser Stelle stehen? Die wörtlichste Lesart zuerst. strict: Gross und Klein gilt (richtiges PGN)
  function readings(t, i, strict) {
    const out = [];
    const black = game.turn() === 'b';
    const add = (w, end) => {
      const g = at(GLUED, t, end);
      if (!g || (g[1] && black)) out.push({ w, end });
    }; // «C42» ist kein Zug nach c4
    const c = at(CASTLE, t, i);
    if (c) {
      const r = black ? '8' : '1';
      add({ type: 'k', file: 'e', rank: r, to: (c[1] || c[2] ? 'c' : 'g') + r }, CASTLE.lastIndex);
      return out;
    }
    const big = t[i] < 'a';
    const read = (re) => {
      const m = at(re, t, i);
      if (!m) return;
      let end = re.lastIndex;
      const [p, f, r, sep, tf, tr] = m.slice(1).map((s) => (s || '').toLowerCase());
      const w = {
        type: p ? TYPE[p] : f && r && tf ? null : 'p',
        file: tf ? f : '',
        rank: r,
        to: (tf || f) + tr,
        x: sep === 'x' || sep === ':',
      };
      if (p || f !== tf || r) {
        const q = (tr === '1' || tr === '8') && (w.type || 'p') === 'p' && at(PROMO, t, end);
        if (q) {
          w.promo = TYPE[q[1].toLowerCase()];
          end = PROMO.lastIndex;
        }
        add(w, end);
      }
      if (tf && f && r && !w.x) {
        add({ type: w.type || 'p', file: '', rank: '', to: f + r, x: false }, i + p.length + 2);
      }
    }; // «e4e5», «Nf3d6»: zwei Züge ohne Abstand
    if (big || !strict) read(big ? PIECE : PLAIN);
    if (!big && strict) read(PLAIN);
    if (!strict) read(big ? PLAIN : PIECE);
    return out;
  }

  // Liest ab Stelle i eine Partie und spielt sie auf game nach.
  // → {line, last, id, tags, numbers, done, foreign, at, word}   done = sauber zu Ende, sonst steht word bei at im Weg.
  // foreign = beginnt nicht in der Grundstellung. map: Stellungen der Karte mitschreiben (nur für die Suche)
  function scan(t, i, max, map) {
    const r = {
      line: [],
      id: 0,
      last: null,
      tags: 0,
      numbers: 0,
      done: false,
      foreign: false,
      at: i,
      word: '',
    };
    const found = {};
    let head = {};
    const next = (mark, from) => {
      const k = found[mark];
      return k === undefined || (k >= 0 && k < from) ? (found[mark] = t.indexOf(mark, from)) : k;
    };
    const eol = (from) => {
      const k = next('\n', from);
      return k < 0 ? t.length : k;
    };
    const stop = (word) => {
      r.at = i;
      r.word = word;
      return r;
    };
    const end = () => {
      r.done = true;
      r.at = i;
      return r;
    };
    game.reset();
    while (i < t.length) {
      const c = t[i];
      let m;
      if (c === '{') {
        const k = next('}', i);
        i = k < 0 ? t.length : k + 1;
      } else if (c === ';') i = eol(i);
      else if (c === '%' && (!i || t[i - 1] === '\n')) i = eol(i);
      else if (c === '(') {
        // Variante samt allem darin überspringen, ohne Rekursion
        let deep = 0;
        for (; i < t.length; i++) {
          const b = t[i];
          if (b === '(') deep++;
          else if (b === ')') {
            if (!--deep) {
              i++;
              break;
            }
          } else if (b === '{') {
            const k = next('}', i);
            i = k < 0 ? t.length : k;
          } else if (b === ';') i = eol(i);
        }
      } else if (c === '[') {
        if ((m = at(TAG, t, i))) {
          if (r.line.length) return end(); // Kopf der nächsten Partie
          const from = TAG.lastIndex;
          const shut = next('"]', from);
          const line = eol(from);
          const whole = shut >= 0 && shut <= line;
          head[m[1].toLowerCase()] = t
            .slice(from, Math.min(whole ? shut : line, from + 200))
            .trim();
          r.tags++;
          i = whole ? shut + 2 : line;
        } else {
          const k = t[i + 1] === '%' ? next(']', i) : -1;
          i = k < 0 ? i + 1 : k + 1;
        }
      } else if (at(RESULT, t, i)) {
        if (r.line.length) return end();
        head = {};
        r.tags = 0;
        i = RESULT.lastIndex;
      } // Partie ohne Züge: weiter zur nächsten
      else if (c === '-' && t[i + 1] === '-' && r.line.length) {
        return stop('--');
      } // Nullzug
      else if (/[\p{L}\p{N}]/u.test(c)) {
        if (at(TIME, t, i)) {
          i = TIME.lastIndex;
          continue;
        }
        let mv = null;
        for (const { w, end: e } of readings(t, i, r.tags > 0)) {
          if ((mv = go(w))) {
            i = e;
            break;
          }
        }
        if (mv) {
          if (!r.line.length && foreign(head)) {
            r.foreign = true;
            return stop('');
          }
          r.line.push(mv.san);
          if (map) {
            r.id = D.find(game);
            if (r.id >= 0 && P[r.id][1] >= 0) r.last = { id: r.id, ply: r.line.length };
          }
          if (r.line.length >= max) return end();
          continue;
        }
        if ((m = at(NUMBER, t, i))) {
          if (m[2]) {
            if (+m[1] === 1 && r.line.length > 1) return end(); // «1.» noch einmal: die nächste Partie
            if (+m[1] !== 1 && !r.line.length) {
              r.foreign = true;
              return stop('');
            }
            r.numbers++;
          }
          i = NUMBER.lastIndex;
          continue;
        }
        if (r.line.length && at(ASIDE, t, i)) {
          i = ASIDE.lastIndex;
          continue;
        }
        return stop((at(WORD, t, i) || [c])[0]);
      } else i++;
    }
    return end();
  }

  // Andere Ausgangsstellung oder Regeln, unter denen dieselben Züge etwas anderes bedeuten
  function foreign(head) {
    if (
      head.fen !== undefined
        ? head.fen.split(/\s+/).slice(0, 3).join(' ') !== START
        : head.setup === '1'
    ) {
      return true;
    }
    return /atomic|anti|horde|house|racing|suicide|giveaway|duck|fog/i.test(head.variant || '');
  }

  /* ---------- Partie lesen ---------- */
  const NEXT = /(^|[^\d.])1\s{0,3}[.\u2026)]{1,3}\s{0,3}(?=[a-hkns][a-h1-8])/gi;
  // War das klar eine Partie, auch wenn sie mitten im Text abbricht? Ein Suchwort darf hier nie durchkommen
  function sure(r, prose) {
    const n = r.line.length;
    if (!n || r.foreign) return false;
    if (r.tags) return true;
    if (r.done) return !prose || n > 1;
    const move =
      (/\d/.test(r.word) && r.word.length < 8 && !/^[a-e]\d\d$/i.test(r.word)) || r.word === '--'; // «Zz9» ja, «dragon» und «B90» nein
    return n > 5 || (n > 1 && r.numbers > 1) || (move && (n > 1 || !prose));
  }

  function parse(text) {
    if (typeof text !== 'string') return null;
    const t = clean(text.slice(0, LONG));
    const link = /(?:^\s{0,99}|:\/\/[^\s#]{0,300})#([\w.~=%-]{2,9000})/.exec(t);
    const own = link && decode(link[1]);
    if (own) return { line: own.line };
    if (/^[A-H][1-8]$/.test(t.slice(0, 99).trim()) && t.length < 99) return null; // «E4» ist eher ein ECO-Code
    let r = scan(t, 0, LIMIT);
    if (sure(r)) return { line: r.line };
    if (r.foreign) return null;
    // Text davor: beim ersten Kopf oder bei «1.» neu ansetzen
    const tag = t.search(/\[\s{0,9}[A-Za-z]\w{0,40}\s{1,9}"/);
    if (tag > 0) {
      r = scan(t, tag, LIMIT);
      if (sure(r)) return { line: r.line };
      if (r.foreign) return null;
    }
    NEXT.lastIndex = 0;
    for (let k = 0, m; k < 20 && (m = NEXT.exec(t)); k++) {
      r = scan(t, m.index + m[1].length, LIMIT);
      if (sure(r, true)) return { line: r.line };
    }
    return null;
  }

  /* ---------- Link ---------- */
  const encode = (line, ply) =>
    line.map((s) => s.replace(/[+#]/g, '')).join('.') + (ply < line.length ? `~${ply}` : '');
  const EXACT = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?)[+#]?$/;
  function decode(hash) {
    let s = String(hash == null ? '' : hash).trim();
    if (s.length > 9000) return null;
    try {
      for (let k = 0; k < 3 && /%[0-9a-f]{2}/i.test(s); k++) s = decodeURIComponent(s);
    } catch (e) {
      return null;
    } // Messenger kodieren «~», manche doppelt
    let z = s.length;
    while (z && !/[A-Za-z0-9]/.test(s[z - 1])) z--; // Satzzeichen am Ende des Links
    const [moves, at, more] = s.slice(s[0] === '#' ? 1 : 0, z).split('~');
    const line = [];
    if (!moves || more !== undefined || (at !== undefined && !/^\d{1,4}$/.test(at))) return null;
    game.reset();
    for (const san of moves.split('.')) {
      if (line.length >= LIMIT) break;
      const way = EXACT.test(san) && readings(san, 0, true)[0];
      const mv = way && go(way.w);
      if (!mv) return null;
      line.push(mv.san);
    }
    const ply = at === undefined ? line.length : +at;
    return ply > line.length && line.length < LIMIT
      ? null
      : { line, ply: Math.min(ply, line.length) };
  }

  /* ---------- PGN ---------- */
  function pgn(line, opts) {
    const ratings = (opts && opts.ratings) || [];
    const out = [];
    let known = null;
    let number = true;
    game.reset();
    line.forEach((san, i) => {
      const way = EXACT.test(san) && readings(san, 0, true)[0];
      const mv = (way && go(way.w)) || game.move(san);
      if (!mv) throw new Error(`Illegal move ${san} at ply ${i + 1}`);
      const id = D.find(game);
      if (id >= 0) known = D.nameOf(id) || known;
      if (i % 2 === 0 || number) out.push((i >> 1) + 1 + (i % 2 ? '...' : '.'));
      out.push(mv.san);
      number = false;
      const r = ratings[i];
      const s = r && r.score;
      if (!r) return;
      if (NAG[r.grade]) out.push(NAG[r.grade]);
      const v = !s
        ? ''
        : s.mate
          ? `#${s.mate}`
          : Number.isFinite(s.cp)
            ? (s.cp / 100).toFixed(2)
            : ''; // Matt auf dem Brett braucht keine Zahl
      if (v) {
        out.push(`{ [%eval ${v}] }`);
        number = true;
      }
    });
    const result = game.in_checkmate()
      ? game.turn() === 'w'
        ? '0-1'
        : '1-0'
      : game.in_draw()
        ? '1/2-1/2'
        : '*';
    out.push(result);
    const now = new Date();
    const two = (n) => String(n).padStart(2, '0');
    const head = [
      ['Event', 'Arcline'],
      ['Site', '?'],
      ['Date', [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('.')],
      ['Round', '?'],
      ['White', '?'],
      ['Black', '?'],
      ['Result', result],
    ];
    if (known) head.push(['ECO', known.eco], ['Opening', known.name]);
    const rows = ['']; // höchstens 79 Zeichen je Zeile, Kommentare bleiben ganz
    for (const w of out) {
      const k = rows.length - 1;
      if (!rows[k]) rows[k] = w;
      else if (rows[k].length + w.length < 79) rows[k] += ` ${w}`;
      else rows.push(w);
    }
    return `${head
      .map(([k, v]) => `[${k} "${v.replace(/(["\\])/g, '\\$1')}"]`)
      .join('\n')}\n\n${rows.join('\n')}\n`;
  }

  /* ---------- Suche ---------- */
  // Erst beim ersten Gebrauch. Kanten flach in Feldern: Kante k führt mit SAN[k] (KEY[k]: klein, ohne Zeichen) von A[k] nach Z[k],
  // out[a]…out[a+1] sind die Kanten aus a, back[into[z]…into[z+1]] die Kanten nach z
  const n = P.length;
  let ix = null;
  let memo = null;
  function index() {
    if (ix) return ix;
    const SAN = [];
    const A = [];
    const Z = [];
    const out = new Int32Array(n + 1);
    const into = new Int32Array(n + 2);
    for (let a = 0; a < n; a++) {
      if (P[a][4]) {
        for (const e of P[a][4].split(' ')) {
          const k = e.indexOf(':');
          const z = +e.slice(k + 1);
          SAN.push(e.slice(0, k));
          A.push(a);
          Z.push(z);
          into[z + 2]++;
        }
      }
      out[a + 1] = SAN.length;
    }
    for (let z = 2; z < n + 2; z++) into[z] += into[z - 1];
    const KEY = bare(SAN.join(' ')).split(' ');
    const back = new Int32Array(Z.length);
    for (let k = 0; k < Z.length; k++) back[into[Z[k] + 1]++] = k;

    const ids = new Map();
    const same = new Map();
    const flat = plain(names.map((s) => s.slice(4)).join('\n'))
      .replace(/[^a-z0-9\n-]+/g, ' ')
      .replace(/ -|- /g, ' ')
      .replace(/ +(?=\n)/g, '');
    const hyphen = flat.split('\n');
    const texts = flat.replace(/-/g, ' ').split('\n'); // alle Namen auf einmal, das ist viel schneller
    const N = names.map((full, i) => {
      const name = full.slice(4);
      const eco = full.slice(0, 3);
      const old = same.get(name);
      if (old) return { ...old, eco };
      const text = texts[i];
      const words = text.split(' ');
      if (hyphen[i] !== text) {
        for (const w of hyphen[i].split(' ')) if (w.includes('-')) words.push(w.replace(/-/g, ''));
      } // «carokann», «nimzoindian»
      const e = {
        name,
        eco,
        text,
        pad: ` ${text}`,
        part: name.split(/[:,] */),
        words: [...new Set(words)].map((w) => {
          let k = ids.get(w);
          if (k === undefined) ids.set(w, (k = ids.size));
          return k;
        }),
      };
      same.set(name, e);
      return e;
    });
    const V = [...ids.keys()];
    const also = V.map(() => []);
    for (const s of SAME.split(/\s+/)) {
      const [w, list] = s.split(':');
      if (list && ids.has(w)) also[ids.get(w)] = list.split(',');
    }
    // Name, der in einer Stellung gilt: der eigene oder der des benannten Vorgängers
    const label = P.map((p, i) => {
      while (i >= 0 && P[i][1] < 0) i = P[i][2];
      return i < 0 ? ['', ''] : N[P[i][1]].part;
    });

    // Bekanntheit eines Namens in einer Stellung. Zur Hälfte das Gewicht der Karte, dazu was auch auf dem üblichsten Weg hier
    // durchkommt (Umwege wie 2... Nf6 münden in alles) und wie viele Namen diesen Namen weiterführen (Najdorf: 24)
    const heavy = Float64Array.from(P, (p) => Math.log2(p[3] + 1));
    const depth = new Int16Array(n).fill(-1);
    const order = [0];
    const cost = new Float64Array(n);
    const via = new Int32Array(n);
    const flow = P.map((p) => (p[1] >= 0 ? 1 : 0));
    depth[0] = 0;
    for (let i = 0; i < order.length; i++) {
      const a = order[i];
      for (let k = out[a]; k < out[a + 1]; k++) {
        const z = Z[k];
        const c = cost[a] + heavy[z];
        if (depth[z] < 0) {
          depth[z] = depth[a] + 1;
          order.push(z);
          cost[z] = c;
          via[z] = a;
        } else if (depth[z] > depth[a] && c > cost[z]) {
          cost[z] = c;
          via[z] = a;
        }
      }
    }
    for (let i = order.length - 1; i > 0; i--) flow[via[order[i]]] += flow[order[i]];
    const line = [];
    const kids = new Map();
    for (const text of Array.from(same.values(), (e) => e.text).sort()) {
      while (line.length && !text.startsWith(`${line[line.length - 1]} `)) line.pop();
      line.push(text);
      for (const t of line) kids.set(t, (kids.get(t) || 0) + 1);
    }
    const fame = P.map((p, i) =>
      p[1] < 0 ? 0 : (2 * heavy[i] + Math.log2(flow[i]) + Math.log2(kids.get(N[p[1]].text))) / 4,
    );
    return (ix = {
      SAN,
      KEY,
      A,
      Z,
      out,
      into,
      back,
      N,
      V,
      ids,
      also,
      label,
      heavy,
      order,
      via,
      fame,
    });
  }

  // Alles, was ab einer Stellung erreichbar ist: depth, first = erster Schritt, best[Name] = Stellung mit dem grössten Gewicht
  function from(start) {
    if (memo && memo.start === start) return memo;
    const { Z, out, order, via } = index();
    if (!start && ix.root) return ix.root;
    const depth = new Int16Array(n).fill(-1);
    const first = new Int32Array(n);
    const best = new Int32Array(names.length).fill(-1);
    const queue = [start];
    depth[start] = 0;
    for (let i = 0; i < queue.length; i++) {
      const a = queue[i];
      const k = P[a][1];
      if (k >= 0 && (best[k] < 0 || P[a][3] > P[best[k]][3])) best[k] = a;
      for (let e = out[a]; e < out[a + 1]; e++) {
        const z = Z[e];
        if (depth[z] < 0) {
          depth[z] = depth[a] + 1;
          first[z] = a === start ? z : first[a];
          queue.push(z);
        }
      }
    }
    // Führt der üblichste Weg hier durch? 1. Nf3 kann in alles münden, gesucht ist aber erst Réti
    const usual = new Uint8Array(n);
    usual[start] = 1;
    for (let i = 1; i < order.length; i++) if (usual[via[order[i]]]) usual[order[i]] = 1;
    const map = { start, depth, first, best, usual };
    if (start) memo = map;
    else ix.root = map;
    return map;
  }

  // Die üblichste Zugfolge von start nach goal, rückwärts gesucht: kurz, durch Stellungen mit viel Gewicht
  // und möglichst früh in der Eröffnung, deren Namen das Ziel trägt
  function way(start, goal) {
    const { SAN, A, into, back, label, heavy } = index();
    const [mine, more] = label[goal];
    const seen = new Map([[start, { cost: 0 }]]);
    const visit = (id) => {
      let m = seen.get(id);
      if (m) return m;
      seen.set(id, (m = { cost: Infinity, k: -1 }));
      const [f, g] = label[id];
      const step = 30 - 0.7 * heavy[id] - (f !== mine ? 0 : g === more ? 6 : 4);
      for (let i = into[id]; i < into[id + 1]; i++) {
        const c = visit(A[back[i]]).cost + step;
        if (c < m.cost) {
          m.cost = c;
          m.k = back[i];
        }
      }
      return m;
    };
    visit(goal);
    const line = [];
    for (let id = goal; id !== start;) {
      const k = seen.get(id).k;
      line.push(SAN[k]);
      id = A[k];
    }
    return line.reverse();
  }

  // Alle Stellungen, zu denen ein Weg mit diesem Zug führt
  function passing(keys) {
    const { KEY, Z, out } = index();
    const hit = new Uint8Array(n);
    const queue = [];
    const mark = (id) => {
      if (!hit[id]) {
        hit[id] = 1;
        queue.push(id);
      }
    };
    for (let k = 0; k < Z.length; k++) if (KEY[k] === keys[0] || KEY[k] === keys[1]) mark(Z[k]);
    for (let i = 0; i < queue.length; i++) {
      for (let k = out[queue[i]]; k < out[queue[i] + 1]; k++) mark(Z[k]);
    }
    return hit;
  }

  const MOVE = /^(?:[kqrbnsltd]?[a-h]?[1-8]?x?[a-h][1-8])$/;
  const ECO = /^[a-e](?:\d\d|[09])$/;
  const bare = (san) => san.replace(/[+#x=]/g, '').toLowerCase();
  // Getippter Zug oder Zuganfang ohne Rücksicht auf Gross und Klein, auch mit deutschen Buchstaben
  function sanKeys(s) {
    s = bare(s);
    const p = { s: 'n', l: 'b', t: 'r', d: 'q' }[s[0]];
    return p ? [s, p + s.slice(1)] : [s];
  }

  // Getippte Wörter vorbereiten: für jedes die Note gegen den ganzen Wortschatz
  function compile(text, typos) {
    const { N, V, ids, also } = index();
    const need = [];
    const code = [];
    let list = pieces(text.replace(/\b\d{1,3}\s?(?:\.+|\u2026)/g, ' '))
      .slice(0, 16)
      .map((w) => w.slice(0, 30));
    list = [].concat(
      ...list.map((w) => {
        for (const [k, v] of PHRASE) {
          if (w === k || (k.length > 5 && w.length > 5 && (k.startsWith(w) || w.startsWith(k)))) {
            return v.split(' ');
          }
        }
        return [w];
      }),
    );
    const last = list[list.length - 1]; // hier wird noch getippt: «scotch op» sucht schon «opening»
    for (const q of new Set(list)) {
      if (ECO.test(q)) {
        code.push(q.toUpperCase());
        continue;
      }
      const row = new Float32Array(V.length);
      let direct = false;
      let exact = false;
      const rate = (t) => {
        for (let k = 0; k < V.length; k++) {
          let g = grade(q, V[k], t);
          for (const a of also[k]) {
            if (g <= 0) break;
            g = Math.min(g, a.length > 3 && q.startsWith(a) ? 0 : grade(q, a, t));
          }
          row[k] = g;
          if (g < TYPO) direct = true;
          if (!g) exact = true;
        }
      };
      const move = MOVE.test(q);
      rate(typos);
      if (!direct && !typos && !move) rate(true);
      const vague = [...LOOSE.keys()];
      const kind = vague.find((g) => g === q || row[ids.get(g)] === 0); // auch «Partie» und «Verteidigung»
      need.push({
        q,
        row,
        move: move ? passing(sanKeys(q)) : null,
        joined: !direct && q.length > 6,
        loose: kind
          ? LOOSE.get(kind)
          : (q === last || (!exact && q.length > 2)) && vague.some((g) => g.startsWith(q))
            ? 7
            : -1,
      });
    }
    const phrase = list.join(' ');
    if (need.every((w) => w.loose >= 0) || N.some((e) => e.pad.includes(` ${phrase}`))) {
      for (const w of need) w.loose = -1;
    } // «english attack» steht so da
    return { need, code, phrase };
  }

  // Punkte eines Namens: bekannt (Gewicht der Karte) und genau getroffen. -Infinity = passt nicht
  function points(e, id, ask) {
    if (ask.code.length && !ask.code.some((c) => e.eco.startsWith(c))) return -Infinity;
    let s = index().fame[id] - 0.2 * e.words.length;
    for (const w of ask.need) {
      let g = NONE;
      for (const k of e.words) if (w.row[k] < g) g = w.row[k];
      if (g > 0 && w.move) g = w.move[id] ? 0.5 : NONE;
      if (g === NONE && w.joined && e.text.replace(/ /g, '').includes(w.q)) g = 5;
      if (g === NONE) {
        if (w.loose < 0) return -Infinity;
        g = w.loose;
      }
      s -= g;
    }
    if (ask.phrase) {
      if (e.text === ask.phrase) s += 200;
      else if (e.pad.includes(` ${ask.phrase}`)) {
        s +=
          (ask.need.length > 1 ? 6 : 0) +
          (e.text.startsWith(ask.phrase) ? Math.min(2, index().fame[id] / 2) : 0);
      }
    }
    return s;
  }

  // Beste zuerst: Punkte, dann kurzer Name, dann kurzer Weg
  function rank(map, ask, only) {
    const { N } = index();
    const out = [];
    for (let k = 0; k < N.length; k++) {
      const id = map.best[k];
      if (id < 0 || (only && !only(id))) continue;
      const s = points(N[k], id, ask) - (map.usual[id] ? 0 : 2.5);
      if (s > -Infinity) out.push({ id, s, n: N[k].name.length, c: map.depth[id] });
    }
    return out.sort((a, b) => b.s - a.s || a.n - b.n || a.c - b.c || a.id - b.id);
  }

  const ANY = { need: [], code: [], phrase: '' };
  function search(text) {
    if (typeof text !== 'string') return [];
    const t = clean(text.slice(0, 2e4));
    const q = t.trim();
    const out = [];
    const seen = new Set();
    const { N } = index(); // auch die leere Suche baut den Index: Wer das Suchfeld öffnet, wartet beim ersten Zeichen nicht
    if (!q) return out;
    const put = (id, moves) => {
      const e = N[P[id][1]];
      if (out.length >= HITS || seen.has(e.name)) return;
      seen.add(e.name);
      out.push({ id, eco: e.eco, name: e.name, moves: moves() });
    };
    const all = (map, line, ask, only) => {
      for (const h of rank(map, ask, only)) {
        if (out.length >= HITS) break;
        put(h.id, () => line.concat(way(map.start, h.id)));
      }
    };
    const words = (map, line, s) => {
      const ask = compile(s, false);
      if (!ask.need.length && !ask.code.length) return;
      const n = out.length;
      all(map, line, ask);
      if (out.length === n && ask.need.length) all(map, line, compile(s, true));
    };

    // Zugfolge, vielleicht mit Wörtern oder einem angefangenen Zug dahinter
    const link = /#([\w.~=%-]{2,9000})/.exec(q);
    const own = link && decode(link[1]);
    const r = scan(own ? own.line.slice(0, DEEP).join(' ') : t, 0, DEEP, true);
    const { line, id } = r;
    const rest = r.done || r.tags ? '' : t.slice(r.at).trim();
    const code = /^[a-e]\d$/i.test(q) ? q.toUpperCase() : ''; // «c4» ist Zug und Anfang eines ECO-Codes
    const byCode = () => {
      if (code) all(from(0), [], { need: [], code: [code], phrase: '' });
    };
    if (line.length || r.numbers || q === '1') {
      // auch «1.» und «1.e»: hier fängt jemand an zu tippen
      if (id >= 0) {
        if (!rest) {
          if (P[id][1] >= 0) put(id, () => line.slice());
          if (code && q[0] < 'a') byCode();
          all(from(id), line, ANY);
          byCode();
        } else {
          if (/^\S{1,5}$/.test(rest)) {
            const keys = sanKeys(rest);
            const { KEY, Z, out: first } = index();
            const ways = new Set();
            const map = from(id);
            for (let k = first[id]; k < first[id + 1]; k++) {
              if (keys.some((s) => KEY[k].startsWith(s))) ways.add(Z[k]);
            }
            if (ways.size) all(map, line, ANY, (x) => ways.has(map.first[x]));
          }
          words(from(id), line, rest);
        }
      }
      if (!out.length && rest) words(from(0), [], q.slice(0, 300));
      if (!out.length && r.last && (!rest || r.numbers > 1)) {
        put(r.last.id, () => line.slice(0, r.last.ply));
      } // neben der Karte: der letzte bekannte Name
      return out;
    }
    if (code) byCode();
    else words(from(0), [], q.slice(0, 300));
    return out;
  }

  return { search, parse, encode, decode, pgn };
}

export const Library = { create };
