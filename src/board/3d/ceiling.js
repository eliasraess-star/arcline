/**
 * Queen's Gambit: in the dark the board hangs upside down from the ceiling and the game goes on.
 * This file is the course of events; the picture is drawn by ceiling-stage.js.
 */
import * as THREE from 'three';
import { clamp, mix } from '../maths.js';
import { createCeilingStage, ramp } from './ceiling-stage.js';

/* Seconds: board gone, ceiling there, ceiling gone, board back. The calm version has no motion. */
const FULL = { dark: 1.2, lit: 2.1, fade: 10.35, back: 10.95, end: 12.1 };
const CALM = { dark: 0.8, lit: 1.6, fade: 3.7, back: 4.4, end: 5.2 };
const STOP = 0.32; // the way back after an interruption
const GRACE = 6;
const ASLEEP = 0.35; // from here on the page has visibly stepped back

const seconds = () => performance.now() / 1000;

/**
 * @param {object} stage the scene of the 3D board
 * @param {Record<string, THREE.BufferGeometry>} meshes
 * @param {{Chess: Function, reduced?: boolean}} o
 */
export function createCeiling(stage, meshes, { Chess, reduced = false }) {
  const times = reduced ? CALM : FULL;
  const { body } = document;
  let ceiling = null; // built the first time it is needed
  let run = null;
  let held = null; // time set from outside, for tests

  /** The real board from a tilted copy of the camera: it sinks out of the picture. */
  function drawBoard(pitch) {
    const eye = new THREE.PerspectiveCamera().copy(stage.camera, false);
    eye.layers.mask = stage.camera.layers.mask;
    eye.rotateX(pitch);
    eye.updateMatrixWorld();
    stage.renderer.render(stage.scene, eye);
  }

  /**
   * The page steps back while the dream lasts, see board.css. is-asleep: any input only wakes up and
   * does nothing else (src/app).
   */
  function setPage(dream, veil) {
    body.classList.toggle('is-asleep', dream > ASLEEP);
    if (dream !== run.dream) body.style.setProperty('--dream', (run.dream = dream).toFixed(4));
    if (veil !== run.veil) body.style.setProperty('--veil', (run.veil = veil).toFixed(4));
  }

  /** What can be seen at time t, how dark it is, how far the page and the gaze have moved. */
  function planAt(t) {
    const { dark, lit, fade, back, end } = times;
    const falling = t < dark;
    const rising = t >= back;
    const tilt = reduced ? 0 : 0.34;
    if (falling) {
      return {
        ceiling: false,
        veil: ramp(0.1, dark - 0.05, t),
        dream: ramp(0, dark * 0.7, t),
        pitch: tilt * Math.pow(clamp(t / dark, 0, 1), 2.2),
      };
    }
    if (rising) {
      return {
        ceiling: false,
        veil: 1 - ramp(back, end, t),
        dream: 1 - ramp(back + (end - back) * 0.15, end, t),
        pitch: tilt * Math.pow(1 - ramp(back - 0.6, end, t), 2),
      };
    }
    const veil = Math.max(1 - ramp(dark, lit, t), ramp(fade, back - 0.03, t));
    return { ceiling: true, veil, dream: ramp(0, dark * 0.7, t), pitch: 0 };
  }
  /** Interrupted: from where it was into the dark, and back to the board. */
  function leaveFrom(plan, passed) {
    const k = clamp(passed / STOP, 0, 1);
    const cut = plan.ceiling ? 0.42 : 0;
    const back = ramp(cut, 1, k);
    const dimmed = mix(plan.veil, 1, ramp(0, cut || 1, k));
    return {
      ceiling: k < cut,
      veil: k < cut ? dimmed : (plan.ceiling ? 1 : plan.veil) * (1 - back),
      dream: plan.dream * (1 - ramp(0, 1, k)),
      pitch: plan.ceiling ? 0 : plan.pitch * (1 - back),
    };
  }

  const clock = () => {
    if (held !== null) return held;
    return run.began === null ? 0 : seconds() - run.began;
  };
  /** Takes over the frames of the scene. Returns true when it has drawn by itself. */
  function frame() {
    if (!run) return false;
    try {
      if (run.preparing) {
        // One step per frame; the real board is still to be seen
        const step = run.preparing.shift();
        if (step) {
          step();
          return false;
        }
        run.preparing = null;
        run.began = seconds();
      }
      const t = clock();
      const over = run.stopped ? seconds() - run.stopped.at >= STOP : t >= times.end;
      if (over) {
        finish();
        return false;
      }
      const plan = run.stopped
        ? leaveFrom(run.stopped.plan, seconds() - run.stopped.at)
        : planAt(t);
      setPage(plan.dream, plan.veil);
      if (plan.ceiling) ceiling.draw(t);
      else drawBoard(plan.pitch);
      return true;
    } catch (e) {
      console.error(e);
      stage.renderer.setRenderTarget(null);
      finish();
      return false;
    }
  }
  const onHidden = () => {
    if (document.hidden) finish(); // nobody draws in the background
  };

  function finish() {
    if (!run) return;
    setPage(0, 0);
    void body.offsetWidth; // first all the way back, otherwise the page's own transitions lag behind
    const ended = run;
    run = null;
    held = null;
    clearTimeout(ended.guard);
    document.removeEventListener('visibilitychange', onHidden);
    stage.override = null;
    stage.resize = ended.resize;
    body.classList.remove('is-dreaming', 'is-asleep');
    body.style.removeProperty('--dream');
    body.style.removeProperty('--veil');
    ended.done();
  }
  function prepare() {
    const first = () => ceiling.draw(times.dark);
    if (ceiling) return [first];
    const build = () => {
      ceiling = createCeilingStage(stage, meshes, { Chess, still: reduced, times });
    };
    return [build, () => ceiling.compile(), first];
  }
  const onRestored = () => ceiling && ceiling.refresh();
  stage.canvas.addEventListener('webglcontextrestored', onRestored);

  return {
    /** @returns {Promise<void>} when the board is back */
    play() {
      if (run) return run.promise;
      const { resize } = stage;
      run = { resize, began: null, stopped: null, preparing: prepare(), dream: null, veil: null };
      const mine = run;
      mine.promise = new Promise((done) => {
        mine.done = done;
      });
      setPage(0, 0);
      body.classList.add('is-dreaming');
      mine.guard = setTimeout(finish, (times.end + GRACE) * 1000);
      document.addEventListener('visibilitychange', onHidden);
      stage.override = frame;
      // Otherwise the board flashes when the window changes its size
      stage.resize = () => {
        resize();
        if (run === mine && !mine.preparing) frame();
      };
      return mine.promise;
    },
    stop() {
      if (!run || run.stopped) return;
      if (run.preparing) {
        finish();
        return;
      }
      run.stopped = { at: seconds(), plan: planAt(clock()) };
      clearTimeout(run.guard);
      run.guard = setTimeout(finish, STOP * 1000 + 20);
    },
    active: () => !!run,
    /** For tests: holds the time (seconds), null lets it run on from there. */
    seek(t) {
      if (run) {
        clearTimeout(run.guard);
        if (t === null && held !== null && !run.preparing) run.began = seconds() - held;
      }
      held = t;
    },
    dispose() {
      finish();
      stage.canvas.removeEventListener('webglcontextrestored', onRestored);
      if (ceiling) ceiling.dispose();
    },
  };
}
