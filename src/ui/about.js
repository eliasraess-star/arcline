/** About: who made this and why, how to get in touch, and how to read the paths. */
import { button, element, outsideLink, textElement } from './dom.js';
import { icon } from './icons.js';
import { fillKey } from './key.js';
import { FEEDBACK, GITHUB, LICENCES, LINKEDIN, SOURCE } from './places.js';

const HELLO = 'Hello, I\u2019m Elias Raess.';
const TEXT = [
  'I wanted to see openings and understand them, not memorise lists of moves. So here every opening is a path across the board: you follow it, and you see where it leads.',
  'I am learning chess myself, on the way to 1300. Arcline is the tool I was missing, so I built it.',
];
const CREDITS =
  'Free software, GPL-3.0. Opening names and games: Lichess, CC0. Stockfish, GPL-3.0. three.js, MIT. chess.js, BSD-2-Clause. Newsreader and Instrument Sans, OFL.'
    .replace(/, /g, ',\u00a0')
    .replace(/-(?=[\dC])/g, '-\u2060'); // «GPL-3.0» stays in one piece

/**
 * @param {object} options
 * @param {HTMLElement[]} options.openers
 * @param {() => void} options.shareSite
 */
export function createAbout({ sheets, openers, shareSite }) {
  const sheet = sheets.add({ id: 'about', label: 'About', openers });
  const { node } = sheet;
  textElement('h2', 'about__hello', node, HELLO);
  const body = element('div', 'about__body', node);

  for (const words of TEXT) textElement('p', 'about__text', body, words);

  const contact = element('p', 'about__contact', body);
  for (const [name, address] of [
    ['LinkedIn', LINKEDIN],
    ['GitHub', GITHUB],
  ]) {
    outsideLink('text-link', contact, address, name).insertAdjacentHTML(
      'beforeend',
      icon('outside'),
    );
  }

  const rows = element('div', 'about__rows', body);
  const feedback = outsideLink('about__row', rows, FEEDBACK, 'Give feedback');
  feedback.insertAdjacentHTML('beforeend', icon('outside'));
  button('about__row', rows, shareSite).textContent = 'Share Arcline';

  textElement('h3', 'about__title', rows, 'How to read the paths');
  const key = element('div', 'about__key', rows);
  fillKey(key);

  textElement('p', 'about__credits', body, CREDITS);
  const code = element('p', 'about__contact', body);
  outsideLink('text-link', code, SOURCE, 'Source code');
  outsideLink('text-link', code, LICENCES, 'Licences');

  return sheet;
}
