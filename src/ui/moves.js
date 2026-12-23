/**
 * The move list: one button per half-move, also for moves after the position on the board.
 * At most two lines. A longer game shows a window around one move, and «…» at the ends pages through it.
 * One tab stop for all of them, the arrow keys go from move to move.
 */
import { button, element, focusOn, setAttribute, setText } from './dom.js';
import { gradeSign, gradeWord, moveAloud, scoreText } from './wording.js';

const LINES = 2;

/** @param {{parent: HTMLElement, jump: (ply: number) => void, isBusy: () => boolean}} options */
export function createMoves({ parent, jump, isBusy }) {
  const list = element('div', 'card__moves', parent);
  list.setAttribute('role', 'toolbar');
  list.setAttribute('aria-label', 'Moves');

  const plies = []; // {button, san, mark}
  let first = 0; // the window: from first up to, not including, end
  let end = 0;
  let centre = 0; // the move the window must show

  const pager = (label, target) => {
    const node = button('ply ply--more', list, () => walk(target()));
    node.tabIndex = -1;
    node.hidden = true;
    node.setAttribute('aria-label', label);
    return node;
  };
  const earlier = pager('Earlier moves', () => first - 6);
  const later = pager('Later moves', () => end + 5);

  function addPly(index) {
    const node = button('ply');
    if (index) later.before(' ');
    later.before(node);
    if (index % 2 === 0) element('span', 'ply__no', node).textContent = `${index / 2 + 1}.\u00a0`;
    // Never the second click of a double click
    node.addEventListener('click', (event) => {
      if (!isBusy() && event.detail < 2) jump(index + 1);
    });
    node.hidden = true;
    return {
      button: node,
      san: element('span', 'ply__san', node),
      mark: element('span', 'ply__mark', node),
    };
  }
  function removePly() {
    const { button: node } = plies.pop();
    if (node.previousSibling.nodeType === Node.TEXT_NODE) node.previousSibling.remove();
    node.remove();
  }

  const setTabStop = () =>
    plies.forEach((ply, i) => {
      ply.button.tabIndex = i === centre ? 0 : -1;
    });
  function walk(index) {
    centre = Math.max(0, Math.min(index, plies.length - 1));
    setTabStop();
    fit(true);
    focusOn(plies[centre].button);
  }
  list.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const at = plies.findIndex((ply) => ply.button === event.target);
    const target = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: plies.length - 1 }[
      event.key
    ];
    if (target == null) return;
    event.preventDefault();
    walk(target);
  });

  /* --- Fitting ---
     Moves without a rating are measured as if «??» stood there, and every move as if it were bold.
     So nothing shifts when a rating arrives or the current move changes. Line breaks are worked out here,
     since every attempt in the page would cost a layout. Each label is measured only once. */
  const widths = new Map(); // '' is «…»
  let measured = [0, 0];
  let width = 0;
  let gap = 0;
  let lineHeight = 0;
  const labelOf = (ply) =>
    ply.button.textContent + (ply.button.classList.contains('is-open') ? '??' : '');

  function measure(some) {
    const fresh = some.filter((ply) => !widths.has(labelOf(ply)));
    for (const { button: node } of fresh) {
      node.hidden = false;
      node.classList.add('is-measured');
    }
    for (const ply of fresh) widths.set(labelOf(ply), ply.button.getBoundingClientRect().width);
    for (const { button: node } of fresh) node.classList.remove('is-measured');
  }

  /** The smallest number from low to high that passes, or high. */
  const least = (low, high, passes) => {
    while (low < high) {
      const middle = (low + high) >> 1;
      if (passes(middle)) high = middle;
      else low = middle + 1;
    }
    return low;
  };

  /** Reads the available space. True when it changed. */
  function readSpace() {
    const style = getComputedStyle(list);
    const now = [
      list.clientWidth,
      parseFloat(style.columnGap) || 0,
      parseFloat(style.lineHeight) || 0,
    ];
    if (now[0] === width && now[1] === gap && now[2] === lineHeight) return false;
    [width, gap, lineHeight] = now;
    widths.clear();
    return true;
  }

  function fit(force) {
    const count = plies.length;
    if (!count || !list.clientWidth || (!readSpace() && !force)) return;
    if (!widths.has('')) {
      earlier.hidden = false;
      widths.set('', earlier.getBoundingClientRect().width);
    }
    // Only moves that could possibly fit are measured: long games take no longer than short ones
    const reach = Math.ceil(width / 14);
    const start = Math.max(0, centre - reach);
    const stop = Math.min(count, centre + reach);
    for (let i = measured[0]; i < Math.min(measured[1], count); i++) {
      if (i < start || i >= stop) plies[i].button.hidden = true;
    }
    measured = [start, stop];
    measure(plies.slice(start, stop));

    const widthOf = plies.slice(start, stop).map((ply) => widths.get(labelOf(ply)));
    /** Lines needed for the moves a to b, with «…» where something is left out. */
    const linesFor = (a, b) => {
      let x = 0;
      let lines = 1;
      const put = (next) => {
        if (x && x + gap + next > width + 0.05) {
          x = next;
          lines++;
        } else x += (x ? gap : 0) + next;
      };
      if (a) put(widths.get(''));
      for (let i = a; i < b && lines <= LINES; i++) put(widthOf[i - start]);
      if (b < count) put(widths.get(''));
      return lines;
    };
    const fits = (a, b) => linesFor(a, b) <= LINES;

    if (!start && stop === count && fits(0, count)) {
      first = 0;
      end = count;
    } else {
      const latestStart = Math.max(0, centre - (centre % 2) - (centre < first ? 2 : 0));
      const earliestEnd = Math.min(count, centre + (centre < end ? 1 : 3));
      const low = least(start, latestStart, (a) => fits(a, earliestEnd));
      const high = stop < count ? latestStart : least(low, latestStart, (a) => fits(a, count));
      first = Math.max(low, Math.min(first, high));
      first += first % 2; // begin with a move by White
      end =
        stop === count && fits(first, count)
          ? count
          : least(Math.min(earliestEnd, stop - 1), stop - 1, (b) => !fits(first, b + 1));
    }
    for (let i = start; i < stop; i++) {
      const off = i < first || i >= end;
      if (plies[i].button.hidden !== off) plies[i].button.hidden = off;
    }
    earlier.hidden = !first;
    later.hidden = end >= count;
    list.style.minHeight = `${linesFor(first, end) * lineHeight}px`;
  }

  return {
    fit,
    /** Fonts arrived: every width is different now. */
    remeasure() {
      width = 0;
      fit(true);
    },
    draw(line, ply) {
      while (plies.length > line.length) removePly();
      while (plies.length < line.length) plies.push(addPly(plies.length));
      plies.forEach((entry, i) => {
        setText(entry.san, line[i]);
        entry.button.classList.toggle('is-current', i === ply - 1);
        entry.button.classList.toggle('is-ahead', i >= ply);
        setAttribute(entry.button, 'aria-current', i === ply - 1 ? 'step' : null);
      });
      centre = Math.max(0, ply - 1);
      setTabStop();
      list.hidden = !line.length;
    },
    /** Marks such as «?!». They may arrive later and never change the layout. */
    rate(line, ratings, on) {
      plies.forEach((entry, i) => {
        const rating = ratings[i];
        const grade = rating && rating.grade;
        setText(entry.mark, gradeSign(grade));
        entry.button.classList.toggle('is-open', on && !rating);
        setAttribute(
          entry.button,
          'aria-label',
          `Go to ${moveAloud(line, i)}${grade ? `, ${gradeWord(grade).toLowerCase()}` : ''}`,
        );
        setAttribute(
          entry.button,
          'title',
          grade
            ? [gradeWord(grade), scoreText(rating.score), rating.best && `Best: ${rating.best}`]
                .filter(Boolean)
                .join(', ')
            : null,
        );
      });
    },
    contains: (node) => list.contains(node),
    /** Focus on the current move. False when there is none. */
    focus() {
      if (!plies.length) return false;
      focusOn(plies[centre].button);
      return true;
    },
    get length() {
      return plies.length;
    },
  };
}
