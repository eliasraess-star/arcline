/** The way a path takes on the flat board. Shared by the board and the diagrams of the stories. */
import { placeOf } from '../maths.js';

const BULGE = 0.15; // of the length

/** Start, control point and end. The curve leans away from the middle, so neighbours do not cross. */
export function bend({ from, to }) {
  const a = placeOf(from);
  const b = placeOf(to);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const outwards = dz * (a.x + b.x) >= 0 ? 1 : -1;
  const x = (a.x + b.x) / 2 + dz * BULGE * outwards;
  const z = (a.z + b.z) / 2 - dx * BULGE * outwards;
  return [a, { x, z }, b];
}
