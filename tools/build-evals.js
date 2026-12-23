// Bewertet alle Stellungen aus data/atlas.json mit einem vollen Stockfish und schreibt data/evals.json.
//   node tools/build-evals.js <Engine: Binary oder stockfish-19-single.js> <Zwischenstand.jsonl> [Prozesse=3]
// Abbrechen ist erlaubt: Der Zwischenstand wächst blockweise, ein neuer Aufruf rechnet nur, was fehlt.
// Zwei Durchgänge: zuerst alles gleich tief, dann tiefer, wo Rauschen einen Theoriezug abwerten könnte:
// rund um die Schwelle «ungenau» (5 Prozent) und bei jedem Hauptweg, der schlecht aussieht.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const R = path.resolve(__dirname, '..');
const { Chess } = require(path.join(R, 'vendor/chess.js'));
const [engine, store, jobs = 3] = process.argv.slice(2);
const DEPTH = 15;
const DEEP = 18;
const BLOCK = 40;
const DOUBT = [4, 7];
if (!store) {
  throw new Error('Aufruf: node tools/build-evals.js <Engine> <Zwischenstand.jsonl> [Prozesse]');
}
const { P } = JSON.parse(fs.readFileSync(path.join(R, 'data/atlas.json'), 'utf8'));
const edges = P.map((p) => (p[4] ? p[4].split(' ').map((e) => e.split(':')) : []));

// Reihenfolge der Tiefensuche: Nachbarn im Baum teilen sich die Hashtabelle
const fens = [];
const over = [];
const order = [];
const game = new Chess();
(function visit(id) {
  fens[id] = game.fen();
  over[id] = game.in_checkmate() ? { mate: 0 } : game.in_draw() ? { cp: 0 } : null;
  order.push(id);
  for (const [san, to] of edges[id]) {
    if (!fens[to]) {
      if (!game.move(san)) throw new Error(`${san} in ${fens[id]}`);
      visit(+to);
      game.undo();
    }
  }
})(0);

const done = [new Map(), new Map()];
let name = ''; // je Durchgang: Stellung → {cp|mate, best}
if (fs.existsSync(store)) {
  for (const l of fs.readFileSync(store, 'utf8').split('\n')) {
    if (l) {
      const [pass, id, r] = JSON.parse(l);
      if (pass === 'name') name = id;
      else done[pass].set(id, r);
    }
  }
}

