/**
 * The boards to choose from. Each has three woods, and both boards read them:
 * `lamp` corrects a wood for the warm lamp of the 3D board, `flat` for the 2D board, where nothing
 * lifts the dark wood from above.
 */
import { WOODS } from './wood.js';

/** The same grain in other colours. */
const stained = (wood, colours) => ({ ...wood, ...colours });

export const DESIGNS = {
  walnut: {
    name: 'Walnut',
    light: { wood: WOODS.maple, lamp: [0.74, 0.72, 0.7], flat: { base: '#d9be92' } },
    dark: {
      wood: WOODS.walnut,
      lamp: [0.85, 1.16, 1.5],
      flat: { base: '#6b4731', dark: '#3a2317', light: '#93694a' },
    },
    frame: { wood: WOODS.frame, lamp: [0.86, 1.2, 1.6], flat: { base: '#3f281c' } },
  },
  ash: {
    name: 'Ash',
    light: {
      wood: stained(WOODS.maple, { base: '#dccfb6', dark: '#94815f', light: '#f3ead6' }),
      lamp: [0.72, 0.74, 0.76],
      flat: { base: '#ddd0b5' },
    },
    dark: {
      wood: stained(WOODS.walnut, { base: '#48413a', dark: '#1d1916', light: '#7d7264' }),
      lamp: [0.86, 1.02, 1.2],
      flat: { base: '#6a5f53', dark: '#3a332c', light: '#93877a' },
    },
    frame: {
      wood: stained(WOODS.frame, { base: '#2b2622', dark: '#0f0d0b', light: '#5b5148' }),
      lamp: [0.86, 1.04, 1.26],
      flat: { base: '#2e2925' },
    },
  },
  forest: {
    name: 'Forest',
    light: {
      wood: stained(WOODS.maple, { base: '#e2d5b4', dark: '#97835a', light: '#f6edd4' }),
      lamp: [0.72, 0.73, 0.72],
      flat: { base: '#e2d4b0' },
    },
    dark: {
      wood: stained(WOODS.walnut, {
        base: '#34463a',
        dark: '#141f18',
        light: '#61776a',
        pore: '#0c1811',
      }),
      lamp: [0.86, 1.06, 1.2],
      flat: { base: '#4a6651', dark: '#25392c', light: '#6f8b76' },
    },
    frame: {
      wood: stained(WOODS.frame, { base: '#2c231b', dark: '#100c08', light: '#59483a' }),
      lamp: [0.86, 1.12, 1.4],
      flat: { base: '#33281f' },
    },
  },
  slate: {
    name: 'Slate',
    light: {
      wood: stained(WOODS.maple, { base: '#d6d3c8', dark: '#8b887c', light: '#efede4' }),
      lamp: [0.7, 0.74, 0.82],
      flat: { base: '#d5d2c6' },
    },
    dark: {
      wood: stained(WOODS.walnut, {
        base: '#3e4751',
        dark: '#181d23',
        light: '#6f7b87',
        pore: '#0e141a',
      }),
      lamp: [0.8, 1, 1.24],
      flat: { base: '#566474', dark: '#2c3641', light: '#7d8c9c' },
    },
    frame: {
      wood: stained(WOODS.frame, { base: '#25272a', dark: '#0c0d0f', light: '#4f5459' }),
      lamp: [0.86, 1.02, 1.22],
      flat: { base: '#282d33' },
    },
  },
};
export const FIRST_DESIGN = 'walnut';

/** The design with this name, or the usual one. */
export const designOf = (id) => (Object.hasOwn(DESIGNS, id) ? DESIGNS[id] : DESIGNS[FIRST_DESIGN]);
