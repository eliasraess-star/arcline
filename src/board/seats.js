/**
 * Where the label of a path sits: on the arc as long as enough of the arc stays visible, otherwise
 * beside it. Plain geometry in pixels, no page, see test/board-signs.test.js.
 *
 * Boxes are [left, top, right, bottom].
 */
const GAP = 7; // between arc and label
const HIDES = 0.34; // so much of its own arc a label may cover for nothing
const NOWHERE = 1e3;
/** Pixels around a label in which a legal square counts as covered. */
export const HIT = 10;

const overlap = (a, b, pad = 0) =>
  a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;
export const boxAt = ({ x, y }, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
export { overlap };

/** On the arc: its top first, then further and further towards the target. */
const ON_ARC = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
/** Beside it: which part of the arc, and in which direction. */
const BESIDE = [0.6, 0.35, 0.85].flatMap((t) => [
  { t, side: [1, 0] },
  { t, side: [-1, 0] },
]);
const ABOVE = [
  { t: 0.5, side: [0, -1] },
  { t: 1, side: [0, 1] },
];
export const SEATS = [...ON_ARC.map((t) => ({ t, side: [0, 0] })), ...BESIDE, ...ABOVE];

/** Middle of the label in a seat. `at(t)` gives the arc in pixels. */
export function placeIn({ t, side: [sx, sy] }, at, w, h) {
  const p = at(t);
  return { x: p.x + sx * (w / 2 + GAP), y: p.y + sy * (h / 2 + GAP) };
}

/**
 * Lower is better.
 * @param {object} o
 * @param {number[]} o.box the label
 * @param {{x: number, y: number}[]} o.path points along its own arc, the last one on the target
 * @param {{x: number, y: number}[]} o.targets where the other labelled arcs end
 * @param {{x: number, y: number, r: number}[]} o.heads heads of pieces that can move
 * @param {number[][]} o.labels places of labels that matter more
 * @param {number[][]} o.blocked other things on the page
 * @param {{x: number, y: number}[]} o.free squares that have to stay free
 * @param {{w: number, h: number, pad: number}} o.view
 */
export function costOf({ box, path, targets, heads, labels, blocked, free, view }) {
  const { w, h, pad } = view;
  if (box[0] < pad || box[1] < pad || box[2] > w - pad || box[3] > h - pad) return NOWHERE;
  if (blocked.some((b) => overlap(box, b, pad))) return NOWHERE;
  const covers = (p, margin) => overlap(box, [p.x, p.y, p.x, p.y], margin);
  let cost = 0;
  if (labels.some((b) => overlap(box, b, pad))) cost += NOWHERE / 2;
  if (free.some((p) => covers(p, HIT))) cost += NOWHERE / 4;
  const inside = path.filter((p) => covers(p, 1)).length / path.length;
  cost += Math.max(0, inside - HIDES) * 2;
  if (covers(path[path.length - 1], 0)) cost += 0.34;
  cost += targets.filter((p) => covers(p, 4)).length * 0.2;
  for (const { x, y, r } of heads) {
    const u = Math.min(box[2], x + r) - Math.max(box[0], x - r);
    const v = Math.min(box[3], y + r) - Math.max(box[1], y - r);
    if (u > 0 && v > 0) cost += Math.min(1, Math.min(u, v) / (2 * r));
  }
  return cost;
}

/**
 * The best seat. Earlier seats win ties, and the present one is only left for a clear gain, so
 * labels do not hop about while the board turns.
 * @returns {{seat: object, cost: number}}
 */
export function chooseSeat({ at, w, h, current, ...rest }) {
  let best = null;
  SEATS.forEach((seat, i) => {
    const box = boxAt(placeIn(seat, at, w, h), w, h);
    const beside = seat.side[0] || seat.side[1];
    const cost =
      costOf({ box, ...rest }) + (beside ? 0.3 : 0) + i * 0.004 - (seat === current ? 0.25 : 0);
    if (!best || cost < best.cost - 1e-9) best = { seat, cost };
  });
  return best;
}
/** Costs from here on mean: better no label at all. */
export const HOPELESS = NOWHERE / 5;
