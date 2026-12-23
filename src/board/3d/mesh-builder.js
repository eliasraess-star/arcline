/** Collects corners and faces with a tone per corner. */
import * as THREE from 'three';

export function meshBuilder() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const tones = [];
  const index = [];
  return {
    corner(x, y, z, nx, ny, nz, u, v, tone = 1) {
      positions.push(x, y, z);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
      tones.push(tone, tone, tone);
      return positions.length / 3 - 1;
    },
    quad(a, b, c, d) {
      index.push(a, b, c, a, c, d);
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
      g.setIndex(index);
      return g;
    },
  };
}

/** Colour factors for the materials; hexadecimal colours are given in sRGB. */
export const linear = (hex) => new THREE.Color(hex).convertSRGBToLinear();
