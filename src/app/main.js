/* Ablauf: hält den Zustand und verbindet Daten, Szene, Figuren, Wege und Oberfläche. */
import { Chess } from 'chess.js';
import { WEB, loadData, startEngine } from './platform.js';
import { Data } from '../chess/openings.js';
import { Engine } from '../chess/engine.js';
import { Library } from '../chess/library.js';
import { Postcard } from '../ui/postcard.js';
import { createSound } from './sound.js';
import { UI } from '../ui/ui.js';
const START = ['e4', 'c5', 'Nf3'];
const PAUSE = 260;
const FAST = 170;
const KEEP = 'arcline';
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// zwei Bilder zeichnen lassen; im Hintergrund-Tab nicht ewig warten
const painted = () =>
  Promise.race([
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    wait(600),
  ]);

async function boot() {
  const body = document.body;
  const fail = () => {
    body.classList.remove('is-loading', 'is-busy');
    body.classList.add('no-3d');
  };
  await painted();
  const stage = $('stage');
  const mqPhone = matchMedia('(max-width:760px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let board;
  try {
    board = (await import('../board/board3d.js')).createBoard({
      container: stage,
      reduced,
      mobile: mqPhone.matches,
    });
  } catch (e) {
    console.error(e);
    return fail();
  }
  const S = board.scene;
  const P = board.pieces;

  const [json, evals] = await Promise.all([loadData('atlas'), loadData('evals')]);
  const D = Data.create(json, Chess);
  const L = Library.create({ json, data: D, Chess });
  const A = createSound();
  const st = {
    game: new Chess(),
    line: [],
    ply: 0,
    view: null,
    selected: null,
    busy: false,
    fork: null,
    reduced,
    engine: true,
    foe: 0,
    side: 'w',
    thinking: false,
  }; // foe: Stärke des Gegners, 0 = aus; side: Farbe des Menschen
  const web = /^https?:$/.test(location.protocol);
  const U = UI.create({
    board: $('board'),
    card: $('card'),
    lines: D.LINES,
    search: (t) => L.search(t),
    web,
    actions: {
      play: (i) => playRoute(i),
      hover: (i) => R.hover(i),
      back,
      forward: next,
      random,
      flip: () => S.flip(),
      reset,
      line: playLine,
      open: playMoves,
      paste,
      jump,
      better,
      white: () => S.white(),
      engine,
      foe,
      sound,
      postcard,
      copy: () => (st.card ? Postcard.copy(st.card) : Promise.resolve(false)),
      picture: () => st.card || null,
      link,
      pgn: () => L.pgn(st.line, { ratings: E.ratings(st.line) }),
    },
  });
  const R = board.routes({
    signs: $('signs'),
    reduced,
    maxSigns: mqPhone.matches ? 2 : 3,
    onPlay: (i) => playRoute(i),
    onHover: (i) => U.hover(i),
    obstacles: () => U.obstacles(),
  });

  /* --- Zeichnen --- */
  function card() {
    st.view = D.describe(st.line, st.ply);
    judge();
    U.render(st.view);
  }

  /* --- Bewertung --- */
  const E = Engine.create({
    evals,
    data: D,
    Chess,
    start: startEngine,
    onUpdate: () => {
      if (st.view && !st.busy) refresh();
    },
  });
  const over = () => st.game.game_over();
  function judge() {
    const v = st.view;
    const on = st.engine;
    v.line = st.line.slice();
    v.ply = st.ply;
    v.engine = on;
    v.canForward = st.ply < st.line.length;
    v.foe = st.foe;
    v.side = st.side;
    v.thinking = st.thinking;
    v.sound = A.on();
    v.over = over();
    v.ratings = on ? E.ratings(st.line) : [];
    v.grades = on
      ? E.routes(
          st.line.slice(0, st.ply),
          v.routes.map((r) => r.san),
        )
      : [];
  }
  function refresh() {
    judge();
    U.rate(st.view);
  }
  function engine() {
    st.engine = !st.engine;
    E.follow(st.engine ? st.line : null, st.ply);
    refresh();
    keep();
  }
  function sound() {
    A.toggle();
    refresh();
    keep();
  }
  // Eigene Figuren, die ziehen können: ihre Köpfe sollen unter keinem Schild verschwinden
  const movers = () =>
    [...new Set(st.game.moves({ verbose: true }).map((m) => m.from))].map((sq) => ({
      sq,
      type: st.game.get(sq).type,
    }));
  function render() {
    card();
    show();
  }
  // Spielt ein Gegner mit, bleibt das Brett frei von Hinweisen. Die Wege stehen weiter in der Karte
  function show() {
    S.setInsets(U.insets());
    if (st.foe) R.clear();
    else R.show(st.view.routes, movers());
    if (st.engine) E.follow(st.line, st.ply);
  }

  /* --- Merken und teilen --- */
  const tail = () => (st.line.length ? `#${L.encode(st.line, st.ply)}` : '');
  function link() {
    return location.href.split('#')[0] + tail();
  }
  function keep() {
    try {
      localStorage.setItem(
        KEEP,
        JSON.stringify({
          line: st.line,
          ply: st.ply,
          engine: st.engine,
          sound: A.on(),
          foe: st.foe,
          side: st.side,
        }),
      );
    } catch {}
    try {
      history.replaceState(null, '', tail() || location.pathname + location.search);
    } catch {}
  } // Safari begrenzt die Zahl der Aufrufe
  function kept() {
    try {
      return JSON.parse(localStorage.getItem(KEEP)) || {};
    } catch (e) {
      return {};
    }
  }

  /* --- Züge --- */
  // Alles, was die Stellung ändert, läuft hier durch: nie zwei Dinge gleichzeitig.
  // Der zweite Klick eines Doppelklicks gilt nie der nächsten Stellung, auch wenn der Zug ohne Animation sofort steht
  let began = -1e9;
  const echo = () => performance.now() - began < 520; // Windows wertet bis 500 ms als Doppelklick
  document.addEventListener(
    'click',
    (e) => {
      if (e.detail > 1 && echo() && e.target.closest('.route,.stop')) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  // turn zählt jede Änderung der Stellung. Was auf etwas wartet, merkt sich den Stand und gibt auf, wenn er überholt ist
  let turn = 0;
  function begin() {
    turn++;
    clearTimeout(dream);
    dream = 0;
    began = performance.now();
    st.thinking = false;
    E.cancel();
    deselect();
    R.clear();
    S.setCursor('');
    S.poke();
    return turn;
  }
  // Eine ganze Folge von Zügen: solange ist die Bedienung gesperrt
  async function run(job) {
    if (st.busy) return false;
    begin();
    st.busy = true;
    body.classList.add('is-busy');
    U.busy(true);
    try {
      await job();
    } catch (e) {
      console.error(e);
      load(st.line, st.ply);
    } finally {
      st.busy = false;
      body.classList.remove('is-busy');
      U.busy(false);
      S.poke();
      render();
      keep();
    }
    return true;
  }
  // Ein einzelner Zug: Stellung und Karte gelten sofort, die Figur gleitet hinterher. Wer schneller ist, wartet nicht auf sie
  async function single(change) {
    if (st.busy) return false;
    const mine = begin();
    try {
      const glide = change();
      card();
      keep();
      await glide;
    } catch (e) {
      console.error(e);
      load(st.line, st.ply);
      card();
    }
    if (mine === turn && !st.busy) {
      S.poke();
      show();
    }
    return mine === turn;
  }
  function forward(san, ms) {
    const mv = st.game.move(san);
    if (!mv) throw new Error(`Illegal move ${san}`);
    if (st.line[st.ply] !== mv.san) {
      if (st.line.length > st.ply && (!st.fork || st.ply < st.fork.ply)) {
        st.fork = { line: st.line, ply: st.ply };
      } // Abzweigung: Wer sie zurücknimmt, bekommt die alte Fortsetzung wieder
      st.line = [...st.line.slice(0, st.ply), mv.san];
    }
    st.ply++;
    room();
    const check = st.game.in_checkmate() ? 'mate' : st.game.in_check() ? 'check' : '';
    return P.move(mv, { ...(ms == null ? {} : { ms }), onLand: () => A.move(mv, check) });
  }
  function backward(ms) {
    const mv = st.game.undo();
    if (!mv) return Promise.resolve();
    st.ply--;
    if (st.fork && st.ply <= st.fork.ply) {
      st.line = st.fork.line;
      st.fork = null;
    }
    return P.unmove(mv, { ...(ms == null ? {} : { ms }), onLand: () => A.move(mv, '', true) }).then(
      room,
    );
  }
  // Neben dem Brett Platz für die Geschlagenen freihalten: eine oder zwei Reihen
  function room() {
    const n = { w: 0, b: 0 };
    for (const m of st.game.history({ verbose: true })) if (m.captured) n[m.color]++;
    const most = Math.max(n.w, n.b);
    S.setRoom(most > 8 ? 1.75 : most ? 1.05 : 0);
  }
  // Zustand ohne Animation setzen
  function load(line, ply = line.length) {
    const g = new Chess();
    line = line.slice();
    for (let i = 0; i < ply; i++) {
      const mv = g.move(line[i]);
      if (!mv) throw new Error(`Illegal move ${line[i]}`);
      line[i] = mv.san;
    }
    st.game = g;
    st.line = line;
    st.ply = ply;
    st.fork = null;
    P.sync(line, ply, Chess);
    S.touchShadows();
    room();
  }

  /* --- Damengambit: das Brett an der Decke --- */
  const C = board.ceiling ? board.ceiling({ Chess, reduced }) : null;
  const GAMBIT = 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b';
  // Einmal pro Besuch, und nur wenn wirklich Ruhe ist: Auch eine bewegte Maus schiebt sie hinaus
  let dream = 0;
  let dreamt = false;
  // Solange die Decke zu sehen ist, weckt eine Eingabe nur auf und bewirkt sonst nichts. Unsichtbares soll niemand treffen
  let eaten = false;
  const awake = (e) => {
    clearTimeout(dream);
    dream = 0;
    if (e && e.type === 'pointerdown') eaten = false;
    if (!C || !C.active()) return;
    const deep = body.classList.contains('is-asleep');
    C.stop();
    if (!e || !deep || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key || '')) return;
    if (e.type === 'pointerdown') eaten = true;
    e.stopImmediatePropagation();
    if (e.type === 'keydown') e.preventDefault();
  };
  addEventListener(
    'click',
    (e) => {
      if (eaten && e.detail) {
        eaten = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  const drowsy = () => {
    clearTimeout(dream);
    dream =
      C && !dreamt
        ? setTimeout(() => {
            dream = 0;
            if (!st.busy && !U.isOpen() && !document.hidden) {
              dreamt = true;
              C.play();
            }
          }, 1300)
        : 0;
  };
  addEventListener(
    'pointermove',
    () => {
      if (dream) drowsy();
    },
    { capture: true, passive: true },
  );
  for (const n of ['pointerdown', 'keydown', 'wheel']) {
    addEventListener(n, awake, { capture: true, passive: n === 'wheel' });
  }

  const legal = (san) => st.game.moves().includes(san);
  // Am Ende der Folge ist der Gegner dran: Niemand zieht für ihn, auch nicht, bevor er zu überlegen beginnt
  const waits = () =>
    st.thinking || (!!st.foe && st.game.turn() !== st.side && st.ply === st.line.length);
  const resume = (ok) => {
    if (ok && st.ply === st.line.length) reply();
    return ok;
  };
  function play(san, his) {
    if (st.busy || (!his && waits()) || !legal(san)) return Promise.resolve(false);
    return single(() => forward(san)).then((ok) => {
      if (ok) {
        if (!st.foe && st.game.fen().startsWith(GAMBIT)) drowsy();
        reply();
      }
      return true;
    });
  }
  const playRoute = (i) => {
    const r = st.view.routes[i];
    return r ? play(r.san) : Promise.resolve(false);
  };
  // Gegen einen Gegner nimmt «Zurück» auch dessen Antwort zurück
  function back() {
    if (!st.ply) return Promise.resolve(false);
    const two = st.foe && st.ply > 1 && st.game.turn() === st.side;
    return two
      ? run(async () => {
          await backward(FAST);
          await backward(FAST);
        })
      : single(() => backward());
  }
  function next() {
    return st.ply < st.line.length
      ? single(() => forward(st.line[st.ply])).then(resume)
      : Promise.resolve(false);
  }
  function reset() {
    return run(async () => load([], 0)).then((ok) => {
      if (ok) reply();
      return ok;
    });
  }
  function random() {
    const all = st.game.moves();
    const r = D.pickRandom(st.view.routes);
    const san = r ? r.san : all[Math.floor(Math.random() * all.length)];
    return san ? play(san) : Promise.resolve(false);
  }
  function playLine(i) {
    return run(async () => {
      load([], 0);
      card();
      for (const san of D.LINES[i].moves) {
        await wait(reduced ? 0 : PAUSE);
        await forward(san);
        card();
      }
    }).then((ok) => {
      if (ok) {
        if (!st.foe && D.LINES[i].name.startsWith("Queen's Gambit")) drowsy();
        reply();
      }
      return ok;
    });
  }
  // Treffer der Suche: zügig abspielen, höchstens rund vier Sekunden
  function playMoves(moves) {
    const ms = Math.max(70, Math.min(300, 4000 / moves.length - 40));
    return run(async () => {
      load([], 0);
      card();
      for (const san of moves) {
        await forward(san, ms);
        if (!reduced) await wait(40);
        card();
      }
    }).then((ok) => {
      if (ok) reply();
      return ok;
    });
  }
  // Eingefügte Partie oder Zugfolge. Falsch, wenn nichts Lesbares dabei ist
  function paste(text) {
    const at = text.indexOf('#');
    const g = (at >= 0 && text.length < 4000 && L.decode(text.slice(at).trim())) || L.parse(text);
    if (!g || !g.line.length || st.busy) return false;
    run(async () => load(g.line, g.ply === undefined ? g.line.length : g.ply)).then(resume);
    return true;
  }
  // quick: beim Ziehen auf der Kurve springt das Brett sofort mit
  function jump(ply, quick) {
    if (ply === st.ply || ply < 0 || ply > st.line.length) return Promise.resolve(false);
    if (quick) {
      return run(async () => {
        const f = st.fork;
        load(st.line, ply);
        st.fork = f;
      }).then(resume);
    }
    const far = Math.abs(ply - st.ply);
    const ms = far > 8 ? Math.max(30, 1400 / far) : FAST;
    return run(async () => {
      while (st.ply > ply) await backward(ms);
      while (st.ply < ply) await forward(st.line[st.ply], ms);
    }).then(resume);
  }
  // Den letzten Zug durch den besseren ersetzen
  function better() {
    const r = E.ratings(st.line)[st.ply - 1];
    if (!r || !r.best) return Promise.resolve(false);
    return run(async () => {
      await backward(FAST);
      await forward(r.best);
    }).then((ok) => {
      if (ok) reply();
      return ok;
    });
  }

  /* --- Gegner --- */
  // Auf der Karte antwortet die Theorie, nach Gewicht gewürfelt, daneben Stockfish
  async function reply() {
    if (!st.foe || st.busy || over() || st.game.turn() === st.side) return;
    const mine = turn;
    st.thinking = true;
    refresh();
    const good = st.view.routes.filter(
      (r, i) =>
        st.foe < 2 || !/mistake|blunder/.test(E.routes(st.line.slice(0, st.ply), [r.san])[0] || ''),
    );
    let san = null;
    if (good.length) {
      await wait(reduced ? 250 : 600);
      san = D.pickRandom(good).san;
    } else {
      try {
        san = await E.play(st.line.slice(0, st.ply), st.foe);
      } catch (e) {
        console.error(e);
      }
    }
    if (mine !== turn || !st.foe) return;
    st.thinking = false;
    if (san) play(san, true);
    else {
      st.foe = 0;
      render();
    }
  }
  function foe() {
    if (st.busy) return;
    if (!st.foe) st.side = over() ? 'w' : st.game.turn();
    st.foe = (st.foe + 1) % 4;
    turn++;
    st.thinking = false;
    E.cancel();
    if (st.foe === 1) {
      S.face(st.side);
      E.warm();
    }
    render();
    keep();
    reply();
  }

  async function postcard() {
    if (st.busy || st.printing) return;
    st.printing = true;
    try {
      P.settle();
      R.finish();
      const v = st.view;
      const shot = S.snapshot({ width: 1200, height: 1000, hide: [R.marks] });
      st.card = await Postcard.draw({ board: shot, name: v.name, moves: v.moves, eco: v.postEco });
      U.postcard(st.card, [v.name, v.postEco, v.moves].filter(Boolean).join(', '));
    } finally {
      st.printing = false;
    }
  }

  /* --- Antippen --- */
  function select(sq) {
    st.selected = sq;
    const seen = new Map();
    for (const m of st.game.moves({ square: sq, verbose: true })) {
      seen.set(m.to, { sq: m.to, capture: !!m.captured });
    }
    R.select(sq, [...seen.values()]);
  }
  function deselect() {
    if (st.selected) {
      st.selected = null;
      R.deselect();
    }
  }
  // Was würde ein Tipp auf dieses Feld tun? Liefert eine Funktion oder null.
  function intent(sq) {
    if (waits()) return null;
    const g = st.game;
    const pc = g.get(sq);
    const own = pc && pc.color === g.turn();
    if (st.selected) {
      if (sq === st.selected) return deselect;
      const ms = g.moves({ square: st.selected, verbose: true }).filter((m) => m.to === sq);
      if (ms.length) return () => play((ms.find((m) => m.promotion === 'q') || ms[0]).san);
    }
    if (own) return () => select(sq);
    const to = st.view.routes.filter((r) => r.to === sq);
    return to.length === 1 ? () => playRoute(to[0].index) : null;
  }
  // Es gilt, was man sieht: trifft der Zeiger eine Figur, dann sie und nie das Feld dahinter. Sonst das Feld,
  // und wenn das nichts bewirkt, die knapp verfehlte Figur (grosszügig für Finger).
  function aim(x, y) {
    const ray = S.ray(x, y);
    const hit = P.pick(ray, true);
    if (hit) return intent(hit.sq);
    const q = S.pickSquare(ray);
    const f = q && intent(q.sq);
    if (f) return f;
    const near = P.pick(ray);
    return near && intent(near.sq);
  }
  let tx = -99;
  let ty = -99;
  S.onTap = (x, y) => {
    const same = Math.hypot(x - tx, y - ty) < 14;
    tx = x;
    ty = y;
    if (same && echo()) return void (held = null);
    if (held) {
      const s = held;
      held = null;
      if (s.isConnected) s.click();
      return;
    }
    if (document.activeElement !== stage) stage.focus({ preventScroll: true });
    U.closeAll();
    if (st.busy) return;
    const f = aim(x, y);
    if (f) f();
    else deselect();
  };
  S.onHover = (x, y) => S.setCursor(x != null && !st.busy && aim(x, y) ? 'pointer' : '');

  // Schilder liegen über dem Brett, sollen aber keine Geste schlucken: Rad, Ziehen und Zwei-Finger-Zoom gehen ans Brett weiter.
  // Bleibt es beim Tippen, kommt der Tipp über S.onTap zum Schild zurück.
  let held = null;
  const signs = $('signs');
  signs.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = e.target.closest('.sign');
    S.canvas.dispatchEvent(new PointerEvent('pointerdown', e));
  });
  S.canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.isTrusted) held = null;
    },
    true,
  );
  signs.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      S.canvas.dispatchEvent(new WheelEvent('wheel', e));
    },
    { passive: false },
  );
  for (const n of ['touchstart', 'touchmove']) {
    signs.addEventListener(
      n,
      (e) => {
        if (e.touches.length > 1 && e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
  }

  /* --- Tastatur --- */
  // Der Fokusrahmen gehört zur Tastatur: Tippen und Klicken blenden ihn aus, die nächste Taste wieder ein
  body.classList.add('is-keys');
  addEventListener('pointerdown', () => body.classList.remove('is-keys'), true);
  addEventListener('keydown', () => body.classList.add('is-keys'), true);
  let file = '';
  document.addEventListener('keydown', (e) => {
    if (e.repeat && e.key === 'Enter') return e.preventDefault(); // gehaltenes Enter spielt nicht weiter
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || U.isOpen()) return;
    const el = document.activeElement;
    const onBoard = !el || el === body || el === stage;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') S.rotate(k === 'ArrowLeft' ? -0.26 : 0.26);
    else if (k === 'Backspace' || k === ',') back();
    else if (k === '.') next();
    else if (!onBoard) return;
    else if (k === 'Enter') playRoute(0);
    else if (k === 'Escape') deselect();
    else if (el === stage && (k === 'ArrowUp' || k === 'ArrowDown')) {
      S.tilt(k === 'ArrowUp' ? -0.1 : 0.1);
    } else if (k === '+' || k === '-') S.zoom(k === '+' ? 1.12 : 1 / 1.12);
    else if (/^[a-h]$/i.test(k)) {
      file = k.toLowerCase();
      return;
    } else if (/^[1-8]$/.test(k) && file) {
      if (!st.busy) {
        const f = intent(file + k);
        if (f) f();
        else deselect();
      }
    } else return;
    file = '';
    e.preventDefault();
  });

  /* --- Grösse --- */
  let queued = 0;
  const fit = () => {
    queued = 0;
    S.resize();
    R.setMaxSigns(mqPhone.matches ? 2 : 3);
    S.setInsets(U.insets(), true);
  };
  const later = () => {
    if (!queued) queued = requestAnimationFrame(fit);
  };
  addEventListener('resize', later);
  if (window.ResizeObserver) new ResizeObserver(later).observe(stage);
  mqPhone.addEventListener('change', () => {
    if (!st.busy) render();
  });

  // Einfügen klappt überall, auch ohne das Suchfeld zu öffnen
  document.addEventListener('paste', (e) => {
    if (e.defaultPrevented || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const t = e.clipboardData && e.clipboardData.getData('text');
    if (t && paste(t)) {
      e.preventDefault();
      U.closeAll();
    }
  });

  /* --- Los --- */
  // Vorrang: Link, dann der letzte Besuch, sonst der Anfang des Sizilianers
  const old = kept();
  const linked = L.decode(location.hash);
  let first = linked || (Array.isArray(old.line) ? { line: old.line, ply: old.ply } : null);
  if (old.engine === false) st.engine = false;
  if (old.sound === false) A.toggle();
  try {
    if (first) {
      load(first.line);
      load(first.line, Math.max(0, Math.min(first.line.length, first.ply | 0)));
    }
  } catch (e) {
    first = null;
  }
  if (!first) load(START);
  // Dieselbe Partie wie beim letzten Besuch: Der Gegner sitzt noch da. Ein fremder Link beginnt ohne ihn
  if (
    first &&
    Array.isArray(old.line) &&
    old.line.join() === st.line.join() &&
    old.foe > 0 &&
    old.foe < 4
  ) {
    st.foe = old.foe | 0;
    st.side = old.side === 'b' ? 'b' : 'w';
  }
  addEventListener('hashchange', () => {
    const to = L.decode(location.hash);
    if (to && !st.busy) {
      if (C && C.active()) C.stop();
      U.closeAll();
      run(async () => load(to.line, to.ply)).then(resume);
    }
  });
  card();
  S.resize();
  S.setInsets(U.insets(), true);
  S.onFrame(() => U.compass(S.azimuth()));
  Object.assign(app, {
    state: st,
    D,
    L,
    S,
    P,
    R,
    U,
    E,
    C,
    A,
    play,
    jump,
    load: (line, ply) => {
      begin();
      load(line, ply);
      render();
    },
  });
  if (st.foe) {
    S.face(st.side);
    E.warm();
  }
  S.start();
  body.classList.remove('is-loading');
  show();
  if (st.ply === st.line.length) reply();
  // Als App auf dem Startbildschirm, auch ohne Netz. Per Doppelklick geöffnet gibt es das nicht
  if (WEB && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
// Für die Tests und zum Nachsehen in der Konsole
const app = {};
window.Arcline = { app };
// Geht beim Start etwas schief, bleibt niemand vor dem Titel sitzen
app.ready = boot().catch((e) => {
  console.error(e);
  document.body.classList.remove('is-loading', 'is-busy');
  document.body.classList.add('no-3d');
});
