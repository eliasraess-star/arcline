/**
 * Works out the pieces once and writes src/board/slim.js:  node tools/bake-pieces.js
 *
 * The models in src/board/models have almost a million triangles for a full board. Turned parts are cut
 * down to their profile and stay perfectly round, everything else is simplified by meshoptimizer.
 * test/board-meshes.test.js fails when the result no longer matches the models.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as THREE from 'three';
import { FINE, OCT, STEP } from '../src/board/models/grid.js';
import { pieceModels } from '../src/board/models/index.js';

const TARGET = fileURLToPath(new URL('../src/board/slim.js', import.meta.url));

/* Largest errors allowed, in squares (angles in radians) */
const SAG = 0.0006; // chord against arc
const LINE = 0.001; // profile against the original
const SHADE = 0.002; // error of the normal times length
const TILT = 0.15; // error of the normal alone
const NORMAL_WEIGHT = 1; // how much the highlights count when simplifying
const KEEP = { r: 1300, n: 8000, b: 3000, q: 2900, k: 236 }; // triangles for the carved parts
const RINGS = [16, 24, 32, 40, 48, 56, 64, 80, 96];
const ON_BOARD = { p: 16, r: 4, n: 4, b: 4, q: 2, k: 2 };

const { PI, abs, cos, hypot, max, min, round, sin } = Math;

/* --- Turned parts --- */

/**
 * Rows of [radius, height, angle of the normal] from bottom to top, or null when the part is not round.
 * The column at the seam does not count, three.js averages its normals badly.
 */
function profileOf(geometry) {
  const { position, normal } = geometry.attributes;
  const size = geometry.parameters || {};
  const lathe = geometry.type === 'LatheGeometry';
  if (!lathe && geometry.type !== 'SphereGeometry') return null;
  const rows = lathe ? size.points.length : size.heightSegments + 1;
  const columns = (lathe ? size.segments : size.widthSegments) + 1;
  const out = [];
  for (let j = 0; j < rows; j++) {
    let row = null;
    for (let i = 1; i < columns - 1; i++) {
      const k = lathe ? i * rows + j : j * columns + i;
      const x = position.getX(k);
      const y = position.getY(k);
      const z = position.getZ(k);
      const r = hypot(x, z);
      const outward = r < 1e-5 ? 0 : (normal.getX(k) * x + normal.getZ(k) * z) / r;
      const here = [r < 1e-5 ? 0 : r, y, Math.atan2(normal.getY(k), outward)];
      if (!row) row = here;
      else if (
        abs(row[0] - r) > 2e-5 ||
        abs(row[1] - y) > 2e-5 ||
        (r > 1e-5 && abs(row[2] - here[2]) > 0.02)
      ) {
        return null;
      }
    }
    out.push(row);
  }
  return lathe ? out : out.reverse();
}

const turnBetween = (a, b) => {
  let d = b - a;
  while (d > PI) d -= 2 * PI;
  while (d < -PI) d += 2 * PI;
  return d;
};
const samePoint = (a, b) => hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;

/** How badly the straight line from row i to row j replaces the rows between. Infinity: not allowed. */
function badness(rows, i, j, line) {
  const a = rows[i];
  const b = rows[j];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = hypot(dx, dy);
  // Doubled rows are hard edges and must stay
  for (let k = i; k < j; k++) {
    const hard = abs(turnBetween(rows[k][2], rows[k + 1][2])) > 0.03;
    if (j > i + 1 && hard && samePoint(rows[k], rows[k + 1])) return Infinity;
  }
  let bad = 0;
  for (let k = i + 1; k < j; k++) {
    const c = rows[k];
    const t = length ? ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / length / length : 0;
    if (t < -0.001 || t > 1.001) return Infinity;
    const off = abs((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / length;
    const tilt = abs(turnBetween(a[2] + turnBetween(a[2], b[2]) * t, c[2]));
    const shade = tilt * length;
    if (off > line || shade > SHADE || tilt > TILT) return Infinity;
    bad += off / line + shade / SHADE;
  }
  return bad;
}

/** As few rows as possible: the shortest path on which place and normal stay within the limits. */
function thinOut(rows, line) {
  const n = rows.length;
  const cost = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n);
  cost[0] = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const bad = badness(rows, i, j, line);
      if (bad === Infinity) {
        if (j > i + 40) break;
        continue;
      }
      const total = cost[i] + 1 + bad * 0.01;
      if (total < cost[j]) {
        cost[j] = total;
        from[j] = i;
      }
    }
  }
  const keep = [];
  for (let i = n - 1; ; i = from[i]) {
    keep.push(rows[i]);
    if (!i) break;
  }
  return keep.reverse();
}

