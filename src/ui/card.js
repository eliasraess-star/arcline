/** The card: name of the opening, moves, verdict, paths, curve and the stops of the line. */
import { button, element, focusOn, setAttribute, setText, textElement } from './dom.js';
import { icon } from './icons.js';
import { createCurve } from './curve.js';
import { createMoves } from './moves.js';
import { createRoutes } from './routes.js';
import { createVerdict } from './verdict.js';
import { storyFor } from './wording.js';

const STOP_WIDTH = 24;
const STOP_DOT = 8;

/** @param {{card: HTMLElement, phone: MediaQueryList, actions: object, isBusy: () => boolean}} options */
export function createCard({ card, phone, actions, isBusy }) {
  const body = element('div', 'card__body', card);
  const top = element('div', 'card__top', body);
  const eco = element('p', 'card__eco', top);
  const story = textElement('a', 'card__story', top, 'Read the story');
  story.insertAdjacentHTML('beforeend', icon('onward'));
  story.hidden = true;
  const name = element('h2', 'card__name', body);
  name.setAttribute('aria-live', 'polite');
  name.setAttribute('aria-atomic', 'true');

  let view = null;
  let stories = [];
  let played = false; // a path was just played from the list
  const unlessBusy = (run) => () => {
    if (!isBusy()) run();
  };

  const moves = createMoves({ parent: body, jump: actions.jump, isBusy });
  const verdict = createVerdict({ parent: body, playBetter: unlessBusy(() => actions.better()) });
  const rule = element('hr', 'card__rule', body);
  const routes = createRoutes({
    parent: body,
    phone,
    isBusy,
    hover: actions.hover,
    play(index) {
      played = true;
      actions.play(index);
    },
    onResize: () => overflow(),
  });
  const curve = createCurve({ parent: body, jump: actions.jump, isBusy });
  const note = element('p', 'card__note', body);
  const stops = element('ol', 'stops', body);
  stops.setAttribute('aria-label', 'Named positions on the way');

  /** A line above the buttons, but only when the card scrolls. */
  const overflow = () =>
    card.classList.toggle(
      'card--scroll',
      !phone.matches && body.scrollHeight > body.clientHeight + 1,
    );

  function drawStops(all) {
    while (stops.children.length > all.length) stops.lastChild.remove();
    while (stops.children.length < all.length) {
      const index = stops.children.length;
      const item = element('li', '', stops);
      const jump = unlessBusy(() => view.stops[index] && actions.jump(view.stops[index].ply));
      button('stop', item, jump);
    }
    const now = all.findIndex((stop) => stop.current);
    all.forEach((stop, i) => {
      const node = stops.children[i].firstChild;
      node.classList.toggle('is-current', i === now);
      node.classList.toggle('is-ahead', i > now);
      setAttribute(node, 'aria-current', i === now ? 'step' : null);
      setAttribute(node, 'aria-label', `Go to ${stop.name}${stop.eco ? `, ${stop.eco}` : ''}`);
      setAttribute(node, 'title', stop.name);
    });
    // More stops than fit in a line: lines of the same length instead of a single dot at the end
    const most = Math.max(1, Math.floor((rule.offsetWidth + STOP_DOT) / STOP_WIDTH));
    const lines = Math.ceil(all.length / most) || 1;
    stops.style.setProperty('--n', Math.ceil(all.length / lines) || 1);
    stops.classList.toggle('stops--many', lines > 1);
    stops.hidden = !all.length;
  }
  function drawStory() {
    const found = view && view.eco && storyFor(stories, view.name);
    story.hidden = !found;
    if (!found) return;
    setAttribute(story, 'href', found.url);
    setAttribute(story, 'aria-label', `Read the story of the ${found.name}`);
  }

  /** What depends on ratings. When they arrive later, only this changes: no line breaks, no height. */
  function rate(next) {
    view = next;
    const ratings = (view.engine && view.ratings) || [];
    moves.rate(view.line, ratings, !!view.engine);
    routes.rate((view.engine && view.grades) || []);
    verdict.draw(view);
    curve.draw(view);
    card.classList.toggle('is-working', !!view.thinking || view.engineState === 'loading');
  }

  function draw(next) {
    const focused = document.activeElement;
    const focus = {
      better: focused === verdict.better,
      curve: focused === curve.node,
      move: moves.contains(focused),
      route: routes.rowOf(focused),
      stop: [...stops.children].findIndex((item) => item.firstChild === focused),
      story: focused === story,
    };
    view = next;
    // While dragging, the curve should not slip away under the mouse
    name.style.minHeight = curve.isInUse ? `${name.offsetHeight}px` : '';
    setText(eco, view.eco || '');
    top.hidden = !view.eco;
    setText(name, view.name.replace(/\.\. /g, '..\u00a0'));
    name.classList.toggle('is-soft', !!view.soft);
    drawStory();
    const shown = routes.draw(view.routes);
    moves.draw(view.line, view.ply);
    rate(view);
    moves.fit(true);
    setText(note, view.note || '');
    note.hidden = !view.note;
    drawStops(view.stops);
    routes.mark(null);
    overflow();
    keepFocus(focus, focused, shown);
    if (!isBusy()) played = false;
  }
  /** After a played path the focus goes to the first one, otherwise to the nearest place that is left. */
  function keepFocus(was, focused, shown) {
    const toMoves = () => moves.focus() || focusOn(card.querySelector('.icon-btn'));
    if (was.route >= 0) {
      if (shown) focusOn(routes.buttonAt(played ? 0 : was.route));
      else toMoves();
    } else if (was.stop >= 0) {
      if (document.activeElement === focused) return;
      if (view.stops.length) {
        focusOn(stops.children[Math.min(was.stop, view.stops.length - 1)].firstChild);
      } else toMoves();
    } else if (
      was.move ||
      (was.better && verdict.better.hidden) ||
      (was.curve && curve.node.hidden) ||
      (was.story && story.hidden)
    ) {
      toMoves();
    }
  }

  return {
    draw,
    rate,
    overflow,
    moves,
    curve,
    routes,
    setStories(list) {
      stories = list;
      drawStory();
    },
    /** The window changed: work out the line breaks again. */
    refit() {
      if (!view) return;
      moves.fit();
      curve.draw(view);
      overflow();
    },
  };
}
