/**
 * Carved heads of bishop and knight: solids described by a distance (negative inside),
 * joined softly and turned into a mesh with surface nets.
 * Needed for baking only, see tools/bake-pieces.js.
 */
import * as THREE from 'three';

const { hypot, min, max, abs, sin } = Math;
const CELL = 0.0085;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/* Joining and cutting with a soft transition of width k */
const join = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const cut = (a, b, k) => -join(-a, b, k);

const ellipsoid = (x, y, z, a, b, c) => {
  const k0 = hypot(x / a, y / b, z / c);
  const k1 = hypot(x / a / a, y / b / b, z / c / c);
  return k1 ? (k0 * (k0 - 1)) / k1 : -min(a, b, c);
};

/** Capsule from a to b with a radius at each end, its depth scaled by `flat`. */
const capsule = (x, y, z, ax, ay, bx, by, ra, rb, flat = 1) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return hypot(x - ax - dx * t, y - ay - dy * t, z / flat) - (ra + (rb - ra) * t);
};

/** Mesh of the surface distance = 0 inside box = [x0, y0, z0, x1, y1, z1]. */
function surfaceNets(distance, box, cell) {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((box[i + 3] - box[i]) / cell) + 1);
  const field = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        field[at(i, j, k)] = distance(box[0] + i * cell, box[1] + j * cell, box[2] + k * cell);
      }
    }
  }

  // One point in every cell the surface passes through: the mean of its crossings with the edges
  const pointOf = new Int32Array(nx * ny * nz).fill(-1);
  const positions = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let count = 0;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        const edge = (a, b, c, d, e, f) => {
          const p = field[at(i + a, j + b, k + c)];
          const q = field[at(i + d, j + e, k + f)];
          if (p < 0 !== q < 0) {
            const t = p / (p - q);
            sx += a + (d - a) * t;
            sy += b + (e - b) * t;
            sz += c + (f - c) * t;
            count++;
          }
        };
        for (let u = 0; u < 2; u++) {
          for (let v = 0; v < 2; v++) {
            edge(0, u, v, 1, u, v);
            edge(u, 0, v, u, 1, v);
            edge(u, v, 0, u, v, 1);
          }
        }
        if (count) {
          pointOf[at(i, j, k)] = positions.length / 3;
          positions.push(
            box[0] + (i + sx / count) * cell,
            box[1] + (j + sy / count) * cell,
            box[2] + (k + sz / count) * cell,
          );
        }
      }
    }
  }

  // Two triangles for every grid edge that crosses the surface
  const index = [];
  const quad = (a, b, c, d, flip) =>
    flip ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c);
  const p = (i, j, k) => pointOf[at(i, j, k)];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const inside = field[at(i, j, k)] < 0;
        if (inside !== field[at(i + 1, j, k)] < 0) {
          quad(p(i, j - 1, k - 1), p(i, j, k - 1), p(i, j, k), p(i, j - 1, k), inside);
        }
        if (inside !== field[at(i, j + 1, k)] < 0) {
          quad(p(i - 1, j, k - 1), p(i - 1, j, k), p(i, j, k), p(i, j, k - 1), inside);
        }
        if (inside !== field[at(i, j, k + 1)] < 0) {
          quad(p(i - 1, j - 1, k), p(i, j - 1, k), p(i, j, k), p(i - 1, j, k), inside);
        }
      }
    }
  }

  // Normals from the slope of the distance, finer than the mesh itself
  const normals = new Float32Array(positions.length);
  const e = cell * 0.6;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const a = distance(x + e, y, z) - distance(x - e, y, z);
    const b = distance(x, y + e, z) - distance(x, y - e, z);
    const c = distance(x, y, z + e) - distance(x, y, z - e);
    const l = hypot(a, b, c) || 1;
    normals[i] = a / l;
    normals[i + 1] = b / l;
    normals[i + 2] = c / l;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

