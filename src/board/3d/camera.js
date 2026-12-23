/** The camera: turns, tilts and zooms around the board, fits it into the free part, sways when idle. */
import * as THREE from 'three';
import { TAU, clamp, mix, smooth } from '../maths.js';
import { HULL, LOOK, fit, trays } from './fit.js';

const { abs, cos, exp, max, min, pow, round, sin, tan } = Math;

const FOV = { wide: 32, tall: 38 };
const POLAR = { wide: 0.82, tall: 0.66 };
const POLAR_MIN = 0.32;
const POLAR_MAX = 1.25;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.5;
const DAMP = 0.09;
const SWAY = 0.05;
const SWAY_AFTER = 4000;
const SWAY_PERIOD = 17000;
// Without input the swaying and pulsing fade away, then the picture stands still
const LULL = 25000;
const FADE = 6000;
/** Below this the goal counts as reached. m: middle of the free part, a: middle of the board. */
const NEAR = {
  theta: 2e-5,
  phi: 2e-5,
  zoom: 2e-5,
  dist: 2e-4,
  mx: 0.02,
  my: 0.02,
  ax: 0.02,
  ay: 0.02,
};

/** Puts a camera on its orbit around the board. */
export function orbit(camera, theta, phi, dist) {
  camera.position.set(
    LOOK[0] + sin(theta) * sin(phi) * dist,
    LOOK[1] + cos(phi) * dist,
    LOOK[2] + cos(theta) * sin(phi) * dist,
  );
  camera.lookAt(LOOK[0], LOOK[1], LOOK[2]);
  camera.updateMatrixWorld();
}
export const focalLength = (camera, height) => height / 2 / tan((camera.fov * Math.PI) / 360);

/**
 * @param {object} o
 * @param {boolean} o.reduced no motion of its own, every change at once
 * @param {(dist: number) => void} o.onDistance the fog moves with the camera
 */
