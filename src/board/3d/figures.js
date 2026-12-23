/** The pieces in 3D: boxwood and ebony, one mesh each, and which of them a ray meets. */
import * as THREE from 'three';
import { BOXWOOD, EBONY } from '../colours.js';
import { FLOOR } from './fit.js';
import { linear } from './mesh-builder.js';
import { readMeshes } from './meshes.js';

const WOOD = {
  w: { hex: BOXWOOD, roughness: 0.36 },
  b: { hex: EBONY, roughness: 0.3 },
};
/** Knight and bishop stand at an angle, black ones look the other way. */
export const TURN = { n: 0.75, b: 0.75 };
const TAKEN = 0.8;
const ROW = 8;
/** The first row of captured pieces, and the steps between rows and pieces. */
const TRAY = { near: 5.3, start: -3.5, row: 0.74, step: 0.74 };

/** Rough shape per type: cylinders [radius, height] for foot and body. */
const BODY = {
  p: [
    [0.33, 0.24],
    [0.17, 0.8],
  ],
  r: [
    [0.36, 0.24],
    [0.28, 0.88],
  ],
  n: [
    [0.36, 0.3],
    [0.3, 1],
  ],
  b: [
    [0.345, 0.24],
    [0.19, 1.1],
  ],
  q: [
    [0.375, 0.24],
    [0.24, 1.23],
  ],
  k: [
    [0.385, 0.24],
    [0.225, 1.5],
  ],
};
/** Heads, [height of the middle, radius]: no label should cover those of one's own pieces. */
export const HEAD = {
  p: [0.65, 0.15],
  n: [0.78, 0.2],
  b: [0.86, 0.15],
  r: [0.74, 0.22],
  q: [1.05, 0.2],
  k: [1.15, 0.2],
};

/** Distance along a ray to an upright cylinder, side and lid, or Infinity. */
function cylinderDistance(origin, direction, base, r, height) {
  const x = origin.x - base.x;
  const y = origin.y - base.y;
  const z = origin.z - base.z;
  const { x: dx, y: dy, z: dz } = direction;
  let best = Infinity;
  if (dy < 0) {
    const t = (height - y) / dy;
    if (t >= 0 && (x + t * dx) ** 2 + (z + t * dz) ** 2 <= r * r) best = t;
  }
  const a = dx * dx + dz * dz;
  const b = x * dx + z * dz;
  const root = b * b - a * (x * x + z * z - r * r);
  if (a > 1e-9 && root >= 0) {
    const t = (-b - Math.sqrt(root)) / a;
    const at = y + t * dy;
    if (t >= 0 && at >= 0 && at <= height && t < best) best = t;
  }
  return best;
}

/** @param {() => boolean} ahead captured pieces stand in front and behind, not left and right */
export function createFigures({ ahead }) {
  const group = new THREE.Group();
  group.name = 'pieces';
  const meshes = readMeshes();
  const material = {};
  for (const [color, { hex, roughness }] of Object.entries(WOOD)) {
    material[color] = new THREE.MeshPhysicalMaterial({
      color: linear(hex),
      roughness,
      metalness: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.7,
    });
  }

  return {
    group,
    meshes,
    takenScale: TAKEN,
    rookSwing: 1,
    create(color, type) {
      const mesh = new THREE.Mesh(meshes[type], material[color]);
      mesh.name = color + type;
      mesh.castShadow = mesh.receiveShadow = true;
      if (TURN[type]) mesh.rotation.y = TURN[type] + (color === 'b' ? Math.PI : 0);
      return { color, type, mesh };
    },
    show: ({ mesh }) => group.add(mesh),
    hide: ({ mesh }) => group.remove(mesh),
    place({ mesh }, { x, y, z, scale }) {
      mesh.position.set(x, y, z);
      mesh.visible = scale > 0.001;
      mesh.scale.setScalar(Math.max(scale, 0.001));
    },
    slot(color, i) {
      const out = TRAY.near + Math.floor(i / ROW) * TRAY.row;
      const along = TRAY.start + (i % ROW) * TRAY.step;
      if (ahead()) return { x: along, y: FLOOR, z: color === 'b' ? out : -out };
      return { x: color === 'w' ? out : -out, y: FLOOR, z: along };
    },
    /**
     * The first piece a ray meets. exact: only if it goes through the piece that is seen, not just
     * close by. The cylinders choose first, the mesh decides.
     * @returns {string|null} its square
     */
    pick(raycaster, entries, exact) {
      const { origin, direction } = raycaster.ray;
      let best = null;
      let nearest = Infinity;
      for (const [square, { type, mesh }] of entries) {
        let distance = Math.min(
          ...BODY[type].map(([r, h]) => cylinderDistance(origin, direction, mesh.position, r, h)),
        );
        if (exact && distance < Infinity) {
          const hit = raycaster.intersectObject(mesh)[0];
          distance = hit ? hit.distance : Infinity;
        }
        if (distance < nearest) {
          nearest = distance;
          best = square;
        }
      }
      return best;
    },
  };
}
