/**
 * Names and codes for positions, shared by the site and the tools that build the data.
 */

/** Digits of the packed data files: 64 characters that are safe in JSON and in links. */
export const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** 0 → 'a1', 1 → 'b1', … 63 → 'h8' */
export const squareName = (index) => 'abcdefgh'[index & 7] + ((index >> 3) + 1);
export const squareIndex = (name) => name.charCodeAt(0) - 97 + 8 * (name[1] - 1);

/** The part of a FEN that makes a position: board, side to move, castling, en passant. */
export const fenPosition = (fen) => fen.split(' ').slice(0, 4).join(' ');

/** FNV-1a, 32 bits, in base 36. The keys of data/atlas.json are made with it. */
export function hash(text) {
  let x = 2166136261;
  for (let i = 0; i < text.length; i++) {
    x ^= text.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  return (x >>> 0).toString(36);
}

/** Is a capture en passant possible right now? chess.js notes the square after every double step. */
export const canCaptureEnPassant = (game) =>
  game.moves({ verbose: true }).some((move) => move.flags.includes('e'));

/**
 * Key of the position as a chess player sees it: the en passant square only counts
 * when somebody can really capture there.
 */
export function trueKey(game) {
  const [board, turn, castling, square] = game.fen().split(' ');
  let passing = '-';
  if (square !== '-') {
    const rank = turn === 'w' ? '5' : '4';
    const beside = [-1, 1].some((step) => {
      const pawn = game.get(String.fromCharCode(square.charCodeAt(0) + step) + rank);
      return pawn && pawn.type === 'p' && pawn.color === turn;
    });
    if (beside && canCaptureEnPassant(game)) passing = square;
  }
  return `${board} ${turn} ${castling} ${passing}`;
}
