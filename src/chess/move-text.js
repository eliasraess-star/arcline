/**
 * How moves are written down: PGN, figurines, long notation, German piece letters, copied web pages.
 * This file only knows text. Whether a move is possible is decided on the board, see game-reader.js.
 *
 * All expressions stick to one place (y) and are limited in length, so that no text can slow them
 * down. No lookbehind, older versions of Safari do not know it.
 */
export const TAG = /\[\s{0,9}([A-Za-z]\w{0,40})\s{1,9}"/y;
export const RESULT = /(?:1-0|0-1|1\/2(?:-1\/2)?|\u00bd(?:-\u00bd)?|\*)(?![-\w])/y;
/** Clock time or evaluation that comes along when somebody copies a web page */
export const TIME = /\d{1,3}(?:[.:,]\d{1,3}){1,3}s?(?![-\w])/y;
export const NUMBER = /(\d{1,3})(?!\d)\s{0,3}([.)\u2026]{1,6})?/y;
export const ASIDE = /(?:e\.?\s?p\.?|ch|mate|matt)(?!\w)/iy;
export const WORD = /[\p{L}\p{N}][\p{L}\p{N}=+#-]{0,39}/uy;

const CASTLE = /(?:[0O]-[0O](-[0O])?|OO(O)?)(?!-)/iy;
const PLAIN = /()([a-h])(?:([1-8])?([x:-]?)([a-h]))?([1-8])/iy; // e4 exd5 ed5 e2e4 e2-e4
const PIECE = /([KQRBNSLTDP])([a-h])?([1-8])?([x:-]?)([a-h])([1-8])/iy; // Nf3 Nbd2 R1e2 Ng1-f3 Sf3
const PROMOTION = /=?\(?([QRBNSLTD])\)?(?![a-h1-8x])/iy;
const GLUED = /\d{1,3}(?!\d)(\s{0,3}[.\u2026])?/y; // 'd63.': a move and the next number, line break lost
/** Exactly one move in the short notation of links */
const EXACT = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?)[+#]?$/;

// Piece letters in English and in German (Springer, Läufer, Turm, Dame)
const TYPES = { k: 'k', q: 'q', r: 'r', b: 'b', n: 'n', p: 'p', s: 'n', l: 'b', t: 'r', d: 'q' };

/** Applies a sticky expression at one place of the text */
export const matchAt = (expression, text, at) => {
  expression.lastIndex = at;
  return expression.exec(text);
};

/** Removes what is invisible and unifies dashes, quotation marks and figurines */
export const tidyText = (text) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/\u200b|\u200c|\u200d|\u200e|\u200f|\u2060|\ufe0e|\ufe0f|\ufeff/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u201c-\u201f\u00ab\u00bb]/g, '"')
    .replace(/\u00d7/g, 'x')
    .replace(
      /[\u2654-\u265f]/g,
      (sign) => ['K', 'Q', 'R', 'B', 'N', ''][(sign.charCodeAt(0) - 0x2654) % 6],
    );

/**
 * @typedef {object} Wish a move as it was written, not yet checked
 * @property {string|null} type piece, null when only squares are given
 * @property {string} file start file or ''
 * @property {string} rank start rank or ''
 * @property {string} to target square
 * @property {string} [promotion]
 * @property {boolean} [capture] written as a capture
 */

/**
 * What could be written here? The most literal reading comes first.
 * @param {string} text
 * @param {number} at
 * @param {boolean} black is Black to move?
 * @param {boolean} strict upper and lower case matter, as in a proper PGN
 * @returns {{wish: Wish, end: number}[]}
 */
export function readings(text, at, black, strict) {
  const found = [];
  const add = (wish, end) => {
    const glued = matchAt(GLUED, text, end); // 'C42' is not a move to c4
    if (!glued || (glued[1] && black)) found.push({ wish, end });
  };
  const castle = matchAt(CASTLE, text, at);
  if (castle) {
    const rank = black ? '8' : '1';
    const file = castle[1] || castle[2] ? 'c' : 'g';
    add({ type: 'k', file: 'e', rank, to: file + rank }, CASTLE.lastIndex);
    return found;
  }
  const read = (expression) => {
    const match = matchAt(expression, text, at);
    if (!match) return;
    let end = expression.lastIndex;
    const lower = match.slice(1).map((part) => (part || '').toLowerCase());
    const [piece, file, rank, separator, toFile, toRank] = lower;
    const capture = separator === 'x' || separator === ':';
    const wish = {
      type: piece ? TYPES[piece] : file && rank && toFile ? null : 'p',
      file: toFile ? file : '',
      rank,
      to: (toFile || file) + toRank,
      capture,
    };
    if (piece || file !== toFile || rank) {
      const last = toRank === '1' || toRank === '8';
      const promotion = last && (wish.type || 'p') === 'p' && matchAt(PROMOTION, text, end);
      if (promotion) {
        wish.promotion = TYPES[promotion[1].toLowerCase()];
        end = PROMOTION.lastIndex;
      }
      add(wish, end);
    }
    if (toFile && file && rank && !capture) {
      // 'e4e5', 'Nf3d6': two moves without a space
      add({ type: wish.type || 'p', file: '', rank: '', to: file + rank }, at + piece.length + 2);
    }
  };
  const upper = text[at] < 'a';
  if (upper || !strict) read(upper ? PIECE : PLAIN);
  if (!upper && strict) read(PLAIN);
  if (!strict) read(upper ? PLAIN : PIECE);
  return found;
}

/** A single move in short notation, as in links. Or null */
export function readExactly(san, black) {
  const reading = EXACT.test(san) && readings(san, 0, black, true)[0];
  return reading ? reading.wish : null;
}
