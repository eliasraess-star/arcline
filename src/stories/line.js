/** A line of moves: replayed, written down, compared. Used by the build and by the board on the page. */
import { Chess } from 'chess.js';

/** The game after `ply` moves of the line. Throws on an illegal move. */
export function replay(line, ply = line.length) {
  const game = new Chess();
  line.slice(0, ply).forEach((san, i) => {
    if (!game.move(san, { sloppy: true })) {
      throw new Error(`Illegal move ${moveLabel(line, i + 1)} in ${line.join(' ')}`);
    }
  });
  return game;
}

/** 'e4 e5 Nf3' → ['e4', 'e5', 'Nf3'], checked and in standard notation. */
export const readLine = (moves) => replay(moves.trim().split(/\s+/)).history();

/** Placement of the pieces after `ply` moves, the first field of the FEN. */
export const placement = (line, ply) => replay(line, ply).fen().split(' ')[0];

/** '8. c3' or '8… d5' for the move that leads to `ply`. */
export const moveLabel = (line, ply) =>
  `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}\u00a0${line[ply - 1]}`;

/** What a picture of a move shows: the position after it, and the way the piece has come. */
export function shot(line, ply) {
  const game = replay(line, ply);
  const { from, to } = game.history({ verbose: true })[ply - 1];
  return {
    ply,
    label: moveLabel(line, ply),
    placement: game.fen().split(' ')[0],
    move: { from, to },
  };
}

/** '1. e4 e5 2. Nf3', number and move never apart. */
export const lineText = (line) =>
  line.map((san, i) => (i % 2 ? san : `${i / 2 + 1}.\u00a0${san}`)).join(' ');

/** How many moves two lines have in common at the start. */
export function shared(a, b) {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

/** Link to a position in Arcline. This form of the address stays valid for ever. */
export const boardLink = (line, ply = line.length) =>
  `#${line.map((san) => san.replace(/[+#]/g, '')).join('.')}${ply < line.length ? `~${ply}` : ''}`;
