// Prüft data/evals.json und src/engine.js.   node test/engine.test.js
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { spawn } from 'node:child_process';
import { Data } from '../src/chess/openings.js';
import { Engine } from '../src/chess/engine.js';
const ROOT = path.resolve(import.meta.dirname, '..');
const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/atlas.json'), 'utf8'));
const { P } = json;
const raw = fs.readFileSync(path.join(ROOT, 'data/evals.json'), 'utf8');
const evals = JSON.parse(raw);
const D = Data.create(json, Chess);

let failed = 0;
const test = async (title, fn) => {
  const t = process.hrtime.bigint();
  let note = '';
  try {
    note = (await fn()) || '';
  } catch (e) {
    failed++;
    process.exitCode = 1;
    console.log(`FEHLER  ${title}\n${e.stack || e}`);
    return;
  }
  console.log(
    `ok  ${title}${note ? `  [${note}]` : ''}  ${(
      Number(process.hrtime.bigint() - t) / 1e6
    ).toFixed(0)} ms`,
  );
};
const L = (s) => (s ? s.split(' ') : []);
const none = () => {
  throw new Error('Die Engine darf hier nicht starten');
};
const make = (o = {}) => Engine.create({ evals, data: D, Chess, start: none, onUpdate() {}, ...o });
const E = make();
const last = (s) => E.ratings(L(s)).pop();
const grades = (s) => E.ratings(L(s)).map((r) => r && r.grade);
const edges = P.map((p) =>
  p[4]
    ? p[4].split(' ').map((e) => {
        const [san, to] = e.split(':');
        return { san, to: +to };
      })
    : [],
);
const paths = [[]];
(function visit(id) {
  for (const { san, to } of edges[id]) {
    if (!paths[to]) {
      paths[to] = [...paths[id], san];
      visit(to);
    }
  }
})(0);
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const n = (id, k) => ABC.indexOf(evals.pos[4 * id + k]);
const score = (id) => n(id, 0) * 64 + n(id, 1) - 2048;
const field = (v) => 'abcdefgh'[v & 7] + ((v >> 3) + 1); // eigene Gegenrechnung der Ablage

