/** Marks of a selection: a ring around the piece, dots on free squares, discs under captures. */
import * as THREE from 'three';
import { INK, IVORY } from '../colours.js';
import { placeOf } from '../maths.js';
import { flat, radial } from './flat-shapes.js';
import { linear } from './mesh-builder.js';

const ON_WOOD = 0.004;
/** Marks lie on their own layer, which the camera of the postcard does not see. */
export const MARK_LAYER = 1;

/** Ivory with a dark seam outside, so it stands on maple as well. */
function shapes() {
  const ivory = linear(IVORY);
  const ink = linear(INK);
  return {
    ring: radial(
      [
        [0.37, ink, 0],
        [0.405, ink, 0.45],
        [0.405, ivory, 1],
        [0.45, ivory, 1],
        [0.45, ink, 0.45],
        [0.5, ink, 0],
      ],
      80,
    ),
    dot: radial(
      [
        [0, ivory, 1],
        [0.115, ivory, 1],
        [0.115, ink, 0.5],
        [0.19, ink, 0],
      ],
      40,
    ),
    disc: radial(
      [
        [0, ivory, 0.5],
        [0.44, ivory, 0.5],
        [0.452, ivory, 0.95],
        [0.47, ivory, 0.95],
        [0.47, ink, 0.4],
        [0.5, ink, 0],
      ],
      80,
    ),
  };
}

export function createMarks(scene) {
  const group = new THREE.Group();
  group.name = 'marks';
  scene.add(group);
  const shape = shapes();
  const material = flat();
  const add = (geometry, square, order) => {
    const { x, z } = placeOf(square);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, ON_WOOD, z);
    mesh.renderOrder = order;
    mesh.layers.set(MARK_LAYER);
    group.add(mesh);
  };
  return {
    /** @param {{sq: string, capture: boolean}[]} targets */
    show(square, targets) {
      group.clear();
      for (const t of targets) add(t.capture ? shape.disc : shape.dot, t.sq, 7);
      add(shape.ring, square, 8);
    },
    clear: () => group.clear(),
    draw(shown) {
      material.opacity = shown;
      for (const mesh of group.children) mesh.scale.setScalar(0.8 + 0.2 * shown);
    },
  };
}
