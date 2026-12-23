/** One quiet line for things the board cannot say. It goes away by itself, except while it is being read. */
import { button, element, setAttribute, textElement } from './dom.js';
import { icon } from './icons.js';

const BASE_TIME = 3500;
const TIME_PER_LETTER = 55;

/** @returns {{say: Function, close: Function, isOpen: () => boolean}} */
export function createMessages(parent = document.body) {
  // The region stays in the page: screen readers only announce what changes inside a known one
  const region = element('div', 'messages', parent);
  region.setAttribute('role', 'status');
  let timer = 0;
  let time = 0;
  let next = null;
  const close = () => {
    clearTimeout(timer);
    region.textContent = '';
    const then = next;
    next = null;
    if (then) then();
  };
  const wait = () => {
    clearTimeout(timer);
    if (region.firstChild) timer = setTimeout(close, time);
  };
  for (const name of ['pointerenter', 'focusin']) {
    region.addEventListener(name, () => clearTimeout(timer));
  }
  for (const name of ['pointerleave', 'focusout']) region.addEventListener(name, wait);

  /**
   * @param {string} text
   * @param {{tone?: 'note'|'problem', action?: {label: string, run: Function}, then?: Function}} [options]
   *   then: what follows when the line has gone
   */
  function say(text, { tone = 'note', action, then = null } = {}) {
    close();
    if (!text) return;
    next = then;
    setAttribute(region, 'aria-live', tone === 'problem' ? 'assertive' : 'polite');
    const message = element('div', `message message--${tone}`, region);
    textElement('p', '', message, text);
    if (action) {
      textElement(
        'span',
        '',
        button('message__action', message, () => {
          close();
          action.run();
        }),
        action.label,
      );
    }
    const dismiss = button('message__close', message, close);
    dismiss.innerHTML = icon('close');
    dismiss.setAttribute('aria-label', 'Dismiss');
    time = (BASE_TIME + text.length * TIME_PER_LETTER) * (tone === 'problem' || action ? 2 : 1);
    wait();
  }
  return { say, close, isOpen: () => !!region.firstChild };
}
