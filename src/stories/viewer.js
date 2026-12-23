/** One board of a story: plays its game or its variations with buttons, arrow keys or any move. */
import { drawing } from './diagram.js';
import { boardLink, moveLabel, replay } from './line.js';
import { createPanel, readScore } from './score.js';

const PAUSE = 1050; // ms between two moves while playing
const BRISK = 420; // the same for the few moves of a variation
const READING = 230; // ms per word of a remark
const LONGEST = 8000;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function createViewer(element, stage, { reduced }) {
  const find = (name) => element.querySelector(name);
  const button = (name) => find(`[data-bar] [data-do="${name}"]`);
  const plate = find('[data-plate]');
  const still = plate.querySelector('svg');
  const panel = find('[data-remark]');
  const isGame = element.matches('.viewer--game');
  const lines = [...element.querySelectorAll('[data-line]')].map((line) =>
    readScore(line, element),
  );
  const start = Number(element.dataset.start);
  const tell = panel && createPanel(panel, { start, begin: element.dataset.begin });

  // Read out by screen readers after every move made by hand, and with every remark
  const status = document.createElement('p');
  status.className = 'hidden';
  status.setAttribute('role', 'status');
  element.append(status);

  let current = lines[0];
  let picked = isGame;
  let ply = start;
  let game = replay(current.moves, ply);
  let turned = false;
  let playing = false;
  let turn = 0; // counts every change, so late animations know that they are outdated

  /* --- What can be seen --- */
  function refresh() {
    for (const line of lines) line.mark(ply, picked && line === current);
    still.innerHTML = drawing(game.fen().split(' ')[0]);
    for (const name of ['start', 'back']) {
      button(name).setAttribute('aria-disabled', String(ply === 0));
    }
    const over = String(ply === current.moves.length);
    for (const name of ['forward', 'end']) button(name).setAttribute('aria-disabled', over);
    if (isGame) {
      const link = find('[data-open]');
      link.href = link.getAttribute('href').split('#')[0] + boardLink(current.moves, ply);
    }
    if (tell) tell(current, ply);
    say();
  }
  function say() {
    const remark = tell && current.remarks.has(ply) ? `. ${panel.lastChild.textContent}` : '';
    if (playing && !remark) return;
    status.textContent = ply ? moveLabel(current.moves, ply) + remark : 'Start position';
  }

  /** The next move of this line first, then the moves with which other lines leave it here. */
  function ways() {
    const here = current.moves.slice(0, ply).join(' ');
    const next = new Map();
    for (const line of [current, ...lines]) {
      const san = line.moves[ply];
      if (!san || line.moves.slice(0, ply).join(' ') !== here) continue;
      const known = next.get(san);
      if (!known || line.moves.length < known.moves.length) next.set(san, line);
    }
    const legal = game.moves({ verbose: true });
    return [...next].map(([san, line], index) => {
      const move = legal.find((candidate) => candidate.san === san);
      const label = next.size > 1 ? line.name : '';
      const { from, to } = move;
      return { index, san, line, move, from, to, label, name: label, weight: 1, kind: 'played' };
    });
  }
  function showWays() {
    if (!stage.has(viewer)) return;
    const own = new Map(game.moves({ verbose: true }).map((move) => [move.from, move.piece]));
    stage.show(
      ways(),
      [...own].map(([sq, type]) => ({ sq, type })),
    );
  }

  /* --- Moving --- */
  async function step(by) {
    const mine = ++turn;
    const alive = stage.has(viewer);
    if (alive) stage.clear();
    const move = by > 0 ? game.move(current.moves[ply]) : game.undo();
    ply += by;
    picked = true;
    refresh();
    if (alive) await stage.move(move, game, by < 0);
    if (mine === turn) showWays();
    return mine === turn;
  }
  function jump(to, fresh = false) {
    if (!fresh && to === ply) return;
    if (!fresh && Math.abs(to - ply) === 1) return void step(to - ply);
    turn++;
    ply = to;
    game = replay(current.moves, ply);
    refresh();
    if (stage.has(viewer)) {
      stage.place();
      showWays();
    }
  }
  /** Where playing begins: at the opening itself, unless the line ends there. */
  const first = () => (isGame || current.moves.length <= start ? 0 : start);
  function choose(line) {
    const here = current.moves.slice(0, ply).join(' ');
    const same = line.moves.slice(0, ply).join(' ') === here;
    current = line;
    picked = true;
    if (same) refresh();
    else jump(first(), true);
  }

  function setPlaying(on) {
    playing = on;
    button('play').textContent = on ? 'Pause' : 'Play';
  }
  const pause = () => playing && setPlaying(false);
  async function play(rest = PAUSE) {
    if (ply === current.moves.length) jump(first());
    setPlaying(true);
    await wait(rest / 2);
    while (playing && ply < current.moves.length) {
      if (!(await step(1)) || !playing) break;
      const remark = current.remarks.get(ply);
      const words = remark ? remark.textContent.split(/\s+/).length : 0;
      await wait(Math.min(LONGEST, rest + words * READING));
    }
    if (ply === current.moves.length) pause();
  }

  /* --- Hands on it --- */
  const actions = {
    start() {
      pause();
      jump(0);
    },
    end() {
      pause();
      jump(current.moves.length);
    },
    back() {
      pause();
      if (ply > 0) step(-1);
    },
    forward() {
      pause();
      if (ply < current.moves.length) step(1);
    },
    play: () => (playing ? pause() : play()),
    pick(line) {
      pause();
      choose(line);
      jump(first());
      play(BRISK);
    },
    turn() {
      turned = !turned;
      still.classList.toggle('is-turned', turned);
      if (stage.has(viewer)) stage.turn(turned);
    },
    async sound() {
      const on = String(await stage.sound());
      for (const each of document.querySelectorAll('[data-do="sound"]')) {
        each.setAttribute('aria-pressed', on);
      }
    },
  };
  /** Brings the board into view and plays one move of the game on it. */
  async function recall(to) {
    pause();
    element.focus({ preventScroll: true });
    plate.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    await stage.claim(viewer);
    jump(to - 1);
    const mine = turn;
    await wait(PAUSE);
    if (mine === turn) step(1);
  }
  element.addEventListener('click', (event) => {
    const shot = event.target.closest('[data-shot]');
    if (shot && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      if (isGame) return void recall(Number(shot.dataset.shot));
      stage.claim(viewer);
      return void actions.pick(lines.find((each) => each.element.contains(shot)));
    }
    const target = event.target.closest('button');
    if (!target || target.closest('.stage')) return;
    stage.claim(viewer);
    const line = lines.find((each) => each.element.contains(target));
    if (target.dataset.ply) {
      pause();
      choose(line);
      jump(Number(target.dataset.ply));
    } else actions[target.dataset.do](line);
  });
  element.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const inMoves = event.target.matches('.move');
    const keys = {
      ArrowLeft: actions.back,
      ArrowRight: actions.forward,
      Home: inMoves && (() => jump(first())),
      End: inMoves && (() => jump(current.moves.length)),
    };
    const act = keys[event.key];
    if (!act) return;
    event.preventDefault();
    stage.claim(viewer);
    const line = inMoves && lines.find((each) => each.element.contains(event.target));
    if (line && line !== current) choose(line);
    act();
    if (inMoves) current.plies.get(ply)?.focus({ preventScroll: true });
  });

  const viewer = {
    element,
    plate,
    pause,
    /** One move back or forward, for the arrow keys. */
    go(way) {
      stage.claim(viewer);
      actions[way]();
    },
    position: () => ({ line: current.moves, ply, turned }),
    game: () => game,
    /** The board is here and shows the position. */
    arrived() {
      plate.classList.add('is-alive');
      showWays();
    },
    /** The board has gone: the diagram takes over again. */
    left: () => plate.classList.remove('is-alive', 'is-waiting'),
    /** A path on the board was chosen. */
    follow(way) {
      pause();
      choose(way.line);
      actions.forward();
    },
  };

  element.classList.add('is-live');
  for (const part of element.querySelectorAll('[data-bar], [data-remark], [data-do="pick"]')) {
    part.hidden = false;
  }
  refresh();
  status.textContent = '';
  return viewer;
}
