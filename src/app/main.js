/** Start: loads the parts, connects them and puts the first position on the board. */
import { Chess } from 'chess.js';
import { DESIGNS } from '../board/designs.js';
import { Engine } from '../chess/engine.js';
import { Library } from '../chess/library.js';
import { NO_LINK } from '../chess/links.js';
import { Data } from '../chess/openings.js';
import { Postcard } from '../ui/postcard.js';
import { drawLogo, startProblem } from '../ui/start.js';
import { UI } from '../ui/ui.js';
import { createDaydream } from './daydream.js';
import { createGame } from './game.js';
import { listenToKeys } from './keyboard.js';
import { createMemory } from './memory.js';
import { createOpponent } from './opponent.js';
import { goOffline } from './offline.js';
import { WEB, loadData, loadJourney, startEngine } from './platform.js';
import { createPointer } from './pointer.js';
import { createSound } from './sound.js';
import { createView } from './view.js';
import { chosenDesign, isNews, openBoard, rememberDesign, switchBoard } from './which-board.js';

const FIRST_VISIT = ['e4', 'c5', 'Nf3'];
const LABELS = { phone: 2, wide: 3 }; // signs on the board at most

const app = {};
window.Arcline = { app }; // for the tests and for a look from the console

const byId = (id) => document.getElementById(id);
const nothing = Promise.resolve(false);

/** Two frames, so the page is visible before the heavy part. A background tab does not wait for ever. */
const painted = () =>
  Promise.race([
    new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    new Promise((done) => setTimeout(done, 600)),
  ]);

