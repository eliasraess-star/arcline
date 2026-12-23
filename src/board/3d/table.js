/** The table: wide planks across the view. It reaches into the fog and only dissolves there. */
import * as THREE from 'three';
import { seeded } from '../maths.js';
import { WOODS, paintWood } from '../wood.js';
import { EDGE, FLOOR } from './fit.js';
import { meshBuilder } from './mesh-builder.js';

const PLANK = 2.36;
const REACH = 60;

function planks() {
  const mesh = meshBuilder();
  const random = seeded(61);
  for (let k = -26; k < 26; k++) {
    const z = k * PLANK + 0.7;
    const u = random();
    const v = random();
    const flip = random() < 0.5 ? -1 : 1;
    const tone = 0.8 + random() * 0.34;
    const corner = (x, y) =>
      mesh.corner(x, y, 0, 0, 0, 1, u + (flip * x) / 9, v + (y - z) / 6.5, tone);
    mesh.quad(
      corner(-REACH, z),
      corner(REACH, z),
      corner(REACH, z + PLANK),
      corner(-REACH, z + PLANK),
    );
  }
  return mesh.geometry();
}

const GLSL = {
  vertexHead: '#include <common>\nvarying vec2 vTable;',
  fragmentHead:
    '#include <common>\nvarying vec2 vTable;\nuniform vec4 uTray;\nuniform float uTrayLight;',
  vertexBody: '#include <begin_vertex>\nvTable = position.xy;',
  /* Contact shadow at the frame, dark joints between planks that get lost in the distance, fog */
  shade: `#include <map_fragment>
    vec2 tq = abs(vTable) - vec2(${EDGE.toFixed(2)});
    float td = length(max(tq, 0.)) + min(max(tq.x, tq.y), 0.);
    float shade = mix(.4, 1., smoothstep(-.06, .42, td));
    float jd = abs(fract((vTable.y - .7) / ${PLANK.toFixed(2)} + .5) - .5) * ${PLANK.toFixed(2)};
    float jw = fwidth(vTable.y);
    shade *= 1. - .72 * (1. - smoothstep(.008, .022 + jw, jd)) * min(1., .03 / max(jw, .0001));
    diffuseColor.rgb *= shade;
    diffuseColor.a *= 1. - smoothstep(mix(fogNear, fogFar, .45), fogFar, fogDepth);`,
  /* A wide, soft circle of light, and a small one under captured dark pieces */
  glow: `#include <emissivemap_fragment>
    vec2 tray = max(abs(vTable - uTray.xy) - uTray.zw, 0.);
    totalEmissiveRadiance *= shade * vColor * (1.35 + 1.75 * exp(-pow(length(vTable) / 11.5, 2.))
      + 4.2 * uTrayLight * exp(-dot(tray, tray) / .42));`,
};

/** @param {{uniforms: object}} trayLight see tray-light.js */
export function createTable({ textures, pixels, trayLight }) {
  const map = textures.painted(() => paintWood(pixels, WOODS.table), { repeat: true });
  // The light in the dark parts comes from the grain itself, not from the surroundings: the 8 bit
  // steps of the environment map would leave coloured patches there
  const material = new THREE.MeshPhysicalMaterial({
    map,
    vertexColors: true,
    reflectivity: 0.25,
    color: new THREE.Color(1.04, 1.24, 1.5),
    emissive: new THREE.Color(0.5, 0.56, 0.68),
    emissiveMap: map,
    roughness: 0.6,
    envMapIntensity: 0,
    transparent: true,
    depthWrite: false,
    dithering: true,
  });
  material.extensions = { derivatives: true };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, trayLight.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', GLSL.vertexHead)
      .replace('#include <begin_vertex>', GLSL.vertexBody);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', GLSL.fragmentHead)
      .replace('#include <map_fragment>', GLSL.shade)
      .replace('#include <emissivemap_fragment>', GLSL.glow);
  };
  const mesh = new THREE.Mesh(planks(), material);
  mesh.name = 'table';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = FLOOR;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}