async function uci() {
  const js = /\.js$/.test(engine);
  const p = spawn(js ? process.execPath : engine, js ? [engine] : [], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  let buf = '';
  let hear = () => {};
  p.stdout.on('data', (d) => {
    buf += d;
    const l = buf.split('\n');
    buf = l.pop();
    l.forEach((x) => hear(x.trim()));
  });
  p.on('exit', (c) => {
    if (!p.bye) {
      console.error(`Engine beendet: ${c}`);
      process.exit(1);
    }
  });
  const say = (s) => p.stdin.write(`${s}\n`);
  const ask = (s, end) =>
    new Promise((ok) => {
      let info = '';
      hear = (l) => {
        if (/ score /.test(l) && !/bound/.test(l)) info = l;
        if (l.startsWith(end)) ok({ info, l });
      };
      say(s);
    });
  const name = await new Promise((ok) => {
    let n = '';
    hear = (l) => {
      if (l.startsWith('id name')) n = l.slice(8);
      if (l === 'uciok') ok(n);
    };
    say('uci');
  });
  say('setoption name Hash value 64');
  await ask('isready', 'readyok');
  return {
    name,
    fresh: () => {
      say('ucinewgame');
      return ask('isready', 'readyok');
    },
    quit() {
      p.bye = true;
      say('quit');
    },
    async eval(fen, depth) {
      say(`position fen ${fen}`);
      const { info, l } = await ask(`go depth ${depth}`, 'bestmove');
      const [, kind, n] = /score (cp|mate) (-?\d+)/.exec(info);
      return { [kind]: (fen.split(' ')[1] === 'w' ? 1 : -1) * n || 0, best: l.split(' ')[1] };
    },
  };
}

async function pass(n, ids, depth) {
  const todo = [];
  const t = Date.now();
  for (let i = 0; i < ids.length; i += BLOCK) {
    const b = ids.slice(i, i + BLOCK);
    if (b.some((id) => !done[n].has(id))) todo.push(b);
  }
  const all = todo.length;
  await Promise.all(
    Array.from({ length: Math.min(jobs, all) }, async () => {
      const e = await uci();
      if (!name) fs.appendFileSync(store, `${JSON.stringify(['name', (name = e.name)])}\n`);
      for (let b; (b = todo.shift());) {
        await e.fresh();
        const out = []; // jeder Block beginnt frisch: Ergebnis hängt nicht von der Aufteilung ab
        for (const id of b) {
          const r = over[id] || (await e.eval(fens[id], depth));
          done[n].set(id, r);
          out.push(JSON.stringify([n, id, r]));
        }
        fs.appendFileSync(store, `${out.join('\n')}\n`);
        const k = all - todo.length;
        if (k % 10 === 0 || k === all) {
          console.log(
            `Tiefe ${depth}: ${k}/${all} Blöcke, ${((Date.now() - t) / 6e4).toFixed(1)} min`,
          );
        }
      }
      e.quit();
    }),
  );
}

const win = (r) => {
  const c =
    r.mate === undefined ? Math.max(-1000, Math.min(1000, r.cp)) : r.mate > 0 ? 1000 : -1000;
  return 100 / (1 + Math.exp(-0.00368208 * c));
};
const value = (id) => {
  const r = done[0].get(id);
  return over[id] && r.mate === 0 ? (fens[id].split(' ')[1] === 'w' ? 0 : 100) : win(r);
};

// Ablage: vier Zeichen je Stellung. Zwei für die Bewertung (2048+Centipawns, ab 1901 Matt in n), zwei für Start- und Zielfeld.
// Umwandlung gilt als Dame, Ausnahmen stehen in promo. Matt auf dem Brett: 2048 und kein Zug (a1a1).
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MAX = 1900;
const sq = (s) => ABC[s.charCodeAt(0) - 97 + 8 * (s[1] - 1)];
function pack(id, promo) {
  const r = done[1].get(id) || done[0].get(id);
  const b = r.best || 'a1a1';
  const v =
    2048 +
    (r.mate
      ? Math.sign(r.mate) * (MAX + Math.min(147, Math.abs(r.mate)))
      : r.mate === 0
        ? 0
        : Math.max(-MAX, Math.min(MAX, r.cp)));
  if (b[4] && b[4] !== 'q') promo[id] = b[4];
  return ABC[v >> 6] + ABC[v & 63] + sq(b) + sq(b.slice(2));
}

(async () => {
  await pass(0, order, DEPTH);
  const doubt = new Set();
  order.forEach((id) => {
    const s = fens[id].split(' ')[1] === 'w' ? 1 : -1;
    const b = done[0].get(id).best;
    const m =
      b && new Chess(fens[id]).move({ from: b.slice(0, 2), to: b.slice(2, 4), promotion: b[4] });
    const top = m && edges[id].find((e) => e[0] === m.san);
    const was = top ? Math.min(s * value(id), s * value(+top[1])) : s * value(id); // wie in src/engine.js: der beste Zug zählt mit, wenn er auf der Karte steht
    const weight = (e) => P[e[1]][3] + (P[e[1]][1] >= 0);
    const head = edges[id].reduce((a, e) => (a && weight(a) >= weight(e) ? a : e), null);
    for (const e of edges[id]) {
      const loss = was - s * value(+e[1]);
      if (e !== top && loss > DOUBT[0] && (loss < DOUBT[1] || e === head)) {
        for (const x of [id, e[1], top ? top[1] : id]) doubt.add(+x);
      }
    }
  });
  const again = order.filter((id) => doubt.has(id) && !over[id]);
  const promo = {};
  console.log(`Zweiter Durchgang: ${again.length} Stellungen`);
  await pass(1, again, DEEP);
  const out = {
    engine: name.split(/\s+/).slice(0, 2).join(' '),
    depth: DEPTH,
    deep: DEEP,
    pos: P.map((_, id) => pack(id, promo)).join(''),
    promo,
  };
  fs.writeFileSync(path.join(R, 'data/evals.json'), JSON.stringify(out));
  console.log(
    'evals.json',
    `${(JSON.stringify(out).length / 1024).toFixed(1)} KB, ${P.length} Stellungen, ${out.engine}`,
  );
})();
