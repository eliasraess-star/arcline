/** Small helpers for both boards. */
export const TAU = Math.PI * 2;
export const clamp = (x, low, high) => (x < low ? low : x > high ? high : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2);

/** Random numbers that are the same every time, so the wood always has the same grain. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Squares: a1 is [0, 0], the middle of the board is the origin, x to the right, z towards White. */
export const FILES = 'abcdefgh';
export const placeOf = (square) => ({
  x: square.charCodeAt(0) - 100.5,
  z: 4.5 - Number(square[1]),
});
/** @returns {string|null} the square around a place, null beside the board */
export function squareAt(x, z) {
  const file = Math.floor(x + 4);
  const rank = Math.floor(4 - z);
  return file < 0 || file > 7 || rank < 0 || rank > 7 ? null : FILES[file] + (rank + 1);
}
