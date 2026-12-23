/**
 * Frame loop that only draws when something has changed.
 *
 * Subscribers run before every frame and return true while they move something, 'soft' for calm
 * motion (30 frames a second are enough), anything else when they rest. At rest nothing is drawn;
 * subscribers are still asked a few times a second.
 */
const SOFT_GAP = 30;
const NAP = 250;
const DEEP_NAP = 1000;

/**
 * @param {object} o
 * @param {(now: number) => void} o.draw
 * @param {(now: number) => boolean} [o.overdue] something else, such as shadows, wants a frame
 * @param {() => boolean} [o.waiting] keep going, `overdue` will become true soon
 * @param {(dt: number) => void} [o.onBusyFrame] time between two frames in a row with real motion
 * @param {() => void} [o.onRest]
 * @param {() => boolean} [o.asleep] nothing will move by itself any more
 */
export function createLoop({
  draw,
  overdue = () => false,
  waiting = () => false,
  onBusyFrame = () => {},
  onRest = () => {},
  asleep = () => false,
}) {
  let subscribers = [];
  let override = null;
  let running = false;
  let closed = false;
  let seen = true;
  let frame = 0; // -1 while a frame runs
  let nap = 0;
  let last = 0;
  let needed = true;
  let woken = false;
  let wasBusy = false;
  let wasSoft = false;

  const request = () => {
    frame = requestAnimationFrame(tick);
  };
  /** Subscribers should run, the picture itself may still be good. */
  function wake() {
    wasSoft = false;
    woken = true;
    if (!running || frame) return;
    clearTimeout(nap);
    nap = 0;
    last = 0;
    request();
  }
  /** The picture is out of date. */
  function invalidate() {
    needed = true;
    wake();
  }
  function rest() {
    frame = 0;
    onRest();
    if (frame) return; // somebody wants to go on
    nap = setTimeout(
      () => {
        nap = 0;
        last = 0;
        request();
      },
      asleep() || !seen ? DEEP_NAP : NAP,
    );
  }

  function tick(now) {
    if (wasSoft && !needed && now - last < SOFT_GAP) return request();
    const dt = last ? Math.max(0, now - last) : 16.7;
    const busy = wasBusy;
    last = now;
    frame = -1;
    woken = false;
    let motion = 0; // 2 real, 1 calm
    try {
      for (const f of subscribers) {
        const r = f(dt, now);
        if (r === true) motion = 2;
        else if (r === 'soft') motion = motion || 1;
      }
      if (!seen) {
        needed = needed || motion > 0;
        if (motion === 1) motion = 0;
      } else if (override) {
        motion = 2;
        if (!override(dt, now)) redraw(now);
      } else if (needed || motion || overdue(now)) {
        if (busy && motion === 2) onBusyFrame(dt);
        redraw(now);
      }
    } finally {
      wasBusy = motion === 2 && !override && seen;
      wasSoft = motion === 1 && !woken;
      const more = motion || woken || override || (seen && (needed || waiting()));
      if (closed) frame = 0;
      else if (more) request();
      else rest();
    }
  }
  function redraw(now = performance.now()) {
    needed = false;
    draw(now);
  }

  return {
    wake,
    invalidate,
    /** Draws at once, for instance after a new size: never show an empty picture. */
    redraw,
    running: () => running,
    start() {
      if (running || closed) return;
      running = true;
      invalidate();
    },
    onFrame(f) {
      subscribers = subscribers.concat(f);
      wake();
      return () => {
        subscribers = subscribers.filter((g) => g !== f);
      };
    },
    /** Scrolled out of sight: moves still finish, but nothing is drawn. */
    setSeen(value) {
      if (value === seen) return;
      seen = value;
      if (seen) invalidate();
    },
    /** (dt, now) => true when it has drawn by itself. While it is set, every frame runs. */
    get override() {
      return override;
    },
    set override(f) {
      override = f || null;
      invalidate();
    },
    dispose() {
      closed = true;
      running = false;
      subscribers = [];
      override = null;
      clearTimeout(nap);
      if (frame > 0) cancelAnimationFrame(frame);
    },
  };
}
