/**
 * The introduction for new people: four short notes beside the real things. It never covers the page, takes
 * no focus by itself and can be skipped at once. Shown once per person, and again from the settings.
 */
import { button, element, focusOn, setText } from './dom.js';

const KEEP = 'arcline-intro';
const DELAY = 1600;
const FOLLOW = 200; // the board may turn meanwhile: look again where the thing is
const GAP = 14;
const EDGE = 12;

const seen = () => {
  try {
    return !!localStorage.getItem(KEEP);
  } catch {
    return true; // no memory: better never than every time
  }
};
const remember = () => {
  try {
    localStorage.setItem(KEEP, 'seen');
  } catch {}
};

/** Places the note on the first side with enough room. @returns {{x: number, y: number, side: string}} */
export function placeBeside(target, note, room, sides) {
  const clamp = (value, low, high) => Math.max(low, Math.min(value, Math.max(low, high)));
  const spots = {
    left: { x: target.left - GAP - note.width, y: target.top + target.height / 2 - 30 },
    right: { x: target.right + GAP, y: target.top + target.height / 2 - 30 },
    above: { x: target.left + target.width / 2 - 34, y: target.top - GAP - note.height },
    below: { x: target.left + target.width / 2 - 34, y: target.bottom + GAP },
  };
  const fits = ({ x, y }, side) =>
    side === 'left' || side === 'right'
      ? x >= EDGE && x + note.width <= room.width - EDGE
      : y >= EDGE && y + note.height <= room.height - EDGE;
  const side = sides.find((name) => fits(spots[name], name)) || sides[0];
  return {
    side,
    x: clamp(spots[side].x, EDGE, room.width - note.width - EDGE),
    y: clamp(spots[side].y, EDGE, room.height - note.height - EDGE),
  };
}

/**
 * @param {object} options
 * @param {HTMLElement} options.board the note stands right before it, so Tab finds it first
 * @param {{find: () => Element, sides: string[], words: string, opens?: boolean, reveal?: Function}[]} options.steps
 * @param {() => boolean} options.isCovered a sheet or dialog is open: the note steps aside
 */
export function createIntro({ board, steps, isCovered }) {
  const note = document.createElement('section');
  note.className = 'intro';
  note.hidden = true;
  note.setAttribute('aria-label', 'Introduction');
  const words = element('p', 'intro__words', note);
  words.setAttribute('aria-live', 'polite');
  const foot = element('div', 'intro__foot', note);
  const count = element('span', 'intro__count', foot);
  const skip = button('text-btn', foot, () => finish());
  setText(skip, 'Skip');
  const next = button('text-btn intro__next', foot, () => go(index + 1));
  board.before(note);

  let index = -1;
  let timer = 0;
  let wasCovered = false;
  const isRunning = () => index >= 0;

  function finish() {
    const hadFocus = note.contains(document.activeElement);
    clearInterval(timer);
    index = -1;
    note.hidden = true;
    if (hadFocus) focusOn(document.querySelector('#stage'));
  }
  function go(to) {
    if (to >= steps.length) return finish();
    index = to;
    const step = steps[index];
    const last = index === steps.length - 1;
    setText(words, step.words);
    setText(count, `${index + 1} of ${steps.length}`);
    setText(next, last ? 'Done' : 'Next');
    skip.hidden = last;
    if (step.reveal) step.reveal();
    place();
  }
  function place() {
    const covered = isCovered();
    // Whoever opens the menu or the postcard has found it: go on afterwards
    if (wasCovered && !covered && steps[index].opens) {
      wasCovered = false;
      return go(index + 1);
    }
    wasCovered = covered;
    note.hidden = covered;
    if (covered) return;
    const step = steps[index];
    const target = step.find().getBoundingClientRect();
    const size = { width: note.offsetWidth, height: note.offsetHeight };
    const room = { width: document.documentElement.clientWidth, height: innerHeight };
    const { x, y, side } = placeBeside(target, size, room, step.sides());
    note.dataset.side = side;
    note.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    // The little arrow points at the middle of the thing
    const along =
      side === 'left' || side === 'right'
        ? [target.top + target.height / 2 - y, size.height]
        : [target.left + target.width / 2 - x, size.width];
    note.style.setProperty(
      '--arrow',
      `${Math.round(Math.max(18, Math.min(along[0], along[1] - 18)))}px`,
    );
  }
  function begin() {
    remember();
    wasCovered = false;
    note.hidden = false;
    go(0);
    clearInterval(timer);
    timer = setInterval(place, FOLLOW);
  }
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !isRunning() || note.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      finish();
    },
    true,
  );

  return {
    /** Shows it to new people, a moment after the start. */
    offer() {
      if (!seen()) setTimeout(() => !isRunning() && begin(), DELAY);
    },
    /** Shows it again, on request. */
    restart() {
      begin();
      focusOn(next);
    },
    /** Somebody played a move: they have understood the first note. */
    moved() {
      if (index === 0) go(1);
    },
  };
}
