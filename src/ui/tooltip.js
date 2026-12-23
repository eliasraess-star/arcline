/** One small sign for all symbols: at once for mouse and keyboard, after a long press for a finger. */
import { element, isByKeyboard, setText } from './dom.js';

const MOUSE_DELAY = 140;
const NEXT_DELAY = 400; // moving on within this time shows the next one at once
const LONG_PRESS = 420;
const EDGE = 8;

/** One tooltip for the page. attach() gives a button its share of it. */
export function createTooltip(parent) {
  const tip = element('div', 'tip', parent);
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true'); // screen readers have the label of the button
  const words = element('span', '', tip);
  const shortcut = element('kbd', 'tip__key', tip);
  let owner = null;
  let timer = 0;
  let closedAt = -Infinity;

  function show(node) {
    clearTimeout(timer);
    owner = node;
    setText(words, node.dataset.tip);
    setText(shortcut, node.dataset.key || '');
    shortcut.hidden = !node.dataset.key;
    tip.hidden = false;
    const box = node.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    const left = Math.min(
      Math.max(EDGE, middle - tip.offsetWidth / 2),
      document.documentElement.clientWidth - tip.offsetWidth - EDGE,
    );
    const above = box.top - tip.offsetHeight - 4;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(above < EDGE ? box.bottom + 4 : above)}px`;
  }
  function hide() {
    clearTimeout(timer);
    if (owner) closedAt = performance.now();
    owner = null;
    tip.hidden = true;
  }
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') hide();
    },
    true,
  );
  addEventListener('scroll', hide, { passive: true, capture: true });

  return {
    hide,
    /** Gives a button its sign. The words live in data-tip and data-key and may change. */
    attach(node) {
      let pressed = false;
      node.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch') return;
        const soon = performance.now() - closedAt < NEXT_DELAY;
        clearTimeout(timer);
        timer = setTimeout(() => show(node), soon ? 0 : MOUSE_DELAY);
      });
      node.addEventListener('pointerleave', hide);
      node.addEventListener('focus', () => {
        if (isByKeyboard()) show(node);
      });
      node.addEventListener('blur', hide);
      node.addEventListener('pointerdown', (event) => {
        pressed = false;
        if (event.pointerType !== 'touch') return hide();
        timer = setTimeout(() => {
          pressed = true;
          show(node);
        }, LONG_PRESS);
      });
      for (const name of ['pointerup', 'pointercancel']) {
        node.addEventListener(name, () => {
          clearTimeout(timer);
          if (pressed) timer = setTimeout(hide, 900);
        });
      }
      // A long press asks, it does not press the button
      node.addEventListener(
        'click',
        (event) => {
          if (!pressed || !event.detail) return;
          pressed = false;
          event.preventDefault();
          event.stopImmediatePropagation();
        },
        true,
      );
      node.addEventListener('contextmenu', (event) => {
        if (pressed || event.pointerType === 'touch') event.preventDefault();
      });
    },
    /** The words of a button changed: show the new ones when it is the one in question. */
    refresh(node) {
      if (owner === node) show(node);
    },
  };
}
