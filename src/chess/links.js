/**
 * Links that bring back a line, exactly.
 *
 * Short lines stay readable: `e4.c5.Nf3~2`, the number after `~` is the half-move on the board.
 * Long games use two characters per half-move, letters and digits only, so that no messenger can
 * encode or cut anything:
 *
 *   2 LL PP CCC mm mm mm …     version, length, half-move on the board, checksum, moves
 *
 * A move is the number of the piece, counted from a1 to h8 among one's own, and its target square.
 * The length says whether something is missing at the end, the checksum notices any other damage.
 * Both forms have to be understood for ever, also the readable one for lines of any length.
 */
import { readExactly } from './move-text.js';
import { playSan } from './play-san.js';
import { hash, squareIndex, squareName } from './position.js';

export const MOST = 600; // half-moves per game
const READABLE = 30; // up to this many half-moves a link stays readable
const LONGEST = 9000; // characters
const VERSION = '2';
const HEAD = 8;
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const PROMOTIONS = 'rbn'; // a queen goes without saying
const PROMOTED = 16 * 64; // numbers from here on are promotions to one of these

const write = (value, length) => {
  let text = '';
  for (; length; length--) {
    text = DIGITS[value % 62] + text;
    value = Math.floor(value / 62);
  }
  return text;
};
const read = (text) => [...text].reduce((value, digit) => value * 62 + DIGITS.indexOf(digit), 0);
const checksum = (text) => write(parseInt(hash(text), 36) % 62 ** 3, 3);
const splitPairs = (text) => text.match(/../g) || [];

const DAMAGED = 'This link is damaged and cannot be read.';
const NEWER = 'This link comes from a newer version of Arcline. Reload the page and open it again.';
const unreadable = (message) => ({
  line: [],
  ply: 0,
  problem: { code: 'unreadable', ply: 0, move: '', message },
});

/** For an address that is no link of ours at all */
export const NO_LINK = unreadable(DAMAGED);

/** What a link says when only its beginning could be read */
function incomplete(line) {
  const moves = Math.ceil(line.length / 2);
  const rest = moves === 1 ? 'The first move is' : `The first ${moves} moves are`;
  const message = `This link is incomplete. ${rest} on the board.`;
  return {
    line,
    ply: line.length,
    problem: { code: 'cut', ply: line.length, move: '', message },
  };
}

/** Squares with pieces of the side to move, from a1 to h8 */
function ownSquares(game) {
  const squares = [];
  for (let i = 0; i < 64; i++) {
    const piece = game.get(squareName(i));
    if (piece && piece.color === game.turn()) squares.push(squareName(i));
  }
  return squares;
}

/**
 * @param {Function} Chess constructor of chess.js
 * @param {ReturnType<import('./game-reader.js').createGameReader>} reader
 */
