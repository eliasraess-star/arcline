/**
 * The scene of the flat board: one canvas, drawn only when something has changed. The interface is
 * the same as in 3d/scene.js; what makes no sense from straight above does nothing.
 */
import { paintBackdrop } from '../backdrop.js';
import { createGestures } from '../gestures.js';
import { createLoop } from '../loop.js';
import { TAU, clamp } from '../maths.js';
import { layout, viewOf } from './layout.js';
import { createSurface, drawLetters } from './surface.js';

const DAMP = 0.12;
const FINEST = 3; // pixel ratio

/**
 * @param {object} o
 * @param {HTMLElement} o.container
 * @param {boolean} [o.reduced]
 * @param {boolean} [o.mobile]
 */
export function createScene({ container, reduced = false, mobile = false, design }) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const surface = createSurface(design);
  const size = { w: 1, h: 1 };
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  let ratio = 1;
  let plan = { cx: 0, cy: 0, unit: 10, ahead: false };
  let theta = 0;
  let goal = 0;
  let view = viewOf(plan, theta);
  let table = null; // painted when first needed
  let wood = null;
  let painters = []; // {under, over}: what lies on the board

  /* --- Drawing --- */
  /** Letters fade while the board turns. */
  const lettersAt = (angle) => clamp(1 - Math.abs(Math.sin(angle)) * 4, 0, 1);
  function paint(target, { view: v, still, pixels, tableLayer, woodLayer, marks }) {
    target.drawImage(tableLayer, 0, 0, tableLayer.width / pixels, tableLayer.height / pixels);
    const edge = 2 * woodLayer.half * v.unit;
    target.save();
    target.translate(v.cx, v.cy);
    target.rotate(v.theta);
    target.drawImage(woodLayer.canvas, -edge / 2, -edge / 2, edge, edge);
    target.restore();
    drawLetters(target, v, lettersAt(v.theta));
    for (const layer of painters) layer({ g: target, view: v, still, pixels, marks });
  }
  function draw() {
    const { w, h } = size;
    const { cx, cy, unit } = plan;
    const k = ratio;
    table =
      table ||
      surface.table({ width: w * k, height: h * k, cx: cx * k, cy: cy * k, unit: unit * k });
    wood = wood || surface.board(unit * k);
    g.setTransform(k, 0, 0, k, 0, 0);
    paint(g, { view, still: unit, pixels: k, tableLayer: table, woodLayer: wood, marks: true });
  }
  const loop = createLoop({ draw, asleep: () => true });

  /* --- Turning --- */
  function look() {
    view = viewOf(plan, theta);
    loop.invalidate();
  }
  function turnTo(angle) {
    goal = angle;
    if (reduced || !loop.running()) theta = goal;
    look();
  }
  const turning = () => Math.abs(goal - theta) > 0.01;
  const flip = () => turnTo(goal + Math.PI);
  function face(color) {
    const side = color === 'b' ? Math.PI : 0;
    turnTo(side + Math.round((theta - side) / TAU) * TAU);
  }

  const gestures = createGestures(canvas, {
    turns: false,
    mobile,
    onUse: loop.wake,
    onTap: (x, y) => self.onTap && self.onTap(x, y),
    onHover: (x, y) => self.onHover && self.onHover(x, y),
  });

  /* --- Size --- */
  function arrange() {
    const wasAhead = plan.ahead;
    plan = layout({ width: size.w, height: size.h, inset });
    table = wood = null;
    look();
    if (self.onSize) self.onSize();
    if (plan.ahead !== wasAhead && self.onFormat) self.onFormat();
  }
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const k = Math.min(FINEST, window.devicePixelRatio || 1);
    gestures.touchMode();
    if (w === size.w && h === size.h && k === ratio) return;
    size.w = w;
    size.h = h;
    ratio = k;
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    arrange();
    if (loop.running()) loop.redraw(); // never show an empty picture
  }

  /* --- Listening --- */
  const off = new AbortController();
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!document.hidden) loop.invalidate();
    },
    { signal: off.signal },
  );
  const sight = new IntersectionObserver((entries) => {
    loop.setSeen(entries[entries.length - 1].isIntersecting);
  });
  sight.observe(container);
  document.fonts
    .load('italic 400 48px Newsreader', 'abcdefgh12345678')
    .then(loop.invalidate, () => {});

  loop.onFrame((dt) => {
    if (Math.min(FINEST, window.devicePixelRatio || 1) !== ratio) resize();
    gestures.flushHover();
    if (theta === goal) return false;
    const d = goal - theta;
    theta = Math.abs(d) < 0.002 ? goal : theta + d * (1 - Math.pow(1 - DAMP, dt * 0.06));
    look();
    return true;
  });

  const nothing = () => {};
  const self = {
    canvas,
    /* Set from outside */
    onTap: null,
    onHover: null,
    onFormat: null,
    onSize: null,

    start: loop.start,
    resize,
    /** The part of the container that is covered by other things. */
    setInsets(insets) {
      const next = { top: 0, right: 0, bottom: 0, left: 0, ...insets };
      const same = Object.keys(inset).every((side) => Math.abs(next[side] - inset[side]) <= 0.5);
      if (same) return;
      for (const side in inset) inset[side] = Math.max(0, next[side]);
      arrange();
    },
    flip,
    white: () => face('w'),
    face,
    /** From above there are only two sides: any turn goes to the other one. */
    rotate() {
      if (!turning()) flip();
    },
    azimuth: () => theta,
    ahead: () => plan.ahead,
    size: () => ({ ...size }),
    unit: () => view.unit,
    project(place) {
      const { x, y } = view.toScreen(place);
      return { x, y, visible: x >= 0 && y >= 0 && x <= size.w && y <= size.h };
    },
    /** Place on the board under a point of the window, in squares. */
    placeAt(x, y) {
      const box = canvas.getBoundingClientRect();
      return view.toBoard(x - box.left, y - box.top);
    },
    /** @param {(o: object) => void} painter draws something that lies on the board */
    addPainter(painter) {
      painters.push(painter);
    },
    setCursor: gestures.setCursor,
    adopt: gestures.adopt,
    changed: gestures.changed,
    invalidate: loop.invalidate,
    wake: loop.wake,
    poke: loop.wake,
    onFrame: loop.onFrame,
    touchShadows: loop.invalidate,
    /** Nothing here moves by itself. */
    life: () => 0,
    tilt: nothing,
    zoom: nothing,
    setRoom: nothing,
    shineOn: nothing,
    dress(id) {
      surface.dress(id);
      table = wood = null;
      loop.invalidate();
    },
    /** A picture for the postcard, from White's side and without marks. */
    snapshot({ width = 1200, height = 1000 } = {}) {
      const picture = document.createElement('canvas');
      picture.width = width;
      picture.height = height;
      const target = picture.getContext('2d');
      paintBackdrop(target, width, height);
      const best = layout({ width, height, inset: { top: 0, right: 0, bottom: 0, left: 0 } });
      // Captured pieces stand where there is room in the picture, not where there is in the window
      const own = plan;
      const reseat = () => own.ahead !== best.ahead && self.onFormat && self.onFormat();
      plan = best;
      reseat();
      paint(target, {
        view: viewOf(best, 0),
        still: best.unit,
        pixels: 1,
        tableLayer: surface.table({ width, height, ...best }),
        woodLayer: surface.board(best.unit),
        marks: false,
      });
      plan = own;
      reseat();
      return picture;
    },
    dispose() {
      off.abort();
      sight.disconnect();
      loop.dispose();
      gestures.dispose();
      painters = [];
      table = wood = null;
      canvas.width = canvas.height = 0;
      canvas.remove();
    },
  };

  canvas.style.display = 'block';
  canvas.style.width = canvas.style.height = '100%';
  canvas.style.outline = 'none';
  container.append(canvas);
  resize();
  return self;
}
