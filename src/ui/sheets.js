/**
 * Sheets: paper beside the card, or from the bottom edge on a phone. One at a time.
 * Escape, a click elsewhere and Tab past the end close them, and the focus returns to where it came from.
 */
import { button, element, focusOn, setAttributes, tabStops } from './dom.js';
import { icon } from './icons.js';

/** @param {{card: HTMLElement, phone: MediaQueryList}} options */
export function createSheets({ card, phone }) {
  const scrim = element('div', 'scrim', card);
  scrim.hidden = true;
  let open = null;
  let opener = null;
  let finger = false; // the last pointer was a finger

  /**
   * @param {object} options
   * @param {string} options.id also the class
   * @param {string} options.label name for screen readers
   * @param {HTMLElement[]} options.openers the buttons that open it
   * @param {(byFinger: boolean) => HTMLElement | void} [options.onOpen] may return what gets the focus
   * @param {(event: KeyboardEvent) => boolean} [options.onKey] true when it has dealt with the key
   */
  function add({ id, label, openers, onOpen, onKey }) {
    const node = element('section', `sheet ${id}`, card);
    node.id = id;
    node.hidden = true;
    node.tabIndex = -1;
    setAttributes(node, { role: 'dialog', 'aria-label': label });
    const close = button('sheet__close', node, () => shut(true));
    close.innerHTML = icon('close');
    close.setAttribute('aria-label', 'Close');
    const sheet = { id, node, close, openers, onOpen, onKey };
    for (const from of openers) {
      setAttributes(from, {
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
        'aria-controls': id,
      });
    }
    return sheet;
  }
  const setOpen = (sheet, on) => {
    sheet.node.hidden = scrim.hidden = !on;
    document.documentElement.classList.toggle('is-covered', on && phone.matches);
    for (const from of sheet.openers) from.setAttribute('aria-expanded', on);
  };

  function shut(giveFocusBack) {
    if (!open) return;
    const sheet = open;
    open = null;
    if (giveFocusBack) focusOn(opener);
    setOpen(sheet, false);
  }
  function toggle(sheet, event) {
    if (open === sheet) return shut(true);
    shut(false);
    open = sheet;
    opener = event ? event.currentTarget || sheet.openers[0] : sheet.openers[0];
    setOpen(sheet, true);
    sheet.node.setAttribute('aria-modal', phone.matches);
    const byFinger = !!event && !!event.detail && (finger || phone.matches);
    focusOn((sheet.onOpen && sheet.onOpen(byFinger)) || sheet.node);
  }

  const isOutside = (target) =>
    !open.node.contains(target) && !open.openers.some((from) => from.contains(target));

  // A click elsewhere closes. If it hits the board, that is all it does
  document.addEventListener(
    'pointerdown',
    (event) => {
      finger = event.pointerType === 'touch';
      if (!open || !isOutside(event.target)) return;
      shut(false);
      if (event.target.closest && event.target.closest('#stage')) event.stopPropagation();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (!open || event.isComposing) return;
      const use = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (event.key === 'Escape') {
        use();
        return shut(true);
      }
      if (event.key === 'Tab') {
        if (!open.node.contains(document.activeElement)) return;
        const stops = tabStops(open.node);
        const at = stops.indexOf(document.activeElement);
        if (event.shiftKey ? at <= 0 : at === stops.length - 1) {
          event.preventDefault();
          shut(true);
        }
        return;
      }
      if (open.onKey && open.onKey(event)) use();
    },
    true,
  );
  document.addEventListener('focusin', (event) => {
    if (open && isOutside(event.target)) shut(false);
  });

  return {
    add,
    toggle,
    shut,
    isOpen: (sheet) => (sheet ? open === sheet : !!open),
    cover: scrim,
  };
}
