/** The wooden board in 3D. Loaded on its own, so browsers without WebGL never fetch three.js. */
import { placeOf, squareAt } from './maths.js';
import { createPieces } from './pieces.js';
import { createRoutes } from './routes.js';
import { createArcs } from './3d/arcs.js';
import { createCeiling } from './3d/ceiling.js';
import { noWebGL } from './3d/context.js';
import { HEAD, createFigures } from './3d/figures.js';
import { createMarks } from './3d/marks.js';
import { createScene } from './3d/scene.js';

const EYE = 0.1; // above a square, where things about it are placed

/**
 * @param {object} o
 * @param {HTMLElement} o.container the board fills it
 * @param {HTMLElement} [o.signs] lies above it and takes the labels of the paths
 * @param {boolean} [o.reduced] no motion
 * @param {boolean} [o.mobile] a phone: smaller textures, vertical swipes scroll the page
 * @returns {object} the board, see docs/architecture.md
 * @throws {Error} with code 'webgl' when 3D is impossible here. Nothing is left in the container.
 */
export function createBoard({ container, signs, reduced = false, mobile = false, design }) {
  let scene = null;
  try {
    scene = createScene({ container, reduced, mobile, design });
    return assemble(scene, { signs, reduced });
  } catch (e) {
    if (scene) scene.dispose();
    throw e.code === 'webgl' ? e : noWebGL(e);
  }
}

function assemble(scene, { signs, reduced }) {
  const figures = createFigures({ ahead: scene.tall });
  const marks = createMarks(scene.scene);
  const arcs = createArcs(scene.scene);
  const pieces = createPieces(scene, figures, { reduced });
  const parts = [];
  scene.scene.add(figures.group);
  scene.onFormat = pieces.rearrange;
  if (signs) scene.adopt(signs, '.sign');

  /** Head of a piece on the screen. */
  const head = (square, type) => {
    const place = placeOf(square);
    const [y, r] = HEAD[type];
    const middle = scene.project({ ...place, y });
    const top = scene.project({ ...place, y: y + r });
    return { x: middle.x, y: middle.y, r: Math.max(3, Math.abs(middle.y - top.y) * 1.1) };
  };
  const part = (made) => {
    parts.push(made);
    return made;
  };

  const board = {
    flat: false,
    scene,
    pieces,
    /**
     * What is at a point of the window. piece: the one that is really seen there, square: the field,
     * near: a piece that was only just missed.
     */
    hit(x, y) {
      const ray = scene.ray(x, y);
      const { origin: o, direction: d } = ray.ray;
      const t = d.y < -1e-6 ? -o.y / d.y : -1;
      return {
        piece: figures.pick(ray, pieces.entries(), true),
        square: t < 0 ? null : squareAt(o.x + d.x * t, o.z + d.z * t),
        near: figures.pick(ray, pieces.entries(), false),
      };
    },
    /** The middle of a square in pixels of the window. */
    where(square) {
      const box = scene.canvas.getBoundingClientRect();
      const { x, y } = scene.project({ ...placeOf(square), y: EYE });
      return { x: box.left + x, y: box.top + y };
    },
    routes: (options) => part(createRoutes(scene, { arcs, marks, head }, { signs, ...options })),
    ceiling: (options) => part(createCeiling(scene, figures.meshes, options)),
    /** Called once if the graphics card is gone for good. Set it from outside. */
    get onLost() {
      return scene.onLost;
    },
    set onLost(f) {
      scene.onLost = f;
    },
    dispose() {
      for (const made of parts) made.dispose();
      pieces.settle();
      scene.dispose();
    },
  };
  return board;
}
