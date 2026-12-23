/** Finds the camera distance at which the board just fits into a rectangle. No three.js, no page. */

/** Half the width of the frame, and the height of the table below the squares. */
export const EDGE = 4.7;
export const FLOOR = -0.36;
/** The point the camera looks at. */
export const LOOK = [0, -0.2, 0.15];

const { cos, max, min, sin } = Math;

/** Corners of the frame, and pieces up to 1.5 high on the outer squares. */
export const HULL = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((z) => [
    [x * EDGE, -0.03, z * EDGE],
    [x * EDGE, FLOOR, z * EDGE],
    [x * 3.8, 1.48, z * 3.75],
  ]),
);

/** The room beside the frame where captured pieces stand: left and right, or in front and behind. */
export function trays(room, ahead) {
  return [-1, 1].flatMap((side) =>
    [-3.5, 3.5].map((along) =>
      ahead ? [along, FLOOR, side * (EDGE + room)] : [side * (EDGE + room), FLOOR, along],
    ),
  );
}

/**
 * @param {number[][]} points what has to be visible
 * @param {number} theta turn around the board
 * @param {number} phi angle from straight above
 * @param {number} focal focal length in pixels
 * @returns {{dist: number, x: number, y: number}} smallest distance, and where the middle of the
 *   points then lies, in pixels from the middle of the picture
 */
export function fit(points, theta, phi, focal, width, height) {
  const st = sin(theta);
  const ct = cos(theta);
  const sp = sin(phi);
  const cp = cos(phi);
  // To the right, up, and towards the camera
  const seen = points.map(([px, py, pz]) => {
    const x = px - LOOK[0];
    const y = py - LOOK[1];
    const z = pz - LOOK[2];
    const k = x * st + z * ct;
    return [x * ct - z * st, y * sp - k * cp, k * sp + y * cp];
  });
  const boxAt = (dist) => {
    let left = 1e9;
    let right = -1e9;
    let top = 1e9;
    let bottom = -1e9;
    for (const [r, u, t] of seen) {
      const s = focal / max(0.2, dist - t);
      left = min(left, r * s);
      right = max(right, r * s);
      top = min(top, -u * s);
      bottom = max(bottom, -u * s);
    }
    return { left, right, top, bottom };
  };
  let low = 6;
  let high = 140;
  for (let i = 0; i < 34; i++) {
    const dist = (low + high) / 2;
    const b = boxAt(dist);
    if (b.right - b.left > width || b.bottom - b.top > height) low = dist;
    else high = dist;
  }
  const b = boxAt(high);
  return { dist: high, x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}
