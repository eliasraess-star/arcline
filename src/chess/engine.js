// Bewertung der Züge: Stellungen der Karte aus dem Vorrat (evals.json), alles andere rechnet Stockfish in einem Worker.
// Derselbe Worker spielt auch den Gegner. Läuft im Browser und in Node, ohne DOM.

// Grenze je Stellung: Tiefe und Knoten, damit ein Urteil nicht davon abhängt, wie beschäftigt der Rechner ist. Die Zeit ist nur Notbremse
const LIMIT = 'depth 16 nodes 250000 movetime 1800';
const KEEP = 3000;
const BUNDLE = 500; // gemerkte Live-Stellungen; ms, in denen ferne Ergebnisse gebündelt werden
const GRADES = [
  [15, 'blunder'],
  [10, 'mistake'],
  [5, 'inaccuracy'],
]; // Verlust in Gewinnprozenten
const EVEN = 2;
const EVEN_LIVE = 3; // darunter praktisch gleich gut; die kleine Live-Engine streut mehr
const STEPS = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
const DOUBT = 1; // Karte: so viel Rauschen geht zugunsten des Theoriezugs
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MAX = 1900;

// Gewinnchance von Weiss in Prozent, Formel von lichess. Matt zählt wie zehn Bauern
const win = (s) => {
  const c =
    s.mate === undefined ? Math.max(-1000, Math.min(1000, s.cp)) : s.mate > 0 ? 1000 : -1000;
  return 100 / (1 + Math.exp(-0.00368208 * c));
};

// In entschiedenen Stellungen ist die Gewinnchance gedeckelt und sieht keinen Unterschied mehr. Diese Untergrenze gilt zusätzlich:
// Matt zugelassen, Matt verpasst, viel Material verschenkt. Alles aus Sicht der ziehenden Seite, Ergebnis = Stufe in STEPS.
// was = vor dem Zug, oder (after) nach dem besten Zug; now = nach dem gespielten Zug
function floor(was, now, side, after) {
  const m = (e) => (e.mate === undefined ? 0 : e.mate * side);
  const M = m(was);
  const N = m(now);
  const A = side * was.cp;
  const B = side * now.cp; // m>0: wir setzen matt
  if (M > 0) {
    if (N > 0) return N <= (after ? M : M - 1) ? 0 : !after && M === 1 ? 2 : 1; // langsamer, oder Matt in 1 übersehen
    return M > 5 ? 1 : N < 0 || B < 700 ? 4 : B < 1000 ? 3 : 2;
  }
  if (N < 0) {
    if (M < 0) return N <= M ? 0 : N === -1 ? 2 : 1; // schneller matt als nötig
    return N < -5 ? 1 : A > -700 ? 4 : A > -1000 ? 3 : 2;
  }
  if (M || N) return 0;
  const drop = A - B;
  return drop >= 500 && B < A * (A > 0 ? 0.6 : 1.6) ? 2 : drop >= 200 && Math.abs(A) > 600 ? 1 : 0;
}