async function boot() {
  const { body } = document;
  const stage = byId('stage');
  const signs = byId('signs');
  const phone = matchMedia('(max-width:760px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const files = Promise.all([loadData('atlas'), loadData('evals'), loadData('popularity')]);
  files.catch(() => {}); // reported below, where it is awaited
  await painted();
  const design = chosenDesign();
  const { board, reason } = await openBoard({
    container: stage,
    signs,
    reduced,
    mobile: phone.matches,
    design,
  });
  const { scene, pieces } = board;
  const [atlas, evals, popularity] = await files;

  const openings = Data.create(atlas, Chess, { popularity, evals });
  const library = Library.create({ json: atlas, data: openings, Chess });
  const sound = createSound();
  const engine = Engine.create({
    evals,
    data: openings,
    Chess,
    start: startEngine,
    onUpdate: () => state.busy || view.refresh(),
    onStatus: () => state.busy || view.refresh(),
  });

  const game = createGame({
    board,
    sound,
    reduced,
    on: {
      interrupt() {
        daydream.cancel();
        engine.cancel();
        ui.promote(null);
        pointer.deselect();
        routes.clear();
        scene.setCursor('');
        scene.poke();
      },
      busy(flag) {
        body.classList.toggle('is-busy', flag);
        ui.busy(flag);
      },
      card: () => view.card(),
      show: () => view.show(),
      save: () => memory.save(),
    },
  });
  const { state } = game;
  state.design = design;
  const memory = createMemory({ state, library, sound });

  const render = () => {
    view.card();
    view.show();
  };
  const remember = () => {
    view.refresh();
    memory.save();
  };

  /* What a person can do. Each resolves to false when it was not possible. */
  const answer = (done) => {
    if (done && game.atEnd()) opponent.reply();
    return done;
  };
  async function play(san) {
    if (state.busy || opponent.waiting() || !state.game.moves().includes(san)) return false;
    return moved(await game.play(san));
  }
  function moved(settled) {
    if (settled) {
      if (!state.foe) daydream.after(state.game.fen());
      opponent.reply();
    }
    return true;
  }
  function playRoute(index) {
    const route = state.view.routes[index];
    return route ? play(route.san) : nothing;
  }
  function random() {
    const all = state.game.moves();
    const route = openings.pickRandom(state.view.routes);
    const san = route ? route.san : all[Math.floor(Math.random() * all.length)];
    return san ? play(san) : nothing;
  }
  function back() {
    if (!state.ply) return nothing;
    const withAnswer = state.foe && state.ply > 1 && state.game.turn() === state.side;
    return withAnswer ? game.backTwo() : game.back();
  }
  const next = () => (game.atEnd() ? nothing : game.next().then(answer));
  const jump = (ply, atOnce) =>
    ply === state.ply || ply < 0 || ply > state.line.length
      ? nothing
      : game.jump(ply, atOnce).then(answer);
  const reset = () => game.run(async () => game.load([])).then(answer);
  const playLine = (index) =>
    game.playLine(openings.LINES[index].moves).then((done) => {
      if (done && !state.foe) daydream.after(state.game.fen());
      return answer(done);
    });
  /** Whoever opens something else does not wait for a line that is still being played. */
  let wish = 0;
  async function instead(job) {
    const mine = ++wish;
    await game.finish();
    return mine === wish ? job() : false; // only the last wish counts
  }
  /** Shows somebody's game. The opponent leaves: it would add a move of its own. */
  const show = (line, ply) =>
    instead(() =>
      game.run(async () => {
        game.load(line, ply);
        state.foe = 0;
      }),
    );
  const playMoves = (moves, side) =>
    game.playMoves(moves).then((done) => {
      if (done && side) scene.face(side);
      return answer(done);
    });
  /** The page loads again, so a line that is being played has to be complete before. */
  const changeView = (kind, once) => game.finish().then(() => switchBoard(kind, once));
  function better() {
    const rating = engine.ratings(state.line)[state.ply - 1];
    return rating && rating.best ? game.replace(rating.best).then(answer) : nothing;
  }

  /** A pasted game, move list or link. Says what is wrong with it; false when there is nothing to show. */
  function paste(text) {
    const read = library.parse(text);
    if (!read) return false;
    const { line, ply, problem } = read;
    if (problem) ui.say(problem.message, { tone: 'problem' });
    if (!line.length) return false;
    show(line, ply);
    return true;
  }

  let printing = false;
  let shared = null; // what the open dialog shows, whatever happens on the board meanwhile
  async function postcard() {
    if (state.busy || printing) return;
    printing = true;
    try {
      pieces.settle();
      routes.finish();
      const { line } = state;
      const { name, moves, postEco: eco } = state.view;
      const link = memory.link();
      const picture = scene.snapshot({ width: 1200, height: 1000 });
      const card = await Postcard.draw({ board: picture, name, moves, eco });
      shared = { card, line, link };
      ui.postcard(card, {
        words: [name, eco, moves].filter(Boolean).join(', '),
        hasMoves: line.length > 0,
      });
    } finally {
      printing = false;
    }
  }

  const ui = UI.create({
    board: byId('board'),
    card: byId('card'),
    lines: openings.LINES,
    designs: Object.entries(DESIGNS).map(([id, { name, light, dark, frame }]) => ({
      id,
      name,
      colours: [light, dark, frame].map(({ flat }) => flat.base),
    })),
    search: (text) => library.search(text),
    web: /^https?:$/.test(location.protocol),
    journey: loadJourney,
    stories: () => loadData('stories'),
    actions: {
      play: playRoute,
      hover: (index) => routes.hover(index),
      back,
      forward: next,
      random,
      reset,
      jump,
      better,
      paste,
      line: (index) => instead(() => playLine(index)),
      open: (moves, { side } = {}) => instead(() => playMoves(moves, side)),
      flip: () => scene.flip(),
      white: () => scene.white(),
      view: changeView,
      design(id) {
        state.design = id;
        scene.dress(id);
        rememberDesign(id);
        view.refresh();
      },
      foe: () => opponent.cycle(),
      engine() {
        state.engine = !state.engine;
        engine.follow(state.engine ? state.line : null, state.ply);
        remember();
      },
      sound() {
        sound.toggle();
        remember();
      },
      postcard,
      copy: () => Postcard.copy(shared.card),
      picture: () => shared.card,
      link: () => shared.link,
      pgn: () => library.pgn(shared.line, { ratings: engine.ratings(shared.line) }),
    },
  });
  const routes = board.routes({
    reduced,
    maxSigns: phone.matches ? LABELS.phone : LABELS.wide,
    onPlay: playRoute,
    onHover: (index) => ui.hover(index),
    obstacles: () => ui.obstacles(),
  });
  const view = createView({ game, openings, engine, sound, ui, board, routes });
  const ceiling = board.ceiling && board.ceiling({ Chess, reduced });
  const daydream = createDaydream({
    ceiling,
    allowed: () => !state.busy && !ui.isOpen(),
  });
  const opponent = createOpponent({
    game,
    openings,
    engine,
    board,
    reduced,
    on: {
      refresh: view.refresh,
      move: (san) => game.play(san).then(moved),
      change() {
        render();
        memory.save();
      },
      unavailable() {
        render();
        ui.say('The opponent could not be loaded. You can still move both sides.', {
          tone: 'problem',
        });
      },
    },
  });
  const pointer = createPointer({
    board,
    routes,
    game,
    opponent,
    ui,
    stage,
    play,
    playRoute,
  });
  listenToKeys({ scene, stage, ui, back, next, playRoute, pointer, paste });

  /* Size */
  let queued = 0;
  const fit = () => {
    queued = 0;
    scene.resize();
    routes.setMaxSigns(phone.matches ? LABELS.phone : LABELS.wide);
    scene.setInsets(ui.insets(), true);
  };
  const refit = () => {
    if (!queued) queued = requestAnimationFrame(fit);
  };
  addEventListener('resize', refit);
  new ResizeObserver(refit).observe(stage);
  phone.addEventListener('change', () => state.busy || render());

  /* First position: a link, then the last visit, otherwise the start of the Sicilian */
  const last = memory.last();
  if (last.engine === false) state.engine = false;
  if (last.sound === false) sound.toggle();
  const asked = () => (location.hash.length > 1 ? library.decode(location.hash) || NO_LINK : null);
  const linked = asked();
  const kept = last.line ? last : null;
  const first = linked && linked.line.length && !(kept && memory.isAt(kept)) ? linked : kept;
  try {
    const { line, ply } = first || { line: FIRST_VISIT, ply: FIRST_VISIT.length };
    game.load(line); // checks all moves, also those ahead of the position
    game.load(line, ply);
  } catch {
    game.load(FIRST_VISIT);
  }
  if (!linked) memory.begunWith(state);
  else if (linked.problem) memory.address();
  // The same game as last time: the opponent is still there. Somebody else's link starts without one
  if (kept && opponent.valid(last.foe) && kept.line.join() === state.line.join()) {
    state.foe = last.foe;
    state.side = last.side === 'b' ? 'b' : 'w';
  }
  addEventListener('hashchange', () => {
    const { line, ply, problem } = asked() || memory.unnamed();
    if (problem) ui.say(problem.message, { tone: 'problem' });
    if (problem && !line.length) return memory.address();
    daydream.stop();
    ui.closeAll();
    show(line, ply);
  });

  view.card();
  scene.resize();
  scene.setInsets(ui.insets(), true);
  scene.onFrame(() => ui.compass(scene.azimuth()));
  board.onLost = () => changeView('2d', true);
  if (state.foe) opponent.greet();
  scene.start();
  body.classList.remove('is-loading');
  view.show();
  if (game.atEnd()) opponent.reply();

  if (linked && linked.problem) {
    ui.say(linked.problem.message, { tone: 'problem' });
  } else if (reason && isNews(reason)) {
    ui.say('3D is not available in this browser, so you see the flat board.', { then: ui.intro });
  } else {
    ui.intro();
  }
  Object.assign(app, {
    state,
    D: openings,
    L: library,
    S: scene,
    P: pieces,
    R: routes,
    U: ui,
    E: engine,
    A: sound,
    C: ceiling,
    board,
    play,
    jump,
    /** Sets a position without animation. */
    load(line, ply) {
      game.begin();
      game.load(line, ply);
      render();
    },
  });
}

if (WEB) goOffline();
drawLogo();
app.ready = boot().catch((error) => {
  console.error(error);
  document.body.classList.remove('is-loading', 'is-busy');
  startProblem(error.code === 'network' ? 'data' : 'unknown');
});
