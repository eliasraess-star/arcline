/** Light: a small studio that only shows in the reflections, and one warm lamp. */
import * as THREE from 'three';
import { linear } from './mesh-builder.js';

/** @returns {THREE.WebGLRenderTarget} the studio as an environment map */
export function renderStudio(renderer) {
  const studio = new THREE.Scene();
  const parts = [
    [new THREE.SphereGeometry(20, 32, 16), '#1a1410', 1, [0, 0, 0], THREE.BackSide],
    [new THREE.BoxGeometry(8, 0.2, 4), '#ffe6c4', 7, [0, 9, 2]],
    [new THREE.BoxGeometry(0.2, 6, 3), '#ffe6c4', 3, [-9, 4, 1]],
    [new THREE.BoxGeometry(0.2, 5, 2), '#b8c8ff', 2, [8, 3, -6]],
  ];
  const waste = [];
  for (const [geometry, colour, strength, position, side = THREE.FrontSide] of parts) {
    const color = linear(colour).multiplyScalar(strength);
    const material = new THREE.MeshBasicMaterial({ color, side });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    studio.add(mesh);
    waste.push(geometry, material);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(studio, 0.03);
  generator.dispose();
  waste.forEach((x) => x.dispose());
  return target;
}

export function createLamp(shadowSize) {
  const lamp = new THREE.SpotLight('#ffdcae', 1.6, 0, 0.6, 0.8, 1);
  lamp.position.set(-4, 9, 6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(shadowSize, shadowSize);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.012;
  lamp.shadow.camera.near = 3;
  lamp.shadow.camera.far = 26;
  return lamp;
}

/** A new size for the shadow map. The old one is freed at once. */
export function resizeShadow(lamp, size) {
  if (lamp.shadow.mapSize.x === size) return;
  lamp.shadow.mapSize.set(size, size);
  if (lamp.shadow.map) lamp.shadow.map.dispose();
  lamp.shadow.map = null;
}
