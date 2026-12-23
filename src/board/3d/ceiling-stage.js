/** Draws the ceiling scene at a given time: the board hangs upside down in the moonlight. */
import * as THREE from 'three';
import { mix } from '../maths.js';
import { planGame, poseAt } from './ceiling-game.js';
import { REACH, SUN, ceilingMaterials } from './ceiling-shaders.js';
import { TURN } from './figures.js';

const { PI, cos, max, min, sin, tan } = Math;

export const ramp = (from, to, x) => {
  const t = min(1, max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * @param {object} stage the scene of the 3D board
 * @param {Record<string, THREE.BufferGeometry>} meshes
 * @param {{Chess: Function, still: boolean, times: object}} o still: one picture without motion
 */
export function createCeilingStage(stage, meshes, { Chess, still, times }) {
  const { renderer } = stage;
  const { w, h } = stage.size();
  const pixels = min(w, h) < 600 ? 768 : 1024;
  const target = (size, filter) =>
    new THREE.WebGLRenderTarget(size, size, {
      minFilter: filter,
      magFilter: filter,
      generateMipmaps: false,
      stencilBuffer: false,
    });
  const depth = target(1024, THREE.NearestFilter);
  const soft = target(pixels, THREE.LinearFilter);
  const materials = ceilingMaterials(depth.texture, soft.texture, pixels);
  const { uniforms } = materials;

  const room = new THREE.Scene();
  const shade = new THREE.Scene();
  const flat = new THREE.Scene();
  const plane = new THREE.PlaneGeometry(120, 120).rotateX(-PI / 2);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materials.soften);
  quad.frustumCulled = false;
  room.add(new THREE.Mesh(plane, materials.ceiling));
  flat.add(quad);

  // One set per type for both colours. Whoever gets captured has a transparent one of his own.
  const pieces = planGame(Chess);
  const groups = [
    ...[...'prnbqk'].map((type) => pieces.filter((p) => p.type === type && !p.gone)),
    ...pieces.filter((p) => p.gone).map((p) => [p]),
  ];
  const sets = groups.map((list) => {
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 16), 16);
    const info = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    const add = (scene, material) => {
      const mesh = new THREE.InstancedMesh(meshes[list[0].type], material, 0);
      mesh.instanceMatrix = matrices;
      mesh.instanceColor = info;
      mesh.count = list.length;
      mesh.frustumCulled = false;
      scene.add(mesh);
    };
    add(room, list[0].gone ? materials.ghost : materials.piece);
    add(shade, materials.depth);
    return { list, matrices, info };
  });
  const sun = new THREE.OrthographicCamera(-SUN, SUN, SUN, -SUN, 0, REACH);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 90);
  const dummy = new THREE.Object3D();
  let shadowStale = true;

  function placePieces(t) {
    for (const { list, matrices, info } of sets) {
      list.forEach((piece, i) => {
        const { x, y, z, gone } = poseAt(piece, t, still);
        dummy.position.set(x, y, z);
        dummy.rotation.y = TURN[piece.type] ? TURN[piece.type] + (piece.white ? 0 : PI) : 0;
        dummy.scale.setScalar(gone < 1 ? 1 : 0);
        dummy.updateMatrix();
        dummy.matrix.toArray(matrices.array, i * 16);
        info.setXYZ(i, piece.white ? 1 : 0, gone, 0);
      });
      matrices.needsUpdate = info.needsUpdate = true;
    }
  }
  /** The light wanders slowly, as if something passed by outside. */
  function placeSun(progress) {
    const azimuth = mix(-0.95, -0.45, progress);
    const height = 0.58;
    uniforms.uSun.value.set(sin(azimuth) * cos(height), sin(height), cos(azimuth) * cos(height));
    sun.position.copy(uniforms.uSun.value).multiplyScalar(REACH / 2);
    sun.lookAt(0, 0, 0);
    sun.updateMatrixWorld();
    uniforms.uSunMat.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
  }
  /** Lies below the board, Black overhead, White opposite. Upside down means: rolled by 180°. */
  function placeCamera(t, progress) {
    const size = stage.size();
    const tall = size.w < size.h;
    const fov = tall ? 58 : 52;
    const k = tan((fov * PI) / 360);
    camera.fov = fov;
    camera.aspect = size.w / size.h;
    const fits = max((tall ? 8.3 : 9.4) / (2 * k * camera.aspect), 6.5 / (2 * k));
    const d = fits * mix(1.05, 0.97, progress);
    const phi = tall ? 0.68 : 0.84;
    const yaw = PI + (still ? 0.1 : mix(0.17, 0.05, progress));
    const roll = still ? 0 : mix(0.035, -0.012, progress);
    camera.position.set(sin(yaw) * sin(phi) * d, cos(phi) * d, cos(yaw) * sin(phi) * d + 0.1);
    camera.up.set(sin(roll), -1, 0);
    camera.lookAt(0, 0.25, tall ? -0.25 : -0.5);
    if (!still) {
      // The gaze rises and sinks again
      const rises = 1 - ramp(0.6, 3.4, t);
      const sinks = ramp(times.fade - 0.5, times.back + 0.3, t);
      camera.rotateX(-0.42 * rises * rises - 0.3 * sinks * sinks);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  return {
    compile: () => renderer.compile(room, camera),
    /** After the graphics card has lost its memory. */
    refresh: () => {
      shadowStale = true;
    },
    draw(t) {
      const progress = still ? 0.5 : t / times.end;
      placePieces(still ? 0 : t);
      placeSun(progress);
      uniforms.uReveal.value = still ? 1 : ramp(1.1, 3.1, t);
      placeCamera(t, progress);
      if (!still || shadowStale) {
        shadowStale = false;
        renderer.setRenderTarget(depth);
        renderer.render(shade, sun);
        renderer.setRenderTarget(soft);
        renderer.render(flat, sun);
      }
      renderer.setRenderTarget(null);
      renderer.render(room, camera);
    },
    dispose() {
      depth.dispose();
      soft.dispose();
      plane.dispose();
      quad.geometry.dispose();
      for (const key of ['piece', 'ghost', 'depth', 'soften', 'ceiling']) materials[key].dispose();
    },
  };
}
