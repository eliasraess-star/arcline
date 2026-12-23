/** The key to the paths: what colour, length, star and dots mean. In the card and in About. */
import { element, textElement } from './dom.js';
import { icon } from './icons.js';

const SIGNS = [
  ['first', 'Most played here'],
  ['played', 'Other moves. The longer the line, the more games'],
  ['star', 'Stockfish\u2019s choice'],
  ['rare', 'A named variation, hardly played'],
];

/** Writes the key into an element. */
export function fillKey(parent) {
  const list = element('ul', 'key', parent);
  for (const [sign, words] of SIGNS) {
    const item = element('li', 'key__item', list);
    const sample = element('span', `key__sign key__sign--${sign}`, item);
    if (sign === 'star') sample.innerHTML = icon('star');
    textElement('span', '', item, words);
  }
  textElement(
    'p',
    'key__note',
    parent,
    'The paths on the board use the same signs. Shares count games on Lichess, both players rated 1800 or higher.',
  );
}