export function createCamera({ reduced, onDistance }) {
  const camera = new THREE.PerspectiveCamera(FOV.wide, 1, 0.5, 120);
  const size = { w: 1, h: 1 };
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  const goal = { theta: 0, phi: POLAR.wide, zoom: 1, dist: 20, mx: 0, my: 0, ax: 0, ay: 0 };
  const now = { ...goal };
  const sway = { amount: 0, time: 0 };
  let tall = false;
  let room = 0;
  let stale = true; // the distance no longer fits
  let touched = 0; // time of the last input
  let life = reduced ? 0 : 1; // 1 just after an input, 0 when everything stands still

  const polar = () => (tall ? POLAR.tall : POLAR.wide);
  const azimuth = () => now.theta + SWAY * sway.amount * sin((sway.time / SWAY_PERIOD) * TAU);

  function refit() {
    stale = false;
    const { w, h } = size;
    const pad = clamp(min(w, h) * 0.026, 8, 24);
    const freeWidth = max(60, w - inset.left - inset.right);
    const freeHeight = max(60, h - inset.top - inset.bottom);
    const points = room ? HULL.concat(trays(room, tall)) : HULL;
    const f = focalLength(camera, h);
    const best = fit(
      points,
      goal.theta,
      goal.phi,
      f,
      max(40, freeWidth - 2 * pad),
      max(40, freeHeight - 2 * pad),
    );
    goal.dist = best.dist;
    goal.ax = best.x;
    goal.ay = best.y;
    goal.mx = inset.left + freeWidth / 2 - w / 2;
    goal.my = inset.top + freeHeight / 2 - h / 2;
  }
  function place() {
    const { zoom } = now;
    const dist = now.dist / zoom;
    orbit(camera, azimuth(), now.phi, dist);
    onDistance(dist);
    // Moves the middle of the board into the middle of the free part, also while zooming
    camera.setViewOffset(
      size.w,
      size.h,
      now.ax * zoom - now.mx,
      now.ay * zoom - now.my,
      size.w,
      size.h,
    );
  }
  /** Everything at its goal at once. */
  function settle() {
    if (stale) refit();
    Object.assign(now, goal);
    place();
  }
  /** Only distance and middle at once: turning, zooming and swaying go on undisturbed. */
  function settleFit() {
    refit();
    for (const name of ['dist', 'mx', 'my', 'ax', 'ay']) now[name] = goal[name];
    place();
  }

  /** One frame. Returns true while the camera travels, 'soft' while it merely sways. */
  function step(dt, time, dragging) {
    if (stale) refit();
    const k = reduced ? 1 : 1 - pow(1 - DAMP, dt * 0.06);
    let travels = false;
    let sways = false;
    for (const name in goal) {
      const d = goal[name] - now[name];
      if (!d) continue;
      travels = true;
      now[name] = abs(d) < NEAR[name] ? goal[name] : mix(now[name], goal[name], k);
    }
    if (!reduced) {
      const idle = !dragging && time - touched > SWAY_AFTER;
      const calm = 1 - smooth(clamp((time - touched - LULL) / FADE, 0, 1));
      const amount = idle ? calm : 0;
      life = abs(calm - life) < 0.004 ? calm : mix(life, calm, 1 - exp(-dt / 300));
      if (sway.amount || amount > 0.01) {
        sway.amount = mix(sway.amount, amount, 1 - pow(1 - (idle ? 0.012 : DAMP), dt * 0.06));
        sway.time += dt;
        if (amount < 0.01 && sway.amount < 2e-3) sway.amount = sway.time = 0;
        sways = true;
      }
    }
    if (travels || sways) place();
    return travels || (sways && 'soft');
  }

  const point = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();

  return {
    camera,
    step,
    settle,
    settleFit,
    azimuth,
    life: () => life,
    tall: () => tall,
    touch: () => {
      touched = performance.now();
    },
    turn(angle) {
      goal.theta += angle;
      stale = true;
    },
    tilt(angle) {
      goal.phi = clamp(goal.phi + angle, POLAR_MIN, POLAR_MAX);
      stale = true;
    },
    zoom(factor) {
      goal.zoom = clamp(goal.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    },
    /** View from the side of one colour, never more than half a turn away. */
    face(color) {
      const side = color === 'b' ? Math.PI : 0;
      goal.theta = side + round((now.theta - side) / TAU) * TAU;
      goal.phi = polar();
      goal.zoom = 1;
      stale = true;
    },
    /** @returns {boolean} whether anything has changed */
    setInsets(next) {
      let changed = false;
      for (const side in inset) {
        const value = max(0, (next && next[side]) || 0);
        if (abs(value - inset[side]) <= 0.5) continue;
        inset[side] = value;
        changed = true;
      }
      if (changed) stale = true;
      return changed;
    },
    setRoom(value) {
      if (value === room) return false;
      room = value;
      stale = true;
      return true;
    },
    setSize(w, h) {
      const first = size.w === 1 && size.h === 1;
      const portrait = w < h;
      size.w = w;
      size.h = h;
      if (first || portrait !== tall) {
        // The angle at the start depends on the format, a tilt of one's own is kept
        const before = polar();
        tall = portrait;
        const d = polar() - before;
        goal.phi = clamp(goal.phi + d, POLAR_MIN, POLAR_MAX);
        now.phi = clamp(now.phi + d, POLAR_MIN, POLAR_MAX);
      }
      camera.fov = tall ? FOV.tall : FOV.wide;
      camera.aspect = w / h;
      settleFit();
    },
    /** A place in the room as pixels in the container. */
    project({ x, y = 0, z }) {
      point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      const ahead = point.z < -camera.near;
      point.applyMatrix4(camera.projectionMatrix);
      const px = ((point.x + 1) / 2) * size.w;
      const py = ((1 - point.y) / 2) * size.h;
      const visible = ahead && px >= 0 && py >= 0 && px <= size.w && py <= size.h;
      return { x: px, y: py, visible };
    },
    /** The ray through a point of the window. */
    ray(x, y, canvas) {
      const box = canvas.getBoundingClientRect();
      ndc.set(
        ((x - box.left) / (box.width || 1)) * 2 - 1,
        1 - ((y - box.top) / (box.height || 1)) * 2,
      );
      raycaster.setFromCamera(ndc, camera);
      return raycaster;
    },
  };
}
