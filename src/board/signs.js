/**
 * Labels at the paths: buttons on top of the board, each at its own arc. They keep clear of the
 * card, of each other, of the heads of pieces that can move and of legal squares.
 */
import { clamp, placeOf } from './maths.js';
import { STAR, inWords, labelled } from './meaning.js';
import { HIT, HOPELESS, boxAt, chooseSeat, overlap, placeIn } from './seats.js';

const STAY = 3; // px to other things: enough to stay visible,
const ENTER = 12; // and to appear again, so nothing flickers
const EDGE = 8; // open labels keep this distance from the edge
const REFRESH = 200; // ms between two looks at the page and at the seats
const VISIBLE_AFTER = 0.55; // of the arc has grown
const SAMPLES = Array.from({ length: 11 }, (_, i) => 0.2 + i * 0.08);

const SVG = 'http://www.w3.org/2000/svg';
function star() {
  const svg = document.createElementNS(SVG, 'svg');
  const path = document.createElementNS(SVG, 'path');
  svg.setAttribute('class', 'sign__star');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', STAR);
  svg.append(path);
  return svg;
}
function element(route, look, words) {
  const button = document.createElement('button');
  const san = document.createElement('span');
  const name = document.createElement('span');
  button.type = 'button';
  button.className = 'sign';
  button.classList.toggle('sign--first', look.first);
  button.classList.toggle('sign--theory', look.dotted);
  button.setAttribute('aria-label', words);
  san.className = 'sign__san';
  san.textContent = route.san;
  name.className = 'sign__name';
  name.textContent = route.label || route.name || '';
  button.append(san, name);
  if (route.engine) button.append(star());
  button.style.visibility = 'hidden'; // until its first appearance, otherwise measuring flashes
  return button;
}

/**
 * @param {object} stage the scene of the board
 * @param {object} o
 * @param {HTMLElement} [o.signs] where the labels go. None: no labels
 * @param {(index: number) => void} [o.onPlay]
 * @param {(index: number|null) => void} o.onHover
 * @param {() => DOMRect[]} [o.obstacles]
 * @param {(square: string, type: string) => {x: number, y: number, r: number}} o.head
 */
