/** Flat, unlit shapes that lie on the board: rings, dots, discs, a glow. Colour sits in the corners. */
import * as THREE from 'three';
import { clamp, smooth } from '../maths.js';

/** Material for everything that glows. */
export const plain = (options) =>
  new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    ...options,
  });
/** The same for shapes on the wood, pulled forward so they do not flicker. */
export const flat = (options) =>
  plain({
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    ...options,
  });

function coloured(positions, colours, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  g.setIndex(index);
  return g;
}

/** A round shape from stops of [radius, colour, opacity]. */
export function radial(stops, corners = 64) {
  const positions = [];
  const colours = [];
  const index = [];
  const width = corners + 1;
  for (const [r, c, alpha] of stops) {
    for (let i = 0; i <= corners; i++) {
      const t = (i / corners) * Math.PI * 2;
      positions.push(Math.cos(t) * r, 0, -Math.sin(t) * r);
      colours.push(c.r, c.g, c.b, alpha);
    }
  }
  for (let s = 0; s < stops.length - 1; s++) {
    if (stops[s + 1][0] <= stops[s][0]) continue;
    for (let i = 0; i < corners; i++) {
      const a = s * width + i;
      const b = a + width;
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return coloured(positions, colours, index);
}

const ALONG = 24;
const ACROSS = 12;
const HALF = 0.46;
/** A soft band under an arc, as if it shone on the wood. */
export function band(from, to, height) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const dx = (to.x - from.x) / length;
  const dz = (to.z - from.z) / length;
  const positions = [];
  const colours = [];
  const index = [];
  for (let i = 0; i <= ALONG; i++) {
    for (let j = 0; j <= ACROSS; j++) {
      const u = i / ALONG;
      const v = (j / ACROSS) * 2 - 1;
      const x = from.x + dx * length * u;
      const z = from.z + dz * length * u;
      const ends = smooth(clamp(u / 0.25, 0, 1)) * smooth(clamp((1 - u) / 0.12, 0, 1));
      positions.push(x - dz * v * HALF, height, z + dx * v * HALF);
      colours.push(1, 1, 1, ends * Math.pow(1 - v * v, 3));
    }
  }
  for (let i = 0; i < ALONG; i++) {
    for (let j = 0; j < ACROSS; j++) {
      const a = i * (ACROSS + 1) + j;
      const b = a + ACROSS + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  return coloured(positions, colours, index);
}
band.rows = ALONG;
band.step = ACROSS * 6;
