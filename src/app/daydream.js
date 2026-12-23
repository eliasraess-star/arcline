/**
 * A small surprise after the Queen's Gambit: when everything is quiet for a moment, a second board
 * appears on the ceiling. Once per visit. Any input ends it, and does nothing else while it is dark.
 */
const QUIET = 1300; // ms without any input
const GAMBIT = 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b';
const MODIFIED = (event) =>
  event.ctrlKey || event.metaKey || event.altKey || /^F\d/.test(event.key || '');

/** @param ceiling the ceiling of the 3D board, or null. @param allowed says whether nothing else is going on */
export function createDaydream({ ceiling, allowed }) {
  if (!ceiling) return { cancel() {}, stop() {}, after() {} };
  let timer = 0;
  let seen = false;
  let swallowClick = false;

  function cancel() {
    clearTimeout(timer);
    timer = 0;
  }
  function start() {
    cancel();
    if (seen) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!allowed() || document.hidden) return;
      seen = true;
      ceiling.play();
    }, QUIET);
  }
  function wake(event) {
    cancel();
    if (event.type === 'pointerdown') swallowClick = false;
    if (!ceiling.active()) return;
    const dark = document.body.classList.contains('is-asleep');
    ceiling.stop();
    if (!dark || MODIFIED(event)) return;
    if (event.type === 'pointerdown') swallowClick = true;
    event.stopImmediatePropagation();
    if (event.type === 'keydown') event.preventDefault();
  }

  for (const name of ['pointerdown', 'keydown', 'wheel']) {
    addEventListener(name, wake, { capture: true, passive: name === 'wheel' });
  }
  addEventListener('pointermove', () => timer && start(), { capture: true, passive: true });
  addEventListener(
    'click',
    (event) => {
      if (!swallowClick || !event.detail) return;
      swallowClick = false;
      event.stopImmediatePropagation();
      event.preventDefault();
    },
    true,
  );

  return {
    cancel,
    stop: () => ceiling.active() && ceiling.stop(),
    /** Call after a move: starts the wait when this is the Queen's Gambit. */
    after: (fen) => fen.startsWith(GAMBIT) && start(),
  };
}