export function createSigns(stage, o) {
  const { signs: host, onPlay, onHover, obstacles, reduced = false, head } = o;
  let max = o.maxSigns === undefined ? 3 : o.maxSigns;
  let arcs = [];
  let movers = [];
  let signs = [];
  let free = []; // legal squares of the selected piece
  let blocked = [];
  let refreshed = -1e9;
  let opened = null;
  let hot = null;

  /* --- Making and measuring --- */
  function setHot(sign) {
    const index = sign.pointed || sign.focused ? sign.index : hot === sign.index ? null : hot;
    if (index !== hot) {
      hot = index;
      onHover(index);
    }
    stage.wake();
  }
  function create(arc, routes) {
    const { route, look } = arc;
    const el = element(route, look, inWords(route, routes));
    const sign = {
      ...{ arc, el, index: route.index, rank: route.index },
      ...{ w: 0, h: 0, width: 0, hopeless: false }, // closed size, and the width right now
      ...{ shown: false, pointed: false, focused: false, open: false, active: false },
      ...{ closedAt: -1e9, seat: null, lag: null, x: 0, y: 0, transform: '', maxWidth: '' },
    };
    el.style.touchAction = stage.canvas.style.touchAction;
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      sign.pointed = true;
      setHot(sign);
    });
    el.addEventListener('pointerleave', () => {
      sign.pointed = false;
      setHot(sign);
    });
    el.addEventListener('focus', () => {
      sign.focused = el.matches(':focus-visible');
      setHot(sign);
    });
    el.addEventListener('blur', () => {
      sign.focused = false;
      setHot(sign);
    });
    el.addEventListener('click', () => {
      if (sign.shown && onPlay) onPlay(sign.index);
    });
    return sign;
  }
  /** Closed sizes, for all of them together: a single layout. */
  function measure() {
    for (const sign of signs) {
      if (sign.active) continue;
      sign.w = sign.width = sign.el.offsetWidth;
      sign.h = sign.el.offsetHeight;
    }
  }
  const watcher = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const sign = signs.find((s) => s.el === target);
      const width = target.offsetWidth;
      if (!sign || !width) continue;
      sign.width = width;
      if (!sign.active && performance.now() - sign.closedAt > 600) {
        sign.w = width;
        sign.h = target.offsetHeight;
      }
    }
    stage.wake();
  });
  function build() {
    remove();
    if (!host) return;
    const routes = arcs.map((arc) => arc.route);
    signs = labelled(routes, max).map((route) => create(arcs[route.index], routes));
    if (!signs.length) return;
    host.append(...signs.map((sign) => sign.el));
    measure();
    for (const sign of signs) {
      conceal(sign);
      watcher.observe(sign.el);
    }
    open(opened);
    refreshed = -1e9;
  }
  function remove() {
    if (!signs.length) return;
    const focused = signs.some((sign) => sign.el === document.activeElement);
    watcher.disconnect();
    for (const sign of signs) sign.el.remove();
    signs = [];
    // Do not lose the focus: back to the board, there Enter plays on
    const board = focused && stage.canvas.closest('[tabindex]');
    if (board) board.focus({ preventScroll: true });
    if (hot !== null) {
      hot = null;
      onHover(null);
    }
  }
  function conceal(sign) {
    sign.shown = false;
    sign.seat = sign.active ? sign.seat : null;
    sign.el.classList.add('is-hidden');
    sign.el.tabIndex = -1;
    sign.el.setAttribute('aria-hidden', 'true');
  }
  function reveal(sign) {
    sign.shown = true;
    sign.lag = null;
    sign.el.style.visibility = '';
    sign.el.classList.remove('is-hidden');
    sign.el.tabIndex = 0;
    sign.el.removeAttribute('aria-hidden');
  }
  /** Shows the name on the label of one path. */
  function open(index) {
    opened = index;
    for (const sign of signs) {
      const value = index === sign.index;
      if (value === sign.open) continue;
      sign.open = value;
      sign.el.classList.toggle('is-open', value);
    }
  }

  /* --- Placing --- */
  const pointAt = (sign) => (t) => stage.project(sign.arc.drawing.pointAt(t));
  const byRank = () => signs.slice().sort((a, b) => b.active - a.active || a.index - b.index);
  function readPage() {
    const box = stage.canvas.getBoundingClientRect();
    blocked = [...((obstacles && obstacles()) || [])]
      .filter((r) => r && r.width && r.height)
      .map((r) => [r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top]);
  }
  function chooseSeats(view, freePoints) {
    const heads = movers.map(({ sq, type }) => head(sq, type));
    const ends = signs.map((sign) => pointAt(sign)(1));
    const labels = [];
    for (const sign of byRank()) {
      if (!sign.w) continue;
      const at = pointAt(sign);
      if (!sign.active) {
        const path = SAMPLES.map(at);
        const { w, h, seat: current } = sign;
        const pad = sign.shown ? STAY : ENTER;
        const targets = ends.filter((_, i) => signs[i] !== sign);
        const env = { targets, heads, labels, blocked, free: freePoints, view: { ...view, pad } };
        const { seat, cost } = chooseSeat({ at, w, h, current, path, ...env });
        sign.hopeless = cost > HOPELESS;
        if (seat !== current) {
          const p = placeIn(seat, at, w, h);
          // Glide from the old seat to the new one
          sign.lag = sign.shown && !reduced ? { x: sign.x - p.x, y: sign.y - p.y } : null;
          sign.seat = seat;
        }
      }
      if (!sign.hopeless) {
        labels.push(boxAt(placeIn(sign.seat, at, sign.w, sign.h), sign.w, sign.h));
      }
    }
  }
  /** Pushes an open label into the free strip at its height. Returns its middle and its width. */
  function widen(sign, box, view) {
    let left = EDGE;
    let right = view.w - EDGE;
    for (const b of blocked) {
      if (box[1] >= b[3] + STAY || box[3] <= b[1] - STAY) continue;
      if ((b[0] + b[2]) / 2 > sign.x) right = Math.min(right, b[0] - EDGE);
      else left = Math.max(left, b[2] + EDGE);
    }
    const half = Math.min(sign.width, right - left) / 2;
    const x = clamp(sign.x, left + half, Math.max(left + half, right - half));
    return { x, half, room: Math.floor(Math.max(right - left, sign.w)) };
  }

  /** One frame. Returns true while a label is still on its way to its seat. */
  function place(now, dt = 1e9) {
    if (!signs.length) return false;
    // Read first …
    const view = stage.size();
    const freePoints = free.map((square) => stage.project(placeOf(square)));
    if (now - refreshed >= REFRESH) {
      refreshed = now;
      readPage();
      chooseSeats(view, freePoints);
    }
    let moving = false;
    for (const sign of signs) {
      if (!sign.w || !sign.seat) continue;
      const p = placeIn(sign.seat, pointAt(sign), sign.w, sign.h);
      if (sign.lag) {
        const k = Math.exp(-dt / 120);
        sign.lag = { x: sign.lag.x * k, y: sign.lag.y * k };
        if (Math.hypot(sign.lag.x, sign.lag.y) < 0.4) sign.lag = null;
        else moving = true;
      }
      sign.x = p.x + (sign.lag ? sign.lag.x : 0);
      sign.y = p.y + (sign.lag ? sign.lag.y : 0);
      const active = sign.shown && (sign.pointed || sign.focused || sign.open);
      if (sign.active && !active) sign.closedAt = now;
      sign.active = active;
    }
    // … then decide, the open label first, so it does not vanish under the pointer …
    const done = [];
    for (const sign of byRank()) {
      const pad = sign.shown ? STAY : ENTER;
      const box = boxAt(sign, sign.w, sign.h);
      const clear = (b) => !overlap(box, b, pad);
      const shown =
        sign.w > 0 &&
        !!sign.seat &&
        !sign.hopeless &&
        sign.arc.grown > VISIBLE_AFTER &&
        box[0] >= pad &&
        box[1] >= pad &&
        box[2] <= view.w - pad &&
        box[3] <= view.h - pad &&
        blocked.every(clear) &&
        (sign.lag || done.every(clear)) &&
        freePoints.every((p) => !overlap(box, [p.x, p.y, p.x, p.y], HIT));
      let { x } = sign;
      let maxWidth = '';
      if (shown && (sign.active || sign.width > sign.w + 1)) {
        const wide = widen(sign, box, view);
        x = wide.x;
        maxWidth = `${wide.room}px`;
        box[0] = x - wide.half;
        box[2] = x + wide.half;
      }
      if (shown) done.push(box);
      write(sign, shown, x, maxWidth);
    }
    return moving;
  }
  /** … and write, only what has changed. */
  function write(sign, shown, x, maxWidth) {
    const { style } = sign.el;
    const transform = `translate(${x.toFixed(1)}px,${sign.y.toFixed(1)}px) translate(-50%,-50%)`;
    const zIndex = sign.active ? '2' : '';
    if (maxWidth !== sign.maxWidth) style.maxWidth = sign.maxWidth = maxWidth;
    if (transform !== sign.transform && (shown || sign.shown || !sign.transform)) {
      style.transform = sign.transform = transform;
    }
    if (zIndex !== style.zIndex) style.zIndex = zIndex;
    if (shown !== sign.shown) (shown ? reveal : conceal)(sign);
  }

  // Fonts may arrive after the first measuring
  const onFonts = () => {
    if (!signs.length) return;
    measure();
    stage.wake();
  };
  document.fonts.addEventListener('loadingdone', onFonts);

  return {
    /** @param {object[]} next the arcs, @param {object[]} own pieces that can move */
    show(next, own) {
      arcs = next;
      movers = own;
      opened = null;
      build();
    },
    clear() {
      remove();
      arcs = [];
    },
    open,
    place,
    /** At once and not with the next frame: the click on one of these squares may come before it. */
    keepFree(squares) {
      free = squares;
      refreshed = -1e9;
      if (squares.length) place(performance.now(), 0);
    },
    setMax(count) {
      if (count === max) return;
      max = count;
      if (arcs.length) build();
    },
    dispose() {
      remove();
      watcher.disconnect();
      document.fonts.removeEventListener('loadingdone', onFonts);
    },
  };
}
