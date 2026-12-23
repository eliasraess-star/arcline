/**
 * Steady buttons. Back, Forward, Random, Opponent and Evaluate are often clicked several times in one place,
 * but the card changes its height meanwhile. While the mouse stays, the card does not shrink, and a click
 * in the same place means the same button. For a finger this holds a short time after the last move.
 */
import { isOff } from './dom.js';

const TOUCH_TIME = 2500;

/** @param {{card: HTMLElement, tools: HTMLElement, buttons: HTMLElement[], phone: MediaQueryList, onRelease: () => void}} options */
export function createSteady({ card, tools, buttons, phone, onRelease }) {
  const mouse = matchMedia('(hover:hover)');
  let last = null; // {button, x, y, time}
  let held = false;
  const distance = (event) => Math.hypot(event.clientX - last.x, event.clientY - last.y);
  const isRepeat = (event) =>
    mouse.matches
      ? distance(event) < 5
      : distance(event) < 16 && event.timeStamp - last.time < TOUCH_TIME;

  function hold() {
    if (held) card.style.minHeight = `${card.offsetHeight}px`;
  }
  function release() {
    if (!held) return;
    held = false;
    card.style.minHeight = '';
    onRelease();
  }

  // On document, before anything else: when the card grows, a path would lie under the mouse and take the click
  document.addEventListener(
    'click',
    (event) => {
      if (!event.detail || !card.contains(event.target)) return; // 0: keyboard
      const clicked = event.target.closest('.icon-btn');
      if (last && clicked !== last.button && isRepeat(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        last.time = event.timeStamp;
        if (!isOff(last.button)) last.button.click();
        return;
      }
      last = buttons.includes(clicked)
        ? { button: clicked, x: event.clientX, y: event.clientY, time: event.timeStamp }
        : null;
      if (last && (mouse.matches || phone.matches)) {
        held = true;
        hold();
      }
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (last && !tools.contains(event.target) && distance(event) >= 16) last = null;
    },
    true,
  );
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || (!last && !held)) return;
    if (last && distance(event) >= 5) last = null;
    if (held && !last && !tools.contains(event.target)) release();
  });

  return {
    hold,
    release,
    /** Runs a drawing. On a phone the page moves along, so the button stays under the finger. */
    during(draw) {
      if (phone.matches && held && !last) release();
      const top = phone.matches && last ? last.button.getBoundingClientRect().top : null;
      draw();
      hold();
      if (top !== null) scrollBy(0, last.button.getBoundingClientRect().top - top);
    },
    /** The board has come to rest: the time for the next tap starts now. */
    renew() {
      if (last) last.time = performance.now();
    },
  };
}
