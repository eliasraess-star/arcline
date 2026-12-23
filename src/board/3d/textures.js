/**
 * Textures painted on a canvas. The canvas is given back as soon as the graphics card has its copy,
 * and painted again if the card loses it.
 */
import * as THREE from 'three';

export function createTextures(anisotropy) {
  const all = [];
  return {
    /** @param {() => HTMLCanvasElement} paint */
    painted(paint, { repeat = false } = {}) {
      const texture = new THREE.Texture();
      texture.encoding = THREE.sRGBEncoding;
      texture.anisotropy = anisotropy;
      if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repaint = () => {
        texture.image = paint();
        texture.needsUpdate = true;
      };
      texture.onUpdate = () => {
        texture.image.width = texture.image.height = 0;
      };
      texture.repaint();
      all.push(texture);
      return texture;
    },
    repaintAll: () => all.forEach((texture) => texture.repaint()),
  };
}
