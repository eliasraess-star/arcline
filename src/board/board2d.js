/** The flat board: the same functions as the one in 3D, without WebGL. Loaded on its own. */
import { placeOf, squareAt } from './maths.js';
import { createPieces } from './pieces.js';
import { createRoutes } from './routes.js';
import { createArcs } from './2d/arcs.js';
import { createFigures } from './2d/figures.js';
import { createMarks } from './2d/marks.js';
import { createScene } from './2d/scene.js';

const HEAD = 0.27; // radius of the part of a piece no label should cover, in squares
const MISSED = 0.2; // so far beside its square a piece still counts as meant

/**
 * @param {object} o
 * @param {HTMLElement} o.container the board fills it
 * @param {HTMLElement} [o.signs] lies above it and takes the labels of the paths
 * @param {boolean} [o.reduced] no motion
 * @param {boolean} [o.mobile] a phone
 * @param {string} [o.design] see designs.js
 * @returns {object} the board, see docs/architecture.md
 */
export function createBoard({ container, signs, reduced = false, mobile = false, design }) {
  const scene = createScene({ container, reduced, mobile, design });
  const figures = createFigures({ ahead: scene.ahead });
  const marks = createMarks();
  const arcs = createArcs();
  const pieces = createPieces(scene, figures, { reduced });
  const parts = [];
  scene.onFormat = pieces.rearrange;
  scene.onSize = figures.forget;
  scene.addPainter(({ g, view, still, pixels, marks: marked }) => {
    marks.setLast(pieces.last());
    marks.drawLast(g, view);
    arcs.draw(g, view);
    if (marked) marks.drawSelection(g, view);
    figures.draw(g, view, pixels, still);
  });
  if (signs) scene.adopt(signs, '.sign');

  const head = (square) => ({ ...scene.project(placeOf(square)), r: HEAD * scene.unit() });

  /** An occupied square right next to a place. */
  function nearest({ x, z }) {
    let best = null;
    let least = 0.5 + MISSED;
    for (const [square] of pieces.entries()) {
      const at = placeOf(square);
      const distance = Math.max(Math.abs(at.x - x), Math.abs(at.z - z));
      if (distance >= least) continue;
      least = distance;
      best = square;
    }
    return best;
  }

  return {
    flat: true,
    scene,
    pieces,
    /** From above a piece and its square are the same. near: an occupied square just missed. */
    hit(x, y) {
      const place = scene.placeAt(x, y);
      const square = squareAt(place.x, place.z);
      const piece = square && pieces.at(square) ? square : null;
      return { piece, square, near: piece || nearest(place) };
    },
    /** The middle of a square in pixels of the window. */
    where(square) {
      const box = scene.canvas.getBoundingClientRect();
      const { x, y } = scene.project(placeOf(square));
      return { x: box.left + x, y: box.top + y };
    },
    routes(options) {
      const routes = createRoutes(scene, { arcs, marks, head }, { signs, ...options });
      parts.push(routes);
      return routes;
    },
    ceiling: null,
    onLost: null, // only the 3D board can lose its context
    dispose() {
      for (const part of parts) part.dispose();
      pieces.settle();
      scene.dispose();
    },
  };
}
