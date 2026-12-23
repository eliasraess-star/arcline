/** The Queen's Gambit on the ceiling: for every piece a list of ways, each a pure function of time. */
import { FILES, clamp, placeOf } from '../maths.js';

const OPENING = ['d4', 'd5', 'c4'];
const LINE = 'e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Bd3 dxc4 Bxc4'.split(' ');
const BEGIN = 2.6; // seconds
const LENGTH = 6.05;
const APPEAR = 1.5;

const glide = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** @returns {object[]} the pieces, each with {type, white, x, z, from, ways, gone?, ms?} */
export function planGame(Chess) {
  const game = new Chess();
  const on = new Map();
  const pieces = [];
  for (const san of OPENING) game.move(san);
  game.board().forEach((row, r) =>
    row.forEach((p, f) => {
      if (!p) return;
      const square = FILES[f] + (8 - r);
      const { x, z } = placeOf(square);
      const from = 1.25 + Math.hypot(x, z) * 0.1 + ((pieces.length * 0.618) % 1) * 0.3;
      const piece = { type: p.type, white: p.color === 'w', x, z, from, ways: [] };
      pieces.push(piece);
      on.set(square, piece);
    }),
  );
  const go = (a, b, start, duration, lift, swing = 0) => {
    const piece = on.get(a);
    on.delete(a);
    on.set(b, piece);
    piece.ways.push({ from: placeOf(a), to: placeOf(b), start, duration, lift, swing });
  };
  const last = LINE.length - 1;
  LINE.forEach((san, i) => {
    const move = game.move(san);
    // Calmer at the beginning and at the end
    const start = BEGIN + (LENGTH * (i + 0.5 * Math.sin((i / last) * 2 * Math.PI))) / last;
    const duration = i === last ? 1.35 : 1.1;
    if (move.captured) {
      const victim = on.get(move.to);
      victim.gone = start + 0.15;
      victim.fades = duration * 0.95;
    }
    go(move.from, move.to, start, duration, move.piece === 'n' ? 0.62 : 0.22);
    if (move.flags.includes('k')) {
      const swing = move.color === 'w' ? 0.95 : -0.95;
      const rank = move.from[1];
      go(`h${rank}`, `f${rank}`, start + 0.18, duration, 0.05, swing);
    }
  });
  return pieces;
}

/** Where a piece is at time t, and how much of it has dissolved. */
export function poseAt(piece, t, still) {
  let { x, z } = piece;
  let y = 0;
  for (const way of piece.ways) {
    const k = clamp((t - way.start) / way.duration, 0, 1);
    if (!k) break;
    const e = glide(k);
    const arc = Math.sin(Math.PI * e);
    x = way.from.x + (way.to.x - way.from.x) * e;
    z = way.from.z + (way.to.z - way.from.z) * e + way.swing * arc;
    y = way.lift * arc;
  }
  if (still) return { x, y, z, gone: 0 };
  // At first the pieces sink out of the ceiling
  y -= 1.75 * Math.pow(1 - clamp((t - piece.from) / APPEAR, 0, 1), 3);
  return { x, y, z, gone: piece.gone ? clamp((t - piece.gone) / piece.fades, 0, 1) : 0 };
}
