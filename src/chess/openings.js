// Laufzeitregeln der Eröffnungskarte: Stellung finden, benennen, Wege sortieren, Kurznamen bilden.
// Läuft im Browser und in Node, ohne DOM und ohne THREE.

const LINES = [
  ['Najdorf Sicilian', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['Italian Game', 'e4 e5 Nf3 Nc6 Bc4'],
  ['Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ["Queen's Gambit Declined", 'd4 d5 c4 e6'],
  ['Caro-Kann', 'e4 c6 d4 d5'],
  ["King's Indian", 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'],
  ['London System', 'd4 d5 Nf3 Nf6 Bf4'],
].map(([name, moves]) => ({ name, moves: moves.split(' ') }));

const NBSP = '\u00a0';
// Schlüssel wie in tools/build-atlas.js: FNV-1a über die ersten vier FEN-Felder
const fnv = (s) => {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  return (x >>> 0).toString(36);
};
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');
const key = (game) => fnv(epd(game.fen()));

// «Sicilian Defense: Najdorf Variation, English Attack» → ['Sicilian Defense','Najdorf Variation','English Attack']
const parts = (name) => name.split(/\s*[:,]\s*/);
const family = (name) => parts(name)[0];
const last = (name) => parts(name).pop();

function shortName(name, current, familyCount) {
  if (name === current) return parts(name).length > 1 ? last(name) : 'Main line';
  if (family(name) !== family(current) && familyCount === 1) return family(name);
  return last(name);
}

// '1. e4 c5 2. Nf3', Zugnummer und Zug untrennbar
const moveText = (sans) => sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}.${NBSP}${s}`)).join(' ');

function create(json, ChessCtor) {
  // P[id] = [Hash, eigener Name | -1, benannter Vorgänger | -1, benannte Stellungen voraus, 'SAN:id SAN:id …']
  const { names, P } = json;
  const byKey = new Map(P.map((p, id) => [p[0], id]));
  const edges = (id) =>
    P[id][4]
      ? P[id][4].split(' ').map((e) => {
          const cut = e.lastIndexOf(':');
          return { san: e.slice(0, cut), to: +e.slice(cut + 1) };
        })
      : [];

  function find(game) {
    const id = byKey.get(key(game));
    return id === undefined ? findLoose(game) : id;
  }

  // Rückfall, wenn die strenge Suche nichts findet. chess.js notiert nach jedem Doppelschritt ein En-passant-Feld,
  // auch wenn niemand schlagen kann: 1. Nf3 c5 2. e4 und 1. e4 c5 2. Nf3 haben darum verschiedene Schlüssel.
  // Dieselbe Stellung mit anderem Feld zählt nur, wenn auf beiden Seiten kein En-passant-Schlag legal ist.
  // Passen mehrere, geht ein eigener Name vor, dann die Zahl der benannten Stellungen voraus.
  const epCapture = (g) => g.moves({ verbose: true }).some((m) => m.flags.includes('e'));
  function findLoose(game) {
    const [board, turn, castling, ep] = game.fen().split(' ');
    const rank = turn === 'w' ? 6 : 3;
    let best = -1;
    for (const file of '-abcdefgh') {
      const field = file === '-' ? file : file + rank;
      const fen = [board, turn, castling, field].join(' ');
      const id = byKey.get(fnv(fen));
      if (id === undefined) continue;
      const stored = replay(id);
      if (epd(stored.fen()) !== fen || epCapture(stored)) continue; // fremde Stellung mit zufällig gleichem Hash, oder Schlag möglich
      const named = P[id][1] >= 0;
      const bestNamed = best >= 0 && P[best][1] >= 0;
      if (best < 0 || (named !== bestNamed ? named : P[id][3] > P[best][3])) best = id;
    }
    return best >= 0 && ep !== '-' && epCapture(game) ? -1 : best;
  }
  // Gespeicherte Stellung über ihre Kanten ab der Grundstellung nachspielen. via[id] = Kante, die zuerst dorthin führt
  const probe = new ChessCtor();
  let via = null;
  function replay(id) {
    if (!via) {
      via = [];
      P.forEach((_, from) => {
        for (const { san, to } of edges(from)) if (!via[to]) via[to] = { san, from };
      });
    }
    const sans = [];
    for (; id > 0; id = via[id].from) sans.push(via[id].san);
    probe.reset();
    while (sans.length) probe.move(sans.pop());
    return probe;
  }

  function nameOf(id) {
    if (!P[id]) return null;
    const own = P[id][1] >= 0;
    while (id >= 0 && P[id][1] < 0) id = P[id][2];
    if (id < 0) return null; // Grundstellung
    const full = names[P[id][1]];
    const cut = full.indexOf('|');
    return { eco: full.slice(0, cut), name: full.slice(cut + 1), own };
  }

  // Kanten der Stellung, die gerade legal sind, absteigend nach Gewicht.
  // Bei Gleichstand gilt die Reihenfolge der Quelldateien (a.tsv bis e.tsv), sort() ist stabil.
  function routesAt(game, id) {
    if (id < 0 || !P[id][4]) return [];
    const legal = new Map(game.moves({ verbose: true }).map((m) => [m.san, m]));
    const here = nameOf(id);
    const current = here ? here.name : '';
    const routes = [];
    const families = new Map();
    for (const { san, to } of edges(id)) {
      const move = legal.get(san);
      if (!move) continue;
      const { eco, name } = nameOf(to);
      const f = family(name);
      families.set(f, (families.get(f) || 0) + 1);
      routes.push({
        index: 0,
        id: to,
        san,
        from: move.from,
        to: move.to,
        weight: P[to][3] + (P[to][1] >= 0 ? 1 : 0),
        label: '',
        name,
        eco,
        move,
      });
    }
    routes.sort((a, b) => b.weight - a.weight);
    routes.forEach((r, i) => {
      r.index = i;
      r.label = shortName(r.name, current, families.get(family(r.name)));
    });
    return routes;
  }
  const routes = (game) => routesAt(game, find(game));

  // Eigenes Brett für describe(). Es merkt sich die zuletzt gespielte Linie und spielt nur den Unterschied nach.
  // line = Züge wie übergeben, sans = wie von chess.js geschrieben, ids[i] = Stellung nach i Halbzügen, pos = Stand des Bretts
  const own = { game: new ChessCtor(), line: [], sans: [], ids: [0], pos: 0 };
  function walk(line, ply) {
    let c = 0;
    while (c < line.length && c < own.line.length && own.line[c] === line[c]) c++;
    if (c < line.length) {
      // neuer oder abweichender Zug
      seek(c);
      own.line.length = own.sans.length = c;
      own.ids.length = c + 1;
      for (; c < line.length; c++) {
        const m = own.game.move(line[c]);
        if (!m) throw new Error(`Illegal move ${line[c]} at ply ${c + 1}`);
        own.line.push(line[c]);
        own.sans.push(m.san);
        own.ids.push(find(own.game));
        own.pos++;
      }
    }
    seek(ply);
  }
  function seek(ply) {
    for (; own.pos > ply; own.pos--) own.game.undo();
    for (; own.pos < ply; own.pos++) own.game.move(own.line[own.pos]);
  }

  function describe(line, ply = line.length) {
    ply = Math.max(0, Math.min(ply, line.length));
    walk(line, ply);
    const { game, ids, sans } = own;
    const id = ids[ply];
    const soft = id < 0;
    let k = ply;
    while (ids[k] < 0) k--; // letzte Stellung auf der Karte, spätestens die Grundstellung
    const known = nameOf(ids[k]);

    const over = game.in_checkmate() ? 'Checkmate' : game.in_draw() ? 'Draw' : '';
    const ways = over ? [] : routesAt(game, id);

    const stops = [];
    let current = null;
    for (let i = 1; i <= line.length; i++) {
      if (ids[i] < 0 || P[ids[i]][1] < 0) continue; // ein Halt ist eine Stellung mit eigenem Namen
      const { eco, name } = nameOf(ids[i]);
      const stop = { ply: i, name, eco, current: false };
      stops.push(stop);
      if (i <= ply) current = stop;
    }
    if (current) current.current = true;

    return {
      eco: soft ? 'Off the map' : known ? known.eco : '',
      name: known ? known.name : 'Starting position',
      soft,
      moves: moveText(sans.slice(0, ply)),
      routes: ways,
      note: over || (!soft && !ways.length ? 'End of the line' : ''),
      stops,
      canBack: ply > 0,
      postEco: known ? known.eco : '',
    };
  }

  // Zufällig nach Gewicht
  function pickRandom(list, rnd = Math.random) {
    if (!list.length) return null;
    let x = rnd() * list.reduce((sum, r) => sum + r.weight, 0);
    for (const r of list) if ((x -= r.weight) < 0) return r;
    return list[list.length - 1];
  }

  return { key, find, nameOf, routes, describe, pickRandom, LINES };
}

export const Data = { create, LINES };
