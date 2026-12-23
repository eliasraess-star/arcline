/**
 * Small shaders of their own for the ceiling scene: quick to compile, independent of the exposure and
 * the shadow map of the renderer. The ceiling is the plane y = 0, y grows into the room. Light falls
 * on it from outside, through a window, at a low angle.
 */
import * as THREE from 'three';

/** Half the edge of the shadow texture on the ceiling. */
const AREA = 7.6;
/** Half the field of view and the depth of the camera that looks from the light. */
export const SUN = 7.3;
export const REACH = 26;

const COMMON = `
#if __VERSION__ >= 300
#define TEX(s, u) textureLod(s, u, 0.)
#else
#define TEX(s, u) texture2D(s, u)
#endif
uniform vec3 uSun;
uniform sampler2D uMap;
const vec3 NIGHTC = vec3(5., 7., 11.) / 255.;
const vec3 MOON = vec3(.78, .92, 1.13);
float hash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 disc(float i, float n, float r) {
  float a = i * 2.39996323 + r * 6.2831853;
  return vec2(cos(a), sin(a)) * sqrt((i + .5) / n);
}
float unpack(vec4 v) { return 1. - dot(v, vec4(1., 1. / 255., 1. / 65025., 1. / 16581375.)); }
// Light of the window on the ceiling: a soft edge and a hint of a glazing bar
float pool(vec2 p) {
  vec2 d = normalize(uSun.xz);
  float u = dot(p, d), v = dot(p, vec2(-d.y, d.x));
  float w = 4.9 - u * .14;
  float a = (1. - smoothstep(w - 1.5, w + 1.1, abs(v)))
    * smoothstep(-7.6, -2., u) * (1. - smoothstep(3., 8.6, u));
  a *= .55 + .45 * smoothstep(0., .55, abs(v + 1.1 - u * .03));
  vec2 m = p - d * 1.6;
  return a * exp(-dot(m, m) * .036) + .02 * exp(-dot(p, p) * .012);
}
// Film curve, sRGB, and noise of about one step, so dark gradients show no bands
vec4 show(vec3 c) {
  c = max(c, 0.) * .52;
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  return vec4(NIGHTC + c * (1. - NIGHTC) + (ign(gl_FragCoord.xy) - .5) / 200., 1.);
}`;

/** instanceColor carries: is it white, and how much of it has already dissolved. */
const PIECE_VERTEX = `
varying vec3 vP, vN, vS;
varying vec2 vI;
uniform mat4 uSunMat;
void main() {
  vI = instanceColor.xy;
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.);
  vP = p.xyz;
  vN = mat3(instanceMatrix) * normal;
  vS = (uSunMat * vec4(p.xyz + normalize(vN) * .035, 1.)).xyz * .5 + .5;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const PIECE_FRAGMENT = `${COMMON}
