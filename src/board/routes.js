/**
 * Paths on the board over time: they grow, glow, pulse calmly and answer to the pointer. The same
 * for both boards; `painter` draws the arcs (3d/arcs.js, 2d/arcs.js), `marks` the selection.
 */
import { clamp, easeOut } from './maths.js';
import { BRIGHT, lookOf } from './meaning.js';
import { createSigns } from './signs.js';

const GROW = 650;
const STAGGER = 45;
const RING_AFTER = 0.6 * GROW;
const RING = 320;
const PULSE = 3400;
const MARK = 160;
const SHINE = 0.26;

/**
 * @param {object} stage the scene of the board
 * @param {{arcs: object, marks: object, head: Function}} painter
 * @param {object} o see PLAN "Board": signs, onPlay, onHover, obstacles, reduced, maxSigns
 */
export function createRoutes(stage, painter, o) {
  const { reduced = false, onHover = () => {} } = o;
  const signs = createSigns(stage, { ...o, head: painter.head, onHover: hoverSign });
  let arcs = [];
  let began = null;
  let grown = false; // every arc is complete
  let pulse = 0;
  let listed = null; // path under the pointer in the list beside the board
  let signed = null; // path under the pointer on the board
  let marksBegan = null; // 'now': with the next frame
  let stop = null;

  function hoverSign(index) {
    signed = index;
    onHover(index);
  }
  const run = () => {
    if (!stop) stop = stage.onFrame(frame);
  };
  const halt = () => {
    if (stop) stop();
    stop = null;
  };

  /** Growing: how much of each arc and ring is there. Returns true while something still grows. */
  function growth(arc, age) {
    const t = clamp((age - arc.delay) / GROW, 0, 1);
    const ring = clamp((age - arc.delay - RING_AFTER) / RING, 0, 1);
    arc.grown = t;
    arc.ring = easeOut(ring);
    return t < 1 || ring < 1;
  }
  function drawArcs(dt, now) {
    if (began === null) began = now;
    const age = reduced ? 1e9 : now - began;
    const hovered = listed !== null ? listed : signed;
    const ease = reduced ? 1 : 1 - Math.exp(-dt / 70);
    const life = reduced ? 0 : stage.life();
    let calm = false;
    // The pulse falls asleep with the swaying of the camera and later begins anew
    if (age > GROW && life > 0) {
      pulse += dt;
      calm = true;
    } else pulse = 0;
    const beat = life * (0.5 - 0.5 * Math.cos((pulse / PULSE) * Math.PI * 2));
    let moving = !grown;
    let growing = false;
    for (const arc of arcs) {
      const { look } = arc;
      if (!grown && growth(arc, age)) growing = true;
      const hot = hovered === arc.route.index;
      const goal = hot ? BRIGHT : look.opacity;
      if (arc.opacity !== goal) {
        const d = goal - arc.opacity;
        arc.opacity = Math.abs(d) < 0.003 ? goal : arc.opacity + d * ease;
        moving = true;
      }
      const p = look.first ? beat : 0;
      arc.dim += ((hot ? 0 : p * 0.2) - arc.dim) * ease;
      arc.drawing.draw({
        grown: easeOut(arc.grown),
        opacity: arc.opacity - arc.dim,
        raised: hot && arc.route.index > 0,
        ring: arc.ring,
        ringOpacity: (hot ? BRIGHT : look.ring) * arc.ring,
        shine: SHINE - p * 0.09,
      });
    }
    grown = !growing;
    if (signs.place(now, dt)) stage.wake();
    return moving || (calm && 'soft');
  }
  function drawMarks(now) {
    if (marksBegan === 'now') marksBegan = now;
    const t = reduced ? 1 : clamp((now - marksBegan) / MARK, 0, 1);
    painter.marks.draw(easeOut(t));
    if (t >= 1) marksBegan = null;
    return true;
  }
  function frame(dt, now) {
    let motion = arcs.length ? drawArcs(dt, now) : false;
    if (marksBegan !== null) motion = drawMarks(now);
    if (!arcs.length && marksBegan === null) halt();
    return motion;
  }

  function clear() {
    signs.clear();
    for (const arc of arcs) arc.drawing.dispose();
    arcs = [];
    listed = null;
    began = null;
    grown = false;
    pulse = 0;
    if (marksBegan === null) halt();
    stage.invalidate();
  }

  return {
    /**
     * @param {object[]} routes most played first
     * @param {{sq: string, type: string}[]} [movers] pieces that can move: no label covers their heads
     */
    show(routes = [], movers = []) {
      clear();
      if (!routes.length) return;
      const marked = new Set();
      arcs = routes.map((given, index) => {
        const route = given.index === index ? given : { ...given, index };
        const look = lookOf(route, routes);
        const ring = !marked.has(route.to);
        marked.add(route.to);
        const drawing = painter.arcs.create(route, look, { rank: index, ring });
        const { opacity } = look;
        return { route, look, drawing, delay: index * STAGGER, opacity, dim: 0, grown: 0, ring: 0 };
      });
      signs.show(arcs, movers);
      run();
    },
    clear,
    /** Completes growing arcs at once, for the postcard. */
    finish() {
      if (!arcs.length || grown) return;
      const now = performance.now();
      began = now - GROW * 1.6 - RING - STAGGER * arcs.length;
      frame(16, now);
      stage.invalidate();
    },
    /** A path is pointed at in the list. null: none. */
    hover(index) {
      listed = index === undefined ? null : index;
      signs.open(listed);
      stage.wake();
    },
    /** @param {{sq: string, capture: boolean}[]} [targets] legal squares */
    select(square, targets = []) {
      signs.keepFree(targets.map((t) => t.sq));
      painter.marks.show(square, targets);
      painter.marks.draw(reduced ? 1 : 0);
      marksBegan = 'now';
      run();
      stage.invalidate();
    },
    deselect() {
      signs.keepFree([]);
      painter.marks.clear();
      marksBegan = null;
      if (!arcs.length) halt();
      stage.invalidate();
    },
    setMaxSigns(count) {
      signs.setMax(count);
      if (arcs.length) stage.wake();
    },
    dispose() {
      clear();
      signs.dispose();
      halt();
    },
  };
}
