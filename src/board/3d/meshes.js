/** Turns the baked data of ../slim.js into one mesh per type of piece. Written by tools/bake-pieces.js. */
import * as THREE from 'three';
import { FINE, OCT, STEP } from '../models/grid.js';
import { DATA, HEAD } from '../slim.js';

const rings = new Map();
const ring = (corners) => {
  if (!rings.has(corners)) {
    const at = (i) => (i / corners) * Math.PI * 2;
    rings.set(
      corners,
      Array.from({ length: corners }, (_, i) => [Math.sin(at(i)), Math.cos(at(i))]),
    );
  }
  return rings.get(corners);
};

/** A turned part from rows of [radius, height, angle of the normal, corners]. */
function turn(rows, { positions, normals, index }) {
  let below = null;
  for (let k = 0; k < rows.length; k += 4) {
    const r = rows[k] / FINE;
    const y = rows[k + 1] / FINE;
    const angle = rows[k + 2] / 1000;
    const corners = rows[k + 3];
    const start = positions.length / 3;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (const [x, z] of ring(corners)) {
      positions.push(x * r, y, z * r);
      normals.push(x * c, s, z * c);
    }
    if (below && (below.r !== r || below.y !== y)) {
      // Two rings with different numbers of corners close like a zip
      const low = below;
      const a = (i) => low.start + (i % low.corners);
      const b = (i) => start + (i % corners);
      const p = low.corners > 1 ? low.corners : 0;
      const q = corners > 1 ? corners : 0;
      for (let i = 0, j = 0; i < p || j < q;) {
        if (j >= q || (i < p && (i + 1) * q <= (j + 1) * p)) index.push(a(i), a(++i), b(j));
        else index.push(a(i), b(j + 1), b(j++));
      }
    }
    below = { r, y, corners, start };
  }
}

/** A carved part, the way back from pack() in tools/bake-pieces.js. Returns where the next one starts. */
function unpack(bytes, offset, [corners, triangles, ...lengths], { positions, normals, index }) {
  const base = positions.length / 3;
  const steps = offset;
  const grid = [0, 1, 2, 3, 4].map(() => new Int32Array(corners));
  const stack = new Int32Array(triangles * 6 + 9);
  let depth = 0;
  let top = 0;
  let step = 0;
  let done = 0;
  let last = -1;
  offset += lengths[0];
  // Numbers of any length, 7 bits per byte
  const [nextRef, ...nextDelta] = lengths.slice(1).map((size) => {
    let at = offset;
    offset += size;
    return () => {
      let x = 0;
      let shift = 0;
      let byte;
      do {
        byte = bytes[at++];
        x |= (byte & 127) << shift;
        shift += 7;
      } while (byte > 127);
      return x;
    };
  });
  const push = (a, b, c) => {
    stack[depth++] = a;
    stack[depth++] = b;
    stack[depth++] = c;
  };
  const face = (a, b, c) => {
    index.push(base + a, base + b, base + c);
    done++;
  };
  const add = (c, guess) => {
    const z = nextDelta[c]();
    grid[c][top] = guess + (z & 1 ? -(z + 1) / 2 : z / 2);
  };
  const corner = () => {
    const ref = nextRef();
    if (ref) return (last = top - ref);
    for (let c = 0; c < 5; c++) add(c, last < 0 ? 0 : grid[c][last]);
    return (last = top++);
  };
  while (done < triangles) {
    if (!depth) {
      const a = corner();
      const b = corner();
      const c = corner();
      face(a, b, c);
      push(a, b, c);
      push(b, c, a);
      push(c, a, b);
      continue;
    }
    const w = stack[--depth];
    const v = stack[--depth];
    const u = stack[--depth];
    const kind = (bytes[steps + (step >> 2)] >> ((step & 3) * 2)) & 3;
    step++;
    if (!kind) continue;
    let x;
    if (kind === 1) {
      for (let c = 0; c < 5; c++) {
        add(c, c < 3 ? grid[c][u] + grid[c][v] - grid[c][w] : (grid[c][u] + grid[c][v]) >> 1);
      }
      x = top++;
    } else x = kind === 2 ? stack[depth - 2] : top - nextRef();
    face(v, u, x);
    push(u, x, v);
    push(x, v, u);
  }
  for (let i = 0; i < corners; i++) {
    positions.push(grid[0][i] / STEP, grid[1][i] / STEP, grid[2][i] / STEP);
    let x = grid[3][i] / OCT;
    let z = grid[4][i] / OCT;
    const y = 1 - Math.abs(x) - Math.abs(z);
    if (y < 0) {
      const t = x;
      x = (1 - Math.abs(z)) * (x < 0 ? -1 : 1);
      z = (1 - Math.abs(t)) * (z < 0 ? -1 : 1);
    }
    const h = Math.hypot(x, y, z);
    normals.push(x / h, y / h, z / h);
  }
  return offset;
}

/** @returns {Record<string, THREE.BufferGeometry>} one mesh for each of p, r, n, b, q, k */
export function readMeshes() {
  const text = atob(DATA);
  const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
  const meshes = {};
  let offset = 0;
  for (const [type, [turned, carved]] of Object.entries(HEAD)) {
    const mesh = { positions: [], normals: [], index: [] };
    for (const rows of turned) turn(rows, mesh);
    offset = unpack(bytes, offset, carved, mesh);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(mesh.normals, 3));
    geometry.setIndex(mesh.index);
    meshes[type] = geometry;
  }
  return meshes;
}