varying vec3 vP, vN, vS;
varying vec2 vI;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), L = uSun, H = normalize(L + V);
  float r = ign(gl_FragCoord.xy), sh = 0., bias = .0012 + .0045 * (1. - clamp(dot(N, L), 0., 1.));
  for (int i = 0; i < 10; i++)
    sh += step(vS.z - bias, unpack(TEX(uMap, vS.xy + disc(float(i), 10., r) * .0055)));
  sh *= .1;
  float white = vI.x, nl = dot(N, L), nv = max(dot(N, V), 0.), nh = max(dot(N, H), 0.);
  float lit = pool(vP.xz - uSun.xz / uSun.y * vP.y);
  vec3 base = mix(vec3(.014, .016, .022), vec3(.50, .49, .45), white);
  float key = smoothstep(0., 1., nl) * sh;
  float ceil = (.5 - .5 * N.y) * exp(-vP.y * .9); // light that comes back from the ceiling
  float a = mix(.09, .13, white), q = nh * nh * (a - 1.) + 1.;
  float spec = a / (3.14159 * q * q) * smoothstep(0., .25, nl) * sh;
  float rim = pow(1. - nv, 4.) * (.35 + .65 * smoothstep(-.4, .6, nl));
  vec3 c = base * (key * 2.4 * lit + ceil * .3 * lit + .012) * MOON;
  c += MOON * lit * (spec * .05 + rim * mix(.10, .16, white) * (.3 + .7 * sh));
  // Captured pieces: first a shadow, then nothing
  gl_FragColor = show(c * (1. - smoothstep(0., .6, vI.y)));
  gl_FragColor.a = 1. - smoothstep(.3, 1., vI.y);
}`;
const DEPTH_FRAGMENT = `${COMMON}
varying vec2 vI;
void main() {
  if (ign(gl_FragCoord.xy) < vI.y) discard;
  float d = 1. - gl_FragCoord.z;
  vec4 e = fract(d * vec4(1., 255., 65025., 16581375.));
  e -= e.yzww * vec4(1. / 255., 1. / 255., 1. / 255., 0.);
  gl_FragColor = e;
}`;

const FLAT_VERTEX = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
/** Shadows on the ceiling, once per frame in a fixed size: hard at the foot, soft further away. */
const SOFT_FRAGMENT = `${COMMON}
varying vec2 vUv;
uniform mat4 uSunMat;
void main() {
  vec2 p = (vUv * 2. - 1.) * ${AREA.toFixed(2)};
  vec3 s = (uSunMat * vec4(p.x, 0., p.y, 1.)).xyz * .5 + .5;
  float r = ign(gl_FragCoord.xy), b = 0., n = 0., l = 0., z = s.z - .0006;
  for (int i = 0; i < 24; i++) {
    float d = unpack(TEX(uMap, s.xy + disc(float(i), 24., r) * .026));
    if (d < z) { b += d; n++; }
  }
  if (n < .5) { gl_FragColor = vec4(1.); return; }
  float w = clamp((s.z - b / n) * ${REACH.toFixed(1)} * .17 / ${(2 * SUN).toFixed(1)}, .0016, .03);
  for (int i = 0; i < 40; i++)
    l += step(z, unpack(TEX(uMap, s.xy + disc(float(i), 40., r) * w)));
  gl_FragColor = vec4(vec3(l / 40.), 1.);
}`;

const CEILING_VERTEX = `
varying vec3 vP;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.);
  vP = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const CEILING_FRAGMENT = `${COMMON}
varying vec3 vP;
uniform float uReveal;
float cover(float d, float w) { return smoothstep(-w, w, d); }
void main() {
  vec2 p = vP.xz;
  float grain = noise(vec3(p * 1.7, 1.)) * .5 + noise(vec3(p * 5.3, 4.)) * .3
    + noise(vec3(p * 23., 9.)) * .2; // plaster
  float e = fwidth(p.x) + fwidth(p.y) + .012;
  vec2 q = abs(fract(p) - .5), c = floor(p); // squares: edges at whole numbers
  float odd = mod(c.x + c.y, 2.);
  float dark = mix(.5, odd, cover(.5 - q.x, e * .5) * cover(.5 - q.y, e * .5));
  float edge = max(abs(p.x), abs(p.y)), in8 = 1. - cover(edge - 4., e);
  float wave = smoothstep(0., 1., uReveal * 1.9 - length(p) / 6. - grain * .35); // out of the plaster
  float tone = mix(.55, mix(.80, .10, dark), in8 * wave);
  float line = (1. - cover(abs(edge - 4.12) - .02, e * .6)) * wave; // a fine line round the board
  tone = mix(tone, .2, line * .8);
  tone *= .86 + .28 * grain;
  vec2 t = p / ${(2 * AREA).toFixed(2)} + .5;
  float sh = 1.;
  if (max(abs(p.x), abs(p.y)) < ${(AREA - 0.05).toFixed(2)}) {
    vec2 h = vec2(.75 / SOFT, -.75 / SOFT);
    sh = .25 * (TEX(uMap, t + h.xx).r + TEX(uMap, t + h.xy).r
      + TEX(uMap, t + h.yx).r + TEX(uMap, t + h.yy).r);
  }
  float lit = pool(p);
  gl_FragColor = show(tone * MOON * (lit * (sh * .9 + .03) + .003));
}`;

/**
 * @param {THREE.Texture} depth distances as seen from the light
 * @param {THREE.Texture} soft shadows on the ceiling
 * @param {number} pixels edge of the soft texture
 */
export function ceilingMaterials(depth, soft, pixels) {
  const uniforms = {
    uSun: { value: new THREE.Vector3() },
    uSunMat: { value: new THREE.Matrix4() },
    uReveal: { value: 1 },
  };
  const material = (vertexShader, fragmentShader, map, options = {}) =>
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...uniforms, uMap: { value: map } },
      toneMapped: false,
      ...options,
    });
  return {
    uniforms,
    piece: material(PIECE_VERTEX, PIECE_FRAGMENT, depth),
    ghost: material(PIECE_VERTEX, PIECE_FRAGMENT, depth, { transparent: true }),
    depth: material(PIECE_VERTEX, DEPTH_FRAGMENT, null),
    soften: material(FLAT_VERTEX, SOFT_FRAGMENT, depth, { depthTest: false, depthWrite: false }),
    ceiling: material(CEILING_VERTEX, CEILING_FRAGMENT, soft, {
      extensions: { derivatives: true },
      defines: { SOFT: pixels.toFixed(1) },
    }),
  };
}