const cornersFor = (r, sag) =>
  r < 1e-6 ? 1 : RINGS.find((n) => r * (1 - cos(PI / n)) <= sag) || 96;

/**
 * Whole numbers [radius, height, angle, corners] per ring. Chords lie inside the round shape, so the
 * corners move out by half the error: on average the outline stays on the original.
 */
function latheRows(all) {
  const far = max(...all.map((row) => row[0]));
  const keep = thinOut(all, min(LINE, far * 0.014));
  const at = keep.map((row) => all.indexOf(row));
  const push = keep.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (const [a, b] of [
      [i - 1, i],
      [i, i + 1],
    ]) {
      if (a < 0 || b >= keep.length) continue;
      const dx = keep[b][0] - keep[a][0];
      const dy = keep[b][1] - keep[a][1];
      const length = hypot(dx, dy);
      if (!length) continue;
      let most = 0;
      for (let k = at[a] + 1; k < at[b]; k++) {
        const d = ((all[k][0] - keep[a][0]) * dy - (all[k][1] - keep[a][1]) * dx) / length;
        if (abs(d) > abs(most)) most = d;
      }
      sum += most;
      count++;
    }
    return count ? sum / count / 2 : 0;
  });
  return keep.map(([r, y, angle], i) => {
    const corners = cornersFor(r, min(SAG, far * 0.009));
    const out = r < 1e-6 || y < 0.012 ? 0 : push[i];
    const wide = r < 1e-6 ? 0 : r + cos(angle) * out;
    const chord = (r * (cos(PI / 96) - cos(PI / corners))) / 2;
    return [
      round((wide + (r < 1e-6 ? 0 : chord)) * FINE),
      round((y + sin(angle) * out) * FINE),
      round(angle * 1000),
      corners,
    ];
  });
}

const countTurned = (rows) =>
  rows.reduce((sum, row, i) => {
    const next = rows[i + 1];
    if (!next || (next[0] === row[0] && next[1] === row[1])) return sum;
    return sum + (row[3] > 1 ? row[3] : 0) + (next[3] > 1 ? next[3] : 0);
  }, 0);

/* --- Carved parts --- */