export function createLinks(Chess, reader) {
  /* ---------- Writing ---------- */
  // The board remembers the last long line: while somebody plays on, only the new move is worked out
  const board = { game: new Chess(), line: [], pairs: [] };

  function pairFor(move, squares) {
    const piece = squares.indexOf(move.from);
    const kind = PROMOTIONS.indexOf(move.promotion);
    if (!move.promotion || kind < 0) return write(piece * 64 + squareIndex(move.to), 2);
    return write(PROMOTED + (piece * 8 + (squareIndex(move.to) & 7)) * 3 + kind, 2);
  }

  function pairsOf(line) {
    const { game, pairs } = board;
    let same = 0;
    while (same < line.length && same < pairs.length && board.line[same] === line[same]) same++;
    while (pairs.length > same) {
      pairs.pop();
      board.line.pop();
      game.undo();
    }
    for (const san of line.slice(same)) {
      const squares = ownSquares(game);
      const move = playSan(game, san);
      if (!move) throw new Error(`Illegal move ${san} at ply ${pairs.length + 1}`);
      board.line.push(san);
      pairs.push(pairFor(move, squares));
    }
    return pairs;
  }

  /**
   * @param {string[]} line moves from the starting position
   * @param {number} [ply] half-move on the board, the last one if left out
   * @returns {string} what belongs behind the '#'
   */
  function encode(line, ply = line.length) {
    if (line.length <= READABLE) {
      const moves = line.map((san) => san.replace(/[+#=]/g, '')).join('.');
      return moves + (ply < line.length ? `~${ply}` : '');
    }
    const kept = line.slice(0, MOST);
    const body = write(kept.length, 2) + write(Math.min(ply, MOST), 2);
    const moves = pairsOf(kept).join('');
    return VERSION + body + checksum(body + moves) + moves;
  }

  /* ---------- Reading ---------- */
  function wishFor(pair) {
    const value = read(pair);
    const squares = ownSquares(reader.game);
    if (value < PROMOTED) {
      const from = squares[Math.floor(value / 64)];
      return from && { from, to: squareName(value % 64), promotion: 'q' };
    }
    const place = Math.floor((value - PROMOTED) / 3);
    const from = squares[Math.floor(place / 8)];
    const rank = reader.game.turn() === 'w' ? '8' : '1';
    const promotion = PROMOTIONS[(value - PROMOTED) % 3];
    return from && { from, to: 'abcdefgh'[place % 8] + rank, promotion };
  }

  function decodeCompact(text) {
    if (!/^[A-Za-z0-9]+$/.test(text) || text.length < HEAD) return unreadable(DAMAGED);
    const length = read(text.slice(1, 3));
    const ply = read(text.slice(3, 5));
    const moves = text.slice(HEAD, HEAD + 2 * length);
    if (length > MOST || ply > length) return unreadable(DAMAGED);
    const whole = moves.length === 2 * length;
    if (whole && checksum(text.slice(1, 5) + moves) !== text.slice(5, HEAD)) {
      return unreadable(DAMAGED);
    }
    const line = [];
    reader.game.reset();
    for (const pair of splitPairs(moves)) {
      const wish = wishFor(pair);
      const move = wish && reader.game.move(wish);
      if (!move) return unreadable(DAMAGED);
      line.push(move.san);
    }
    if (whole) return { line, ply, problem: null };
    return line.length ? incomplete(line) : unreadable(DAMAGED);
  }

  function decodeReadable(text, isCut) {
    const [moves, at, ...more] = text.split('~');
    const line = [];
    let broken = isCut || more.length > 0;
    reader.game.reset();
    for (const san of moves.split('.')) {
      if (line.length >= MOST) break;
      const wish = readExactly(san, reader.game.turn() === 'b');
      const move = wish && reader.play(wish);
      if (!move) {
        broken = true;
        break;
      }
      line.push(move.san);
    }
    if (!line.length || (broken && !/[.~]/.test(text))) return null;
    const number = at === undefined ? line.length : /^\d{1,4}$/.test(at) ? Number(at) : Infinity;
    if (broken || (number > line.length && line.length < MOST)) return incomplete(line);
    return { line, ply: Math.min(number, line.length), problem: null };
  }

  /**
   * Reads what stands behind the '#' of a link.
   * @param {string} text with or without '#'
   * @returns {{line: string[], ply: number, problem: object|null} | null} null when this is not
   *   one of our links. With a problem, `line` holds what could still be read.
   */
  function decode(text) {
    let link = String(text === null || text === undefined ? '' : text).trim();
    if (link.length > LONGEST) return null;
    try {
      // Messengers encode '~', some of them twice
      for (let k = 0; k < 3 && /%[0-9a-f]{2}/i.test(link); k++) link = decodeURIComponent(link);
    } catch {
      return null;
    }
    link = link.replace(/^#/, '').replace(/[?&].*$/s, ''); // some services add their own parameters
    const [ours] = /^[\w.~=+#-]*/.exec(link);
    const isCut = /[\p{L}\p{N}]/u.test(link.slice(ours.length));
    const clean = ours.replace(/[^A-Za-z0-9]+$/, ''); // punctuation of the sentence around it
    if (/^\d/.test(clean)) {
      if (clean.length < HEAD) return null;
      return clean[0] === VERSION ? decodeCompact(clean) : unreadable(NEWER);
    }
    return clean ? decodeReadable(clean, isCut) : null;
  }

  return { encode, decode };
}
