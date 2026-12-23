/** A still picture of the board for the postcard, from a camera of its own. */
import * as THREE from 'three';
import { paintBackdrop } from '../backdrop.js';
import { focalLength, orbit } from './camera.js';
import { ONE_ROW } from '../pieces.js';
import { HULL, fit, trays } from './fit.js';

const PHI = 0.74;

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {THREE.Scene} o.scene
 * @param {(dist: number) => void} o.setFog
 * @param {number} o.finest pixels per pixel, smoothed when the picture is made smaller
 * @param {number} o.room beside the frame for captured pieces
 */
export function takeSnapshot({ renderer, scene, setFog, finest, room }, { width, height }) {
  const picture = document.createElement('canvas');
  picture.width = width;
  picture.height = height;
  const g = picture.getContext('2d');
  g.imageSmoothingQuality = 'high';
  paintBackdrop(g, width, height);

  const camera = new THREE.PerspectiveCamera(30, width / height, 0.5, 120);
  const pad = height * 0.045;
  const focal = focalLength(camera, height);
  // There is always space for one row of captured pieces, but not for a second one
  const points = room > ONE_ROW ? HULL.concat(trays(room, false)) : HULL;
  const best = fit(points, 0, PHI, focal, width - 2 * pad, height - 2 * pad);
  orbit(camera, 0, PHI, best.dist);
  camera.setViewOffset(width, height, best.x, best.y, width, height);

  setFog(best.dist);
  const over = Math.min(finest, renderer.capabilities.maxTextureSize / Math.max(width, height));
  renderer.setPixelRatio(over);
  renderer.setSize(width, height, false);
  renderer.render(scene, camera);
  g.drawImage(renderer.domElement, 0, 0, width, height);
  return picture;
}
