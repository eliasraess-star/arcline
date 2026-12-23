/**
 * Reads a game from a text and plays it on a board of its own, move by move. What a move means
 * depends on the position: 'Nd2' is only a move if exactly one knight can go there.
 */
import { ASIDE, matchAt, NUMBER, readings, RESULT, TAG, TIME, WORD } from './move-text.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq';
const OTHER_RULES = /atomic|anti|horde|house|racing|suicide|giveaway|duck|fog|960|random/i;
const TAG_LENGTH = 200;

/** Can this piece get there on an empty board? Whether it really can is decided by chess.js */
function reaches(type, dx, dy, forward) {
  const across = Math.abs(dx);
  const along = Math.abs(dy);
  if (type === 'n') return across * along === 2;
  if (type === 'k') return across < 2 && along < 2;
  if (type === 'b') return across === along;
  if (type === 'r') return !across || !along;
  if (type === 'q') return across === along || !across || !along;
  return dy * forward > 0 && (across ? across === 1 && along === 1 : along < 3);
}

/**
 * @typedef {object} Reading
 * @property {string[]} line the moves in the notation of chess.js
 * @property {'end'|'word'|'null'|'position'|'variant'|'middle'} stop why the reading ended:
 *   the game is over, a word is in the way, a move is skipped, the game starts from another
 *   position, has other rules, or the text starts in the middle of a game
 * @property {number} at place in the text where it ended
 * @property {string} word what is in the way there
 * @property {boolean} ambiguous the word is a move that fits several pieces
 * @property {object} head the tags of the game, names in lower case
 * @property {number} tags number of tags
 * @property {number} numbers number of move numbers
 * @property {number} first the move number the text starts with
 * @property {boolean} result the result stands at the end
 * @property {boolean} unclosed the text ends inside a comment or a variation
 */