/** A mitre with a slanted cut. */
function mitre(x, y, z) {
  const r = hypot(x, z);
  const h = y - 0.8;
  const body = ellipsoid(r, h, 0, 0.142, h > 0 ? 0.235 : 0.13, 0.142);
  const u = (x - 0.05) * 0.52 + (y - 0.9) * 0.854;
  const v = (x - 0.05) * 0.854 - (y - 0.9) * 0.52;
  return cut(body, max(abs(v) - 0.013, -u - 0.075), 0.008);
}

/** The crest of the mane along the neck, from the forehead down. */
const MANE = [
  [-0.045, 0.9],
  [-0.12, 0.845],
  [-0.18, 0.76],
  [-0.212, 0.66],
  [-0.22, 0.55],
  [-0.205, 0.44],
  [-0.19, 0.35],
];
/** Distance to the crest and how far along it the nearest point lies. */
function crest(x, y) {
  let near = 9;
  let along = 0;
  let walked = 0;
  for (let i = 0; i < MANE.length - 1; i++) {
    const [ax, ay] = MANE[i];
    const [bx, by] = MANE[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const l = hypot(dx, dy);
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1);
    const e = hypot(x - ax - dx * t, y - ay - dy * t);
    if (e < near) {
      near = e;
      along = walked + l * t;
    }
    walked += l;
  }
  return [near, along];
}

/** The horse looks towards +x. */
function horse(x, y, z) {
  const s = abs(z);
  let d = capsule(x, y, z, -0.03, 0.27, -0.075, 0.5, 0.2, 0.165, 0.78); // chest and neck
  d = join(d, capsule(x, y, z, -0.075, 0.5, -0.015, 0.76, 0.16, 0.115, 0.74), 0.08);
  d = join(d, capsule(x, y, z, -0.01, 0.79, 0.2, 0.6, 0.112, 0.068, 0.8), 0.05); // skull
  d = join(d, ellipsoid(x - 0.045, y - 0.685, s - 0.035, 0.092, 0.1, 0.062), 0.035); // cheeks
  d = join(d, capsule(x, y, z, 0.19, 0.612, 0.232, 0.572, 0.066, 0.058, 0.86), 0.03); // muzzle
  d = join(d, ellipsoid(x - 0.09, y - 0.42, z, 0.1, 0.15, 0.11), 0.09);
  d = join(d, capsule(x, y, s - 0.05, -0.045, 0.86, -0.062, 0.975, 0.036, 0.008, 0.8), 0.022); // ears
  d = cut(d, capsule(x, y, s - 0.066, -0.022, 0.885, -0.05, 0.955, 0.013, 0.004), 0.012);
  // The strands of the mane run down at a slant
  const [near, along] = crest(x, y);
  const out = near * (x + y * 0.18 < -0.09 ? 1 : 0.8);
  d = join(
    d,
    hypot(near / 1.25, z / 1.05) - 0.062 + 0.0105 * (0.5 + 0.5 * sin(along * 62 + out * 48)),
    0.012,
  );
  d = join(d, capsule(x, y, s, 0.005, 0.895, 0.05, 0.82, 0.028, 0.018, 1), 0.02); // forelock
  d = join(d, ellipsoid(x - 0.072, y - 0.765, s - 0.086, 0.04, 0.016, 0.016), 0.014); // brow
  d = cut(d, ellipsoid(x - 0.077, y - 0.738, s - 0.098, 0.03, 0.022, 0.02), 0.01); // eye socket
  d = cut(d, ellipsoid(x - 0.246, y - 0.607, s - 0.042, 0.017, 0.012, 0.02), 0.012); // nostril
  d = cut(d, max(abs(y - 0.566 - (x - 0.24) * -0.42) - 0.008, 0.16 - x), 0.014); // mouth
  d = cut(d, capsule(x, y, s - 0.1, 0.02, 0.6, 0.115, 0.635, 0.012, 0.006), 0.03); // jaw
  return max(d, 0.255 - y);
}

export const bishopHead = () => surfaceNets(mitre, [-0.17, 0.65, -0.17, 0.17, 1.06, 0.17], CELL);
export const knightHead = () => surfaceNets(horse, [-0.36, 0.24, -0.24, 0.34, 1.02, 0.24], CELL);
