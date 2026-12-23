// Prüft die fertige index.html im Browser:  node test/e2e.js [start|najdorf|rochade|bauern|matt|text|bewertung|decke|suche|partie|gegner|tempo|datei]   (ohne Angabe: alles)
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { open } from './browser.js';
const SHOTS = path.join(import.meta.dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const ALLOWED =
  /^(Arcline|Starting position|Off the map|End of the line|Checkmate|Draw|[A-E]\d\d|[a-h1-8]|Main line|Best move|Good move|Inaccuracy|Mistake|Blunder|Best: \S+|[+\u2212]?\d+\.\d|\u2212?M\d+|\?!|\?\??)$/;
const PART = process.argv[2];
const on = (p) => !PART || PART === p;
(async () => {
  const a = await open({ width: 1440, height: 900, file: PART === 'datei' });
  const { page } = a;
  const app = (f, x) => page.evaluate(f, x);
  await app(() => Arcline.app.ready);
  const free = () => page.waitForFunction(() => !Arcline.app.state.busy, null, { timeout: 60000 });
  const snap = () =>
    app(() => ({
      name: document.querySelector('.card__name').textContent,
      eco: document.querySelector('.card__eco').textContent,
      note: document.querySelector('.card__note').textContent,
      moves: document.querySelector('.card__moves').textContent.replace(/\u00a0/g, ' '),
      routes: [...document.querySelectorAll('.card__routes li:not([hidden]) .route__san')].map(
        (e) => e.textContent,
      ),
      fen: Arcline.app.state.game.fen(),
    }));
  const playAll = async (line) => {
    await app(() => Arcline.app.load([], 0));
    for (const s of line.split(' ')) assert(await app((s) => Arcline.app.play(s), s), s);
  };
  // Figuren am Brett gegen chess.js
  const same = () =>
    app(() => {
      const { P, state } = Arcline.app;
      for (const f of 'abcdefgh') {
        for (const r of '12345678') if (!!state.game.get(f + r) !== !!P.at(f + r)) return f + r;
      }
      return '';
    });
  const ok = (n, x = '') => console.log(`ok  ${n}${x ? `  [${x}]` : ''}`);

  let v = await snap();
  if (on('start')) {
    assert.deepEqual(
      [v.eco, v.name, v.routes[0], v.moves],
      ['B27', 'Sicilian Defense', 'd6', '1. e4 c5 2. Nf3'],
    );
    ok('Start', `${v.eco} ${v.name} → ${v.routes.join(', ')}`);
  }

  if (on('najdorf')) {
    await page.click('.icon-btn[aria-label="Openings"]');
    await page.click('.menu__item >> text=Najdorf Sicilian');
    await page.waitForTimeout(100);
    await free();
    v = await snap();
    assert.deepEqual([v.eco, v.name], ['B90', 'Sicilian Defense: Najdorf Variation']);
    assert.equal(await same(), '');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(SHOTS, 'najdorf.png') });
    ok('Najdorf über das Menü', `${v.eco} ${v.name} | ${v.moves}`);
  }

  const cases = {
    'Rochade kurz': [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O',
      { g1: 'wk', f1: 'wr', g8: 'bk', f8: 'br' },
      ['e1', 'h1', 'e8', 'h8'],
    ],
    'Rochade lang': [
      'd4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O',
      { c1: 'wk', d1: 'wr', c8: 'bk', d8: 'br' },
      ['e1', 'a1', 'e8', 'a8'],
    ],
    'En passant': ['e4 a6 e5 d5 exd6', { d6: 'wp' }, ['d5', 'e5']],
    Umwandlung: ['a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=Q', { a8: 'wq' }, ['b7']],
    Matt: ['f3 e5 g4 Qh4#', { h4: 'bq' }, ['d8']],
  };
  const partOf = (n) => (/Roch/.test(n) ? 'rochade' : n === 'Matt' ? 'matt' : 'bauern');
  for (const [n, [line, here, gone]] of Object.entries(cases)) {
    if (!on(partOf(n))) continue;
    await playAll(line);
    const g = await app(() =>
      Object.fromEntries(
        [...'abcdefgh']
          .flatMap((f) => [...'12345678'].map((r) => f + r))
          .map((q) => [q, Arcline.app.state.game.get(q)])
          .filter((x) => x[1])
          .map(([q, p]) => [q, p.color + p.type]),
      ),
    );
    for (const q in here) assert.equal(g[q], here[q], `${n} ${q}`);
    for (const q of gone) assert(!g[q], `${n} ${q}`);
    assert.equal(await same(), '', n);
    v = await snap();
    if (n === 'Matt') assert.equal(v.note, 'Checkmate');
    await page.waitForTimeout(1200);
    await page.screenshot({
      path: path.join(SHOTS, `fall-${n.replace(/ /g, '-').toLowerCase()}.png`),
    });
    ok(n, v.moves + (v.note ? ` | ${v.note}` : ''));
  }

  // Bewertung: auf der Karte sofort, daneben live gerechnet. «datei» prüft dasselbe per file://
  if (on('bewertung') || PART === 'datei') {
    const rated = () =>
      app(() => [
        document.querySelector('.card__body').innerText.replace(/\s+/g, ' '),
        0,
        Arcline.app.E.ratings(Arcline.app.state.line).map((r) => r && r.grade),
      ]);
    await app(() => Arcline.app.load(['f3', 'e5', 'g4']));
    let r = await rated();
    assert.equal(r[2][2], 'blunder');
    assert(/Blunder/.test(r[0]), r[0]);
    ok('Patzer auf der Karte', r[0]);
    const line = 'e4 e5 Nf3 Nc6 Bc4 Nd4 h3 Nxf3+ Qxf3 a6 Qxf7#'.split(' ');
    await app((l) => Arcline.app.load(l), line);
    const t = Date.now();
    await page.waitForFunction(
      () => Arcline.app.E.ratings(Arcline.app.state.line).every(Boolean),
      null,
      { timeout: 75000 },
    );
    r = await rated();
    assert.equal(r[2][9], 'blunder');
    assert.equal(r[2][10], 'best');
    assert(/Best move/.test(r[0]), r[0]);
    ok(
      'Live gerechnet',
      `${((Date.now() - t) / 1000).toFixed(1)} s: ${line
        .map((s, i) => `${s} ${r[2][i]}`)
        .join(', ')}`,
    );
    // entschiedene Stellungen: Matt in 1 zugelassen darf nie gelobt werden
    for (const [l, min] of [
      ['e4 Nc6 d4 Nb4 c3 a5 cxb4 c6 b5 f6 Nc3 g5', 'mistake'],
      ['e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2', 'mistake'],
    ]) {
      await app((l) => Arcline.app.load(l), l.split(' '));
      await page.waitForFunction(() => Arcline.app.E.ratings(Arcline.app.state.line).pop(), null, {
        timeout: 30000,
      });
      r = await rated();
      const g = r[2].pop();
      assert(['mistake', 'blunder'].includes(g), `${l} ${g}`);
      ok('Matt zugelassen', `${l.split(' ').pop()} ${g}`);
    }
    await app((l) => Arcline.app.load(l), line);
    await page.click('.icon-btn[aria-pressed]');
    assert(!/Best move/.test((await rated())[0]));
    await page.click('.icon-btn[aria-pressed]');
    assert(/Best move/.test((await rated())[0]));
    ok('Schalter');
  }

  // Damengambit: Decke kommt nach 1.3 s Ruhe, jede Taste beendet sie, danach ist alles wie vorher
  if (on('decke')) {
    await app(() => Arcline.app.load(['d4', 'd5']));
    assert(await app(() => Arcline.app.play('c4')));
    const fen = (await snap()).fen;
    await page.waitForFunction(() => document.body.classList.contains('is-asleep'), null, {
      timeout: 30000,
    });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SHOTS, 'decke.png') });
    // wecken heisst nur wecken: weder Taste noch Klick auf ein unsichtbares Schild spielt etwas
    const box = await app(() => {
      const s = document.querySelector('.sign--first');
      const b = s && s.getBoundingClientRect();
      return b && [b.x + b.width / 2, b.y + b.height / 2];
    });
    if (box) await page.mouse.click(...box);
    else await page.keyboard.press('Enter');
    await page.keyboard.press('Backspace').catch(() => {});
    await page.waitForFunction(
      () =>
        !Arcline.app.C.active() &&
        !Arcline.app.S.override &&
        !document.body.classList.contains('is-dreaming'),
      null,
      { timeout: 20000 },
    );
    assert.equal((await snap()).fen, fen);
    assert.equal(await same(), '');
    ok('Decke', fen);
  }

  // Suche: Treffer mit Tippfehler, Tastatur, nichts gefunden, Partie im Suchfeld
  const field = 'input[type=search],input[role=combobox],.menu input';
  if (on('suche')) {
    await page.click('.icon-btn[aria-label="Openings"]');
    await page.fill(field, 'najdrof');
    await page.waitForTimeout(150);
    const t = await app(() =>
      [...document.querySelectorAll('[role=option]')]
        .filter((e) => e.checkVisibility())
        .map((e) => e.textContent),
    );
    assert(/Najdorf Variation/.test(t[0]), t[0]);
    await page.screenshot({ path: path.join(SHOTS, 'suche.png') });
    await page.press(field, 'Enter');
    await page.waitForTimeout(100);
    await free();
    v = await snap();
    assert.deepEqual([v.eco, v.name], ['B90', 'Sicilian Defense: Najdorf Variation']);
    assert.equal(await same(), '');
    ok('Suche mit Tippfehler', v.moves);
    await page.click('.icon-btn[aria-label="Openings"]');
    await page.fill(field, 'qqqq');
    await page.waitForTimeout(150);
    assert(/Nothing found/.test(await app(() => document.body.innerText)));
    await page.fill(field, '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4');
    await page.press(field, 'Enter');
    await page.waitForTimeout(100);
    await free();
    v = await snap();
    assert(/Nimzo-Indian/.test(v.name), v.name);
    ok('Partie im Suchfeld', v.name);
  }

  // Einfügen irgendwo auf der Seite, Kurve, Link, Neuladen
  if (on('partie')) {
    const pgn =
      '[Event "x"]\n\n1. e4 {[%clk 0:05:00]} e5 2. Nf3 Nc6 3. Bc4 Nd4?! 4. h3 (4. Nxe5 Qg5) 4... Nxf3+ 5. Qxf3 a6 6. Qxf7# 1-0';
    await app((t) => {
      const d = new DataTransfer();
      d.setData('text/plain', t);
      document.body.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }),
      );
    }, pgn);
    await page.waitForTimeout(200);
    await free();
    v = await snap();
    assert.equal(v.note, 'Checkmate');
    assert.equal(await same(), '');
    ok('Eingefügt', v.moves);
    await page.waitForFunction(
      () => Arcline.app.E.ratings(Arcline.app.state.line).every(Boolean),
      null,
      { timeout: 75000 },
    );
    const curve = await page.waitForSelector('[role=slider]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, 'kurve.png') });
    await curve.focus();
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(100);
    await free();
    assert.equal(await app(() => Arcline.app.state.ply), 10);
    ok('Kurve springt');
    const hash = await app(() => location.hash);
    assert.equal(hash, '#e4.e5.Nf3.Nc6.Bc4.Nd4.h3.Nxf3.Qxf3.a6.Qxf7~10');
    await page.reload({ waitUntil: 'load' });
    await app(() => Arcline.app.ready);
    assert.deepEqual(
      await app(() => [Arcline.app.state.ply, Arcline.app.state.line.length]),
      [10, 11],
    );
    assert.equal(await same(), '');
    ok('Neuladen', hash);
    await page.goto(`${a.base}index.html#d4.d5.c4`);
    await page.reload({ waitUntil: 'load' });
    await app(() => Arcline.app.ready);
    assert.equal((await snap()).name, "Queen's Gambit");
    ok('Link öffnen');
    const out = await app(() =>
      Arcline.app.L.pgn(Arcline.app.state.line, {
        ratings: Arcline.app.E.ratings(Arcline.app.state.line),
      }),
    );
    assert(/\[Opening "Queen's Gambit"\]/.test(out), out);
    ok('PGN', out.split('\n').pop() || out.trim().split('\n').pop());
  }

  // Gegner: antwortet auf der Karte und daneben, zwei Züge zurück, bleibt beim Neuladen
  if (on('gegner')) {
    await app(() => Arcline.app.load([]));
    const foe = '.icon-btn[aria-label^="Opponent"]';
    await page.click(foe);
    assert.equal(await app(() => Arcline.app.state.foe), 1);
    const mine = () =>
      page.waitForFunction(
        () =>
          !Arcline.app.state.thinking &&
          !Arcline.app.state.busy &&
          Arcline.app.state.game.turn() === Arcline.app.state.side,
        null,
        { timeout: 30000 },
      );
    assert(await app(() => Arcline.app.play('e4')));
    await page.waitForTimeout(50);
    await mine();
    assert.equal(await app(() => Arcline.app.state.ply), 2);
    ok('Antwort aus der Theorie', (await snap()).moves);
    assert.equal(
      await app(
        () =>
          document.querySelectorAll('.sign').length &&
          [...document.querySelectorAll('.sign')].filter((e) =>
            e.checkVisibility({ checkOpacity: true }),
          ).length,
      ),
      0,
    );
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(100);
    await free();
    assert.equal(await app(() => Arcline.app.state.ply), 0);
    ok('Zurück nimmt beide Züge');
    await app(() => Arcline.app.load(['a3', 'h5', 'Ra2', 'Rh6', 'b4', 'a6']));
    const t0 = Date.now();
    assert(await app(() => Arcline.app.play('h3')));
    await page.waitForTimeout(50);
    await mine();
    assert.deepEqual(await app(() => [Arcline.app.state.ply, Arcline.app.state.foe]), [8, 1]);
    assert.equal(await same(), '');
    ok(
      'Antwort von Stockfish',
      `${((Date.now() - t0) / 1000).toFixed(1)} s, ${(await snap()).moves}`,
    );
    await page.reload({ waitUntil: 'load' });
    await app(() => Arcline.app.ready);
    assert.deepEqual(await app(() => [Arcline.app.state.ply, Arcline.app.state.foe]), [8, 1]);
    ok('Gegner bleibt beim Neuladen');
    // Niemand zieht für ihn, auch nicht im ersten Augenblick. Nimmt man den Zug zurück, während er überlegt, und geht wieder vor, antwortet er
    await app(() => Arcline.app.load([]));
    assert.deepEqual(
      await app(async () => {
        const a = Arcline.app.play('e4');
        const b = await Arcline.app.play('a6');
        await a;
        return [b, Arcline.app.state.line[0]];
      }),
      [false, 'e4'],
    );
    await page.waitForTimeout(50);
    await mine();
    await app(() => Arcline.app.load([]));
    await app(() => Arcline.app.play('d4'));
    await page.keyboard.press(',');
    await page.waitForTimeout(900);
    assert.equal(await app(() => Arcline.app.state.ply), 0);
    await page.keyboard.press('.');
    await page.waitForTimeout(600);
    await mine();
    assert.equal(await app(() => Arcline.app.state.ply), 2);
    ok('Zurück beim Überlegen, dann vor', (await snap()).moves);
  }

  // Schnelles Klicken: kein Klick geht verloren, Brett und Partie bleiben gleich
  if (on('tempo')) {
    const line = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'.split(' ');
    await app((l) => Arcline.app.load(l), line);
    const press = async (k, n) => {
      for (let i = 0; i < n; i++) await page.keyboard.press(k);
    };
    await press(',', 6);
    assert.equal(await app(() => Arcline.app.state.ply), 4);
    await press('.', 5);
    assert.equal(await app(() => Arcline.app.state.ply), 9);
    await page.waitForTimeout(1500);
    assert.equal(await same(), '');
    ok('Zurück und Vor im Schnellgang');
    // Abzweigung nehmen und wieder zurück: Die alte Fortsetzung ist noch da
    await app(() => Arcline.app.load(Arcline.app.state.line, 2));
    await app(() => Arcline.app.play('Bc4'));
    await page.keyboard.press(',');
    await page.waitForTimeout(1200);
    assert.deepEqual(await app(() => Arcline.app.state.line), line);
    ok('Abzweigung zurückgenommen');
    // Abzweigen, über die Kurve weiter nach vorn springen, dort nochmals abzweigen und zurück: Folge und Brett gehören zusammen
    await app(() => Arcline.app.load(Arcline.app.state.line, 6));
    for (const s of ['d3', 'd6']) await app((s) => Arcline.app.play(s), s);
    await app(() => Arcline.app.jump(1, true));
    await free();
    for (const s of ['c5', 'Nc3']) await app((s) => Arcline.app.play(s), s);
    await page.keyboard.press(',');
    await page.waitForTimeout(1200);
    assert.deepEqual(
      await app(() => [
        Arcline.app.state.line.slice(0, Arcline.app.state.ply),
        Arcline.app.state.game.history(),
      ]).then(([a, b]) => a.join() === b.join() && b.join()),
      'e4,c5',
    );
    assert.equal(await same(), '');
    ok('Zweimal abgezweigt');
  }

  // sichtbarer Text
  const visible = () =>
    app(() => {
      const out = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const e = n.parentElement;
        if (!n.textContent.trim() || /SCRIPT|STYLE/.test(e.tagName)) continue;
        if (
          e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
          e.getBoundingClientRect().width > 0
        ) {
          const c = e.closest('[class],[id]') || e;
          out.push([
            c.className.baseVal != null ? 'svg' : c.className || c.id,
            n.textContent.trim(),
          ]);
        }
      }
      return out;
    });
  if (on('text')) {
    await app(() => Arcline.app.load(['e4', 'c5', 'Nf3']));
    await page.waitForTimeout(1500);
    for (const [c, t] of await visible()) {
      assert(
        ALLOWED.test(t) ||
          /card__name|^ply(__no|__san)?\b|route__(san|name)|sign__|title|^said$/.test(c),
        `fremder Text: ${c} ${t}`,
      );
    }
    ok('Text', (await visible()).map((x) => x[1]).join(' · '));
  }

  assert.deepEqual(a.errors, []);
  ok('Konsole leer');
  await a.close();
  console.log('alle bestanden');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
