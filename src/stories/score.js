/** The printed moves beside a board, made clickable, and the panel with the remarks. */
import { moveLabel } from './line.js';

const HINT = matchMedia('(hover: hover)').matches
  ? 'Press play, pick any move, or use the arrow keys.'
  : 'Press play or pick any move.';

const paragraph = (name, text) => {
  const p = document.createElement('p');
  p.className = name;
  p.textContent = text;
  return p;
};

/** One line of moves: its buttons by ply, and its remarks by ply from anywhere in the viewer. */
export function readScore(element, viewer) {
  const plies = new Map();
  for (const span of element.querySelectorAll('[data-ply]')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'move';
    button.dataset.ply = span.dataset.ply;
    button.textContent = span.textContent;
    button.tabIndex = -1;
    span.replaceWith(button);
    plies.set(Number(span.dataset.ply), button);
  }
  const remarks = new Map();
  for (const item of viewer.querySelectorAll('[data-moment]')) {
    const ply = Number(item.dataset.moment);
    remarks.set(ply, item);
    plies.get(ply)?.classList.add('move--remark');
  }
  return {
    element,
    name: element.dataset.name,
    moves: element.dataset.moves.split(' '),
    plies,
    remarks,

    /** Marks the move that has just been played. Only one move of the list can be reached by Tab. */
    mark(ply, picked) {
      element.classList.toggle('is-picked', picked);
      for (const [at, button] of plies) {
        if (picked && at === ply) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
        button.tabIndex = -1;
      }
      const stop = (picked && plies.get(ply)) || [...plies.values()][0];
      if (stop) stop.tabIndex = 0;
    },
  };
}

/** Shows the last remark that has been reached, and keeps it until the next one. */
export function createPanel(panel, { start, begin }) {
  let shown = null;

  function first(score) {
    const label = start ? moveLabel(score.moves, start) : 'The game';
    return [paragraph('moment__move', label), paragraph('moment__hint', `${begin} ${HINT}`)];
  }
  function remark(item) {
    const text = document.createElement('p');
    text.append(...[...item.querySelector('p').childNodes].map((node) => node.cloneNode(true)));
    text.querySelector('b')?.remove();
    text.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    return [paragraph('moment__move', item.dataset.label), text];
  }

  return (score, ply) => {
    const last = [...score.remarks.keys()].filter((at) => at <= ply).pop() || 0;
    panel.classList.toggle('is-past', last > 0 && last !== ply);
    if (last === shown) return;
    shown = last;
    panel.replaceChildren(...(last ? remark(score.remarks.get(last)) : first(score)));
  };
}
