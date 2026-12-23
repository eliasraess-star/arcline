/** Paints what does not move: the table, the frame and the squares of the flat board. */
import { BRASS } from '../colours.js';
import { seeded } from '../maths.js';
import { designOf } from '../designs.js';
import { WOODS, paintWood } from '../wood.js';
import { EDGE, FRAME } from './layout.js';

const CUT = 0.34; // part of the picture one square shows
const PLANK = 2.36; // squares
const MARGIN = 0.6; // room for the shadow of the board, in squares

function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return [canvas, canvas.getContext('2d')];
}

/** Keeps the pictures of the wood, so a new size does not paint them again. */
export function createSurface(design) {
  const woods = new Map();
  let kinds;
  const wood = (kind, pixels) => {
    const key = kind + pixels;
    if (!woods.has(key)) woods.set(key, paintWood(pixels, kinds[kind]));
    return woods.get(key);
  };
  /** Another design, see designs.js */
  function dress(id) {
    const { light, dark, frame } = designOf(id);
    const flat = ({ wood: kind, flat: colours }) => ({ ...kind, ...colours });
    kinds = { light: flat(light), dark: flat(dark), frame: flat(frame), table: WOODS.table };
    woods.clear();
  }
  dress(design);
  return {
    dress,
    /** Wide planks in the dark, a little light around the board. */
    table({ width, height, cx, cy, unit }) {
      const [canvas, g] = sheet(width, height);
      paintPlanks(g, wood('table', 512), { width, height, cy, unit });
      // Dark towards the edges, as in the room of the 3D board
      const far = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
      const light = g.createRadialGradient(cx, cy, unit * 2, cx, cy, Math.max(far, unit * 8));
      light.addColorStop(0, 'rgba(18, 11, 7, 0)');
      light.addColorStop(0.55, 'rgba(18, 11, 7, 0.24)');
      light.addColorStop(1, 'rgba(10, 7, 5, 0.8)');
      g.fillStyle = light;
      g.fillRect(0, 0, width, height);
      return canvas;
    },
    /** @returns {{canvas: HTMLCanvasElement, half: number}} half: half its edge in squares */
    board(unit) {
      const half = EDGE + MARGIN;
      const [canvas, g] = sheet(2 * half * unit, 2 * half * unit);
      const k = canvas.width / (2 * half);
      g.scale(k, k);
      g.translate(half, half);
      const pixels = unit > 90 ? 1024 : 512;
      const fill = (kind) => g.createPattern(wood(kind, pixels), 'repeat');
      paintFrame(g, fill('frame'), pixels, k);
      paintSquares(g, { light: fill('light'), dark: fill('dark') }, pixels);
      // Brass line between squares and frame
      g.lineWidth = 0.045;
      g.strokeStyle = '#a5814c';
      g.strokeRect(-4.02, -4.02, 8.04, 8.04);
      g.lineWidth = 0.014;
      g.strokeStyle = BRASS;
      g.strokeRect(-4.028, -4.028, 8.056, 8.056);
      return { canvas, half };
    },
  };
}

function paintPlanks(g, wood, { width, height, cy, unit }) {
  const random = seeded(61);
  const plank = PLANK * unit;
  const scale = (9 * unit) / wood.width;
  const pattern = g.createPattern(wood, 'repeat');
  for (let y = cy - Math.ceil(cy / plank) * plank; y < height; y += plank) {
    const across = random() * wood.width;
    const down = random() * wood.height;
    g.save();
    g.beginPath();
    g.rect(0, y, width, plank);
    g.clip();
    g.translate(-across * scale, y - down * scale);
    g.scale(scale, scale);
    g.fillStyle = pattern;
    g.fillRect(across, down, width / scale, plank / scale);
    g.restore();
    g.fillStyle = `rgba(8, 5, 3, ${(random() * 0.22).toFixed(3)})`;
    g.fillRect(0, y, width, plank);
    g.fillStyle = 'rgba(6, 4, 2, 0.75)';
    g.fillRect(0, y - 0.012 * unit, width, Math.max(1, 0.024 * unit));
  }
}

