/**
 * Picture quality in five clear levels. Goes down when frames are slow, comes back up with care.
 * No three.js and no page in here, so test/board-quality.test.js can play any device.
 *
 * Down: at once, when motion stays below 54 frames a second. If two levels bring nothing, the limit
 *       lies elsewhere (a phone saving power draws 30 at most): back to where it was, and leave it.
 * Up:   after several seconds of smooth motion, one level, and only while the board rests, so nobody
 *       sees the change. A level that turns out too slow is not tried again.
 */

/** ratio: pixel ratio at most. shadow: size of the shadow map. gap: ms between two shadows in motion. */
export const LEVELS = [
  { ratio: 3, shadow: 2048, gap: 0 },
  { ratio: 2, shadow: 2048, gap: 0 },
  { ratio: 1.5, shadow: 1024, gap: 48 },
  { ratio: 1, shadow: 1024, gap: 48 },
  { ratio: 0.75, shadow: 512, gap: 96 },
];
export const LOWEST = LEVELS.length - 1;

/** Above a pixel ratio of 2 only as long as the whole picture stays small: phones, not large screens. */
const MANY_PIXELS = 2.2e6;
const SLOW = 54; // frames a second
const SMOOTH = 57;
const WINDOW = 1200; // ms of motion for one judgement
const GOOD_WINDOWS = 4; // before going up
const HELPS = 1.08;
const HITCH = 1000; // ms: a single pause, such as a tab in the background, does not count

/** What a level means on this screen. */
export function settingsFor(level, { pixelRatio, width, height, mobile }) {
  const { ratio, shadow, gap } = LEVELS[level];
  const fine = Math.floor(Math.sqrt(MANY_PIXELS / width / height) * 2) / 2;
  return {
    ratio: Math.min(pixelRatio, ratio, Math.min(3, Math.max(2, fine))),
    shadow: Math.min(shadow, mobile ? 1024 : 2048),
    gap,
  };
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
/** Where to begin, from what the browser says about the device. */
export function firstLevel({ renderer = '', cores = 8, memory = 8 }) {
  if (SOFTWARE.test(renderer)) return LOWEST;
  return cores <= 2 || memory <= 2 ? 2 : 0;
}

/**
 * @param {object} o
 * @param {number} o.level the first level
 * @param {boolean} [o.fixed] never change it
 * @param {(a: number, b: number) => boolean} [o.differs] do two levels look different on this screen?
 * @param {(level: number) => void} o.onChange
 */
export function createQuality({ level, fixed = false, differs = () => true, onChange }) {
  let time = 0;
  let frames = 0;
  let slowWindows = 0;
  let goodWindows = 0;
  let skip = 0; // frames that still measure the old level
  let paused = false;
  let settled = fixed; // nothing more to find out
  let trial = null; // {from, fps}: we went down and wait whether it helps
  let climbed = false; // we went up and wait whether it holds
  let ceiling = 0; // levels above this one are too much for the device

  const reset = () => {
    time = frames = 0;
  };
  function change(next) {
    level = next;
    skip = 2;
    slowWindows = goodWindows = 0;
    reset();
    onChange(level);
  }
  /** The next level in a direction that makes a difference here. */
  function neighbour(step) {
    for (let next = level + step; next >= ceiling && next <= LOWEST; next += step) {
      if (differs(level, next)) return next;
    }
    return null;
  }
  function judge(fps) {
    const slow = fps < SLOW;
    if (climbed && slow) {
      climbed = false;
      const back = neighbour(1);
      ceiling = back;
      return change(back);
    }
    climbed = false;
    if (trial) {
      if (fps >= trial.fps * HELPS) trial = null;
      else {
        const next = trial.steps < 2 ? neighbour(1) : null;
        if (next !== null) {
          trial.steps++;
          return change(next);
        }
        const { from } = trial;
        trial = null;
        settled = true;
        return change(from);
      }
    }
    slowWindows = slow ? slowWindows + 1 : 0;
    goodWindows = fps >= SMOOTH ? goodWindows + 1 : 0;
    if (slowWindows < (LEVELS[level].ratio > 2 ? 1 : 2)) return;
    const next = neighbour(1);
    if (next === null) {
      slowWindows = 0;
      return;
    }
    trial = { from: level, fps, steps: 1 };
    change(next);
  }

  return {
    level: () => level,
    /** Time between two frames that followed each other without a rest. */
    frame(dt) {
      if (settled) return;
      if (skip) {
        skip--;
        return;
      }
      const pause = dt > HITCH;
      const again = pause && paused;
      paused = pause;
      if (pause && !again) return reset();
      frames++;
      time += dt;
      if (time < WINDOW || frames < 3) return;
      const fps = (frames * 1000) / time;
      reset();
      judge(fps);
    },
    /** The board has come to rest: a good moment to go up. */
    rest() {
      if (settled || trial || climbed || goodWindows < GOOD_WINDOWS) return;
      const next = neighbour(-1);
      goodWindows = 0;
      if (next === null) return;
      climbed = true;
      change(next);
    },
  };
}
