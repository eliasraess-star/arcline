/**
 * The verdict on the last move: seal, word, a better move and the score. Its height is fixed, so nothing
 * shifts when the rating arrives later. Shape and filling tell the seals apart, not only colour.
 */
import { button, element, setAttribute, setText } from './dom.js';
import { gradeSign, gradeWord, scoreText } from './wording.js';

const questionMark = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-1.9-2.1a1.95 1.95 0 1 1 2.95 1.7C.3.05 0 .45 0 1.15"/><path stroke-width="1.8" d="M0 3.35h0"/></g>`;
const SEAL = {
  best: '<path class="solid" d="M8 3.65l1.2 3.04 3.27.21-2.52 2.08.81 3.17L8 10.4l-2.76 1.75.81-3.17L3.53 6.9l3.27-.21z"/>',
  good: '<path d="M4.9 8.3l2.2 2.2 4.1-4.7"/>',
  inaccuracy: `${questionMark(6.1, 7.85, 0.95)}<path d="M10.9 4.5v4.4"/><path stroke-width="1.8" d="M10.9 11.05h0"/>`,
  mistake: questionMark(8, 7.85, 1.12),
  blunder: questionMark(5.35, 7.85, 0.9) + questionMark(10.75, 7.85, 0.9),
};
const seal = (grade) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="7.4"/>${SEAL[grade] || ''}</svg>`;

// What the line says while there is no rating yet
const WAITING = { loading: 'Loading Stockfish', failed: 'Stockfish is not available' };

/** @param {{parent: HTMLElement, playBetter: () => void}} options playBetter: play the better move instead */
export function createVerdict({ parent, playBetter }) {
  const line = element('p', 'verdict', parent);
  line.setAttribute('aria-live', 'polite');
  line.setAttribute('aria-atomic', 'true');
  const badge = element('span', 'verdict__badge', line);
  const wait = element('span', 'verdict__wait', line);
  wait.setAttribute('aria-hidden', 'true');
  const word = element('span', 'verdict__word', line);
  const better = button('verdict__best', line, playBetter);
  const betterText = element('span', '', better);
  const score = element('span', 'verdict__value', line);

  return {
    better,
    draw({ engine, ply, ratings, engineState }) {
      const rating = engine && ratings ? ratings[ply - 1] : null;
      const grade = rating ? rating.grade : 'open';
      line.hidden = !engine || !ply;
      if (line.dataset.grade !== grade) {
        line.dataset.grade = grade;
        badge.innerHTML = seal(grade);
      }
      setText(word, gradeWord(grade));
      setText(wait, rating ? '' : WAITING[engineState] || '');
      line.classList.toggle('is-failed', !rating && engineState === 'failed');
      setText(score, rating ? scoreText(rating.score) : '');
      const best = rating && rating.best && gradeSign(grade) ? rating.best : '';
      setText(betterText, best && `Best: ${best}`);
      setAttribute(better, 'title', best ? `Play ${best} instead` : null);
      better.hidden = !best;
    },
  };
}
