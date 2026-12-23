/** Paints wood. The grain runs along x, and the picture can be repeated in both directions. */
import { FRAME, MAPLE, TABLE, WALNUT } from './colours.js';
import { TAU, seeded } from './maths.js';

const { cos, floor, sin } = Math;
const NODES = 48; // supporting points of a fibre

export const WOODS = {
  maple: {
    base: MAPLE,
    dark: '#8a6238',
    light: '#f3e2bd',
    pore: '#a07c50',
    seed: 11,
    wave: 0.009,
    bands: 34,
    rings: 9,
    lines: 420,
    pores: 500,
  },
  walnut: {
    base: WALNUT,
    dark: '#1a0e08',
    light: '#7a5439',
    pore: '#120904',
    seed: 29,
    wave: 0.01,
    bands: 40,
    rings: 16,
    lines: 460,
    pores: 2400,
  },
  frame: {
    base: FRAME,
    dark: '#140a06',
    light: '#6d4a33',
    pore: '#0e0703',
    seed: 47,
    wave: 0.009,
    bands: 36,
    rings: 14,
    lines: 460,
    pores: 2400,
  },
  table: {
    base: TABLE,
    dark: '#1c110b',
    light: '#543c2b',
    pore: '#0a0503',
    seed: 83,
    wave: 0.009,
    bands: 30,
    rings: 16,
    lines: 560,
    pores: 2600,
  },
};

/** Waves all fibres follow together, so neighbours stay parallel. Whole periods make the picture repeat. */
function wavesFor(random, strength) {
  return Array.from({ length: 6 }, (_, i) => {
    const kx = 1 + floor(random() * (i < 3 ? 2 : 5));
    const ky = floor(random() * 4) - 1;
    const phase = random() * TAU;
    const height = strength * (i < 3 ? 1 : 0.32) * (0.5 + random() * 0.6);
    return { kx, ky, phase, height };
  });
}

/** @returns {HTMLCanvasElement} a square picture of the wood */
export function paintWood(size, wood) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const random = seeded(wood.seed);
  const waves = wavesFor(random, wood.wave);
  const bend = (u, v) =>
    waves.reduce((d, w) => d + sin((u * w.kx + v * w.ky) * TAU + w.phase) * w.height, 0);

  // sin(a + b) = sin a · cos b + cos a · sin b: with one half worked out ahead, the sines cost nothing
  const table = waves.map(({ kx }) =>
    Array.from({ length: NODES + 1 }, (_, i) => [
      cos((i / NODES) * kx * TAU),
      sin((i / NODES) * kx * TAU),
    ]),
  );
  const ys = new Float64Array(NODES + 1);
  const fibre = (v, width, colour, alpha, wobble) => {
    g.globalAlpha = alpha;
    g.strokeStyle = colour;
    g.lineWidth = width;
    const phase = random() * TAU;
    const periods = 2 + floor(random() * 3);
    ys.fill(v);
    waves.forEach(({ ky, phase: p, height }, j) => {
      const s = sin(v * ky * TAU + p) * height;
      const c = cos(v * ky * TAU + p) * height;
      for (let i = 0; i <= NODES; i++) ys[i] += s * table[j][i][0] + c * table[j][i][1];
    });
    for (let i = 0; i <= NODES; i++) ys[i] += sin((i / NODES) * periods * TAU + phase) * wobble;
    for (const shift of [-1, 0, 1]) {
      if (v + shift < -0.12 || v + shift > 1.12) continue;
      g.beginPath();
      for (let i = 0; i <= NODES; i++) {
        const x = (i / NODES) * size;
        const y = (ys[i] + shift) * size;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
  };
  const tone = (share) => (random() < share ? wood.dark : wood.light);

  g.fillStyle = wood.base;
  g.fillRect(0, 0, size, size);
  // Wide, soft year rings
  for (let i = 0; i < wood.bands; i++) {
    fibre(random(), size * (0.012 + random() * 0.05), tone(0.55), 0.03 + random() * 0.05, 0.002);
  }
  // Edges of rings: sharp outside, fading inwards
  for (let i = 0; i < wood.rings; i++) {
    const v = random();
    for (let j = 0; j < 4; j++) {
      fibre(v + j * 0.0022, size * 0.0026, wood.dark, 0.12 - j * 0.026, 0.0004);
    }
  }
  // Many thin fibres
  for (let i = 0; i < wood.lines; i++) {
    fibre(
      random(),
      size * (0.0006 + random() * 0.0016),
      tone(0.68),
      0.03 + random() * 0.09,
      0.0012,
    );
  }
  // Pores: short strokes along the grain
  for (let i = 0; i < wood.pores; i++) {
    const u = random();
    const v = random();
    const length = 0.006 + random() * 0.02;
    g.globalAlpha = 0.05 + random() * 0.07;
    g.strokeStyle = wood.pore;
    g.lineWidth = size * (0.0006 + random() * 0.0007);
    const y = (v + bend(u, v)) * size;
    g.beginPath();
    g.moveTo(u * size, y);
    g.lineTo((u + length) * size, (v + bend(u + length, v)) * size);
    g.stroke();
  }
  g.globalAlpha = 1;
  return canvas;
}
