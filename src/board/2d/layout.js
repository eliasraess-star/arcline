/** Fits the flat board into the free part of the container. No page, see test/board2d.test.js. */

/** Half the board: four squares and the frame. */
export const FRAME = 0.52;
export const EDGE = 4 + FRAME;
/** Captured pieces: how far from the middle, how far apart, how large. */
export const TRAY = { out: EDGE + 0.4, step: 0.46, scale: 0.6, deep: 0.74 };

/**
 * Captured pieces stand left and right or below and above, whichever leaves more for the board.
 * @returns {{cx: number, cy: number, unit: number, ahead: boolean}} middle, size of a square, all in
 *   pixels, and whether the trays are above and below
 */
export function layout({ width, height, inset }) {
  const w = Math.max(60, width - inset.left - inset.right);
  const h = Math.max(60, height - inset.top - inset.bottom);
  const pad = Math.min(24, Math.max(4, Math.min(w, h) * 0.02));
  const long = 2 * (EDGE + TRAY.deep);
  const short = 2 * EDGE;
  const aside = Math.min((w - 2 * pad) / long, (h - 2 * pad) / short);
  const ahead = Math.min((w - 2 * pad) / short, (h - 2 * pad) / long);
  return {
    cx: inset.left + w / 2,
    cy: inset.top + h / 2,
    unit: Math.max(4, Math.max(aside, ahead)),
    ahead: ahead > aside,
  };
}

/** From squares to pixels and back. theta turns the board, 0: White at the bottom. */
export function viewOf({ cx, cy, unit }, theta) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  // Turned by an angle the board needs more room, so it draws back a little on the way
  const u = unit / (Math.abs(c) + Math.abs(s));
  return {
    cx,
    cy,
    unit: u,
    theta,
    toScreen: ({ x, z }) => ({ x: cx + (x * c - z * s) * u, y: cy + (x * s + z * c) * u }),
    toBoard: (px, py) => {
      const a = (px - cx) / u;
      const b = (py - cy) / u;
      return { x: a * c + b * s, z: b * c - a * s };
    },
  };
}
