// Prüft data/atlas.json und src/data.js.   node test/data.test.js
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Chess } from 'chess.js';
import { Data } from '../src/chess/openings.js';
const ROOT = path.resolve(import.meta.dirname, '..');
const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/atlas.json'), 'utf8'));
const { names, P } = json;
const D = Data.create(json, Chess);

let failed = 0;
const test = (title, fn) => {
  const t = process.hrtime.bigint();
  let note = '';
  try {
    note = fn() || '';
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
const L = (s) => (s ? s.split(' ').filter((m) => !/^\d+\.$/.test(m)) : []);
const play = (s) => {
  const g = new Chess();
  for (const m of L(s)) assert(g.move(m), `illegal: ${m} in ${s}`);
  return g;
};
const see = (s, ply) => D.describe(L(s), ply);
const plain = (s) => s.replace(/\u00a0/g, ' ');
const sansOf = (v) => L(plain(v.moves));
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');
const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6';

/* ---------- Daten ---------- */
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

test('Kontrollzahlen', () => {
  assert.strictEqual(rows.length, 3865);
  assert.strictEqual(P.length, 8059);
  assert.strictEqual(names.length, 3332);
  assert.strictEqual(new Set(names.map((n) => n.slice(4))).size, 3177);
  assert.strictEqual(new Set(P.map((p) => p[0])).size, 8059);
  assert.strictEqual(P[D.find(play('e4 c5 Nf3'))][3], 304);
});

test('Bauskript der Karte ist unverändert', () => {
  const sum = createHash('sha256')
    .update(fs.readFileSync(path.join(ROOT, 'tools/build-atlas.js'), 'utf8').trim())
    .digest('hex');
  assert.strictEqual(sum, '1e47e33085aa4d4fac99298a89786e199d3e4247cc71036da4f53a5105892759');
});

let ends = 0;
let mates = 0;
test('jede Zeile der Quelldateien erscheint unter ihrem Namen und ECO-Code', () => {
  for (const r of rows) {
    const v = D.describe(r.line, r.line.length);
    const at = r.line.join(' ');
    assert.strictEqual(v.name, r.name, at);
    assert.strictEqual(v.eco, r.eco, at);
    assert.strictEqual(v.postEco, r.eco, at);
    assert.strictEqual(v.soft, false, at);
    assert(!v.stops.some((s) => s.current && s.ply !== r.line.length), at);
    if (v.routes.length) assert.strictEqual(v.note, '', at);
    else if (v.note === 'Checkmate') mates++;
    else {
      assert.strictEqual(v.note, 'End of the line', at);
      ends++;
    }
  }
  assert(ends > 0 && mates > 0);
  return `${rows.length} Zeilen, davon ${ends}× «End of the line», ${mates}× «Checkmate»`;
});

/* ---------- Regeln an allen Stellungen, mit eigenständiger Gegenrechnung ---------- */
const fens = []; // die ersten vier FEN-Felder jeder Stellung
const edges = P.map((p) =>
  p[4]
    ? p[4].split(' ').map((e) => {
        const [san, to] = e.split(':');
        return { san, to: +to };
      })
    : [],
);
const ownName = (i) => (P[i][1] < 0 ? null : names[P[i][1]].slice(4));
const nameAt = (i) => (i === 0 ? null : ownName(i) || ownName(P[i][2]));

test('alle 8059 Stellungen: Schlüssel, Kanten legal, Gewicht, Reihenfolge, Name, Kurzname', () => {
  const reach = (i) => {
    const seen = new Set([i]);
    const st = [i];
    let c = 0;
    while (st.length) {
      for (const { to } of edges[st.pop()]) {
        if (!seen.has(to)) {
          seen.add(to);
          if (P[to][1] >= 0) c++;
          st.push(to);
        }
      }
    }
    return c;
  };
  const seen = new Set([0]);
  const game = new Chess();
  let ways = 0;
  let mainLines = 0;
  let ties = 0;
  const visit = (id) => {
    assert.strictEqual(D.find(game), id, game.fen());
    fens[id] = epd(game.fen());
    const list = D.routes(game);
    const now = nameAt(id);
    const fen = game.fen();
    assert.strictEqual(list.length, edges[id].length, `jede Kante ist legal: ${fen}`);
    assert.deepStrictEqual(
      new Set(list.map((r) => `${r.san}:${r.id}`)),
      new Set(edges[id].map((e) => `${e.san}:${e.to}`)),
    );
    const fam = (n) => n.split(/[:,]/)[0].trim();
    const count = (f) => list.filter((r) => fam(r.name) === f).length;
    list.forEach((r, i) => {
      ways++;
      assert.strictEqual(r.index, i);
      assert.strictEqual(r.name, nameAt(r.id));
      assert(/^[A-E]\d\d$/.test(r.eco));
      assert.strictEqual(r.weight, reach(r.id) + (ownName(r.id) ? 1 : 0));
      assert(r.weight >= 1, 'Gewicht 0');
      if (i) {
        assert(list[i - 1].weight >= r.weight);
        if (list[i - 1].weight === r.weight) {
          ties++;
          const o = edges[id].map((e) => e.san);
          assert(o.indexOf(list[i - 1].san) < o.indexOf(r.san));
        }
      }
      assert.strictEqual(r.from, r.move.from);
      assert.strictEqual(r.to, r.move.to);
      assert.strictEqual(r.san, r.move.san);
      const cut = Math.max(r.name.lastIndexOf(':'), r.name.lastIndexOf(','));
      const tail = r.name.slice(cut + 1).trim();
      const want =
        r.name === now
          ? cut < 0
            ? 'Main line'
            : tail
          : now === null || fam(r.name) !== fam(now)
            ? count(fam(r.name)) > 1
              ? tail
              : fam(r.name)
            : tail;
      assert.strictEqual(r.label, want, `${fen} ${r.san}`);
      assert(r.label.trim() && !/[:,|]/.test(r.label), `Kurzname: ${r.label}`);
      if (want === 'Main line') mainLines++;
    });
    for (const { san, to } of edges[id]) {
      if (!seen.has(to)) {
        seen.add(to);
        assert(game.move(san));
        visit(to);
        game.undo();
      }
    }
  };
  visit(0);
  assert.strictEqual(seen.size, 8059);
  assert.strictEqual(reach(0), 3865);
  return `${ways} Wege, ${ties} Gleichstände, ${mainLines}× «Main line»`;
});

/* ---------- Ansicht ---------- */
test('Start 1. e4 c5 2. Nf3: Empfehlung d6', () => {
  const v = see('e4 c5 Nf3');
  assert.strictEqual(v.routes[0].san, 'd6');
  assert.strictEqual(v.name, 'Sicilian Defense');
  assert.strictEqual(v.eco, 'B27');
  assert.strictEqual(v.moves, '1.\u00a0e4 c5 2.\u00a0Nf3');
  assert.strictEqual(v.soft, false);
  assert.strictEqual(v.note, '');
  assert.strictEqual(v.canBack, true);
  assert.deepStrictEqual(Object.keys(v).sort(), [
    'canBack',
    'eco',
    'moves',
    'name',
    'note',
    'postEco',
    'routes',
    'soft',
    'stops',
  ]);
  return v.routes
    .slice(0, 5)
    .map((r) => `${r.san} ${r.label} ${r.weight}`)
    .join(', ');
});

test('Najdorf: voller Name, B90', () => {
  const v = see(NAJDORF);
  assert.strictEqual(v.name, 'Sicilian Defense: Najdorf Variation');
  assert.strictEqual(v.eco, 'B90');
  assert.strictEqual(plain(v.moves), '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6');
});

test('sieben Linien: ganz auf der Karte, richtiger Endname', () => {
  const want = {
    'Najdorf Sicilian': ['B90', 'Sicilian Defense: Najdorf Variation'],
    'Italian Game': ['C50', 'Italian Game'],
    'Ruy Lopez': ['C60', 'Ruy Lopez'],
    "Queen's Gambit Declined": ['D30', "Queen's Gambit Declined"],
    'Caro-Kann': ['B12', 'Caro-Kann Defense'],
    "King's Indian": ['E70', "King's Indian Defense: Normal Variation"],
    'London System': ['D02', "Queen's Pawn Game: London System"],
  };
  assert.deepStrictEqual(
    D.LINES.map((l) => l.name),
    Object.keys(want),
  );
  const line = {
    'Najdorf Sicilian': 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
    'Italian Game': 'e4 e5 Nf3 Nc6 Bc4',
    'Ruy Lopez': 'e4 e5 Nf3 Nc6 Bb5',
    "Queen's Gambit Declined": 'd4 d5 c4 e6',
    'Caro-Kann': 'e4 c6 d4 d5',
    "King's Indian": 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
    'London System': 'd4 d5 Nf3 Nf6 Bf4',
  };
  for (const l of D.LINES) {
    assert.strictEqual(l.moves.join(' '), line[l.name], l.name);
    for (let i = 0; i <= l.moves.length; i++) {
      const v = D.describe(l.moves, i);
      assert.strictEqual(v.soft, false, `${l.name} ${i}`);
      assert(v.routes.length, `${l.name} ${i}`);
    }
    const v = D.describe(l.moves, l.moves.length);
    assert.deepStrictEqual([v.eco, v.name], want[l.name]);
  }
});

test('Grundstellung: «Starting position», 20 Wege', () => {
  const v = see('');
  assert.strictEqual(v.name, 'Starting position');
  assert.strictEqual(v.eco, '');
  assert.strictEqual(v.postEco, '');
  assert.strictEqual(v.moves, '');
  assert.strictEqual(v.routes.length, 20);
  assert.strictEqual(v.note, '');
  assert.strictEqual(v.soft, false);
  assert.strictEqual(v.canBack, false);
  assert.deepStrictEqual(v.stops, []);
  assert.strictEqual(D.nameOf(0), null);
  assert.strictEqual(D.nameOf(-1), null);
  assert.strictEqual(v.routes[0].san, 'e4');
  return v.routes
    .slice(0, 5)
    .map((r) => `${r.san} ${r.label}`)
    .join(', ');
});

test('Zugumstellung', () => {
  // gleiche Stellung, andere Reihenfolge
  assert.strictEqual(
    D.find(play('d4 Nf6 c4 e6 Nf3 d5 Nc3')),
    D.find(play('c4 e6 Nc3 d5 d4 Nf6 Nf3')),
  );
  const a = see('d4 Nf6 c4 g6 Nc3 d5');
  const b = see('c4 Nf6 Nc3 g6 d4 d5');
  assert.strictEqual(a.name, 'Grünfeld Defense');
  assert.strictEqual(b.name, a.name);
  assert.strictEqual(b.eco, a.eco);
  // 1. Nf3 d5 2. d4 und 1. d4 d5 2. Nf3: das En-passant-Feld (d3) steht in der FEN, beide sind eigene Stellungen der Karte
  const c = see('Nf3 d5 d4');
  const d = see('d4 d5 Nf3');
  assert.strictEqual(c.soft, false);
  assert.strictEqual(d.soft, false);
  assert.notStrictEqual(D.find(play('Nf3 d5 d4')), D.find(play('d4 d5 Nf3')));
  assert.strictEqual(see('Nf3 d5 d4 Nf6').name, see('d4 d5 Nf3 Nf6').name); // einen Zug später wieder dieselbe
  assert.strictEqual(D.find(play('Nf3 d5 d4 Nf6')), D.find(play('d4 d5 Nf3 Nf6')));
  return `1.Nf3 d5 2.d4 → ${c.name}; 1.d4 d5 2.Nf3 → ${d.name}`;
});

test('Zugumstellung über das En-passant-Feld: fünf Beispiele, vier Gegenbeispiele', () => {
  const strict = new Map(P.map((p, i) => [p[0], i]));
  const out = [];
  for (const [line, eco, name] of [
    ['Nf3 c5 e4', 'B27', 'Sicilian Defense'],
    ['d4 e6 c4 d5', 'D30', "Queen's Gambit Declined"],
    ['c4 c6 d4 d5', 'D10', 'Slav Defense'],
    ['Nf3 Nf6 c4 g6 d4', 'E60', "King's Indian Defense: Normal Variation, King's Knight Variation"],
    ['Nc3 e5 e4', 'C25', 'Vienna Game'],
  ]) {
    const game = play(line);
    const v = see(line);
    const id = D.find(game);
    assert.strictEqual(
      strict.get(D.key(game)),
      undefined,
      `${line}: streng nicht gefunden, D.key bleibt streng`,
    );
    assert(id > 0, line);
    assert.strictEqual(v.soft, false, line);
    assert.strictEqual(v.name, name);
    assert.strictEqual(v.eco, eco);
    assert.strictEqual(v.postEco, eco);
    assert.deepStrictEqual(D.routes(game), v.routes);
    assert(v.routes.length);
    const at = v.stops[v.stops.length - 1];
    assert.deepStrictEqual(at, { ply: L(line).length, name, eco, current: true });
    for (const r of v.routes.slice(0, 3)) {
      const g = play(line);
      assert(g.move(r.san));
      assert.strictEqual(D.find(g), r.id);
    }
    out.push(line);
  }
  assert.deepStrictEqual(see('Nf3 c5 e4').routes, see('e4 c5 Nf3').routes);
  // gespielt: Schwarz darf mit d4xe3 en passant schlagen. Dieselben Figuren ohne dieses Recht sind B21 Morphy Gambit
  const played = play('Nf3 c5 d4 cxd4 e4');
  assert(played.moves().includes('dxe3'));
  assert.strictEqual(see('e4 c5 d4 cxd4 Nf3').name, 'Sicilian Defense: Morphy Gambit');
  assert.strictEqual(D.find(played), -1);
  assert.deepStrictEqual(D.routes(played), []);
  assert.strictEqual(see('Nf3 c5 d4 cxd4 e4').soft, true);
  // gespeichert: nur dort ist g4xh3 möglich (C37 Australian Gambit), gespielt ist das Recht verfallen
  const stored = 'e4 e5 f4 exf4 Nf3 g5 Bc4 g4 h4';
  const late = 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Bc4';
  assert.strictEqual(see(stored).name, "King's Gambit Accepted: Australian Gambit");
  assert(play(stored).moves().includes('gxh3'));
  assert(!play(late).moves().includes('gxh3'));
  assert.strictEqual(D.find(play(late)), -1);
  assert.strictEqual(see(late).soft, true);
  // fremde Stellungen, deren Variante zufällig den Hash einer Kartenstellung trifft (Scotch Game, Hungarian Opening)
  for (const line of [
    'a3 e5 b3 d5 c3 Nf6 g3',
    'e4 c5 Nf3 g6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Be3 Bg7 Be2 Nc6 Qd2 O-O O-O-O Bg4',
  ]) {
    assert.strictEqual(D.find(play(line)), -1, line);
    assert.strictEqual(see(line).soft, true);
  }
  return out.join('; ');
});

test('alle Züge, die abseits der Kanten in eine bekannte Stellung führen', () => {
  const groups = new Map();
  fens.forEach((f, i) => {
    const k = f.split(' ').slice(0, 3).join(' ');
    groups.has(k) ? groups.get(k).push(i) : groups.set(k, [i]);
  });
  const boards = new Set(fens.map((f) => f.split(' ').slice(0, 2).join(' ')));
  const strict = new Map(fens.map((f, i) => [f, i]));
  const ep = (f) =>
    new Chess(`${f} 0 1`).moves({ verbose: true }).some((m) => m.flags.includes('e'));
  // Figurenbild nach dem Zug, ohne chess.js: sortiert die vielen unbekannten Stellungen schnell aus
  const after = (fen, m) => {
    const [rows, turn] = fen.split(' ');
    const b = {};
    rows.split('/').forEach((r, y) => {
      let x = 0;
      for (const c of r) {
        if (c > '0' && c < '9') x += +c;
        else b['abcdefgh'[x++] + (8 - y)] = c;
      }
    });
    const shift = (a, z) => {
      b[z] = b[a];
      delete b[a];
    };
    shift(m.from, m.to);
    const y = m.to[1];
    if (m.promotion) b[m.to] = m.color === 'w' ? m.promotion.toUpperCase() : m.promotion;
    if (m.flags === 'e') delete b[m.to[0] + m.from[1]];
    if (m.flags === 'k') shift(`h${y}`, `f${y}`);
    if (m.flags === 'q') shift(`a${y}`, `d${y}`);
    const out = [];
    for (let r = 8; r; r--) {
      out.push(
        [...'abcdefgh']
          .map((c) => b[c + r] || '1')
          .join('')
          .replace(/1+/g, (e) => e.length),
      );
    }
    return `${out.join('/')} ${turn === 'w' ? 'b' : 'w'}`;
  };
  let same = 0;
  let found = 0;
  let playedEp = 0;
  let storedEp = 0;
  fens.forEach((fen, i) => {
    const game = new Chess(`${fen} 0 1`);
    const known = new Set(edges[i].map((e) => e.san));
    for (const m of game.moves({ verbose: true })) {
      if (known.has(m.san) || !boards.has(after(fen, m))) continue;
      game.move(m);
      const now = epd(game.fen());
      const id = D.find(game);
      const twins = groups.get(now.split(' ').slice(0, 3).join(' ')) || [];
      if (strict.has(now)) {
        same++;
        assert.strictEqual(id, strict.get(now), now);
      } // strenge Treffer unverändert
      else if (!twins.length) assert.strictEqual(id, -1, now);
      else {
        const fair = twins.filter((t) => !ep(fens[t]));
        if (ep(now)) {
          playedEp++;
          assert.strictEqual(id, -1, now);
        } else if (!fair.length) {
          storedEp++;
          assert.strictEqual(id, -1, now);
        } else {
          found++;
          assert(fair.includes(id), now);
          for (const t of fair) {
            const a = P[id];
            const b = P[t];
            assert(a[1] >= 0 || b[1] < 0, now);
            if (a[1] >= 0 === b[1] >= 0) assert(a[3] >= b[3], now);
          }
          const legal = new Set(game.moves());
          assert(
            edges[id].every((e) => legal.has(e.san)),
            now,
          );
          assert.strictEqual(D.routes(game).length, edges[id].length);
        }
      }
      game.undo();
    }
  });
  assert.deepStrictEqual(
    { same, found, playedEp, storedEp },
    { same: 663, found: 483, playedEp: 12, storedEp: 1 },
  );
  return `${same} streng, ${found} über den Rückfall, ${
    playedEp
  } abgelehnt (Schlag im Spiel möglich), ${storedEp} abgelehnt (Schlag nur gespeichert möglich)`;
});

test('ausserhalb der Karte und zurück', () => {
  const off = see(`${NAJDORF} a3 h6 h3 h5`);
  assert.strictEqual(off.soft, true);
  assert.strictEqual(off.eco, 'Off the map');
  assert.strictEqual(off.name, 'Sicilian Defense: Najdorf Variation');
  assert.strictEqual(off.postEco, 'B90');
  assert.deepStrictEqual(off.routes, []);
  assert.strictEqual(off.note, '');
  assert.strictEqual(off.canBack, true);
  assert.deepStrictEqual(D.routes(play(`${NAJDORF} a3 h6`)), []);
  assert.strictEqual(D.find(play(`${NAJDORF} a3 h6`)), -1);
  assert.strictEqual(off.stops.find((s) => s.current).ply, 10);
  // nach 2... Nf6 unbekannt, mit 3. Bb2 wieder eine bekannte Stellung
  const line = L('b4 d5 Nf3 Nf6 Bb2');
  const v = (n) => D.describe(line, n);
  const end = line.length;
  const known = see('b4 d5 Bb2 Nf6 Nf3');
  assert.strictEqual(known.name, 'Polish Opening, with d5');
  assert.strictEqual(v(1).soft, false);
  assert.strictEqual(v(end - 1).soft, true);
  assert.strictEqual(v(end - 1).name, v(end - 2).name);
  assert.strictEqual(v(end - 1).postEco, v(end - 2).postEco);
  assert.strictEqual(v(end).soft, false);
  assert.strictEqual(v(end).name, known.name);
  assert.strictEqual(v(end).eco, known.eco);
  assert.deepStrictEqual(v(end).routes, known.routes);
  assert(!v(end).stops.some((s) => s.ply === end - 1));
  // ganz zurück in die Grundstellung
  const home = see('Nf3 Nf6 Ng1 Ng8');
  assert.strictEqual(home.name, 'Starting position');
  assert.strictEqual(home.routes.length, 20);
  assert.strictEqual(home.eco, '');
  assert.strictEqual(see('Nf3 Nf6 Ng1').soft, true);
});

test('Ende der Linie, Matt, Remis', () => {
  const end = see('e4 e6 Bb5');
  assert.strictEqual(end.note, 'End of the line');
  assert.strictEqual(end.name, 'French Defense: Bird Invitation');
  assert.deepStrictEqual(end.routes, []);
  assert.strictEqual(end.soft, false);
  const mate = see('f3 e5 g4 Qh4');
  assert.strictEqual(mate.note, 'Checkmate');
  assert.strictEqual(mate.name, "Barnes Opening: Fool's Mate");
  assert.deepStrictEqual(mate.routes, []);
  assert(mate.moves.endsWith('Qh4#'));
  const off = see('e4 e5 Bc4 a6 Qh5 a5 Qxf7#');
  assert.strictEqual(off.note, 'Checkmate');
  assert.strictEqual(off.soft, true);
  assert.strictEqual(off.eco, 'Off the map');
  // schnellstes bekanntes Patt
  const pat = see('e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6');
  assert.strictEqual(pat.note, 'Draw');
  assert.strictEqual(pat.soft, true);
  assert.deepStrictEqual(pat.routes, []);
  // dreimal die Grundstellung
  const rep = 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8';
  const three = see(rep);
  assert.strictEqual(three.note, 'Draw');
  assert.deepStrictEqual(three.routes, []);
  assert.strictEqual(see(rep, 7).note, '');
  assert.strictEqual(see(rep, 4).note, '');
});

test('Halte und Sprung zurück', () => {
  const line = L(NAJDORF);
  const all = D.describe(line, 10);
  const named = line
    .map((_, i) => i + 1)
    .filter((n) => P[D.find(play(line.slice(0, n).join(' ')))][1] >= 0);
  assert.deepStrictEqual(
    all.stops.map((s) => s.ply),
    named,
  );
  for (let n = 0; n <= 10; n++) {
    const v = D.describe(line, n);
    const cur = v.stops.filter((s) => s.current);
    assert.deepStrictEqual(
      v.stops.map((s) => [s.ply, s.name, s.eco]),
      all.stops.map((s) => [s.ply, s.name, s.eco]),
      'alle Halte bleiben stehen',
    );
    const want = named.filter((p) => p <= n).pop();
    assert.deepStrictEqual(
      cur.map((s) => s.ply),
      want ? [want] : [],
    );
    assert.strictEqual(v.canBack, n > 0);
    assert.strictEqual(sansOf(v).length, n);
    const fresh = D.describe(line.slice(0, n), n);
    assert.deepStrictEqual(v.routes, fresh.routes);
    assert.strictEqual(v.name, fresh.name);
  }
  return all.stops.map((s) => `${s.ply} ${s.eco}`).join(', ');
});

test('describe() hängt nicht von früheren Aufrufen ab', () => {
  let seed = 7;
  const rnd = () =>
    (seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 2 ** 32;
  let line = [];
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const game = play(line.slice(0, n).join(' '));
    const moves = game.moves();
    const what = rnd();
    if (what < 0.15 && n) {
      n = Math.floor(rnd() * (line.length + 1));
    } // Sprung
    else if (what < 0.2) {
      ((line = []), (n = 0));
    } // Neu
    else if (!moves.length || line.length > 60) ((line = []), (n = 0));
    else {
      const ways = D.routes(game);
      const r = rnd() < 0.7 && D.pickRandom(ways, rnd);
      const san = r ? r.san : moves[Math.floor(rnd() * moves.length)];
      if (line[n] !== san) line = line.slice(0, n).concat(san);
      n++;
    }
    const other = Data.create(json, Chess);
    assert.deepStrictEqual(D.describe(line, n), other.describe(line, n), `${line.join(' ')} @${n}`);
  }
  assert.throws(() => D.describe(L('e4 e5 Ke3'), 3), /Illegal move Ke3/);
  assert.strictEqual(see('e4 e5 Nf3').soft, false); // danach wieder benutzbar
});

test('pickRandom: nach Gewicht, Ränder', () => {
  const list = see('e4 c5 Nf3').routes;
  const sum = list.reduce((s, r) => s + r.weight, 0);
  assert.strictEqual(D.pickRandom([]), null);
  assert.strictEqual(
    D.pickRandom(list, () => 0),
    list[0],
  );
  assert.strictEqual(
    D.pickRandom(list, () => 1),
    list[list.length - 1],
  );
  const hits = list.map(() => 0);
  for (let i = 0; i < sum; i++) hits[D.pickRandom(list, () => (i + 0.5) / sum).index]++;
  assert.deepStrictEqual(
    hits,
    list.map((r) => r.weight),
  );
});

test('Tempo', () => {
  const ms = (fn) => {
    const t = process.hrtime.bigint();
    fn();
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const max = (a) => Math.max(...a);
  const create = med(Array.from({ length: 20 }, () => ms(() => Data.create(json, Chess))));
  const step = [];
  const cold = [];
  const jump = [];
  const off = [];
  const lost = [];
  for (const r of rows.filter((_, i) => i % 40 === 0)) {
    const X = Data.create(json, Chess);
    X.describe([], 0);
    for (let n = 1; n <= r.line.length; n++) step.push(ms(() => X.describe(r.line.slice(0, n), n)));
    jump.push(ms(() => X.describe(r.line, 1)));
    // von dort 12 Halbzüge ausserhalb der Karte: der Rückfall läuft bei jedem Zug
    const game = play(r.line.join(' '));
    const line = r.line.slice();
    X.describe(line, line.length);
    for (let i = 0; i < 12; i++) {
      const all = game.moves();
      const san = all[(i * 7 + line.length) % all.length];
      if (!san) break;
      game.move(san);
      line.push(san);
      const t = ms(() => X.describe(line, line.length));
      if (X.find(game) < 0) {
        off.push(t);
        lost.push(ms(() => X.find(game)));
      }
    }
    const Y = Data.create(json, Chess);
    cold.push(ms(() => Y.describe(r.line, r.line.length)));
  }
  const back = [];
  for (const l of ['Nf3 c5 e4', 'd4 e6 c4 d5', 'c4 c6 d4 d5', 'Nf3 Nf6 c4 g6 d4', 'Nc3 e5 e4']) {
    for (let i = 0; i < 20; i++) {
      const X = Data.create(json, Chess);
      const line = L(l);
      X.describe(line, line.length - 1);
      back.push(ms(() => X.describe(line, line.length)));
    }
  }
  assert(med(back) < 20 && med(step) < 10 && med(off) < 10 && create < 100);
  return `create ${create.toFixed(1)}, describe pro Zug ${med(step).toFixed(2)} (max ${max(
    step,
  ).toFixed(1)}), ausserhalb der Karte ${med(off).toFixed(2)} (max ${max(off).toFixed(
    1,
  )}, davon find ${med(lost).toFixed(3)}; ${off.length} Züge), erster Rückfalltreffer ${med(
    back,
  ).toFixed(2)} (max ${max(back).toFixed(1)}), Sprung ${med(jump).toFixed(2)} (max ${max(
    jump,
  ).toFixed(1)}), kalt ${med(cold).toFixed(2)} (max ${max(cold).toFixed(1)}) ms`;
});

console.log(failed ? `${failed} FEHLGESCHLAGEN` : 'alle bestanden');
