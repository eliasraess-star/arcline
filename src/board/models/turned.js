/**
 * Pieces from the lathe: pawn, rook, queen, king and the feet of bishop and knight.
 * One unit is one square of the board. Needed for baking only, see tools/bake-pieces.js.
 */
import * as THREE from 'three';

const SEGMENTS = 96;

/** Collects a profile of [radius, height] points. Every edge gets a tiny bevel, so light breaks cleanly. */
function profile() {
  const points = [];
  const self = {
    to(x, y) {
      points.push([x, y]);
      return self;
    },
    edge(x, y, b = 0.006) {
      points.push([x - b * 0.3, y - b], [x, y - b * 0.3], [x, y + b * 0.3], [x - b * 0.3, y + b]);
      return self;
    },
    bead(x, y, r, n = 10) {
      for (let i = 0; i <= n; i++) {
        const t = -Math.PI / 2 + (Math.PI * i) / n;
        points.push([x + Math.cos(t) * r, y + Math.sin(t) * r]);
      }
      return self;
    },
    curve(x0, y0, cx, cy, x1, y1, n = 16) {
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        points.push([
          u * u * x0 + 2 * u * t * cx + t * t * x1,
          u * u * y0 + 2 * u * t * cy + t * t * y1,
        ]);
      }
      return self;
    },
    turn() {
      const path = points.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y));
      return new THREE.LatheGeometry(path, SEGMENTS);
    },
  };
  return self;
}

/** The foot all pieces share: plinth, cove, bead, ogee. */
const foot = (width, neck, top) =>
  profile()
    .to(0, 0)
    .to(width - 0.012, 0)
    .to(width, 0.012)
    .to(width, 0.05)
    .to(width - 0.01, 0.062)
    .to(width - 0.03, 0.066)
    .bead(width - 0.038, 0.088, 0.02)
    .to(width - 0.045, 0.112)
    .curve(width - 0.05, 0.114, width - 0.075, 0.19, width - 0.15, 0.205)
    .to(width - 0.155, 0.212)
    .bead(width - 0.165, 0.226, 0.013)
    .curve(width - 0.17, 0.242, neck + 0.015, 0.29, neck, top);

const collar = (shape, y, width, neck) =>
  shape
    .curve(neck, y - 0.03, neck + 0.012, y - 0.008, width - 0.012, y - 0.006, 10)
    .edge(width, y + 0.002)
    .to(width - 0.02, y + 0.014)
    .bead(width - 0.045, y + 0.028, 0.014)
    .to(width - 0.075, y + 0.044)
    .bead(width - 0.085, y + 0.056, 0.011)
    .to(width - 0.1, y + 0.07);

export function sphere(r, x, y, z, across, down, squash = 1) {
  const ball = new THREE.SphereGeometry(r, across, down);
  if (squash !== 1) ball.scale(1, squash, 1);
  return ball.translate(x, y, z);
}

const extrude = (shape, options) =>
  new THREE.ExtrudeGeometry(shape, { bevelEnabled: true, ...options });

export function pawn() {
  const body = foot(0.33, 0.085, 0.43)
    .to(0.088, 0.44)
    .edge(0.165, 0.462)
    .to(0.15, 0.474)
    .bead(0.118, 0.486, 0.012)
    .to(0.09, 0.5)
    .curve(0.09, 0.5, 0.085, 0.51, 0.092, 0.52)
    .turn();
  closeNeck(body, 0.54);
  return [body, sphere(0.148, 0, 0.645, 0, 64, 40, 0.97)];
}

/** Shaft, cornice, eight battlements with a bevel each, a sunken platform. */
export function rook() {
  const body = foot(0.36, 0.175, 0.5)
    .curve(0.175, 0.5, 0.172, 0.58, 0.2, 0.62)
    .bead(0.2, 0.632, 0.012)
    .to(0.21, 0.648)
    .curve(0.21, 0.65, 0.225, 0.69, 0.268, 0.7)
    .edge(0.272, 0.712)
    .to(0.272, 0.775)
    .to(0.268, 0.781)
    .to(0.2, 0.781)
    .to(0.196, 0.777)
    .to(0.19, 0.735)
    .to(0, 0.728)
    .turn();
  const battlements = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    const half = 0.27;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.262, angle - half, angle + half, false);
    shape.absarc(0, 0, 0.206, angle + half, angle - half, true);
    shape.closePath();
    return extrude(shape, {
      depth: 0.085,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 3,
      curveSegments: 14,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, 0.779, 0);
  });
  return [body, ...battlements];
}

