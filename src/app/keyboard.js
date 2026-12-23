/**
 * Keys. Arrows turn the board, Enter plays the first path, Backspace or comma goes back, full stop
 * goes forward, a square such as "e 4" taps that square. Pasting a game works everywhere.
 */
const STEP = { turn: 0.26, tilt: 0.1, zoom: 1.12 };

export function listenToKeys({ scene, stage, ui, back, next, playRoute, pointer, paste }) {
  const { body } = document;
  // The focus ring belongs to the keyboard: pointers hide it, the next key brings it back
  body.classList.add('is-keys');
  addEventListener('pointerdown', () => body.classList.remove('is-keys'), true);
  addEventListener('keydown', () => body.classList.add('is-keys'), true);

  const everywhere = {
    ArrowLeft: () => scene.rotate(-STEP.turn),
    ArrowRight: () => scene.rotate(STEP.turn),
    Backspace: back,
    ',': back,
    '.': next,
  };
  const onBoard = {
    Enter: () => playRoute(0),
    Escape: pointer.deselect,
    '+': () => scene.zoom(STEP.zoom),
    '-': () => scene.zoom(1 / STEP.zoom),
  };
  const onStage = {
    ArrowUp: () => scene.tilt(-STEP.tilt),
    ArrowDown: () => scene.tilt(STEP.tilt),
  };

  let file = '';
  document.addEventListener('keydown', (event) => {
    const { key } = event;
    if (event.repeat && key === 'Enter') return event.preventDefault(); // a held Enter plays once
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (ui.isOpen()) return;
    const focus = document.activeElement;
    const free = !focus || focus === body || focus === stage;

    let action = everywhere[key];
    if (!action && free) action = onBoard[key];
    if (!action && focus === stage) action = onStage[key];
    if (!action && free && /^[a-h]$/i.test(key)) {
      file = key.toLowerCase();
      return;
    }
    if (!action && free && file && /^[1-8]$/.test(key)) {
      const square = file + key;
      action = () => pointer.tapSquare(square);
    }
    if (!action) return;
    file = '';
    event.preventDefault();
    action();
  });

  document.addEventListener('paste', (event) => {
    if (event.defaultPrevented || /^(INPUT|TEXTAREA)$/.test(event.target.tagName)) return;
    const text = event.clipboardData && event.clipboardData.getData('text');
    if (text && paste(text)) {
      event.preventDefault();
      ui.closeAll();
    }
  });
}
