/**
 * The start of the page, before and without the rest of the interface: the logo beside the title,
 * and what to say when something goes wrong.
 */
import { button, element, focusOn, textElement } from './dom.js';
import { LOGO, WORDMARK } from './logo.js';

const PROBLEMS = {
  data: 'Arcline could not load. Please check your connection.',
  browser:
    'This browser is too old for Arcline. Please open it in a current Chrome, Edge, Firefox or Safari.',
  unknown: 'Something went wrong while starting Arcline.',
};

/** Puts the mark and the name into the title. Safe to call more than once. */
export function drawLogo() {
  const slot = document.querySelector('.title__logo');
  if (!slot || slot.firstChild) return;
  slot.innerHTML = LOGO;
  document.querySelector('#title h1').insertAdjacentHTML('beforeend', WORDMARK);
}

/**
 * Replaces the page with one plain sentence and a way to try again.
 * @param {'data'|'browser'|'unknown'} kind
 */
export function startProblem(kind) {
  const { body } = document;
  if (body.classList.contains('no-start')) return;
  body.classList.remove('is-loading', 'is-busy');
  body.classList.add('no-start');
  const problem = element('section', 'start-problem', body);
  problem.setAttribute('role', 'alert');
  element('span', 'start-problem__logo', problem).innerHTML = LOGO;
  textElement('p', '', problem, PROBLEMS[kind] || PROBLEMS.unknown);
  const again = button('start-problem__again', problem, () => location.reload());
  again.textContent = 'Try again';
  focusOn(again);
}
