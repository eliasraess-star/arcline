/**
 * The paths in the card: move, name, Stockfish's star and the share of the games. The line below is as long
 * as the share. Vermilion is the most played one, a dotted line a named variation that is hardly played.
 */
import { button, element, isByKeyboard, setAttribute, setText } from './dom.js';
import { icon } from './icons.js';
import { gradeSign, gradeWord, isMostPlayed, routeAloud, shareText } from './wording.js';

const ROWS = 5;
const ROWS_PHONE = 3;

/**
 * @param {object} options
 * @param {(index: number) => void} options.play
 * @param {(index: number|null) => void} options.hover lights up the path on the board
 * @param {() => void} options.onResize the list became longer or shorter
 */
export function createRoutes({ parent, phone, play, hover, isBusy, onResize }) {
  const list = element('ol', 'card__routes', parent);
  const foot = element('div', 'routes__foot', parent);
  const more = button('text-btn', foot, () => {
    expanded = !expanded;
    draw(routes);
    rate(grades);
    onResize();
    if (expanded && rows[limit()]) rows[limit()].button.focus({ preventScroll: false });
  });
  let routes = [];
  let grades = [];
  let shown = []; // which path stands in which row
  let expanded = false;
  const rows = [];

  const limit = () => (phone.matches ? ROWS_PHONE : ROWS);

  function addRow() {
    const position = rows.length;
    const item = element('li', '', list);
    const node = button('route', item, () => {
      if (!isBusy()) play(shown[position]);
    });
    const move = element('span', 'route__move', node);
    const row = {
      item,
      button: node,
      san: element('span', 'route__san', move),
      mark: element('span', 'route__mark', move),
      name: element('span', 'route__name', node),
      star: element('span', 'route__star', node),
      share: element('span', 'route__share', node),
      line: element('span', 'route__bar', node),
      aloud: '',
    };
    row.star.innerHTML = icon('star');
    node.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') hover(shown[position]);
    });
    node.addEventListener('pointerleave', () => hover(null));
    node.addEventListener('focus', () => {
      if (isByKeyboard()) hover(shown[position]);
    });
    node.addEventListener('blur', () => hover(null));
    rows.push(row);
  }

  /** The first ones, and always Stockfish's choice, even when hardly anybody plays it. */
  function choose() {
    const all = routes.map((_, i) => i);
    if (expanded) return all;
    const some = all.slice(0, limit());
    const best = routes.findIndex((route) => route.engine);
    if (best >= some.length && some.length) some[some.length - 1] = best;
    return some;
  }

  function draw(next) {
    expanded &&= next === routes; // a new position starts folded
    routes = next;
    shown = choose();
    while (rows.length < shown.length) addRow();
    rows.forEach((row, i) => {
      const route = routes[shown[i]];
      row.item.hidden = !route;
      if (!route) return;
      setText(row.san, route.san);
      setText(row.name, route.label || '');
      setText(row.share, shareText(route.share));
      row.star.hidden = !route.engine;
      row.aloud = routeAloud(route);
      setAttribute(row.name, 'title', route.name || route.label || null);
      row.button.classList.toggle('route--first', isMostPlayed(route));
      row.button.classList.toggle('route--rare', route.kind === 'theory');
      // Never quite nothing: even one percent should be seen
      row.line.hidden = route.share == null;
      row.line.style.transform = `scaleX(${Math.max(0.012, route.share || 0).toFixed(4)})`;
    });
    const hidden = routes.length - shown.length;
    list.hidden = foot.hidden = !routes.length;
    more.hidden = !hidden && !expanded;
    setText(more, expanded ? 'Fewer' : `${hidden} more`);
    setAttribute(more, 'aria-expanded', expanded);
    setAttribute(more, 'aria-label', expanded ? 'Fewer moves' : `${hidden} more moves`);
    return shown.length;
  }

  /** Marks such as «?!» behind the moves, one grade per path. */
  function rate(next) {
    grades = next;
    rows.forEach((row, i) => {
      if (row.item.hidden) return;
      const grade = grades[shown[i]];
      setText(row.mark, gradeSign(grade));
      setAttribute(
        row.button,
        'aria-label',
        row.aloud + (grade ? `, ${gradeWord(grade).toLowerCase()}` : ''),
      );
    });
  }

  return {
    draw,
    rate,
    foot,
    /** Shows which path the pointer is on, also when it is on the board. */
    mark(index) {
      rows.forEach((row, i) =>
        row.button.classList.toggle('is-hover', index != null && shown[i] === index),
      );
    },
    rowOf: (node) => rows.findIndex((row) => row.button === node),
    buttonAt: (i) => rows[Math.min(i, shown.length - 1)].button,
  };
}
