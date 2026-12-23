/** Writes a line as PGN, with Stockfish's evaluations if there are any. */
import { playSan } from './play-san.js';

const GLYPHS = { inaccuracy: '$6', mistake: '$2', blunder: '$4' };
const WIDTH = 79; // characters per row

const evaluation = (score) => {
  if (!score) return '';
  if (score.mate) return `#${score.mate}`; // mate on the board needs no number
  return Number.isFinite(score.cp) ? (score.cp / 100).toFixed(2) : '';
};

const today = () => {
  const now = new Date();
  const twoDigits = (n) => String(n).padStart(2, '0');
  return [now.getFullYear(), twoDigits(now.getMonth() + 1), twoDigits(now.getDate())].join('.');
};

function resultOf(game) {
  if (game.in_checkmate()) return game.turn() === 'w' ? '0-1' : '1-0';
  return game.in_draw() ? '1/2-1/2' : '*';
}

/** Breaks the words into rows, comments stay whole */
function wrap(words) {
  const rows = [''];
  for (const word of words) {
    const row = rows[rows.length - 1];
    if (!row) rows[rows.length - 1] = word;
    else if (row.length + word.length < WIDTH) rows[rows.length - 1] = `${row} ${word}`;
    else rows.push(word);
  }
  return rows;
}

/**
 * @param {Function} Chess constructor of chess.js
 * @param {object} map see openings.js, for the name of the opening
 */
export function createPgnWriter(Chess, map) {
  /**
   * @param {string[]} line moves from the starting position
   * @param {{ratings?: import('./ratings.js').Rating[]}} [options] one rating per move
   */
  return function pgn(line, options) {
    const ratings = (options && options.ratings) || [];
    const game = new Chess();
    const words = [];
    let opening = null;
    let needsNumber = true;
    line.forEach((san, i) => {
      const move = playSan(game, san);
      if (!move) throw new Error(`Illegal move ${san} at ply ${i + 1}`);
      const id = map.find(game);
      if (id >= 0) opening = map.nameOf(id) || opening;
      const number = (i >> 1) + 1;
      if (i % 2 === 0 || needsNumber) words.push(`${number}${i % 2 ? '...' : '.'}`);
      words.push(move.san);
      needsNumber = false;
      const rating = ratings[i];
      if (!rating) return;
      if (GLYPHS[rating.grade]) words.push(GLYPHS[rating.grade]);
      const value = evaluation(rating.score);
      if (value) {
        words.push(`{ [%eval ${value}] }`);
        needsNumber = true; // after a comment the number of Black's move is repeated
      }
    });
    const result = resultOf(game);
    words.push(result);

    const head = [
      ['Event', 'Arcline'],
      ['Site', '?'],
      ['Date', today()],
      ['Round', '?'],
      ['White', '?'],
      ['Black', '?'],
      ['Result', result],
    ];
    if (opening) head.push(['ECO', opening.eco], ['Opening', opening.name]);
    const tags = head.map(([name, value]) => `[${name} "${value.replace(/(["\\])/g, '\\$1')}"]`);
    return `${tags.join('\n')}\n\n${wrap(words).join('\n')}\n`;
  };
}
