/** The wooden board in 3D. Loaded on its own, so browsers without WebGL never fetch three.js. */
import * as THREE from 'three';
import { Ceiling } from './ceiling.js';
import { Pieces } from './pieces.js';
import { Routes } from './routes.js';
import { Scene } from './scene.js';

export function createBoard({ container, reduced, mobile }) {
  const scene = Scene.create({ container, reduced, mobile });
  const shapes = Pieces.buildGeometries(THREE);
  return {
    flat: false,
    scene,
    pieces: Pieces.create(scene, shapes, { reduced }),
    routes: (options) => Routes.create(scene, options),
    ceiling: (options) => Ceiling.create(scene, shapes, options),
  };
}
