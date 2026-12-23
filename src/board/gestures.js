/**
 * Mouse, touch and wheel on the board: tap, hover, drag with one finger, pinch with two.
 * Labels lie above the board but swallow no gesture, see adopt().
 */
import { clamp } from './maths.js';

const TAP = 7; // px a finger may move and still tap
const DOUBLE = 520; // ms: Windows counts two clicks as one double click up to 500
const SAME_PLACE = 14; // px

/** Can the page around this element be scrolled? Then vertical swipes and the wheel belong to it. */
function pageScrolls(element) {
  const root = document.scrollingElement || document.documentElement;
  if (root.scrollHeight > root.clientHeight + 1) return true;
  for (let e = element.parentElement; e && e !== document.body && e !== root; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) {
      return true;
    }
  }
  return false;
}

/**
 * @param {HTMLElement} canvas
 * @param {object} o
 * @param {boolean} [o.turns] false: the board cannot be turned, dragging and the wheel do nothing
 * @param {boolean} [o.mobile]
 * @param {() => void} o.onUse any sign of life
 * @param {(dx: number, dy: number) => void} [o.onDrag]
 * @param {(factor: number) => void} [o.onZoom]
 * @param {(x: number, y: number) => void} o.onTap
 * @param {(x: number|null, y?: number) => void} o.onHover
 */
export function createGestures(canvas, o) {
  const { turns = true, mobile = false, onUse, onDrag, onZoom, onTap, onHover } = o;
  const off = new AbortController();
  const listen = (target, names, f, options = {}) => {
    for (const name of names.split(' ')) {
      target.addEventListener(name, f, { ...options, signal: off.signal });
    }
  };
  const fingers = new Map();
  let dragging = false;
  let moved = false;
  let pinch = 0;
  let cursor = '';
  let scrolls = false; // the page scrolls: vertical swipes are not ours
  let inUse = false; // pressed since the pointer came: only then the wheel zooms in a page that scrolls
  let hover = null;
  let hoverChanged = false;
  let held = null; // label under the finger
  let changes = 0; // how often the position has changed
  let lastTap = { x: -99, y: -99, at: -1e9, changes: 0 };

  function touchMode() {
    scrolls = mobile || pageScrolls(canvas);
    canvas.style.touchAction = turns ? (scrolls ? 'pan-y' : 'none') : 'manipulation';
  }
  const showCursor = () => {
    canvas.style.cursor = dragging ? 'grabbing' : cursor;
  };
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  };

  function down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!fingers.size) moved = dragging = false;
    inUse = true;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    onUse();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    if (fingers.size === 2) {
      moved = true;
      dragging = false;
      pinch = spread();
      showCursor();
    }
  }
  function move(e) {
    const p = fingers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') {
        hover = [e.clientX, e.clientY];
        hoverChanged = true;
        onUse();
      }
      return;
    }
    if (fingers.size >= 2) {
      p.x = e.clientX;
      p.y = e.clientY;
      const s = spread();
      if (pinch && turns) onZoom(s / pinch);
      pinch = s;
      return;
    }
    if (!dragging) {
      if (moved || Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < TAP) return;
      moved = true;
      if (!turns) return;
      dragging = true;
      p.x = e.clientX;
      p.y = e.clientY;
      showCursor();
      if (hover) {
        hover = null;
        onHover(null);
      }
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    onDrag(dx, scrolls && e.pointerType === 'touch' ? 0 : dy);
  }
  function up(e, complete) {
    if (!fingers.delete(e.pointerId)) return;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}
    onUse();
    if (fingers.size) return; // after a pinch the finger that stays does not go on turning
    const tapped = complete && !moved;
    pinch = 0;
    dragging = moved = false;
    showCursor();
    touchMode();
    if (tapped) tap(e.clientX, e.clientY);
    else held = null;
  }
  function tap(x, y) {
    const now = performance.now();
    const same = Math.hypot(x - lastTap.x, y - lastTap.y) < SAME_PLACE;
    // The second half of a double click never belongs to the position the first half has made
    const stale = same && now - lastTap.at < DOUBLE && changes !== lastTap.changes;
    const label = held;
    held = null;
    lastTap = { x, y, at: stale ? lastTap.at : now, changes: stale ? lastTap.changes : changes };
    if (stale) return;
    // A label that has given way since the finger came down was not meant
    if (!label || label.getAttribute('aria-hidden') === 'true') onTap(x, y);
    else if (label.isConnected) label.click();
  }

  listen(canvas, 'pointerdown', (e) => {
    held = null;
    down(e);
  });
  listen(canvas, 'pointermove', move);
  listen(canvas, 'pointerup', (e) => up(e, true));
  listen(canvas, 'pointercancel lostpointercapture', (e) => up(e, false));
  listen(canvas, 'pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || fingers.size) return;
    inUse = false;
    hover = null;
    hoverChanged = true;
  });
  const wheel = (e) => {
    if (!inUse && !e.ctrlKey && pageScrolls(canvas)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    const d = clamp(e.deltaY * unit, -240, 240);
    onZoom(Math.exp(-d * (e.ctrlKey ? 0.008 : 0.0011)));
  };
  // Two fingers belong to the board, not to the browser's own zoom
  const twoFingers = (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  };
  const active = { passive: false };
  if (turns) {
    listen(canvas, 'wheel', wheel, active);
    listen(canvas, 'touchstart touchmove', twoFingers, active);
    listen(canvas, 'gesturestart gesturechange', (e) => e.preventDefault(), active);
  }
  canvas.style.userSelect = canvas.style.webkitUserSelect = 'none';
  canvas.style.webkitTouchCallout = 'none';
  touchMode();

  return {
    touchMode,
    dragging: () => dragging,
    changed: () => {
      changes++;
    },
    /** Called once per frame, so a fast mouse is not asked more often than the board is drawn. */
    flushHover() {
      if (!hoverChanged) return;
      hoverChanged = false;
      if (dragging) return;
      if (hover) onHover(...hover);
      else onHover(null);
    },
    setCursor(name = '') {
      if (name === cursor) return;
      cursor = name;
      showCursor();
    },
    /** Labels inside `host` pass gestures on to the board. A mere tap comes back as their click. */
    adopt(host, selector) {
      listen(host, 'pointerdown', (e) => {
        if (e.button) return;
        down(e);
        held = e.target.closest(selector);
      });
      if (!turns) return;
      listen(host, 'wheel', wheel, active);
      listen(host, 'touchstart touchmove', twoFingers, active);
    },
    dispose: () => off.abort(),
  };
}
