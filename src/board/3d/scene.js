/**
 * The scene of the 3D board: renderer, camera, light, furniture, pointer and frame loop put together.
 * The interface is the same as in 2d/scene.js; renderer, scene, camera and override serve the ceiling.
 */
import * as THREE from 'three';
import { NIGHT } from '../colours.js';
import { createGestures } from '../gestures.js';
import { createLoop } from '../loop.js';
import { clamp } from '../maths.js';
import { createCamera } from './camera.js';
import { openContext, release } from './context.js';
import { createLamp, renderStudio, resizeShadow } from './light.js';
import { MARK_LAYER } from './marks.js';
import { LOWEST, createQuality, firstLevel, settingsFor } from './quality.js';
import { takeSnapshot } from './snapshot.js';
import { createTable } from './table.js';
import { createTextures } from './textures.js';
import { createTrayLight } from './tray-light.js';
import { createWoodenBoard } from './wooden-board.js';

const GONE = 4000; // ms: a lost context that has not come back by then will not

/** For tests and for trying things out: true keeps the best level, a number that level. */
function fixedLevel() {
  const value = window.ARCLINE_FIXED_QUALITY;
  return value === true ? 0 : typeof value === 'number' ? clamp(value, 0, LOWEST) : null;
}

/** @param {{container: HTMLElement, reduced?: boolean, mobile?: boolean, design?: string}} o */
export function createScene({ container, reduced = false, mobile = false, design }) {
  const fixed = fixedLevel();
  const hints = { cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory };
  const levelFor = (renderer) => (fixed === null ? firstLevel({ ...hints, renderer }) : fixed);
  const { canvas, gl, renderer: name } = openContext((n) => levelFor(n) < LOWEST);
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  /* --- What there is to see --- */
  const scene = new THREE.Scene();
  // Fog is mixed after the sRGB encoding in r128, so its colour stays as it is
  scene.fog = new THREE.Fog(new THREE.Color(NIGHT), 20, 48);
  const setFog = (dist) => {
    scene.fog.near = dist + 3;
    scene.fog.far = dist + 24;
  };
  let studio = null;
  function lightStudio() {
    // After a lost context the old one is gone already, with everything else on the graphics card
    studio = renderStudio(renderer);
    scene.environment = studio.texture;
  }
  lightStudio();

  const size = { w: 1, h: 1 };
  const screen = () => ({
    pixelRatio: window.devicePixelRatio || 1,
    width: size.w,
    height: size.h,
    mobile,
  });
  const quality = createQuality({
    level: levelFor(name),
    fixed: fixed !== null,
    differs: (a, b) =>
      JSON.stringify(settingsFor(a, screen())) !== JSON.stringify(settingsFor(b, screen())),
    onChange: () => {
      applySize();
      touchShadows();
    },
  });
  let settings = settingsFor(quality.level(), screen());

  const lamp = createLamp(settings.shadow);
  const textures = createTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const pixels = mobile ? { wood: 1024, letters: 128 } : { wood: 2048, letters: 256 };
  const board = createWoodenBoard({ textures, pixels, design });

  /* --- Frames --- */
  let lost = false;
  let gone = 0;
  let shadowsDue = true;
  let shadowsAt = -1e9;
  const overdue = (now) => shadowsDue && now - shadowsAt >= settings.gap;
  const loop = createLoop({
    draw(now) {
      if (lost) return;
      if (overdue(now)) {
        shadowsAt = now;
        freshShadows();
      }
      renderer.render(scene, view.camera);
    },
    overdue,
    waiting: () => shadowsDue,
    onBusyFrame: quality.frame,
    onRest() {
      const before = quality.level();
      quality.rest();
      if (quality.level() !== before) loop.redraw();
    },
    asleep: () => view.life() === 0,
  });
  function freshShadows() {
    if (!shadowsDue) return;
    shadowsDue = false;
    renderer.shadowMap.needsUpdate = true;
  }
  function touchShadows() {
    shadowsDue = true;
    loop.invalidate();
  }

  /* --- Table --- */
  const trayLight = createTrayLight({ reduced, onFrame: loop.onFrame });
  const table = createTable({ textures, pixels: pixels.wood, trayLight });
  scene.add(lamp, lamp.target, board.group, table);

  /* --- Camera --- */
  const view = createCamera({ reduced, onDistance: setFog });
  view.camera.layers.enable(MARK_LAYER);
  const poke = () => {
    view.touch();
    loop.wake();
  };
  const settle = () => {
    view.settle();
    loop.invalidate();
  };
  /** After every change of the goal: travel there, or be there at once. */
  const go = () => {
    poke();
    if (reduced) settle();
  };
  const refit = () => {
    loop.wake();
    if (!loop.running() || reduced) settle();
  };
  const turn = (angle) => {
    view.turn(angle);
    go();
  };
  const tilt = (angle) => {
    view.tilt(angle);
    go();
  };
  const zoom = (factor) => {
    view.zoom(factor);
    go();
  };
  const face = (color) => {
    view.face(color);
    go();
  };

  const gestures = createGestures(canvas, {
    mobile,
    onUse: poke,
    onDrag(dx, dy) {
      const k = 5.2 / clamp(size.h, 480, 900);
      turn(-dx * k);
      if (dy) tilt(-dy * k * 0.8);
    },
    onZoom: zoom,
    onTap: (x, y) => self.onTap && self.onTap(x, y),
    onHover: (x, y) => self.onHover && self.onHover(x, y),
  });

  /* --- Size and picture quality --- */
  let pixelRatio = 0;
  function applySize() {
    pixelRatio = window.devicePixelRatio;
    settings = settingsFor(quality.level(), screen());
    resizeShadow(lamp, settings.shadow);
    renderer.setPixelRatio(settings.ratio);
    renderer.setSize(size.w, size.h, false);
    loop.invalidate();
  }
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    gestures.touchMode();
    if (w === size.w && h === size.h && pixelRatio === window.devicePixelRatio) return;
    const wasTall = view.tall();
    size.w = w;
    size.h = h;
    applySize();
    view.setSize(w, h);
    if (view.tall() !== wasTall && self.onFormat) self.onFormat();
    if (loop.running()) loop.redraw(); // never show an empty picture
  }

  /* --- The picture for the postcard --- */
  let posing = false;
  let room = 0;
  function pose(on) {
    posing = on;
    if (view.tall() && self.onFormat) self.onFormat();
    trayLight.settle();
  }

  /* --- Listening --- */
  const off = new AbortController();
  const listen = (target, event, f) => target.addEventListener(event, f, { signal: off.signal });
  listen(canvas, 'webglcontextlost', () => {
    lost = true;
    clearTimeout(gone);
    gone = setTimeout(() => self.onLost && self.onLost(), GONE);
  });
  listen(canvas, 'webglcontextrestored', () => {
    clearTimeout(gone);
    lost = false;
    textures.repaintAll();
    lightStudio();
    touchShadows();
  });
  listen(document, 'visibilitychange', () => {
    if (!document.hidden) loop.invalidate();
  });
  listen(window, 'pageshow', loop.invalidate);
  const sight = new IntersectionObserver((entries) => {
    loop.setSeen(entries[entries.length - 1].isIntersecting);
  });
  sight.observe(container);
  document.fonts.load('italic 400 48px Newsreader', 'abcdefgh12345678').then(
    () => {
      if (off.signal.aborted) return;
      board.repaintLetters();
      loop.invalidate();
    },
    () => {},
  );

  loop.onFrame((dt, now) => {
    // Another screen: not every browser sends a resize for it
    if (window.devicePixelRatio !== pixelRatio) self.resize();
    const motion = view.step(dt, now, gestures.dragging());
    gestures.flushHover();
    return motion;
  });

  const self = {
    canvas,
    scene,
    renderer,
    camera: view.camera,
    quality,
    /* Set from outside */
    onTap: null,
    onHover: null,
    onFormat: null,
    onLost: null,

    start() {
      poke();
      loop.start();
    },
    resize,
    /** The part of the container that is covered by other things. */
    setInsets(insets, instant) {
      if (view.setInsets(insets)) loop.wake();
      if (!loop.running() || reduced) settle();
      else if (instant) {
        view.settleFit();
        loop.invalidate();
      }
    },
    /** Room beside the frame for captured pieces, in squares. */
    setRoom(next) {
      room = next;
      if (view.setRoom(room)) refit();
    },
    dress(id) {
      board.dress(id);
      loop.invalidate();
    },
    /** Where dark pieces stand beside the board. */
    shineOn(places) {
      trayLight.shineOn(places);
      loop.wake();
    },
    flip: () => turn(Math.PI),
    white: () => face('w'),
    face,
    rotate: turn,
    tilt,
    zoom,
    azimuth: view.azimuth,
    /** 1 just after an input, 0 when everything stands still: calm motion fades with it. */
    life: view.life,
    /** Captured pieces stand in front and behind. In the picture for the postcard they never do. */
    tall: () => view.tall() && !posing,
    size: () => ({ ...size }),
    project: view.project,
    ray: (x, y) => view.ray(x, y, canvas),
    poke,
    setCursor: gestures.setCursor,
    adopt: gestures.adopt,
    changed: gestures.changed,
    invalidate: loop.invalidate,
    wake: loop.wake,
    onFrame: loop.onFrame,
    touchShadows,
    get override() {
      return loop.override;
    },
    set override(f) {
      loop.override = f;
    },
    snapshot({ width = 1200, height = 1000 } = {}) {
      const { near, far } = scene.fog;
      pose(true);
      freshShadows();
      try {
        const finest = mobile ? 1.5 : 2;
        return takeSnapshot({ renderer, scene, setFog, finest, room }, { width, height });
      } finally {
        pose(false);
        Object.assign(scene.fog, { near, far });
        applySize();
        loop.redraw(); // at once, otherwise the board flashes
      }
    },
    /** Frees everything, the context included. */
    dispose() {
      off.abort();
      clearTimeout(gone);
      sight.disconnect();
      loop.dispose();
      gestures.dispose();
      freeScene(scene);
      studio.dispose();
      renderer.dispose();
      release(gl);
      canvas.remove();
    },
  };

  canvas.style.display = 'block';
  canvas.style.width = canvas.style.height = '100%';
  canvas.style.outline = 'none';
  container.append(canvas);
  resize();
  settle();
  return self;
}

function freeScene(scene) {
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    }
    if (o.shadow && o.shadow.map) o.shadow.map.dispose();
  });
}