/** Extruded parts are flat triangle by triangle. Shallow angles become smooth, edges stay hard. */
function crease(geometry, degrees = 12) {
  const { position, normal } = geometry.attributes;
  const limit = cos((degrees * PI) / 180);
  const out = new Float32Array(position.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const area = [];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    area.push(b.cross(c).length());
  }
  const key = (i) =>
    [position.getX(i), position.getY(i), position.getZ(i)].map((x) => round(x * 1e5)).join();
  const byPlace = new Map();
  for (let i = 0; i < position.count; i++) {
    const k = key(i);
    if (byPlace.has(k)) byPlace.get(k).push(i);
    else byPlace.set(k, [i]);
  }
  for (let i = 0; i < position.count; i++) {
    a.fromBufferAttribute(normal, i);
    c.set(0, 0, 0);
    for (const j of byPlace.get(key(i))) {
      b.fromBufferAttribute(normal, j);
      if (b.dot(a) > limit) c.addScaledVector(b, area[(j / 3) | 0]);
    }
    c.normalize().toArray(out, i * 3);
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return geometry;
}

/** Joins parts into one mesh: equal corners are shared, triangles without an area left out. */
function weld(geometries) {
  const known = new Map();
  const positions = [];
  const normals = [];
  const index = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (const geometry of geometries) {
    const { position, normal } = geometry.attributes;
    const corners = geometry.index
      ? geometry.index.array
      : Array.from({ length: position.count }, (_, i) => i);
    const at = [];
    for (let i = 0; i < position.count; i++) {
      const v = [
        ...[position.getX(i), position.getY(i), position.getZ(i)],
        ...[normal.getX(i), normal.getY(i), normal.getZ(i)],
      ];
      const key = v.map((x, j) => round(x * (j < 3 ? 1e6 : 2e3)) + 0).join();
      if (!known.has(key)) {
        known.set(key, positions.length / 3);
        positions.push(v[0], v[1], v[2]);
        normals.push(v[3], v[4], v[5]);
      }
      at.push(known.get(key));
    }
    for (let i = 0; i < corners.length; i += 3) {
      const triangle = [at[corners[i]], at[corners[i + 1]], at[corners[i + 2]]];
      a.fromArray(positions, triangle[0] * 3);
      b.fromArray(positions, triangle[1] * 3).sub(a);
      c.fromArray(positions, triangle[2] * 3).sub(a);
      if (b.cross(c).length() > 1e-10) index.push(...triangle);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    index: new Uint32Array(index),
  };
}

function simplify(mesh, triangles) {
  const count = MeshoptSimplifier.simplifyWithUpdate(
    mesh.index,
    mesh.positions,
    3,
    mesh.normals,
    3,
    [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT],
    null,
    min(mesh.index.length, triangles * 3),
    0.01,
    ['ErrorAbsolute'],
  )[0];
  return { ...mesh, index: mesh.index.slice(0, count) };
}

/** Puts the corners on the grid. Normals become points on an octahedron: two numbers, not three. */
function toGrid({ positions, normals, index }) {
  const known = new Map();
  const corners = [];
  const at = new Map();
  const triangles = [];
  const sign = (x) => (x < 0 ? -1 : 1);
  const put = (i) => {
    if (at.has(i)) return at.get(i);
    let [x, y, z] = normals.subarray(i * 3, i * 3 + 3);
    const l = abs(x) + abs(y) + abs(z);
    x /= l;
    y /= l;
    z /= l;
    const [u, v] = y < 0 ? [(1 - abs(z)) * sign(x), (1 - abs(x)) * sign(z)] : [x, z];
    const corner = [...positions.subarray(i * 3, i * 3 + 3)]
      .map((q) => round(q * STEP))
      .concat(round(u * OCT), round(v * OCT));
    const key = corner.join();
    if (!known.has(key)) {
      known.set(key, corners.length);
      corners.push(corner);
    }
    at.set(i, known.get(key));
    return known.get(key);
  };
  for (let i = 0; i < index.length; i += 3) {
    const triangle = [put(index[i]), put(index[i + 1]), put(index[i + 2])];
    if (new Set(triangle.map((j) => corners[j].slice(0, 3).join())).size === 3) {
      triangles.push(triangle);
    }
  }
  return { corners, triangles };
}

/**
 * Walks from triangle to neighbour across the edges: 2 bits per edge, new corners as the difference
 * from a parallelogram. The way back is unpack() in src/board/3d/meshes.js.
 */
function pack({ corners, triangles }) {
  const total = corners.length;
  const across = new Map();
  const seen = new Uint8Array(triangles.length);
  const id = new Int32Array(total).fill(-1);
  const steps = [];
  const refs = [];
  const deltas = [[], [], [], [], []];
  const stack = [];
  let top = 0;
  triangles.forEach((t, i) =>
    t.forEach((a, j) => {
      const key = a * total + t[(j + 1) % 3];
      across.set(key, across.has(key) ? -1 : i); // an edge used twice counts as a border
    }),
  );
  const number = (list, x) => {
    while (x > 127) {
      list.push((x & 127) | 128);
      x >>>= 7;
    }
    list.push(x);
  };
  const zigzag = (x) => (x < 0 ? -2 * x - 1 : 2 * x);
  const fresh = (i, guess) => {
    id[i] = top++;
    corners[i].forEach((x, c) => number(deltas[c], zigzag(x - guess[c])));
  };
  const known = (i) => number(refs, top - id[i]);
  let last = [0, 0, 0, 0, 0];
  for (let start = 0; start < triangles.length; start++) {
    if (seen[start]) continue;
    seen[start] = 1;
    const [a, b, c] = triangles[start];
    for (const i of [a, b, c]) {
      if (id[i] < 0) {
        refs.push(0);
        fresh(i, last);
      } else known(i);
      last = corners[i];
    }
    stack.push([a, b, c], [b, c, a], [c, a, b]);
    while (stack.length) {
      const [u, v, w] = stack.pop();
      const next = across.get(v * total + u);
      if (next === undefined || next < 0 || seen[next]) {
        steps.push(0);
        continue;
      }
      seen[next] = 1;
      const x = triangles[next].find((i) => i !== u && i !== v);
      const open = stack[stack.length - 1];
      if (id[x] < 0) {
        steps.push(1);
        fresh(
          x,
          corners[u].map((n, k) =>
            k < 3 ? n + corners[v][k] - corners[w][k] : (n + corners[v][k]) >> 1,
          ),
        );
      } else if (open && open[1] === x) steps.push(2);
      else {
        steps.push(3);
        known(x);
      }
      stack.push([u, x, v], [x, v, u]);
    }
  }
  const bits = [];
  for (let i = 0; i < steps.length; i += 4) {
    bits.push(steps[i] | (steps[i + 1] << 2) | (steps[i + 2] << 4) | (steps[i + 3] << 6));
  }
  return {
    corners: top,
    triangles: triangles.length,
    lengths: [bits.length, refs.length, ...deltas.map((d) => d.length)],
    bytes: [...bits, ...refs, ...deltas.flat()],
  };
}

/* --- Everything together --- */

/** @returns {Promise<{source: string, report: string[]}>} the text of src/board/slim.js */
export async function bake() {
  await MeshoptSimplifier.ready;
  const models = pieceModels();
  const head = {};
  const bytes = [];
  const report = [];
  let total = 0;
  for (const type of 'prnbqk') {
    const turned = [];
    const carved = [];
    let before = 0;
    for (const geometry of models[type]) {
      before += (geometry.index || geometry.attributes.position).count / 3;
      const rows = profileOf(geometry);
      if (rows) turned.push(latheRows(rows));
      else carved.push(geometry.type === 'ExtrudeGeometry' ? crease(geometry) : geometry);
    }
    const mesh = carved.length
      ? pack(toGrid(simplify(weld(carved), KEEP[type])))
      : { corners: 0, triangles: 0, lengths: [0, 0, 0, 0, 0, 0, 0], bytes: [] };
    const after = mesh.triangles + turned.reduce((sum, rows) => sum + countTurned(rows), 0);
    head[type] = [
      turned.map((rows) => rows.flat()),
      [mesh.corners, mesh.triangles, ...mesh.lengths],
    ];
    bytes.push(...mesh.bytes);
    total += after * ON_BOARD[type];
    report.push(`${type}  ${before} triangles → ${after}`);
  }
  report.push(`32 pieces: ${total} triangles`);
  const source = `/* Simplified pieces, made by tools/bake-pieces.js from src/board/models. Do not edit by hand. */
export const HEAD = ${JSON.stringify(head)};
export const DATA =
  '${Buffer.from(bytes).toString('base64')}';
`;
  return { source, report };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { source, report } = await bake();
  writeFileSync(TARGET, source);
  console.log(report.join('\n'));
  console.log(`${path.relative(process.cwd(), TARGET)}  ${(source.length / 1024).toFixed(0)} KB`);
}
