/** The pieces of the flat board: which are to be seen, where, and their pictures. */
import { clamp } from '../maths.js';
import { TRAY } from './layout.js';
import { SHAPES } from './shapes.js';

const BOX = 1.4; // edge of a picture in squares, with room for the shadow
const GROWTH = 1.09; // the drawings leave some air in their box
const RISE = 0.09; // so much larger a piece looks at the highest point of a move
const LOOKS = {
  w: { from: '#fbf0d6', to: '#e0c99c', line: '#38271b', inner: '#7a5f43', width: 2.1 },
  b: { from: '#40291d', to: '#150d09', line: '#d2ad78', inner: '#a88659', width: 1.3 },
};

/** One piece on a canvas of its own, sharp at this size. */
function paint(color, type, unit) {
  const look = LOOKS[color];
  const { outline, details, dots } = SHAPES[type];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(BOX * unit);
  const g = canvas.getContext('2d');
  const k = (unit / 100) * GROWTH;
  g.translate(canvas.width / 2, canvas.height / 2 - 53 * k);
  g.scale(k, k);
  const body = new Path2D(outline);
  const shade = g.createLinearGradient(-24, 20, 24, 80);
  shade.addColorStop(0, look.from);
  shade.addColorStop(1, look.to);
  g.save();
  g.shadowColor = 'rgba(12, 6, 3, 0.6)';
  g.shadowBlur = 6 * k;
  g.shadowOffsetX = 2 * k;
  g.shadowOffsetY = 3.5 * k;
  g.fillStyle = shade;
  g.fill(body);
  g.restore();
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = look.line;
  g.lineWidth = Math.max(look.width, 0.9 / k); // never thinner than a pixel
  g.stroke(body);
  g.strokeStyle = look.inner;
  g.lineWidth = Math.max(1.5, 0.8 / k);
  g.stroke(new Path2D(details));
  g.fillStyle = look.line;
  for (const [x, y, r] of dots) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return canvas;
}

/** A dark piece would get lost on the dark table, so it brings a little light along. */
function drawLight(g, { x, y }, opacity, unit) {
  const r = 0.5 * unit;
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, `rgba(214, 160, 104, ${0.42 * opacity})`);
  light.addColorStop(1, 'rgba(214, 160, 104, 0)');
  g.fillStyle = light;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
/** 0 on the board, 1 beside it. */
const besideBoard = ({ x, z }) =>
  clamp((Math.max(Math.abs(x), Math.abs(z)) - 4) / (TRAY.out - 4), 0, 1);

/** @param {() => boolean} ahead captured pieces stand above and below, not left and right */
export function createFigures({ ahead }) {
  const visible = new Set();
  const pictures = new Map();
  const picture = (figure, unit) => {
    const size = Math.round(unit);
    const key = `${figure.color}${figure.type}${size}`;
    if (!pictures.has(key)) pictures.set(key, paint(figure.color, figure.type, size));
    return pictures.get(key);
  };

  return {
    takenScale: TRAY.scale,
    rookSwing: 0, // seen from above it simply passes under the king
    create: (color, type) => ({ color, type, x: 0, z: 0, scale: 1, lift: 0 }),
    show: (figure) => visible.add(figure),
    hide: (figure) => visible.delete(figure),
    place: (figure, { x, z, scale, lift }) => Object.assign(figure, { x, z, scale, lift }),
    slot(color, i) {
      const along = -3.5 + i * TRAY.step;
      if (ahead()) return { x: along, y: 0, z: color === 'b' ? TRAY.out : -TRAY.out };
      return { x: color === 'w' ? TRAY.out : -TRAY.out, y: 0, z: along };
    },
    /** After a new size or for a single picture in another size. */
    forget: () => pictures.clear(),
    /**
     * @param {CanvasRenderingContext2D} g
     * @param {object} view see layout.js
     * @param {number} ratio pixels of the screen per pixel
     * @param {number} still size of a square when the board is not turning: nothing is painted anew
     *   on the way
     */
    draw(g, view, ratio, still = view.unit) {
      const order = [...visible].sort((a, b) => a.lift - b.lift);
      for (const figure of order) {
        const beside = figure.color === 'b' ? besideBoard(figure) : 0;
        if (beside) drawLight(g, view.toScreen(figure), beside, view.unit);
      }
      for (const figure of order) {
        const { scale, lift } = figure;
        if (scale <= 0.01) continue;
        const sharp = scale === TRAY.scale ? scale : 1;
        const image = picture(figure, still * ratio * sharp);
        const size =
          (image.width / ratio / sharp) * scale * (1 + RISE * lift) * (view.unit / still);
        const { x, y } = view.toScreen(figure);
        g.drawImage(image, x - size / 2, y - size / 2, size, size);
      }
    },
  };
}
