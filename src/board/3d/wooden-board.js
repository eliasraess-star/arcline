/** The board itself: 64 squares, brass inlay, frame and letters. */
import * as THREE from 'three';
import { BRASS } from '../colours.js';
import { designOf } from '../designs.js';
import { mix, seeded } from '../maths.js';
import { paintWood } from '../wood.js';
import { EDGE, FLOOR } from './fit.js';
import { linear, meshBuilder } from './mesh-builder.js';

const { cos, hypot, max, min, round, sin } = Math;

const INNER = 4.042; // where the frame begins
const TOP = -0.02; // height of the frame
const HALF = 0.5;
const BEVEL = 0.008;
const DROP = 0.005;
const THICK = 0.06;
const CUT = 0.34; // part of the picture one square shows
const LETTERS = ['abcdefgh', '12345678']; // at the bottom and on the left, as White sees them

/** 32 squares of one colour in a single mesh, each with a hairline bevel and its own piece of wood. */
function squares(dark, seed) {
  const mesh = meshBuilder();
  const random = seeded(seed);
  for (let file = 0; file < 8; file++) {
    for (let rank = 0; rank < 8; rank++) {
      if (((file + rank) % 2 === 0) !== dark) continue; // a1 is dark
      const cx = file - 3.5;
      const cz = 3.5 - rank;
      const u = random();
      const v = random();
      const flipU = random() < 0.5 ? -1 : 1;
      const flipV = random() < 0.5 ? -1 : 1;
      const tone = 0.93 + random() * 0.13;
      // The grain runs across light squares and along dark ones
      const corner = (x, y, z, nx, ny, nz) => {
        const along = dark ? z : x;
        const across = dark ? x : z;
        const s = u + along * flipU * CUT;
        const t = v + across * flipV * CUT;
        return mesh.corner(cx + x, y, cz + z, nx, ny, nz, s, t, tone);
      };
      const inner = HALF - BEVEL;
      const corners = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ];
      mesh.quad(...corners.map(([a, b]) => corner(a * inner, 0, b * inner, 0, 1, 0)));
      corners.forEach(([a, b], i) => {
        const [c, d] = corners[(i + 1) % 4];
        const nx = (a + c) / 2;
        const nz = (b + d) / 2;
        const s = 0.6;
        const t = 0.8;
        // Bevel, then side
        mesh.quad(
          corner(a * HALF, -DROP, b * HALF, nx * s, t, nz * s),
          corner(c * HALF, -DROP, d * HALF, nx * s, t, nz * s),
          corner(c * inner, 0, d * inner, nx * s, t, nz * s),
          corner(a * inner, 0, b * inner, nx * s, t, nz * s),
        );
        mesh.quad(
          corner(a * HALF, -THICK, b * HALF, nx, 0, nz),
          corner(c * HALF, -THICK, d * HALF, nx, 0, nz),
          corner(c * HALF, -DROP, d * HALF, nx, 0, nz),
          corner(a * HALF, -DROP, b * HALF, nx, 0, nz),
        );
      });
    }
  }
  return mesh.geometry();
}

/**
 * Pulls a profile of [distance from the middle, height] around four sides, with mitred corners.
 * Every group of points is shaded smoothly in itself.
 */
function moulding(groups, scale, seed) {
  const mesh = meshBuilder();
  const random = seeded(seed);
  for (let side = 0; side < 4; side++) {
    const ca = round(cos((side * Math.PI) / 2));
    const sa = round(sin((side * Math.PI) / 2));
    const u = random();
    const v = random();
    const tone = 0.96 + random() * 0.08;
    let walked = 0;
    const put = (d, y, end, nd, ny, across) => {
      const x = end * d;
      return mesh.corner(
        x * ca + d * sa,
        y,
        -x * sa + d * ca,
        nd * sa,
        ny,
        nd * ca,
        u + x * scale,
        v + across * scale,
        tone,
      );
    };
    for (const group of groups) {
      let before = null;
      group.forEach(([d, y], i) => {
        if (i) walked += hypot(d - group[i - 1][0], y - group[i - 1][1]);
        const a = group[max(0, i - 1)];
        const b = group[min(group.length - 1, i + 1)];
        const td = b[0] - a[0];
        const ty = b[1] - a[1];
        const length = hypot(td, ty) || 1;
        const nd = -ty / length;
        const ny = td / length;
        const left = put(d, y, -1, nd, ny, walked);
        const right = put(d, y, 1, nd, ny, walked);
        if (before) mesh.quad(left, right, before[1], before[0]);
        before = [left, right];
      });
    }
  }
  return mesh.geometry();
}