function paintFrame(g, pattern, pixels, k) {
  g.save();
  g.shadowColor = 'rgba(4, 2, 1, 0.75)';
  g.shadowBlur = 0.34 * k;
  g.shadowOffsetX = 0.05 * k;
  g.shadowOffsetY = 0.12 * k;
  g.fillStyle = '#2a1a11';
  g.fillRect(-EDGE, -EDGE, 2 * EDGE, 2 * EDGE);
  g.restore();
  // Four strips with mitred corners, the grain along each of them
  for (let side = 0; side < 4; side++) {
    g.save();
    g.rotate((side * Math.PI) / 2);
    g.beginPath();
    g.moveTo(-EDGE, EDGE);
    g.lineTo(EDGE, EDGE);
    g.lineTo(EDGE - FRAME, EDGE - FRAME);
    g.lineTo(FRAME - EDGE, EDGE - FRAME);
    g.closePath();
    g.clip();
    const scale = 5 / pixels;
    g.translate(side * 1.3, side * 0.7);
    g.scale(scale, scale);
    g.fillStyle = pattern;
    g.fillRect(-2 * pixels, -2 * pixels, 4 * pixels, 4 * pixels);
    g.restore();
    // Light comes from the upper left
    g.save();
    g.rotate((side * Math.PI) / 2);
    const lit = side === 2 || side === 1;
    const edge = g.createLinearGradient(0, EDGE, 0, EDGE - 0.12);
    edge.addColorStop(0, lit ? 'rgba(255, 214, 160, 0.2)' : 'rgba(0, 0, 0, 0.5)');
    edge.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = edge;
    g.fillRect(-EDGE, EDGE - 0.12, 2 * EDGE, 0.12);
    g.restore();
  }
}

function paintSquares(g, patterns, pixels) {
  const random = seeded(5);
  const scale = 1 / (CUT * pixels);
  for (let file = 0; file < 8; file++) {
    for (let rank = 0; rank < 8; rank++) {
      const dark = (file + rank) % 2 === 0;
      const tone = random() - 0.5;
      g.save();
      g.beginPath();
      g.rect(file - 4, 3 - rank, 1, 1);
      g.clip();
      g.translate(file - 3.5, 3.5 - rank);
      if (dark) g.rotate(Math.PI / 2);
      if (random() < 0.5) g.scale(-1, 1);
      g.scale(scale, scale);
      g.translate(-random() * pixels, -random() * pixels);
      g.fillStyle = dark ? patterns.dark : patterns.light;
      g.fillRect(-pixels, -pixels, 4 * pixels, 4 * pixels);
      g.restore();
      g.fillStyle =
        tone > 0 ? `rgba(255, 236, 200, ${tone * 0.1})` : `rgba(110, 66, 24, ${-tone * 0.14})`;
      g.fillRect(file - 4, 3 - rank, 1, 1);
    }
  }
  // Hairline joints
  g.lineWidth = 0.012;
  g.strokeStyle = 'rgba(28, 16, 9, 0.5)';
  g.beginPath();
  for (let i = -3; i < 4; i++) {
    g.moveTo(i, -4);
    g.lineTo(i, 4);
    g.moveTo(-4, i);
    g.lineTo(4, i);
  }
  g.stroke();
  // A trace of the lamp from the upper left
  const light = g.createLinearGradient(-4, -4, 4, 4);
  light.addColorStop(0, 'rgba(255, 224, 176, 0.12)');
  light.addColorStop(0.5, 'rgba(255, 224, 176, 0)');
  light.addColorStop(1, 'rgba(60, 30, 10, 0.14)');
  g.fillStyle = light;
  g.fillRect(-4, -4, 8, 8);
}

/** Letters on the frame: always upright, at the bottom and on the left of whoever is playing. */
export function drawLetters(g, view, opacity) {
  if (opacity <= 0) return;
  const { unit, cx, cy } = view;
  const turned = Math.cos(view.theta) < 0;
  const out = (4 + FRAME / 2 + 0.03) * unit;
  g.save();
  g.globalAlpha = 0.72 * opacity;
  g.fillStyle = BRASS;
  g.font = `italic 400 ${Math.max(9, unit * 0.29)}px Newsreader, Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  for (let i = 0; i < 8; i++) {
    const at = (turned ? 3.5 - i : i - 3.5) * unit;
    g.fillText('abcdefgh'[i], cx + at, cy + out + unit * 0.07);
    g.fillText(i + 1, cx - out, cy - at + unit * 0.095);
  }
  g.restore();
}