/** @param {Function} Chess constructor of chess.js */
export function createGameReader(Chess) {
  const game = new Chess();
  let ambiguous = false;

  /**
   * Plays a move as it was written. Returns the move, or null when it is impossible or could mean
   * more than one piece.
   */
  function play(wish) {
    const turn = game.turn();
    const forward = turn === 'w' ? 1 : -1;
    const toFile = wish.to.charCodeAt(0);
    const toRank = Number(wish.to[1]);
    const candidates = [];
    ambiguous = false;
    for (const file of wish.file || 'abcdefgh') {
      for (const rank of wish.rank || '12345678') {
        const from = file + rank;
        const piece = game.get(from);
        if (!piece || piece.color !== turn || from === wish.to) continue;
        if (wish.type && piece.type !== wish.type) continue;
        if (wish.file && wish.rank) {
          // The whole start square is given: castling may be written as 'king takes rook'
          const rook = piece.type === 'k' && game.get(wish.to);
          if (rook && rook.type === 'r' && rook.color === turn) {
            wish = { ...wish, to: (wish.to[0] > file ? 'g' : 'c') + rank };
          }
          candidates.push(from);
        } else if (reaches(piece.type, toFile - file.charCodeAt(0), toRank - rank, forward)) {
          candidates.push(from);
        }
      }
    }
    const attempt = (from) => {
      const move = game.move({ from, to: wish.to, promotion: wish.promotion || 'q' });
      if (move && wish.capture && !move.captured) {
        game.undo();
        return null;
      }
      return move;
    };
    let found = null;
    for (const from of candidates) {
      const move = attempt(from);
      if (!move) continue;
      if (found) {
        game.undo();
        ambiguous = true;
        return null;
      }
      found = move;
      if (from === candidates[candidates.length - 1]) return move;
      game.undo();
    }
    return found && attempt(found.from);
  }

  /** The end of what stands at `at` and does not matter: a comment, a variation. Or -1 */
  function createSkipper(text) {
    const known = {};
    // Remembers the last hit: without that, a text full of brackets would be searched again and again
    const next = (mark, from) => {
      const at = known[mark];
      if (at === undefined || (at >= 0 && at < from)) known[mark] = text.indexOf(mark, from);
      return known[mark];
    };
    const lineEnd = (from) => {
      const at = next('\n', from);
      return at < 0 ? text.length : at;
    };
    const comment = (from) => next('}', from) + 1 || -1;
    /** A variation with everything in it, without recursion */
    const variation = (from) => {
      let depth = 0;
      for (let i = from; i < text.length; i++) {
        const sign = text[i];
        if (sign === '(') depth++;
        else if (sign === ')' && !--depth) return i + 1;
        else if (sign === ';') i = lineEnd(i);
        else if (sign === '{') {
          const end = comment(i);
          if (end < 0) return -1;
          i = end - 1;
        }
      }
      return -1;
    };
    return { next, lineEnd, comment, variation };
  }

  const isOtherPosition = ({ fen, setup }) =>
    fen === undefined ? setup === '1' : fen.split(/\s+/).slice(0, 3).join(' ') !== START;
  const isOtherVariant = ({ variant = '', fen }) =>
    OTHER_RULES.test(variant) && !(/960|random/i.test(variant) && fen && !isOtherPosition({ fen }));

  /**
   * Reads one game from place `at` on.
   * @param {string} text already tidied, see tidyText()
   * @param {number} at
   * @param {number} most read at most this many half-moves
   * @param {(game: object, ply: number) => void} [onMove] called after every move
   * @returns {Reading}
   */
  function read(text, at, most, onMove) {
    const reading = {
      line: [],
      stop: 'end',
      at,
      word: '',
      ambiguous: false,
      head: {},
      tags: 0,
      numbers: 0,
      first: 1,
      result: false,
      unclosed: false,
    };
    const { line } = reading;
    const { next, lineEnd, comment, variation } = createSkipper(text);
    let i = at;
    const end = (stop, word = '') => Object.assign(reading, { stop, word, at: i });
    const skipTo = (place) => {
      if (place < 0) reading.unclosed = true;
      i = place < 0 ? text.length : place;
    };
    game.reset();
    while (i < text.length) {
      const sign = text[i];
      if (sign === '{') skipTo(comment(i));
      else if (sign === ';') i = lineEnd(i);
      else if (sign === '%' && (!i || text[i - 1] === '\n')) i = lineEnd(i);
      else if (sign === '(') skipTo(variation(i));
      else if (sign === '[') {
        const tag = matchAt(TAG, text, i);
        if (tag) {
          if (line.length) return end('end'); // head of the next game
          const from = TAG.lastIndex;
          const close = next('"]', from);
          const rowEnd = lineEnd(from);
          const whole = close >= 0 && close <= rowEnd;
          const valueEnd = Math.min(whole ? close : rowEnd, from + TAG_LENGTH);
          reading.head[tag[1].toLowerCase()] = text.slice(from, valueEnd).trim();
          reading.tags++;
          i = whole ? close + 2 : rowEnd;
        } else {
          const close = text[i + 1] === '%' ? next(']', i) : -1;
          i = close < 0 ? i + 1 : close + 1;
        }
      } else if (matchAt(RESULT, text, i)) {
        if (line.length) {
          reading.result = true;
          return end('end');
        }
        reading.head = {}; // a game without moves: go on to the next
        reading.tags = 0;
        i = RESULT.lastIndex;
      } else if (sign === '-' && text[i + 1] === '-' && line.length) return end('null', '--');
      else if (!/[\p{L}\p{N}]/u.test(sign)) i++;
      else if (matchAt(TIME, text, i)) i = TIME.lastIndex;
      else {
        if (!line.length && isOtherVariant(reading.head)) return end('variant');
        if (!line.length && isOtherPosition(reading.head)) return end('position');
        const move = tryMove(text, i, reading.tags > 0);
        if (move) {
          i = move.end;
          line.push(move.san);
          if (onMove) onMove(game, line.length);
          if (line.length >= most) return end('end');
          continue;
        }
        const isAmbiguous = ambiguous;
        const number = matchAt(NUMBER, text, i);
        if (number) {
          const value = Number(number[1]);
          if (number[2]) {
            if (value === 1 && line.length > 1) return end('end'); // '1.' once more: the next game
            if (value !== 1 && !line.length) {
              reading.first = value;
              return end('middle');
            }
            reading.numbers++;
          }
          i = NUMBER.lastIndex;
        } else if (line.length && matchAt(ASIDE, text, i)) i = ASIDE.lastIndex;
        else {
          reading.ambiguous = isAmbiguous;
          return end('word', (matchAt(WORD, text, i) || [sign])[0]);
        }
      }
    }
    return end('end');
  }

  function tryMove(text, at, strict) {
    let unclear = false;
    for (const { wish, end } of readings(text, at, game.turn() === 'b', strict)) {
      const move = play(wish);
      if (move) return { san: move.san, end };
      unclear = unclear || ambiguous;
    }
    ambiguous = unclear;
    return null;
  }

  return { game, play, read };
}
