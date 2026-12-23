/** The compass: shows how the board is turned. A click looks at it from White's side again. */
import { button } from './dom.js';

const CENTRE = 28;
const LETTERS = 20.5; // distance of the letters from the centre
const BASELINE = 3.4;

/** @param {{board: HTMLElement, showWhite: () => void}} options */
export function createCompass({ board, showWhite }) {
  const compass = button('', board, showWhite);
  compass.id = 'compass';
  compass.setAttribute('aria-label', 'Compass. View from the white side');
  compass.title = 'View from White';
  compass.innerHTML =
    '<svg viewBox="0 0 56 56" aria-hidden="true" focusable="false"><circle class="rim" cx="28" cy="28" r="27.5"/><g><path class="dark" d="M28 14 31.25 28h-6.5z"/><path class="light" d="M28 42 31.25 28h-6.5z"/></g><text>1</text><text>a</text><text>8</text><text>h</text></svg>';
  const needle = compass.querySelector('g');
  const letters = [...compass.querySelectorAll('text')]; // clockwise from below
  let shown = null;

  function turn(angle) {
    if (shown !== null && Math.abs(angle - shown) < 0.002) return;
    shown = angle;
    const degrees = ((angle * 180) / Math.PI).toFixed(2);
    needle.setAttribute('transform', `rotate(${degrees} ${CENTRE} ${CENTRE})`);
    letters.forEach((letter, i) => {
      const at = angle + (i * Math.PI) / 2;
      letter.setAttribute('x', (CENTRE - Math.sin(at) * LETTERS).toFixed(2));
      letter.setAttribute('y', (CENTRE + Math.cos(at) * LETTERS + BASELINE).toFixed(2));
    });
  }
  turn(0);
  return { node: compass, turn };
}