// Wie game.move(san), aber rund sechsmal so schnell: chess.js bildet die Schreibweise aller möglichen Züge und vergleicht.
// Kommt nur eine Figur in Frage, genügen Start- und Zielfeld. Alles Mehrdeutige und Falsche geht den alten Weg
function put(game, san) {
  const m = /^([KQRBN]?)([a-h]?)([1-8]?)x?([a-h])([1-8])(?:=([QRBN]))?[+#]?$/.exec(san);
  const from = [];
  if (m) {
    const [, p, f, r, x, y, q] = m;
    const type = (p || 'P').toLowerCase();
    const turn = game.turn();
    for (const a of p ? f || 'abcdefgh' : f || x) {
      for (const b of r || '12345678') {
        const c = game.get(a + b);
        const dx = Math.abs(a.charCodeAt() - x.charCodeAt());
        const dy = Math.abs(b - y);
        if (
          c &&
          c.type === type &&
          c.color === turn &&
          (p === 'N'
            ? dx * dy === 2
            : p === 'B'
              ? dx === dy
              : p === 'R'
                ? !dx || !dy
                : p === 'Q'
                  ? dx === dy || !dx || !dy
                  : p
                    ? true
                    : (turn === 'w' ? y - b : b - y) > 0 && dy < 3)
        ) {
          from.push(a + b);
        }
      }
    }
    const mv =
      from.length === 1 &&
      game.move({ from: from[0], to: x + y, promotion: (q || 'Q').toLowerCase() });
    if (mv) {
      if (mv.san.replace(/[+#]$/, '') === san.replace(/[+#]$/, '')) return mv;
      game.undo();
    }
  }
  return game.move(san);
}

/* --- Gegner --- */
// Er rechnet alle Züge flach durch und behält zu jeder Tiefe die Bewertung. Gespielt wird, was beim Hinsehen gut aussieht:
//   sight  so viele Halbzüge tief schaut er, je Zug gewürfelt. Was erst dahinter schiefgeht, übersieht er, wie ein Mensch
//   blur   Unschärfe in Gewinnprozenten: so weit darf ein Zug höchstens daneben eingeschätzt werden. Ist die Partie entschieden, weniger
//   taste  Hang zu natürlichen Zügen (Entwickeln, Rochade, Zurückschlagen)
//   slip   so oft übersieht er, dass eine Figur von weit her geschlagen werden kann
//   mate   so oft sieht er ein Matt in einem Zug
const FOES = [
  null,
  { sight: [1, 1, 1, 2, 2], blur: 15, taste: 1, slip: 0.3, mate: 0.85 },
  { sight: [2, 3, 3, 4, 4], blur: 8, taste: 0.4, slip: 0.02, mate: 0.98 },
  null,
];
const LOOK = 'depth 7 movetime ';
const STRONG = 'movetime ';
const CALM = 500; // Suche der Stufen 1 und 2, der Stufe 3; ms, unter denen keine Antwort kommt

// Was ein Zug wert scheint, aus Sicht der ziehenden Seite. Anders als win() ohne Deckel, sonst kommt in gewonnener Stellung niemand voran
const worthy = ([mate, n]) => {
  const c = mate
    ? Math.sign(n) * (4000 - 50 * Math.min(20, Math.abs(n)))
    : Math.max(-3000, Math.min(3000, n));
  return 100 / (1 + Math.exp(-0.00368208 * c)) + c / 100;
};

// Natürlichkeit eines Zugs in Gewinnprozenten. m aus moves({verbose:true}), past = bisherige Züge, board = Figuren aus der FEN
function taste(m, past, board) {
  const last = past[past.length - 1];
  const own = past[past.length - 2];
  const early = past.length < 24;
  const back = m.color === 'w' ? '1' : '8';
  let t = 0;
  if (m.captured) t += last && last.captured && last.to === m.to ? 8 : 2; // zurückschlagen sieht jeder
  if (m.san.endsWith('+')) t += 2;
  if (m.san[0] === 'O') t += 6;
  else if (m.piece === 'k' && /q/i.test(board)) t -= 6;
  if (own && own.to === m.from) t -= own.from === m.to ? 6 : early ? 2 : 0; // hin und her, zweimal dieselbe Figur
  if (early) {
    if (m.piece === 'r') t -= 3;
    if ('nb'.includes(m.piece) && m.from[1] === back) t += /[ah]/.test(m.to[0]) ? -1 : 4;
    if (m.piece === 'p' && !m.captured) {
      t += /[de]/.test(m.from[0])
        ? 3
        : /[ah]/.test(m.from[0])
          ? -2
          : /[fg]/.test(m.from[0])
            ? -1
            : 1;
    }
  } else if (m.piece === 'p' && board.replace(/[^nbrq]/gi, '').length < 5) t += 3; // im Endspiel laufen die Bauern
  return t;
}

// table: Zug 'e2e4' → je Tiefe [Matt?, Zahl, Antwort 'e7e5']
const PRICE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function choose(
  moves,
  table,
  { sight, blur, taste: t, slip, mate },
  past,
  board,
  rnd = Math.random,
) {
  const look = sight[Math.floor(rnd() * sight.length)];
  const awake = rnd() < mate;
  const blind = rnd() < slip;
  const all = [];
  // Aussetzer: Was wäre der Zug wert, wenn die Figur, die der Gegner schlagen kann, stehen bliebe? Nur wenn der Angreifer weit weg steht.
  // Bauern, Springer und Nachbarfiguren sieht man immer, Turm und Dame behält man besser im Auge
  const grid = board.replace(/\d/g, (n) => '-'.repeat(n)).split('/');
  const at = (x, y) => (grid[y] || '')[x] || '-';
  const white = moves[0].color === 'w';
  function near(x, y) {
    for (let i = -2; i < 3; i++) {
      for (let j = -2; j < 3; j++) {
        const c = at(x + i, y + j);
        const k = c.toLowerCase();
        const a = Math.abs(i);
        const b = Math.abs(j);
        if (
          c !== '-' &&
          (c === k) === white &&
          (k === 'p'
            ? a === 1 && j === (white ? -1 : 1)
            : k === 'n'
              ? a * b === 2
              : a < 2 && b < 2 && (k === 'b' ? a === b : k === 'r' ? a !== b : true))
        ) {
          return true;
        }
      }
    }
    return false;
  }
  function lost(m, back) {
    const x = back.charCodeAt(2) - 97;
    const y = 8 - back[3];
    const to = back.slice(2, 4);
    const far = Math.max(Math.abs(back.charCodeAt() - 97 - x), Math.abs(8 - back[1] - y));
    const p = to === m.to ? PRICE[m.piece] : to === m.from ? 0 : PRICE[at(x, y).toLowerCase()];
    return !p || p < 3 || far < 3 || near(x, y) || (p > 3 && rnd() < 0.5) ? 0 : p;
  }
  for (const m of moves) {
    const e = table.get(m.from + m.to + (m.promotion || ''));
    if (!e || (m.promotion && m.promotion !== 'q')) continue;
    if (m.san.endsWith('#')) {
      if (awake) return m.san;
      if (moves.length > 1) continue;
    }
    let d = Math.min(look, e.length - 1);
    while (d && !e[d]) d--;
    if (!e[d]) continue;
    all.push({ m, e: e[d], back: (e.find((x) => x && x[2]) || [])[2] });
  }
  const best = Math.max(...all.map((x) => worthy(x.e)));
  const p = Math.max(0, Math.min(1, best / 100));
  const fog = blur * Math.min(1, 0.3 + 3.5 * p * (1 - p));
  let top = null;
  let most = -1e9;
  for (const { m, e, back } of all) {
    let v = worthy(e);
    if (blind && back && !e[0]) {
      v = Math.max(v, Math.min(best, worthy([false, e[1] + 100 * lost(m, back)])));
    }
    v += t * taste(m, past, board) + fog * ((rnd() + rnd() + rnd()) / 1.5 - 1);
    if (v > most) {
      most = v;
      top = m.san;
    }
  }
  return top;
}

function create({
  evals,
  data: D,
  Chess,
  start,
  onUpdate,
  rnd = Math.random,
  calm = CALM,
  keep = KEEP,
}) {
  /* --- Vorrat --- */
  // Vier Zeichen je Stellung, geschrieben von tools/build-evals.js. Ergebnis: {cp|mate, move:{from,to,promotion}}
  const store = [];
  const live = new Map();
  const probe = new Chess();
  const square = (n) => 'abcdefgh'[n & 7] + ((n >> 3) + 1);
  function stored(id) {
    if (id < 0 || 4 * id >= evals.pos.length) return null;
    if (store[id]) return store[id];
    const [a, b, f, t] = [...evals.pos.substr(4 * id, 4)].map((c) => ABC.indexOf(c));
    const v = a * 64 + b - 2048;
    return (store[id] = {
      ...(Math.abs(v) > MAX ? { mate: v - Math.sign(v) * MAX } : { cp: v }),
      move: f === t ? null : { from: square(f), to: square(t), promotion: evals.promo[id] || 'q' },
    });
  }
  // Bester Zug in Schreibweise. Steht auch die Stellung danach auf der Karte, zählt sie mit: Zwei getrennte Rechnungen
  // weichen etwas voneinander ab, und das soll keinem Theoriezug schaden
  function best(e, fen) {
    if (e.san === undefined) {
      probe.load(fen);
      const m = e.move && probe.move(e.move);
      e.san = m ? m.san : '';
      e.next = m ? stored(D.find(probe)) : null;
    }
    return e.san;
  }

  /* --- Zugfolge --- */
  // Knoten = Stellung nach i Halbzügen: {mv, san, id, fen, key, half, white, over, rating, grades}. Eigenes Brett, spielt nur den Unterschied nach
  const game = new Chess();
  const line = [];
  const nodes = [node()];
  let pos = 0;
  function node(mv) {
    const fen = game.fen();
    const f = fen.split(' ');
    return {
      mv,
      san: mv && mv.san,
      id: D.find(game),
      fen,
      key: f.slice(0, 4).join(' '),
      half: +f[4],
      white: f[1] === 'w',
      over: '',
    };
  }
  // Wie game_over() von chess.js. Das spielt für die dreifache Stellung aber jedes Mal die ganze Partie nach, hier genügen die Schlüssel
  function ended(i, last) {
    const n = nodes[i];
    if (n.san.endsWith('#')) return 'mate';
    if (
      n.half >= 100 ||
      (i === last && game.in_stalemate()) ||
      (!/[pqr]/i.test(n.key.split(' ')[0]) && game.insufficient_material())
    ) {
      return 'draw';
    } // patt steht man nur am Schluss
    let same = 1;
    for (let k = i - 2; k >= 0 && i - k <= n.half; k -= 2) if (nodes[k].key === n.key) same++;
    return same > 2 ? 'draw' : '';
  }
  function seek(n) {
    for (; pos > n; pos--) game.undo();
    for (; pos < n; pos++) put(game, line[pos]);
  }
  function walk(to) {
    let c = 0;
    while (c < to.length && c < line.length && line[c] === to[c]) c++;
    if (c === to.length) return;
    seek(c);
    line.length = c;
    nodes.length = c + 1;
    for (; c < to.length; c++) {
      const mv = put(game, to[c]);
      if (!mv) throw new Error(`Illegal move ${to[c]} at ply ${c + 1}`);
      line.push(to[c]);
      pos++;
      nodes.push(node(mv));
      nodes[pos].over = ended(pos, to.length);
    }
  }

  /* --- Urteil --- */
  const worth = (b) => (b.over === 'draw' ? { cp: 0 } : stored(b.id) || live.get(b.key));
  function judge(a, b, san) {
    if (b.over === 'mate') return { grade: 'best', score: { mate: 0 }, best: null };
    // beide Stellungen auf der Karte: Vorrat, sonst beide aus der Live-Engine
    const known = stored(a.id);
    const both = known && (b.over || stored(b.id));
    const was = both ? known : live.get(a.key);
    const now = both || b.over ? worth(b) : live.get(b.key);
    if (!was || !now) return null;
    const top = best(known || was, a.fen);
    const side = a.white ? 1 : -1;
    let loss = side * (win(was) - win(now));
    if (both && was.next) loss = Math.min(loss, side * (win(was.next) - win(now)));
    const least =
      both && was.next
        ? Math.min(floor(was, now, side), floor(was.next, now, side, true))
        : floor(was, now, side);
    let grade =
      san === top || san === best(was, a.fen) || (loss < (both ? EVEN : EVEN_LIVE) && !least)
        ? 'best'
        : 'good';
    if (grade !== 'best') {
      for (const [min, g] of GRADES) {
        if (loss - (both ? DOUBT : 0) >= min) {
          grade = g;
          break;
        }
      }
      grade = STEPS[Math.max(STEPS.indexOf(grade), least)];
    }
    const w = worth(b);
    return {
      grade,
      score: w.mate === undefined ? { cp: w.cp } : { mate: w.mate },
      best: grade === 'best' ? null : top || null,
    };
  }
  const rate = (i) =>
    nodes[i].rating || (nodes[i].rating = judge(nodes[i - 1], nodes[i], nodes[i].san));

  function ratings(to) {
    walk(to);
    return to.map((_, i) => rate(i + 1));
  }
  function routes(to, sans) {
    walk(to);
    const a = nodes[to.length];
    const g = a.grades || (a.grades = new Map());
    return sans.map((san) => {
      if (!g.get(san)) {
        seek(to.length);
        const m = put(game, san);
        if (!m) return null;
        const r = judge(
          a,
          {
            id: D.find(game),
            key: game.fen().split(' ').slice(0, 4).join(' '),
            over: game.in_checkmate() ? 'mate' : '',
          },
          m.san,
        );
        game.undo();
        g.set(san, r && r.grade);
      }
      return g.get(san);
    });
  }

  /* --- Live-Engine --- */
  // Ein Worker, eine Suche aufs Mal (job). Der Zug des Gegners (duel) geht vor, danach laufen die Bewertungen (queue) weiter
  let queue = [];
  let front = 0;
  let at = 0;
  let due = 0;
  let duel = null;
  let job = null;
  let fish = null;
  let ready = false;
  let falls = 0;
  const now = () => performance.now();
  const say = (...l) => l.forEach((s) => fish.postMessage(s));
  // Zuerst der Zug auf dem Brett (ply, ohne Angabe der letzte), dann abwechselnd die Nachbarn nach aussen
  function follow(to, ply) {
    queue = [];
    front = 0;
    if (to) {
      walk(to);
      at = Math.max(1, Math.min(to.length, ply === undefined ? to.length : ply));
      const seen = new Set();
      for (let d = 0; d <= to.length; d++) {
        for (const i of d ? [at + d, at - d] : [at]) {
          if (i > 0 && i <= to.length && !rate(i)) {
            for (const n of [nodes[i], nodes[i - 1]]) {
              if (!n.over && !seen.has(n.key)) {
                const e = live.get(n.key);
                seen.add(n.key);
                if (e) {
                  live.delete(n.key);
                  live.set(n.key, e);
                } else queue.push(n);
              }
            }
          }
        } // Gebrauchtes nach hinten, vorne wird vergessen
        if (!d) front = queue.length;
      }
    } else {
      clearTimeout(due);
      due = 0;
    }
    pump();
  }
  // Gebraucht wird eine laufende Suche, solange nichts Wichtigeres wartet: der Gegner, oder das Urteil zum Zug auf dem Brett
  const open = () => duel && !duel.san;
  const needed = () =>
    job.duel
      ? job.duel === duel
      : !open() && queue.some((n, i) => n.key === job.key && (!front || i < front));
  function pump() {
    if (job) {
      if (!job.stale && !needed()) {
        job.stale = true;
        say('stop');
      }
      return;
    } // erst nach bestmove weiter
    if (!open() && !queue.length) return;
    if (!fish) return void boot();
    if (!ready) return;
    // ucinewgame leert die Hashtabelle: Sonst hinge ein Urteil davon ab, was vorher auf dem Brett stand
    say('ucinewgame');
    if (open()) {
      const f = FOES[duel.level];
      const ms = Math.round(Math.max(200, Math.min(f ? 800 : 950, 1500 - (now() - duel.start))));
      job = { duel, table: new Map(), stale: false };
      if (f) say('setoption name MultiPV value 256'); // gilt nur für diese Suche, siehe hear()
      say(
        `position startpos moves ${duel.past
          .map((m) => m.from + m.to + (m.promotion || ''))
          .join(' ')}`,
        `go ${f ? LOOK : STRONG}${ms}`,
      );
    } else {
      const { key, white, fen } = queue[0];
      job = { key, white, info: '', stale: false };
      say(`position fen ${fen}`, `go ${LIMIT}`);
    }
  }
  function hear(text) {
    if (text === 'uciok') say('setoption name Hash value 32', 'isready');
    else if (text === 'readyok') {
      ready = true;
      pump();
    } else if (!job) return;
    else if (/ score (cp|mate) /.test(text) && !/bound/.test(text)) {
      if (!job.duel) job.info = text;
      else {
        const m = / depth (\d+) .* score (cp|mate) (-?\d+) .* pv (\S+)(?: (\S+))?/.exec(text);
        if (m) {
          const e = job.table.get(m[4]) || [];
          e[m[1]] = [m[2] === 'mate', +m[3], m[5]];
          job.table.set(m[4], e);
        }
      }
    } else if (text.startsWith('bestmove')) {
      const was = job;
      const m = text.split(' ')[1];
      const to = { from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] || 'q' };
      job = null;
      if (was.duel) {
        if (FOES[was.duel.level]) say('setoption name MultiPV value 1');
        if (!was.stale) decide(was, to);
      } else if (!was.stale) {
        queue = queue.filter((n, i) => n.key !== was.key || (i < front && front--, false));
        const s = / score (cp|mate) (-?\d+)/.exec(was.info);
        if (s) {
          live.set(was.key, { [s[1]]: (was.white ? 1 : -1) * s[2] || 0, move: to });
          if (live.size > keep) live.delete(live.keys().next().value);
          tell(was.key);
        }
      }
      pump();
    }
  }
  // Melden, was sich geändert hat: rund um den Zug auf dem Brett sofort, alles andere gebündelt
  const flush = () => {
    clearTimeout(due);
    due = 0;
    onUpdate();
  };
  function tell(key) {
    let hit = !!due;
    let near = false;
    nodes.forEach((n, i) => {
      if (i && !n.rating && (n.key === key || nodes[i - 1].key === key) && rate(i)) {
        hit = true;
        if (Math.abs(i - at) < 2) near = true;
      }
    });
    if (near || (hit && !queue.length)) flush();
    else if (hit && !due) due = setTimeout(flush, BUNDLE);
  }

  // Zug des Gegners. Löst mit null auf, wenn er verworfen wird oder keine Engine da ist
  function play(to, level) {
    settle(null);
    walk(to);
    const n = nodes[to.length];
    level = Math.min(FOES.length - 1, Math.round(level));
    if (n.over || !(level > 0)) {
      pump();
      return Promise.resolve(null);
    }
    return new Promise((done) => {
      const d = (duel = {
        done,
        level,
        fen: n.fen,
        past: nodes.slice(1, to.length + 1).map((x) => x.mv),
        start: now(),
        san: null,
        timer: 0,
      });
      // Hängt die Engine, gilt sie als ausgefallen. In zwei Schritten, damit ein aufgeklappter Laptop sie nicht gleich verwirft
      d.guard = setTimeout(() => {
        d.guard = setTimeout(() => {
          settle(null);
          fall();
        }, 2000);
      }, 6000);
      pump();
    });
  }
  function settle(san) {
    const d = duel;
    duel = null;
    if (d) {
      clearTimeout(d.timer);
      clearTimeout(d.guard);
      d.done(san);
    }
  }
  function cancel() {
    if (duel) {
      settle(null);
      pump();
    }
  }
  // Engine schon starten, wenn ein Gegner gewählt wird: Der erste Zug wartet dann nicht darauf
  const warm = () => {
    if (!fish) boot();
  };
  function decide({ duel: d, table }, to) {
    probe.load(d.fen);
    const f = FOES[d.level];
    const own =
      f && choose(probe.moves({ verbose: true }), table, f, d.past, d.fen.split(' ')[0], rnd);
    const m = own ? null : probe.move(to);
    d.san = own || (m && m.san);
    if (!d.san) return settle(null);
    d.timer = setTimeout(() => settle(d.san), Math.max(0, d.start + calm * (1 + rnd()) - now()));
  }

  // Fällt die Engine aus, gibt es einen zweiten Versuch, danach bleibt es still
  function fall() {
    if (fish && fish.terminate) fish.terminate();
    fish = job = null;
    ready = false;
    falls++;
    if (open()) pump();
  }
  function boot() {
    if (falls > 1) return settle(null);
    let me = (fish = {}); // nach einem Ausfall zählt nur noch die neue Engine
    start()
      .then((worker) => {
        if (fish !== me) return void worker.terminate();
        me = fish = worker;
        fish.onmessage = (e) => {
          if (typeof e.data !== 'string' || fish !== me) return;
          if (e.data === 'failed') fall();
          else for (const l of e.data.split('\n')) hear(l.trim());
        };
        fish.onerror = (e) => {
          e.preventDefault();
          if (fish === me) fall();
        };
        fish.postMessage('uci');
      })
      .catch(() => {
        if (fish === me) fall();
      });
  }

  return { ratings, routes, follow, play, cancel, warm };
}

export const Engine = { create, win, floor, choose, taste, put, FOES };