(async () => {
  await test('Vollständigkeit und Grösse', () => {
    assert.strictEqual(P.length, 8059);
    assert.strictEqual(evals.pos.length, 4 * P.length);
    assert(/^[\w-]+$/.test(evals.pos));
    assert(!raw.includes('<'));
    assert(/^Stockfish \d+/.test(evals.engine));
    assert(evals.depth >= 14 && evals.deep > evals.depth);
    assert(raw.length < 80 * 1024);
    return `${evals.engine}, Tiefe ${evals.depth} und ${evals.deep}, ${(raw.length / 1024).toFixed(
      1,
    )} KB`;
  });

  await test('alle Stellungen: bester Zug legal, Vorzeichen aus Sicht von Weiss', () => {
    const g = new Chess();
    const seen = new Set([0]);
    let mates = 0;
    let ends = 0;
    let same = 0;
    let clear = 0;
    const visit = (id) => {
      const v = score(id);
      const from = field(n(id, 2));
      const to = field(n(id, 3));
      assert(Math.abs(v) <= 2047);
      if (from === to) {
        ends++;
        assert(!g.moves().length);
        assert.strictEqual(v, 0);
      } else {
        const m = g.move({ from, to, promotion: evals.promo[id] || 'q' });
        assert(m, `${g.fen()} ${from}${to}`);
        if (v === (m.color === 'w' ? 1901 : -1901)) {
          mates++;
          assert(g.in_checkmate(), g.fen());
        }
        const next = D.find(g);
        if (next >= 0 && Math.abs(v) > 100 && !g.in_checkmate()) {
          clear++;
          if (v * score(next) > 0) same++;
        }
        g.undo();
      } // der beste Zug kippt die Bewertung nicht
      for (const { san, to } of edges[id]) {
        if (!seen.has(to)) {
          seen.add(to);
          g.move(san);
          visit(to);
          g.undo();
        }
      }
    };
    visit(0);
    assert(mates > 0 && clear > 200 && same / clear > 0.98, `${same}/${clear}`);
    return `${mates}× Matt in 1 stimmt, ${ends} Endstellungen, nach dem besten Zug ${same} von ${
      clear
    } mit gleichem Vorzeichen`;
  });

  await test('jeder Weg hat ein Urteil, der beste Zug gilt immer als best, Hauptwege selten als schlecht', () => {
    const count = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    const main = { ...count };
    const weight = (to) => P[to][3] + (P[to][1] >= 0 ? 1 : 0);
    let ways = 0;
    const seen = new Set([0]);
    const line = [];
    const f = new Chess();
    const visit = (id) => {
      const e = edges[id];
      const g = E.routes(
        line,
        e.map((x) => x.san),
      );
      const head = e.reduce((a, x, i) => (a < 0 || weight(x.to) > weight(e[a].to) ? i : a), -1);
      g.forEach((x, i) => {
        assert(x in count, line.join(' '));
        count[x]++;
        ways++;
        if (i === head) main[x]++;
      });
      const m = f.move({
        from: field(n(id, 2)),
        to: field(n(id, 3)),
        promotion: evals.promo[id] || 'q',
      });
      if (m) {
        const on = D.find(f) >= 0;
        f.undo();
        if (on) {
          assert.strictEqual(E.routes(line, [m.san])[0], 'best', `${line.join(' ')} ${m.san}`);
        }
      }
      for (const { san, to } of e) {
        if (!seen.has(to)) {
          seen.add(to);
          line.push(san);
          f.move(san);
          visit(to);
          line.pop();
          f.undo();
        }
      }
    };
    visit(0);
    const heads = edges.filter((e) => e.length).length;
    const bad = main.inaccuracy + main.mistake + main.blunder;
    assert(bad / heads < 0.06, `${bad}/${heads}`);
    return `${ways} Wege ${JSON.stringify(count)}, Hauptwege ${bad} von ${heads} unter good`;
  });

  await test('bekannte Beispiele', () => {
    const fool = E.ratings(L('f3 e5 g4 Qh4#'));
    assert.deepStrictEqual(fool[3], { grade: 'best', score: { mate: 0 }, best: null });
    assert.strictEqual(fool[2].grade, 'blunder');
    assert.deepStrictEqual(fool[2].score, { mate: -1 });
    assert(fool[2].best);
    assert.notStrictEqual(fool[0].grade, 'best');
    assert(fool[0].score.cp < 0);
    for (const s of [
      'e4',
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O',
      'd4 d5 c4 e6 Nc3 Nf6',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
      'e4 c6 d4 d5',
    ]) {
      for (const g of grades(s)) assert(g === 'best' || g === 'good', `${s} ${grades(s)}`);
    }
    for (const l of D.LINES) {
      for (const g of E.ratings(l.moves)) assert(g.grade === 'best' || g.grade === 'good', l.name);
    }
    for (const s of ['e4 e5 Ke2', 'e4 e5 Nf3 f6', 'g4']) {
      assert(!['best', 'good'].includes(last(s).grade), `${s} ${last(s).grade}`);
    }
    assert(last('e4 e5 Ke2').score.cp < 0);
    assert(last('e4 e5 Nf3 f6').score.cp > 50);
    const r = E.ratings(L('e4 e5 Ke2')).pop();
    assert(
      new Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')
        .moves()
        .includes(r.best),
    );
    return `1. f3 ${fool[0].grade}, 2. g4 ${fool[2].grade}, 2. Ke2 ${r.grade} (besser ${r.best})`;
  });

  await test('Form, Zwischenspeicher, Sprünge in der Zugfolge', () => {
    const line = L('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6');
    const all = E.ratings(line);
    assert.deepStrictEqual(E.ratings([]), []);
    assert.strictEqual(all.length, 10);
    for (const r of all) {
      assert.deepStrictEqual(Object.keys(r).sort(), ['best', 'grade', 'score']);
      assert.strictEqual(r.best === null, r.grade === 'best');
      assert(Number.isInteger(r.score.cp));
    }
    E.routes(line.slice(0, 3), ['d6', 'Nc6', 'e6']);
    assert.deepStrictEqual(E.ratings(line), all); // Kürzen und Verlängern
    E.ratings(L('d4 d5'));
    assert.deepStrictEqual(E.ratings(line), all);
    assert.deepStrictEqual(make().ratings(line), all);
    assert.deepStrictEqual(E.ratings(L('e4 c5 Nf3 h5')).map(Boolean), [true, true, true, false]);
    assert.deepStrictEqual(E.routes(L('e4 c5 Nf3 h5'), ['d4']), [null]);
    assert.throws(() => E.ratings(L('e4 Ke2')), /Illegal move Ke2/);
    assert.deepStrictEqual(E.ratings(line), all);
    E.follow(line);
    E.follow(null);
  }); // alles bekannt: start() wird nicht gerufen

  /* ---------- Live-Engine: Protokoll mit einem nachgestellten Worker ---------- */
  const tick = () => new Promise((r) => setTimeout(r, 1));
  const material = (fen) =>
    [...fen.split(' ')[0]].reduce(
      (s, c) =>
        s + ({ p: 1, n: 3, b: 3, r: 5, q: 9 }[c.toLowerCase()] || 0) * (c < 'a' ? 100 : -100),
      0,
    );
  const MULTI = /^setoption name MultiPV value (\d+)/;
  class Fake {
    constructor() {
      Fake.last = this;
      Fake.all++;
      this.log = [];
      this.goes = [];
      this.busy = false;
      this.pv = 1;
    }
    say(...l) {
      setTimeout(() => l.forEach((data) => this.onmessage({ data })), 0);
    }
    postMessage(s) {
      this.log.push(s);
      if (s === 'uci') this.say('id name Fake', 'uciok');
      else if (s === 'isready') this.say('readyok');
      else if (MULTI.test(s)) {
        (assert(!this.busy, 'Option während einer Suche'), (this.pv = +MULTI.exec(s)[1]));
      } else if (s.startsWith('position fen')) {
        ((this.fen = s.slice(13)), assert(!this.busy, 'neue Stellung während einer Suche'));
      } else if (s.startsWith('position startpos moves')) {
        assert(!this.busy);
        const g = new Chess();
        for (const u of s.split(' ').slice(3)) {
          assert(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }), u);
        }
        this.fen = g.fen();
      } else if (s.startsWith('go')) {
        assert(!this.busy);
        this.busy = true;
        this.goes.push({ go: s, fen: this.fen, pv: this.pv });
        if (Fake.auto) this.answer();
      } else if (s === 'stop' && this.busy) this.answer();
    }
    answer() {
      this.busy = false;
      const g = new Chess(this.fen);
      const all = g.moves({ verbose: true });
      const u = (m) => m.from + m.to + (m.promotion || '');
      const s = material(this.fen) * (g.turn() === 'w' ? 1 : -1);
      this.say(
        ...all
          .slice(0, this.pv)
          .flatMap((m, i) =>
            [1, 2, 3].map(
              (d) =>
                `info depth ${d} seldepth 3 multipv ${i + 1} score cp ${s - i} nodes 1 pv ${u(
                  m,
                )} x`,
            ),
          ),
        'info depth 10 score cp 9999 lowerbound pv x',
        `bestmove ${u(all[0])}`,
      );
    }
    terminate() {
      this.gone = true;
    }
  }
  Fake.all = 0;
  Fake.auto = true;
  globalThis.Worker = Fake;
  const seen = () => Fake.last.goes.filter((x) => x.go.includes('depth 16')).map((x) => x.fen); // nur Bewertungen
  const live = (o = {}) => {
    const c = { asked: 0, ups: 0 };
    c.E = make({
      start: () => {
        c.asked++;
        return Promise.resolve(new Worker());
      },
      onUpdate: () => c.ups++,
      ...o,
    });
    return c;
  };
  const until = async (f) => {
    for (let i = 0; i < 5000 && !f(); i++) await tick();
    assert(f(), 'Zeit abgelaufen');
  };

  await test('Live: letzter Zug zuerst, jede Stellung einmal, Vorzeichen, kein Rechnen bei Matt', async () => {
    const c = live();
    const line = L('e4 e5 Bc4 a6 Qh5 a5 Qxf7#');
    c.E.follow(L('e4 e5'));
    c.E.follow(L('e4 e5'), 1);
    await tick();
    assert.strictEqual(c.asked, 0);
    assert.strictEqual(c.E.ratings(line)[6].score.mate, 0);
    c.E.follow(line);
    await until(() => c.E.ratings(line).every(Boolean));
    const g = new Chess();
    const fens = [g.fen(), ...line.map((m) => (g.move(m), g.fen()))];
    const order = seen().map((f) => fens.indexOf(f));
    assert.strictEqual(c.asked, 1);
    assert(c.ups && c.ups < order.length);
    assert.strictEqual(order[0], 6);
    assert(!order.includes(7));
    assert.strictEqual(new Set(order).size, order.length);
    c.E.follow(line);
    await tick();
    assert.strictEqual(seen().length, order.length); // nichts doppelt
    const w = L('e4 a5 Bc4 h5 Bxf7+');
    c.E.follow(w);
    await until(() => c.E.ratings(w).every(Boolean));
    assert.deepStrictEqual(c.E.ratings(w)[4].score, { cp: 100 });
    return `Reihenfolge ${order.join(', ')}`;
  });

  await test('Live: neue Zugfolge hält die alte Suche an, veraltete Antwort zählt nicht', async () => {
    Fake.auto = false;
    const c = live();
    const a = L('a4 a5 h4 h5 Rh3');
    const b = L('h4 h5 a4 a5 Ra3 Ra6');
    c.E.follow(a);
    await until(() => Fake.last.busy);
    const f = Fake.last;
    const first = f.fen;
    c.E.follow(b);
    assert.strictEqual(f.log[f.log.length - 1], 'stop');
    await until(() => f.busy);
    assert.notStrictEqual(f.fen, first);
    assert.strictEqual(c.ups, 0);
    assert.strictEqual(c.E.ratings(a)[4], null);
    c.E.follow(b.concat('b3'));
    assert.strictEqual(f.log.filter((s) => s === 'stop').length, 1); // die laufende Suche wird noch gebraucht
    c.E.follow(null);
    assert.strictEqual(f.log.filter((s) => s === 'stop').length, 2);
    await tick();
    await tick();
    assert(!f.busy);
    assert.strictEqual(c.ups, 0);
    Fake.auto = true;
    c.E.follow(a);
    await until(() => c.E.ratings(a).every(Boolean));
    assert.strictEqual(c.asked, 1);
  });

  await test('Live: Ausfall bleibt still', async () => {
    const c = live({
      start: () => {
        c.asked++;
        return Promise.reject(new Error('weg'));
      },
    });
    const line = L('a4 a5 Ra3 h5');
    for (let i = 0; i < 4; i++) {
      c.E.follow(line);
      await tick();
      await tick();
    }
    assert.strictEqual(c.asked, 2);
    assert.strictEqual(c.E.ratings(line)[3], null);
    const d = live();
    const n = Fake.all;
    Fake.auto = false;
    d.E.follow(line);
    await until(() => Fake.all > n && Fake.last.busy);
    let quiet = false;
    Fake.last.onerror({
      preventDefault() {
        quiet = true;
      },
    });
    assert(quiet && Fake.last.gone);
    Fake.auto = true;
    d.E.follow(line);
    await until(() => d.E.ratings(line).every(Boolean));
    assert.strictEqual(d.asked, 2);
  });

  await test('Live: Knoten statt Zeit, der Zug auf dem Brett zuerst, dann die Nachbarn', async () => {
    const c = live();
    const line = L('a4 a5 h4 h5 Rh3 Rh6 Rb3 Rb6 Rg3 Rg6 Rc3 Rc6 Rd3 Rd6');
    c.E.follow(line, 8);
    await until(() => c.E.ratings(line).every(Boolean));
    const g = new Chess();
    const fens = [g.fen(), ...line.map((m) => (g.move(m), g.fen()))];
    const order = seen().map((f) => fens.indexOf(f));
    assert.deepStrictEqual(order.slice(0, 6), [8, 7, 9, 6, 10, 5]);
    assert(Fake.last.goes.every((x) => /^go depth 16 nodes \d+ movetime \d+$/.test(x.go)));
    // Ein Schritt zurück: Was gerade läuft, muss dem Urteil zum neuen Zug weichen. Wird es dafür gebraucht, läuft es weiter
    Fake.auto = false;
    const d = live();
    const n = Fake.all;
    d.E.follow(line, 14);
    await until(() => Fake.all > n && Fake.last.busy);
    const f = Fake.last;
    const stops = () => f.log.filter((s) => s === 'stop').length;
    assert.strictEqual(f.fen, fens[14]);
    d.E.follow(line, 14);
    assert.strictEqual(stops(), 0);
    d.E.follow(line, 13);
    assert.strictEqual(stops(), 1);
    await until(() => f.busy);
    assert.strictEqual(f.fen, fens[13]);
    d.E.follow(line, 14);
    assert.strictEqual(stops(), 1);
    d.E.follow(null);
    Fake.auto = true;
    return `Reihenfolge ${order.join(', ')}`;
  });

  /* ---------- Lange Partien ---------- */
  let dice = 5;
  const roll = () =>
    (dice = (Math.imul(dice ^ (dice >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 2 ** 32;
  const long = (n) => {
    const g = new Chess();
    const l = [];
    while (l.length < n && !g.game_over()) {
      let m = g.moves();
      const q = m.filter((x) => !/x/.test(x));
      m = q.length && roll() < 0.85 ? q : m;
      const s = m[Math.floor(roll() * m.length)];
      g.move(s);
      l.push(s);
    }
    return l.length < n ? long(n) : l;
  };

  await test('Züge rasch nachspielen: gleich wie chess.js, auch bei Mehrdeutigem und Falschem', () => {
    let n = 0;
    for (let k = 0; k < 2; k++) {
      const g = new Chess();
      for (const san of long(100)) {
        const fen = g.fen();
        const all = g.moves();
        for (const s of [
          ...all.filter((_, i) => i % 5 === n % 5),
          'Ke2',
          'Nf3',
          'exd5',
          'O-O',
          'Qh5',
          'e8=Q',
          'e8',
          'Rd1',
          'Unsinn',
          '',
        ]) {
          const a = new Chess(fen);
          const b = new Chess(fen);
          assert.deepStrictEqual(Engine.put(a, s), b.move(s), `${fen} ${s}`);
          assert.strictEqual(a.fen(), b.fen());
          n++;
        }
        g.move(san);
      }
    }
    return `${n} Züge`;
  });

  await test('Ende der Partie wie in chess.js: Matt, Patt, Wiederholung, 50 Züge, zu wenig Material', async () => {
    const ends = {
      'e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#': 'mate',
      'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8': 'draw',
      'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6': 'draw',
    }; // Patt nach zehn Zügen
    for (const [s, end] of Object.entries(ends)) {
      const g = new Chess();
      for (const m of L(s)) assert(g.move(m), m);
      assert(g.game_over());
      assert.strictEqual(g.in_checkmate(), end === 'mate');
      assert.strictEqual(await live().E.play(L(s), 3), null, s);
      const r = E.ratings(L(s)).pop();
      if (end === 'mate') assert.deepStrictEqual(r.score, { mate: 0 });
    }
    const c = live();
    const d = L(Object.keys(ends)[1]);
    c.E.follow(d);
    await until(() => c.E.ratings(d).every(Boolean));
    assert.deepStrictEqual(c.E.ratings(d)[7].score, { cp: 0 });
  });

  await test('Lange Partie: nichts blockiert, Rückmeldungen gebündelt, Speicher begrenzt', async () => {
    const ms = (fn) => {
      const t = process.hrtime.bigint();
      fn();
      return Number(process.hrtime.bigint() - t) / 1e6;
    };
    const line = long(200);
    assert.strictEqual(line.length, 200);
    const c = live({ keep: 300 });
    const a = ms(() => c.E.ratings(line));
    const b = ms(() => c.E.follow(line, 100));
    const again = ms(() => c.E.ratings(line));
    const k = process.env.CI ? 4 : 1;
    assert(a < 50 * k && b < 10 * k && again < 2 * k, [a, b, again].join(' '));
    await until(() => c.E.ratings(line).every(Boolean));
    const g = new Chess();
    line.slice(0, 99).forEach((m) => g.move(m));
    assert.strictEqual(seen()[1], g.fen());
    g.move(line[99]);
    assert.strictEqual(seen()[0], g.fen());
    assert(c.ups >= 3 && c.ups < 20, `${c.ups} Rückmeldungen`);
    const n = seen().length;
    c.E.follow(line, 60);
    await tick();
    assert.strictEqual(seen().length, n); // Urteile bleiben, auch wenn die Stellung vergessen ist
    const two = long(200);
    const all = async (l) => {
      c.E.follow(l);
      await until(() => c.E.ratings(l).every(Boolean));
    };
    await all(two);
    const m = seen().length;
    assert(m > n + 190);
    await all(two.slice(0, 150));
    assert.strictEqual(seen().length, m);
    await all(line);
    assert(seen().length > m + 90); // das Älteste ist vergessen und wird neu gerechnet
    return `ratings ${a.toFixed(1)}, follow ${b.toFixed(1)}, wiederholt ${again.toFixed(2)} ms, ${
      c.ups
    } Rückmeldungen für ${n} Stellungen`;
  });

  /* ---------- Gegner ---------- */
  const quick = (o) => live({ calm: 0, ...o });
  await test('Gegner: Vorrang, Optionen nur für seine Suche, Bewertungen danach weiter', async () => {
    const c = quick();
    const line = L('a4 a5 h4 h5 Rh3 Rh6 Rb3 Rb6');
    Fake.auto = false;
    const n = Fake.all;
    c.E.follow(line);
    await until(() => Fake.all > n && Fake.last.busy);
    const f = Fake.last;
    for (const [level, pv] of [
      [1, 256],
      [2, 256],
      [3, 1],
    ]) {
      const p = c.E.play(line, level);
      await until(() => f.goes[f.goes.length - 1].go.indexOf('depth 16') < 0 && f.busy);
      const go = f.goes[f.goes.length - 1];
      assert.strictEqual(go.pv, pv);
      assert.strictEqual(
        go.fen,
        (() => {
          const g = new Chess();
          line.forEach((m) => g.move(m));
          return g.fen();
        })(),
      );
      assert(+/movetime (\d+)/.exec(go.go)[1] <= 1000);
      f.answer();
      const san = await p;
      assert(new Chess(go.fen).moves().includes(san), san);
      await until(() => f.busy);
      assert(/depth 16/.test(f.goes[f.goes.length - 1].go));
    }
    Fake.auto = true;
    f.answer();
    await until(() => c.E.ratings(line).every(Boolean));
    assert(
      f.goes.every((x) => !/depth 16/.test(x.go) || x.pv === 1),
      'MultiPV wirkt in die Bewertung',
    );
    assert.strictEqual(c.asked, 1);
    assert.strictEqual(f.log.filter((s) => s === 'stop').length, 3);
  });

  await test('Gegner: verworfen, abgelöst, ohne Engine, Partie zu Ende', async () => {
    const c = quick();
    const line = L('a4 a5 h4');
    Fake.auto = false;
    const n = Fake.all;
    let p = c.E.play(line, 1);
    c.E.cancel();
    c.E.cancel();
    assert.strictEqual(await p, null);
    p = c.E.play(line, 1);
    await until(() => Fake.all > n && Fake.last.busy);
    const f = Fake.last;
    const q = c.E.play(line, 3);
    assert.strictEqual(await p, null);
    assert.strictEqual(f.log[f.log.length - 1], 'stop');
    await until(() => f.busy);
    assert.strictEqual(f.pv, 1);
    f.answer();
    assert(await q);
    assert.strictEqual(await c.E.play(line, 0), null);
    assert.strictEqual(await c.E.play(L('f3 e5 g4 Qh4#'), 2), null);
    const slow = live({ calm: 200 });
    const r = slow.E.play(line, 3);
    Fake.auto = true;
    await until(() => Fake.last.goes.length);
    await tick();
    await tick();
    slow.E.cancel();
    assert.strictEqual(await r, null); // schon gerechnet, aber noch nicht gezogen
    const dead = quick({ start: () => Promise.reject(new Error('weg')) });
    assert.strictEqual(await dead.E.play(line, 2), null);
    assert.strictEqual(await dead.E.play(line, 3), null);
    Fake.auto = false;
    const k = Fake.all;
    const e = quick();
    const s = e.E.play(line, 2);
    await until(() => Fake.all > k && Fake.last.busy);
    Fake.auto = true;
    Fake.last.onerror({ preventDefault() {} });
    assert(await s);
    assert.strictEqual(e.asked, 2);
  }); // zweiter Versuch

  await test('Gegner: übersieht, was hinter seinem Blick liegt, aber nicht wahllos', () => {
    const { choose, FOES } = Engine;
    const [, one, two] = FOES;
    const many = (sans, scores, foe, past = [], N = 2000) => {
      const g = new Chess();
      sans.forEach((s) => past.push(g.move(s)));
      const moves = g.moves({ verbose: true });
      const t = new Map(moves.map((m) => [m.from + m.to + (m.promotion || ''), scores(m)]));
      const n = {};
      for (let i = 0; i < N; i++) {
        const s = choose(moves, t, foe, past, g.fen().split(' ')[0], roll);
        n[s] = (n[s] || 0) + 1;
      }
      return (k) => ((n[k] || 0) / N) * 100;
    };
    const cp = (...a) => [, ...a.map((x) => [false, x])];
    const flat = () => cp(0, 0, 0, 0, 0, 0, 0);
    // 4… Nd4 5. Nxe5 Qg5: Nxf7 gewinnt auf den ersten Blick und verliert auf den dritten
    const trap = (m) =>
      m.san === 'Nxf7'
        ? cp(270, -17, -122, -512, -400, -421, -437)
        : m.san === 'Bxf7+'
          ? cp(211, 146, 146, 76, 31, 34, 30)
          : cp(-300, -300, -300, -300, -300, -300, -300);
    const line = L('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5');
    const a = many(line, trap, one);
    const b = many(line, trap, two);
    assert(a('Nxf7') > 15 && a('Nxf7') < 75, a('Nxf7'));
    assert(b('Nxf7') < 8, b('Nxf7'));
    assert(a('Nxf7') + a('Bxf7+') > 97);
    // eine Figur, die sofort verloren geht, stellt niemand ein; Matt in einem Zug sehen alle meistens
    const hang = (m) => (m.san === 'Ba6' ? cp(-700, -700, -700, -700, -700, -700, -700) : flat());
    for (const f of [one, two]) assert.strictEqual(many(L('e4 e5'), hang, f)('Ba6'), 0);
    const mate = (m) => (m.san === 'Qxf7#' ? [, ...Array(7).fill([true, 1])] : flat());
    const k = [one, two].map((f) => many(L('e4 e5 Qh5 Nc6 Bc4 Nf6'), mate, f)('Qxf7#'));
    assert(k[0] > 75 && k[0] < 95 && k[1] > 95, k.join(' '));
    // Aussetzer: den Läufer quer über das Brett übersieht er, den Springer daneben nie
    const late = (san, back) => (m) =>
      m.san === san ? [, ...Array(7).fill([false, -700, back])] : flat();
    const blink = (san, back) => many(L('e4 e5 d3 d6'), late(san, back), { ...one, slip: 1 })(san);
    const far = blink('Qg4', 'c8g4');
    const next = blink('Bh6', 'g8h6');
    assert(far > 0 && far < 20, far);
    assert.strictEqual(next, 0);
    const up = many(
      L('a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6'),
      (m) => (m.promotion ? cp(900, 900, 900, 900, 900, 900, 900) : flat()),
      one,
    );
    assert.strictEqual(Math.round(up('bxa8=Q') + up('b8=Q')), 100); // verwandelt wird in eine Dame
    // gleichwertige Züge: abwechslungsreich, aber natürlich
    const free = many(L('e4 e5'), flat, one);
    assert(free('Nf3') > free('Ke2') && free('Nf3') > free('Rh3'));
    assert(
      ['Nf3', 'Nc3', 'Bc4', 'd4', 'd3'].filter((s) => free(s) > 2).length > 2,
      JSON.stringify(['Nf3', 'Nc3', 'Bc4', 'd4', 'd3'].map(free)),
    );
    return `Falle: Stufe 1 ${a('Nxf7').toFixed(0)} %, Stufe 2 ${b('Nxf7').toFixed(
      0,
    )} %, Matt in 1 ${k.map((x) => `${x.toFixed(0)} %`).join(' und ')}`;
  });

  /* ---------- Die echte Engine, als eigener Prozess statt im Worker ---------- */
  await test('Echte Engine: legale Züge auf allen Stufen, rechtzeitig, und die Urteile bleiben gleich', async () => {
    const kids = [];
    globalThis.Worker = class {
      constructor() {
        const p = (this.p = spawn(
          process.execPath,
          [path.join(ROOT, 'vendor/stockfish/stockfish-19-lite-single.js')],
          { stdio: ['pipe', 'pipe', 'ignore'] },
        ));
        kids.push(p);
        let buf = '';
        p.stdout.on('data', (d) => {
          const l = (buf + d).split('\n');
          buf = l.pop();
          l.forEach((x) => this.onmessage({ data: x.trim() }));
        });
      }
      postMessage(s) {
        this.p.stdin.write(`${s}\n`);
      }
      terminate() {
        this.p.kill();
      }
    };
    try {
      const wait = async (c, l) => {
        for (let i = 0; i < 2000 && !c.E.ratings(l).every(Boolean); i++) {
          await new Promise((r) => setTimeout(r, 10));
        }
        return c.E.ratings(l);
      };
      const line = L('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2');
      const g = new Chess();
      line.forEach((m) => g.move(m));
      const a = live();
      const b = live();
      const times = [];
      a.E.follow(line);
      const pure = await wait(a, line);
      b.E.follow(line);
      for (const level of [1, 2, 3, 1]) {
        const t = Date.now();
        const san = await b.E.play(line, level);
        times.push(Date.now() - t);
        assert(g.moves().includes(san), `${level} ${san}`);
        b.E.follow(line, 8);
      }
      assert.deepStrictEqual(await wait(b, line), pure);
      assert.strictEqual(pure[8].grade, 'blunder'); // auch zwischen den Zügen des Gegners dasselbe Urteil
      assert(
        times.every((t) => t >= 450 && t < (process.env.CI ? 6000 : 2500)),
        times.join(' '),
      );
      assert.strictEqual(await b.E.play(L('f3 e5 g4'), 3), 'Qh4#');
      return `Antwort nach ${times.join(', ')} ms`;
    } finally {
      kids.forEach((p) => p.kill());
      globalThis.Worker = Fake;
    }
  });

  await test('entschiedene Stellungen: Matt zugelassen, Matt verpasst, Material verschenkt', () => {
    const f = Engine.floor;
    const c = (cp) => ({ cp });
    const m = (mate) => ({ mate });
    let n = 0;
    for (const [want, ...a] of [
      [3, c(-840), m(-1), 1],
      [3, c(840), m(1), -1],
      [2, c(-1500), m(-1), 1],
      [4, c(840), m(-1), 1],
      [4, c(100), m(-3), 1],
      [1, c(-1500), m(-9), 1], // Matt zugelassen
      [2, m(1), m(3), 1],
      [1, m(4), m(5), 1],
      [0, m(4), m(3), 1],
      [2, m(1), c(1240), 1],
      [4, m(2), c(300), 1],
      [4, m(2), c(0), 1],
      [0, m(3), m(3), 1, true], // Matt verpasst
      [2, m(-6), m(-1), 1],
      [2, m(-2), m(-1), 1],
      [0, m(-1), m(-1), 1],
      [1, m(-6), m(-4), 1],
      [0, m(-4), m(-4), 1],
      [2, c(2740), c(1060), 1],
      [2, c(-800), c(-1500), 1],
      [1, c(1000), c(750), 1],
      [0, c(30), c(-20), 1],
      [0, c(900), c(1000), 1],
    ]) {
      assert.strictEqual(f(...a), want, JSON.stringify(a));
      n++;
    }
    return `${n} Fälle`;
  });

  await test('Tempo', () => {
    const ms = (fn) => {
      const t = process.hrtime.bigint();
      fn();
      return Number(process.hrtime.bigint() - t) / 1e6;
    };
    const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    const top = (a) => a.sort((x, y) => x - y)[Math.floor(a.length * 0.95)];
    const X = make();
    const step = [];
    const again = [];
    const ways = [];
    for (const line of paths.filter((_, i) => i % 80 === 7)) {
      for (let k = 1; k <= line.length; k++) {
        const l = line.slice(0, k);
        const sans = D.describe(l).routes.map((r) => r.san);
        step.push(ms(() => X.ratings(l)));
        if (sans.length) ways.push(ms(() => X.routes(l, sans)));
        again.push(ms(() => X.ratings(l)));
      }
    }
    const start = ms(() => make());
    assert(med(step) < 3 && med(again) < 1 && med(ways) < 10);
    return `create ${start.toFixed(1)}, ratings pro Zug ${med(step).toFixed(2)} (95 % ${top(
      step,
    ).toFixed(1)}), wiederholt ${med(again).toFixed(3)}, routes ${med(ways).toFixed(2)} (95 % ${top(
      ways,
    ).toFixed(1)})`;
  });

  console.log(failed ? `${failed} FEHLGESCHLAGEN` : 'alle bestanden');
})();