const arc = (cd, cy, r, from, to, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(from, to, i / n);
    return [cd + cos(a) * r, cy + sin(a) * r];
  });

const FRAME_PROFILE = [
  [[INNER, TOP], [4.54, TOP], ...arc(4.54, TOP - 0.022, 0.022, Math.PI / 2, 0, 5).slice(1)],
  [
    [4.562, TOP - 0.022],
    [4.566, TOP - 0.05],
  ],
  arc(4.7, -0.07, 0.134, Math.PI, Math.PI * 1.42, 9), // the cove catches the lamp in front
  [
    [4.668, -0.2],
    [4.69, -0.202],
    [4.7, -0.214],
    [EDGE, FLOOR + 0.022],
  ],
  [
    [EDGE, FLOOR + 0.022],
    [EDGE - 0.016, FLOOR],
  ],
];
const INLAY_PROFILE = [
  [
    [3.996, -0.012],
    [INNER, -0.012],
  ],
  [
    [INNER, -0.012],
    [INNER, -0.03],
  ],
];

/** Letters or numbers along one side. `size` is the width of one square in pixels. */
function paintLetters(text, upright, size) {
  const canvas = document.createElement('canvas');
  canvas.width = upright ? size * 0.5 : size * 8;
  canvas.height = upright ? size * 8 : size * 0.5;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `italic 400 ${size * 0.29}px Newsreader, Georgia, serif`;
  [...text].forEach((letter, i) => {
    if (upright) g.fillText(letter, canvas.width / 2, (7.5 - i) * size + size * 0.095);
    else g.fillText(letter, (i + 0.5) * size, canvas.height / 2 + size * 0.08);
  });
  return canvas;
}

/**
 * @param {object} o
 * @param {ReturnType<import('./textures.js').createTextures>} o.textures
 * @param {{wood: number, letters: number}} o.pixels sizes of the pictures
 * @param {string} [o.design] see designs.js
 */
export function createWoodenBoard({ textures, pixels, design }) {
  let woods = designOf(design);
  const group = new THREE.Group();
  group.name = 'board';
  const add = (geometry, material, castShadow = false) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow;
    group.add(mesh);
    return mesh;
  };
  // The warm lamp and the film curve pull wood into the red. The colour factors take it back.
  const covers = {};
  const polished = (kind, options) => {
    const paint = () => paintWood(pixels.wood, woods[kind].wood);
    covers[kind] = new THREE.MeshPhysicalMaterial({
      map: textures.painted(paint, { repeat: true }),
      color: new THREE.Color(...woods[kind].lamp),
      vertexColors: true,
      reflectivity: 0.32,
      ...options,
    });
    return covers[kind];
  };

  add(squares(false, 5), polished('light', { roughness: 0.52, envMapIntensity: 0.6 }));
  add(squares(true, 9), polished('dark', { roughness: 0.5, envMapIntensity: 0.7 }));
  add(
    moulding(FRAME_PROFILE, 0.2, 3),
    polished('frame', {
      roughness: 0.44,
      reflectivity: 0.34,
      envMapIntensity: 0.75,
    }),
    true,
  ).name = 'frame';
  // Closes the shadow of the frame up to its edge, otherwise light seeps onto the table there
  add(
    new THREE.PlaneGeometry(9.2, 9.2).rotateX(-Math.PI / 2).translate(0, -0.05, 0),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false }),
    true,
  ).name = 'caster';
  add(
    moulding(INLAY_PROFILE, 0.2, 4),
    new THREE.MeshStandardMaterial({
      color: linear(BRASS).multiply(new THREE.Color(0.92, 1, 1.25)),
      metalness: 1,
      roughness: 0.42,
      envMapIntensity: 1.1,
    }),
  );

  const letters = LETTERS.map((text, i) => {
    const upright = i === 1;
    const map = textures.painted(() => paintLetters(text, upright, pixels.letters));
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(upright ? 0.5 : 8, upright ? 8 : 0.5),
      new THREE.MeshBasicMaterial({
        map,
        color: linear(BRASS),
        transparent: true,
        opacity: 0.6,
        toneMapped: false,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(upright ? -4.3 : 0, TOP + 0.0015, upright ? 0 : 4.3);
    group.add(mesh);
    return map;
  });

  return {
    group,
    /** Another design: the same meshes with other wood. */
    dress(id) {
      if (designOf(id) === woods) return;
      woods = designOf(id);
      for (const [kind, { map, color }] of Object.entries(covers)) {
        color.setRGB(...woods[kind].lamp);
        map.repaint();
      }
    },
    /** Once the font has arrived. */
    repaintLetters: () => letters.forEach((map) => map.repaint()),
  };
}
