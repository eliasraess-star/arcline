/** A pawn on the last rank: choose queen, rook, bishop or knight, right beside the square. */
import { button, element, focusOn, setAttributes } from './dom.js';
import { icon } from './icons.js';
import { PIECE_NAMES } from './wording.js';

const CHOICES = ['q', 'r', 'b', 'n'];
const EDGE = 10;
const DISTANCE = 34; // from the middle of the square

/** @returns {{choose: Function, isOpen: () => boolean}} */
export function createPromotion(parent = document.body) {
  let settle = null;

  function close(piece = null) {
    if (settle) settle(piece);
  }

  /**
   * @param {{color: 'w'|'b', square: string, x: number, y: number}|null} request x and y: middle of the
   *   square in the window. null closes an open chooser
   * @returns {Promise<'q'|'r'|'b'|'n'|null>} null when cancelled
   */
  function choose(request) {
    close();
    if (!request) return Promise.resolve(null);
    const { color, square, x = innerWidth / 2, y = innerHeight / 2 } = request;
    const before = document.activeElement;
    const panel = element(
      'div',
      `promotion promotion--${color === 'b' ? 'black' : 'white'}`,
      parent,
    );
    setAttributes(panel, {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': `Promote the pawn on ${square} to`,
    });
    const buttons = CHOICES.map((piece) => {
      const choice = button('promotion__piece', panel, () => close(piece));
      const name = PIECE_NAMES[piece];
      choice.innerHTML = icon(piece);
      choice.title = name[0].toUpperCase() + name.slice(1);
      choice.setAttribute('aria-label', choice.title);
      return choice;
    });
    const place = () => {
      const width = document.documentElement.clientWidth;
      const left = Math.min(
        Math.max(EDGE, x - panel.offsetWidth / 2),
        width - panel.offsetWidth - EDGE,
      );
      const above = y - DISTANCE - panel.offsetHeight;
      const lowest = innerHeight - panel.offsetHeight - EDGE;
      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(Math.min(above < EDGE ? y + DISTANCE : above, lowest))}px`;
    };
    place();
    focusOn(buttons[0]);

    return new Promise((resolve) => {
      const onPointer = (event) => {
        if (panel.contains(event.target)) return;
        event.stopPropagation(); // this tap only closes
        close();
      };
      const onKey = (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const at = buttons.indexOf(document.activeElement);
        const last = buttons.length - 1;
        const target = {
          ArrowRight: at + 1,
          ArrowDown: at + 1,
          ArrowLeft: at - 1,
          ArrowUp: at - 1,
          Tab: at + (event.shiftKey ? -1 : 1),
          Home: 0,
          End: last,
        }[event.key];
        if (event.key === 'Escape') close();
        else if (CHOICES.includes(event.key.toLowerCase())) close(event.key.toLowerCase());
        else if (target != null) focusOn(buttons[(target + buttons.length) % buttons.length]);
        else if (event.key !== 'Enter' && event.key !== ' ') return;
        else if (!event.repeat) return event.stopPropagation(); // the button does the rest
        event.preventDefault();
        event.stopPropagation();
      };
      settle = (piece) => {
        settle = null;
        document.removeEventListener('pointerdown', onPointer, true);
        document.removeEventListener('keydown', onKey, true);
        removeEventListener('resize', onResize);
        panel.remove();
        if (before && before.isConnected) focusOn(before);
        resolve(piece);
      };
      const onResize = () => close();
      document.addEventListener('pointerdown', onPointer, true);
      document.addEventListener('keydown', onKey, true);
      addEventListener('resize', onResize);
    });
  }
  return { choose, isOpen: () => !!settle };
}
