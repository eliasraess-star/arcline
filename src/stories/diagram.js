/** Diagrams that look like the flat board, from White's side. Drawn by the build and on the page. */
import { bend } from '../board/2d/curve.js';
import { escape } from './html.js';

const SQUARE = 100;
const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** All dark squares as one path. */
const DARK = Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)])
  .filter(([file, row]) => (file + row) % 2)
  .map(([file, row]) => `M${file * SQUARE} ${row * SQUARE}h${SQUARE}v${SQUARE}h-${SQUARE}z`)
  .join('');

const pieces = (placement) =>
  placement.split('/').flatMap((row, y) => {
    let x = 0;
    return [...row].flatMap((char) => {
      if (/\d/.test(char)) {
        x += Number(char);
        return [];
      }
      return { x: x++, y, type: char.toLowerCase(), white: char < 'a' };
    });
  });

/** 'White: king g1, …' for screen readers. */
export function describe(placement) {
  const all = pieces(placement);
  const side = (white) =>
    all
      .filter((piece) => piece.white === white)
      .sort((a, b) => 'kqrbnp'.indexOf(a.type) - 'kqrbnp'.indexOf(b.type))
      .map(({ type, x, y }) => `${NAMES[type]} ${'abcdefgh'[x]}${8 - y}`)
      .join(', ');
  return `White: ${side(true)}. Black: ${side(false)}.`;
}

/** The move that has led here: a path with a ring around the piece, as on the board. */
function path(move) {
  const [a, c, b] = bend(move).map(
    ({ x, z }) => `${Math.round((x + 4) * SQUARE)} ${Math.round((z + 4) * SQUARE)}`,
  );
  const [x, y] = b.split(' ');
  const curve = `M${a}Q${c} ${b}`;
  return `<path class="diagram__glow" d="${curve}"/><circle class="diagram__path" cx="${x}" cy="${y}" r="42"/><path class="diagram__path" d="${curve}"/>`;
}

/** The squares, the last move and the pieces of a diagram, without the outer element. */
export const drawing = (placement, move) =>
  `<rect class="diagram__light" width="800" height="800"/><path class="diagram__dark" d="${DARK}"/>${move ? path(move) : ''}${pieces(
    placement,
  )
    .map(
      ({ x, y, type, white }) =>
        `<use class="${white ? 'white' : 'black'}" href="#fig-${type}" x="${x * SQUARE}" y="${y * SQUARE}" width="${SQUARE}" height="${SQUARE}"/>`,
    )
    .join('')}`;

/** A whole diagram. `label` says what it shows; the pieces are listed for screen readers. */
export const diagram = (placement, label = '') =>
  `<svg class="diagram" viewBox="0 0 800 800" role="img" aria-label="${escape(label)}${describe(placement)}">${drawing(placement)}</svg>`;

/** A move as a picture, see shot() in line.js. Without a label the text beside it says enough. */
export const picture = ({ placement, move }, label) =>
  `<svg class="diagram" viewBox="0 0 800 800" ${label ? `role="img" aria-label="${escape(label)}"` : 'aria-hidden="true"'}>${drawing(placement, move)}</svg>`;
