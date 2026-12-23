/** Paths on the flat board: glowing curves with a ring on the target square. */
import { INK } from '../colours.js';
import { placeOf } from '../maths.js';

const BULGE = 0.15; // of the length
const SEGMENTS = 40;
const DOT_GAP = 0.2; // squares
const RING = { free: 0.287, taken: 0.436, width: 0.03 };
const circle = (g, { x, y }, r) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
};

/** The curve leans away from the middle of the board, so neighbours do not cross. */
function curveOf(route) {
  const a = placeOf(route.from);
  const b = placeOf(route.to);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const outwards = dz * (a.x + b.x) >= 0 ? 1 : -1;
  const cx = (a.x + b.x) / 2 + dz * BULGE * outwards;
  const cz = (a.z + b.z) / 2 - dx * BULGE * outwards;
  return (t) => {
    const u = 1 - t;
    return {
      x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
      z: u * u * a.z + 2 * u * t * cz + t * t * b.z,
    };
  };
}

export function createArcs() {
  const arcs = new Set();

  function drawCurve(g, view, arc) {
    const { look, state, points } = arc;
    const { unit } = view;
    const count = Math.round(state.grown * SEGMENTS);
    if (!count) return;
    const stroke = (width, colour, opacity) => {
      g.lineWidth = Math.max(1, width * unit);
      g.strokeStyle = colour;
      g.globalAlpha = opacity;
      g.stroke();
    };
    g.beginPath();
    for (let i = 0; i <= count; i++) {
      const { x, y } = view.toScreen(points[i]);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    const width = look.radius * 2.3;
    if (look.dotted) g.setLineDash([0.01, DOT_GAP * unit]);
    if (look.first) {
      stroke(width * 4.2, look.colour, state.shine * 0.3);
      stroke(width * 2.5, look.colour, state.shine * 0.7);
    }
    stroke(width + 0.035, INK, state.opacity * 0.45);
    stroke(width, look.colour, state.opacity);
    g.setLineDash([]);
  }
  function drawRing(g, view, { look, state, ring, target }) {
    if (!ring || state.ring <= 0) return;
    const at = view.toScreen(target);
    const { unit } = view;
    circle(g, at, ring * unit * (0.7 + 0.3 * state.ring));
    g.globalAlpha = state.ringOpacity * 0.4;
    g.lineWidth = Math.max(2, (RING.width + 0.035) * unit);
    g.strokeStyle = INK;
    g.stroke();
    g.globalAlpha = state.ringOpacity;
    g.lineWidth = Math.max(1.2, RING.width * unit);
    g.strokeStyle = look.colour;
    g.stroke();
  }

  return {
    create(route, look, { rank, ring }) {
      const at = curveOf(route);
      const captures = /c/.test((route.move && route.move.flags) || '');
      const arc = {
        look,
        rank,
        ring: ring ? (captures ? RING.taken : RING.free) : 0,
        target: placeOf(route.to),
        points: Array.from({ length: SEGMENTS + 1 }, (_, i) => at(i / SEGMENTS)),
        state: { grown: 0, opacity: 0, raised: false, ring: 0, ringOpacity: 0, shine: 0 },
      };
      arcs.add(arc);
      return {
        pointAt: at,
        draw: (state) => Object.assign(arc.state, state),
        dispose: () => arcs.delete(arc),
      };
    },
    /** All of them, the most played path on top. */
    draw(g, view) {
      const top = ({ rank, state }) => (state.raised ? -0.5 : rank);
      const order = [...arcs].sort((a, b) => top(b) - top(a));
      g.save();
      g.lineCap = g.lineJoin = 'round';
      for (const arc of order) drawRing(g, view, arc);
      for (const arc of order) drawCurve(g, view, arc);
      g.restore();
    },
  };
}
