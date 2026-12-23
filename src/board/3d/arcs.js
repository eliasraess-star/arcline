/** Draws paths as glowing arcs above the board, with a ring on the target square. */
import * as THREE from 'three';
import { INK, VERMILION } from '../colours.js';
import { placeOf } from '../maths.js';
import { band, flat, plain, radial } from './flat-shapes.js';
import { linear } from './mesh-builder.js';

const HEIGHT = 0.12; // where an arc begins and ends
const ON_WOOD = 0.006;
const SEGMENTS = 48;
const DOT_GAP = 0.2; // squares between two dots
const SEAM = 0.014; // dark edge around an arc, so brass can be seen on maple
const SEAM_OPACITY = 0.3; // compared with the arc
const BLACK = new THREE.Color(0, 0, 0);
const WHITE = new THREE.Color(1, 1, 1);

/** A ring with a dark seam, so it can be seen on maple as well. */
const ringShape = (inner, outer) =>
  radial([
    [inner - 0.018, BLACK, 0],
    [inner, BLACK, 0.36],
    [inner, WHITE, 1],
    [outer, WHITE, 1],
    [outer, BLACK, 0.36],
    [outer + 0.018, BLACK, 0],
  ]);

const point = (square) => {
  const { x, z } = placeOf(square);
  return new THREE.Vector3(x, HEIGHT, z);
};

/** Small balls along the curve. */
function dots(curve, radius) {
  const count = Math.max(3, Math.round(curve.getLength() / DOT_GAP));
  const ball = new THREE.SphereGeometry(radius, 8, 6);
  const { array } = ball.attributes.position;
  const corners = array.length / 3;
  const positions = new Float32Array(array.length * count);
  const index = [];
  for (let i = 0; i < count; i++) {
    const at = curve.getPointAt((i + 0.5) / count);
    for (let k = 0; k < corners; k++) {
      const to = (i * corners + k) * 3;
      positions[to] = array[k * 3] + at.x;
      positions[to + 1] = array[k * 3 + 1] + at.y;
      positions[to + 2] = array[k * 3 + 2] + at.z;
    }
    for (const c of ball.index.array) index.push(c + i * corners);
  }
  ball.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return { geometry, pieces: count, step: ball.index.count };
}
function tube(curve, radius, thick) {
  const sides = thick ? 12 : 8;
  const geometry = new THREE.TubeGeometry(curve, SEGMENTS, radius, sides, false);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  return { geometry, pieces: SEGMENTS, step: sides * 6 };
}

/** @param {THREE.Scene} scene */
export function createArcs(scene) {
  const group = new THREE.Group();
  group.name = 'routes';
  scene.add(group);
  const rings = { free: ringShape(0.272, 0.302), taken: ringShape(0.42, 0.452) };
  keepShaders(group);
  const add = (geometry, material, order) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  };

  return {
    /**
     * @param {object} route
     * @param {ReturnType<import('../meaning.js').lookOf>} look
     * @param {{rank: number, ring: boolean}} o rank: 0 lies on top. ring: false if another path
     *   already marks the target
     */
    create(route, look, { rank, ring }) {
      const from = point(route.from);
      const to = point(route.to);
      const top = from.clone().add(to).multiplyScalar(0.5);
      top.y = 0.3 + from.distanceTo(to) * 0.22;
      const curve = new THREE.QuadraticBezierCurve3(from, top, to);
      const color = linear(look.colour);
      const order = 100 - rank;
      const shape = (radius) =>
        look.dotted ? dots(curve, radius) : tube(curve, radius, radius > 0.045);
      const line = shape(look.radius);
      const edge = shape(look.radius + SEAM);
      const arc = add(line.geometry, plain({ color }), order);
      const seam = add(edge.geometry, plain({ color: linear(INK) }), order - 0.25);
      const meshes = [arc, seam];
      let target = null;
      let shine = null;
      if (ring) {
        const captures = /c/.test((route.move && route.move.flags) || '');
        target = add(
          captures ? rings.taken : rings.free,
          flat({ color, opacity: 0 }),
          look.first ? 11 : 10,
        );
        target.position.set(to.x, ON_WOOD, to.z);
        meshes.push(target);
      }
      if (look.colour === VERMILION) {
        shine = add(band(from, to, ON_WOOD - 0.001), flat({ color, opacity: 0 }), 5);
        meshes.push(shine);
      }
      return {
        /** Place at t = 0 (start) to 1 (target), for the labels. */
        pointAt: (t) => curve.getPoint(t),
        /**
         * @param {object} s
         * @param {number} s.grown 0 to 1, how much of the arc is there
         * @param {number} s.opacity
         * @param {boolean} s.raised above the other arcs
         * @param {number} s.ring 0 to 1, how far the ring has appeared
         * @param {number} s.ringOpacity
         * @param {number} s.shine opacity of the light on the wood
         */
        draw({ grown, opacity, raised, ring: shown, ringOpacity, shine: light }) {
          const pieces = Math.round(grown * line.pieces);
          arc.visible = seam.visible = pieces > 0;
          arc.geometry.setDrawRange(0, pieces * line.step);
          seam.geometry.setDrawRange(0, pieces * edge.step);
          arc.material.opacity = opacity;
          seam.material.opacity = opacity * SEAM_OPACITY;
          arc.renderOrder = raised ? 99.5 : order;
          if (target) {
            target.visible = shown > 0;
            target.scale.setScalar(0.7 + 0.3 * shown);
            target.material.opacity = ringOpacity;
          }
          if (shine) {
            shine.visible = pieces > 0;
            shine.geometry.setDrawRange(0, Math.round(grown * band.rows) * band.step);
            shine.material.opacity = light;
          }
        },
        dispose() {
          for (const mesh of meshes) {
            group.remove(mesh);
            if (mesh !== target) mesh.geometry.dispose();
            mesh.material.dispose();
          }
        },
      };
    },
  };
}

/**
 * Empty triangles keep the two shader programs alive. Otherwise they would be compiled again after
 * every dispose(), and every move would begin with a hitch.
 */
function keepShaders(group) {
  const empty = new THREE.BufferGeometry();
  empty.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  const colour = empty.clone();
  colour.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 4));
  for (const [geometry, material] of [
    [empty, plain()],
    [colour, flat()],
  ]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.name = 'keeper';
    group.add(mesh);
  }
}