/** A chalice of a crown with nine curved points. */
function crown() {
  const cup = profile()
    .to(0.1, 0.86)
    .curve(0.1, 0.86, 0.125, 1.0, 0.225, 1.1)
    .to(0.232, 1.112)
    .to(0.224, 1.12)
    .to(0.2, 1.112)
    .curve(0.2, 1.112, 0.15, 1.075, 0, 1.07)
    .turn();
  const position = cup.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const r = Math.hypot(x, z);
    const rim =
      Math.max(0, Math.min(1, (y - 1.0) / 0.1)) * Math.max(0, Math.min(1, (r - 0.15) / 0.05));
    if (rim > 0) {
      const wave = Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 4.5)), 0.8);
      const out = 1 + rim * 0.06 * (wave - 0.4);
      position.setXYZ(i, x * out, y + rim * 0.062 * (wave - 0.55), z * out);
    }
  }
  cup.computeVertexNormals();
  smoothSeam(cup);
  return cup;
}

export function queen() {
  const dome = new THREE.SphereGeometry(0.105, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  return [
    collar(foot(0.375, 0.1, 0.735), 0.775, 0.205, 0.1)
      .to(0.1, 0.865)
      .turn(),
    crown(),
    dome.scale(1, 0.75, 1).translate(0, 1.07, 0),
    sphere(0.042, 0, 1.178, 0, 32, 24),
  ];
}

/** A taller crown with a dome, and a bevelled cross pattée. */
export function king() {
  const cross = new THREE.Shape();
  const n = 0.018;
  const w = 0.05;
  const l = 0.088;
  cross.moveTo(-n, -n);
  for (const [x, y] of [
    [-w, -l],
    [w, -l],
    [n, -n],
    [l, -w],
    [l, w],
    [n, n],
    [w, l],
    [-w, l],
    [-n, n],
    [-l, w],
    [-l, -w],
    [-n, -n],
  ]) {
    cross.lineTo(x, y);
  }
  return [
    collar(foot(0.385, 0.108, 0.795), 0.835, 0.215, 0.108)
      .to(0.108, 0.925)
      .curve(0.108, 0.925, 0.13, 1.07, 0.212, 1.155)
      .bead(0.208, 1.168, 0.012)
      .to(0.2, 1.182)
      .curve(0.2, 1.184, 0.16, 1.24, 0.05, 1.258)
      .to(0.034, 1.264)
      .bead(0.026, 1.28, 0.014)
      .to(0.02, 1.3)
      .to(0, 1.302)
      .turn(),
    extrude(cross, {
      depth: 0.026,
      bevelSize: 0.007,
      bevelThickness: 0.009,
      bevelSegments: 4,
    }).translate(0, 1.395, -0.013),
  ];
}

export function bishopBody() {
  const body = collar(foot(0.345, 0.088, 0.555), 0.592, 0.185, 0.088)
    .to(0.08, 0.69)
    .turn();
  closeNeck(body, 0.7);
  return body;
}

export const knightFoot = () =>
  foot(0.36, 0.19, 0.262)
    .to(0.21, 0.268)
    .bead(0.215, 0.281, 0.013)
    .to(0.2, 0.296)
    .to(0, 0.3)
    .turn();

/** three.js computes the normals of the first and the last column apart, which shows as a line. */
function smoothSeam(geometry) {
  const normal = geometry.attributes.normal;
  const rows = geometry.parameters.points.length;
  const last = geometry.parameters.segments * rows;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    a.fromBufferAttribute(normal, j)
      .add(b.fromBufferAttribute(normal, last + j))
      .normalize();
    normal.setXYZ(j, a.x, a.y, a.z);
    normal.setXYZ(last + j, a.x, a.y, a.z);
  }
}

/** Raises the topmost ring into the head, otherwise the board shows through a gap below it. */
function closeNeck(geometry, y) {
  const position = geometry.attributes.position;
  const rows = geometry.parameters.points.length;
  for (let i = rows - 1; i < position.count; i += rows) position.setY(i, y);
}
