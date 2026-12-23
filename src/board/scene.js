/* Szene: Renderer, Licht, Brett, Tisch, Kamera, Zeiger, Bildschleife, Schnappschuss. three.js r128 */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const { min, max, abs, sin, cos, tan, exp, pow, hypot, round, floor } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

const C = {
  bg: '#120d09',
  maple: '#d8bd90',
  walnut: '#452b1e',
  frame: '#3a2419',
  table: '#3a281c',
  brass: '#e9c98f',
};
const FOV = { wide: 32, tall: 38 };
const POLAR = { wide: 0.82, tall: 0.66 };
const POLAR_MIN = 0.32;
const POLAR_MAX = 1.25;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.5;
const DAMP = 0.09;
const SWAY = 0.05;
const SWAY_AFTER = 4000;
const SWAY_PERIOD = 17000;
const TAP = 7;
const LULL = 25000;
const FADE = 6000; // danach klingen Schwanken und Pulsieren aus, dann steht das Bild
const SOFT = 30;
const NAP = 250;
const LEAN = 48; // Abstände in ms: ruhige Bewegung, Blick im Stillstand, Schatten auf schwachen Geräten
const PIXELS = 2.2e6; // so viele Bildpunkte darf eine kleine Fläche haben, um über Pixelverhältnis 2 zu gehen
const EDGE = 4.7;
const FLOOR = -0.36; // halbe Rahmenbreite, Tischhöhe

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --- Holz ---------------------------------------------------------------- */
// Maserung läuft entlang x. Alle Wellen haben ganzzahlige Perioden, die Textur ist also in beide Richtungen kachelbar.
function woodCanvas(size, o) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(o.seed);
  const waves = [];
  for (let i = 0; i < 6; i++) {
    const kx = 1 + floor(r() * (i < 3 ? 2 : 5));
    const ky = floor(r() * 4) - 1;
    waves.push([kx, ky, r() * TAU, o.wave * (i < 3 ? 1 : 0.32) * (0.5 + r() * 0.6)]);
  }
  const bend = (u, v) => {
    let d = 0;
    for (const [kx, ky, p, a] of waves) d += sin((u * kx + v * ky) * TAU + p) * a;
    return d;
  }; // gemeinsame Welle: Nachbarfasern bleiben parallel
  g.fillStyle = o.base;
  g.fillRect(0, 0, size, size);
  const N = 48;
  // Die Wellen je Stützstelle vorab, sonst steckt hier fast die ganze Zeit im Sinus: sin(a+b)=sin a·cos b+cos a·sin b
  const step = waves.map(([kx]) =>
    Array.from({ length: N + 1 }, (_, i) => [cos((i / N) * kx * TAU), sin((i / N) * kx * TAU)]),
  );
  const ys = new Float64Array(N + 1);
  const line = (v, w, col, al, wob) => {
    g.globalAlpha = al;
    g.strokeStyle = col;
    g.lineWidth = w;
    const p = r() * TAU;
    const k = 2 + floor(r() * 3);
    ys.fill(v);
    waves.forEach(([, ky, q, a], j) => {
      const s = sin(v * ky * TAU + q) * a;
      const c = cos(v * ky * TAU + q) * a;
      const t = step[j];
      for (let i = 0; i <= N; i++) ys[i] += s * t[i][0] + c * t[i][1];
    });
    for (let i = 0; i <= N; i++) ys[i] += sin((i / N) * k * TAU + p) * wob;
    for (const s of [-1, 0, 1]) {
      if (v + s < -0.12 || v + s > 1.12) continue;
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = (i / N) * size;
        const y = (ys[i] + s) * size;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  };
  // breite, weiche Jahresringe
  for (let i = 0; i < o.bands; i++) {
    line(r(), size * (0.012 + r() * 0.05), r() < 0.55 ? o.dark : o.light, 0.03 + r() * 0.05, 0.002);
  }
  // Ringkanten: aussen scharf, nach innen auslaufend
  for (let i = 0; i < o.rings; i++) {
    const v = r();
    for (let j = 0; j < 4; j++) {
      line(v + j * 0.0022, size * 0.0026, o.dark, 0.12 - j * 0.026, 0.0004);
    }
  }
  // viele dünne Fasern, 3 bis 12 % Deckkraft
  for (let i = 0; i < o.lines; i++) {
    line(
      r(),
      size * (0.0006 + r() * 0.0016),
      r() < 0.68 ? o.dark : o.light,
      0.03 + r() * 0.09,
      0.0012,
    );
  }
  // Poren: kurze Striche in Faserrichtung
  for (let i = 0; i < o.pores; i++) {
    const u = r();
    const v = r();
    const l = 0.006 + r() * 0.02;
    g.globalAlpha = 0.05 + r() * 0.07;
    g.strokeStyle = o.pore;
    g.lineWidth = size * (0.0006 + r() * 0.0007);
    const y = (v + bend(u, v)) * size;
    g.beginPath();
    g.moveTo(u * size, y);
    g.lineTo((u + l) * size, (v + bend(u + l, v)) * size);
    g.stroke();
  }
  g.globalAlpha = 1;
  return c;
}

const MAPLE = {
  base: C.maple,
  dark: '#8a6238',
  light: '#f3e2bd',
  pore: '#a07c50',
  seed: 11,
  wave: 0.009,
  bands: 34,
  rings: 9,
  lines: 420,
  pores: 500,
};
const WALNUT = {
  base: C.walnut,
  dark: '#1a0e08',
  light: '#7a5439',
  pore: '#120904',
  seed: 29,
  wave: 0.01,
  bands: 40,
  rings: 16,
  lines: 460,
  pores: 2400,
};
const FRAME = {
  base: C.frame,
  dark: '#140a06',
  light: '#6d4a33',
  pore: '#0e0703',
  seed: 47,
  wave: 0.009,
  bands: 36,
  rings: 14,
  lines: 460,
  pores: 2400,
};
const TABLE = {
  base: C.table,
  dark: '#1c110b',
  light: '#543c2b',
  pore: '#0a0503',
  seed: 83,
  wave: 0.009,
  bands: 30,
  rings: 16,
  lines: 560,
  pores: 2600,
};

/* --- Geometrie ----------------------------------------------------------- */
function mesh3(T) {
  const p = [];
  const n = [];
  const u = [];
  const c = [];
  const ix = [];
  return {
    p,
    n,
    u,
    c,
    ix,
    v(x, y, z, nx, ny, nz, s, t, k = 1) {
      p.push(x, y, z);
      n.push(nx, ny, nz);
      u.push(s, t);
      c.push(k, k, k);
      return p.length / 3 - 1;
    },
    quad(a, b, d, e) {
      ix.push(a, b, d, a, d, e);
    },
    geo() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
      g.setIndex(ix);
      return g;
    },
  };
}

// 32 Felder einer Farbe als ein Netz: 1 × .06 × 1, Oberkante y=0, haarfeine Fase, eigener Ausschnitt je Feld
function squares(T, dark, seed) {
  const m = mesh3(T);
  const r = rng(seed);
  const H = 0.5;
  const B = 0.008;
  const D = 0.005;
  const W = 0.34;
  for (let f = 0; f < 8; f++) {
    for (let k = 0; k < 8; k++) {
      if (((f + k) % 2 === 0) !== dark) continue; // a1 ist dunkel
      const cx = f - 3.5;
      const cz = 3.5 - k;
      const ou = r();
      const ov = r();
      const fu = r() < 0.5 ? -1 : 1;
      const fv = r() < 0.5 ? -1 : 1;
      const tone = 0.93 + r() * 0.13;
      const uv = (x, z) => {
        const a = dark ? z : x;
        const b = dark ? x : z;
        return [ou + a * fu * W, ov + b * fv * W];
      }; // Faser: helle Felder quer, dunkle längs
      const v = (x, y, z, nx, ny, nz) => {
        const [s, t] = uv(x, z);
        return m.v(cx + x, y, cz + z, nx, ny, nz, s, t, tone);
      };
      const I = H - B;
      const q = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ];
      m.quad(...q.map(([a, b]) => v(a * I, 0, b * I, 0, 1, 0)));
      q.forEach(([a, b], i) => {
        const [c, d] = q[(i + 1) % 4];
        const nx = (a + c) / 2;
        const nz = (b + d) / 2;
        const s = 0.6;
        const t = 0.8; // Fase, dann Seitenwand
        m.quad(
          v(a * H, -D, b * H, nx * s, t, nz * s),
          v(c * H, -D, d * H, nx * s, t, nz * s),
          v(c * I, 0, d * I, nx * s, t, nz * s),
          v(a * I, 0, b * I, nx * s, t, nz * s),
        );
        m.quad(
          v(a * H, -0.06, b * H, nx, 0, nz),
          v(c * H, -0.06, d * H, nx, 0, nz),
          v(c * H, -D, d * H, nx, 0, nz),
          v(a * H, -D, b * H, nx, 0, nz),
        );
      });
    }
  }
  return m.geo();
}

// Profil [Abstand von der Mitte, Höhe] um vier Seiten gezogen, auf Gehrung. Jede Gruppe ist in sich weich schattiert.
function sweep(T, groups, scale, seed) {
  const m = mesh3(T);
  const r = rng(seed);
  for (let s = 0; s < 4; s++) {
    const ca = round(cos((s * Math.PI) / 2));
    const sa = round(sin((s * Math.PI) / 2));
    const ou = r();
    const ov = r();
    const tone = 0.96 + r() * 0.08;
    let run = 0;
    const put = (d, y, e, nd, ny, vv) => {
      const x = e * d;
      const z = d;
      return m.v(
        x * ca + z * sa,
        y,
        -x * sa + z * ca,
        nd * sa,
        ny,
        nd * ca,
        ou + x * scale,
        ov + vv * scale,
        tone,
      );
    };
    for (const g of groups) {
      let prev = null;
      g.forEach(([d, y], i) => {
        if (i) run += hypot(d - g[i - 1][0], y - g[i - 1][1]);
        const a = g[max(0, i - 1)];
        const b = g[min(g.length - 1, i + 1)];
        const td = b[0] - a[0];
        const ty = b[1] - a[1];
        const l = hypot(td, ty) || 1;
        const nd = -ty / l;
        const ny = td / l; // Normale links der Laufrichtung innen→aussen
        const L = put(d, y, -1, nd, ny, run);
        const R = put(d, y, 1, nd, ny, run);
        if (prev) m.quad(L, R, prev[1], prev[0]);
        prev = [L, R];
      });
    }
  }
  return m.geo();
}

const arc = (cd, cy, r, a0, a1, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(a0, a1, i / n);
    return [cd + cos(a) * r, cy + sin(a) * r];
  });

/* --- Einpassen ----------------------------------------------------------- */
// Eckpunkte von Rahmen und Figuren (bis 1.5 hoch auf den Randfeldern)
const HULL = (() => {
  const a = [];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      for (const y of [-0.03, FLOOR]) a.push([x * EDGE, y, z * EDGE]);
      a.push([x * 3.8, 1.48, z * 3.75]);
    }
  }
  return a;
})();
const LOOK = [0, -0.2, 0.15];

// Kleinster Abstand, bei dem die Punkte in w×h passen; dazu ihre Mitte, relativ zur Bildmitte, in Pixeln. f = Brennweite in Pixeln.
function fit(points, theta, phi, f, w, h) {
  const st = sin(theta);
  const ct = cos(theta);
  const sp = sin(phi);
  const cp = cos(phi);
  const q = points.map(([x, y, z]) => {
    x -= LOOK[0];
    y -= LOOK[1];
    z -= LOOK[2];
    const k = x * st + z * ct;
    return [x * ct - z * st, y * sp - k * cp, k * sp + y * cp];
  }); // rechts, oben, zur Kamera hin
  const box = (d) => {
    let a = 1e9;
    let b = -1e9;
    let c = 1e9;
    let e = -1e9;
    for (const [r, u, t] of q) {
      const s = f / max(0.2, d - t);
      const X = r * s;
      const Y = -u * s;
      a = min(a, X);
      b = max(b, X);
      c = min(c, Y);
      e = max(e, Y);
    }
    return [a, b, c, e];
  };
  let lo = 6;
  let hi = 140;
  for (let i = 0; i < 34; i++) {
    const d = (lo + hi) / 2;
    const b = box(d);
    b[1] - b[0] > w || b[3] - b[2] > h ? (lo = d) : (hi = d);
  }
  const b = box(hi);
  return { dist: hi, x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2 };
}

/* ------------------------------------------------------------------------- */
function create({ container, reduced = false, mobile = false }) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  const canvas = renderer.domElement;
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const aniso = min(8, renderer.capabilities.getMaxAnisotropy());
  const lin = (hex) => new T.Color(hex).convertSRGBToLinear();
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV.wide, 1, 0.5, 120);
  // Nebel wird in r128 erst nach der sRGB-Kodierung gemischt, seine Farbe bleibt darum unverändert
  scene.fog = new T.Fog(new T.Color(C.bg), 20, 48);

  /* Studio für die Spiegelungen */
  let envTarget = null;
  function studio() {
    const E = new T.Scene();
    const trash = [];
    const add = (geo, hex, k, side, pos) => {
      const m = new T.MeshBasicMaterial({ color: lin(hex).multiplyScalar(k), side });
      const o = new T.Mesh(geo, m);
      if (pos) o.position.set(...pos);
      E.add(o);
      trash.push(geo, m);
    };
    add(new T.SphereGeometry(20, 32, 16), '#1a1410', 1, T.BackSide);
    add(new T.BoxGeometry(8, 0.2, 4), '#ffe6c4', 7, T.FrontSide, [0, 9, 2]);
    add(new T.BoxGeometry(0.2, 6, 3), '#ffe6c4', 3, T.FrontSide, [-9, 4, 1]);
    add(new T.BoxGeometry(0.2, 5, 2), '#b8c8ff', 2, T.FrontSide, [8, 3, -6]);
    const gen = new T.PMREMGenerator(renderer);
    const old = envTarget;
    envTarget = gen.fromScene(E, 0.03);
    scene.environment = envTarget.texture;
    gen.dispose();
    trash.forEach((t) => t.dispose());
    if (old) old.dispose();
  }
  studio();

  /* Lampe */
  const lamp = new T.SpotLight('#ffdcae', 1.6, 0, 0.6, 0.8, 1);
  lamp.position.set(-4, 9, 6);
  lamp.castShadow = true;
  const sm = mobile ? 1024 : 2048;
  lamp.shadow.mapSize.set(sm, sm);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.012;
  lamp.shadow.camera.near = 3;
  lamp.shadow.camera.far = 26;
  scene.add(lamp, lamp.target);

  /* Brett */
  const board = new T.Group();
  board.name = 'board';
  scene.add(board);
  const tex = (cnv, wrap) => {
    const t = new T.CanvasTexture(cnv);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = aniso;
    if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  };
  const wood = (o, size) => tex(woodCanvas(size, o), true);
  const put = (geo, mat, cast) => {
    const m = new T.Mesh(geo, mat);
    m.receiveShadow = true;
    m.castShadow = !!cast;
    board.add(m);
    return m;
  };
  const S1 = mobile ? 1024 : 2048;
  // Die warme Lampe und die Filmkurve ziehen Holz ins Rote. Der Farbfaktor gleicht das aus: auf dem Bildschirm liegt es wieder um die Vorgaben.
  const tint = (a, b, c) => new T.Color(a, b, c);
  put(
    squares(T, false, 5),
    new T.MeshPhysicalMaterial({
      map: wood(MAPLE, S1),
      color: tint(0.74, 0.72, 0.7),
      vertexColors: true,
      roughness: 0.52,
      reflectivity: 0.32,
      envMapIntensity: 0.6,
    }),
  );
  put(
    squares(T, true, 9),
    new T.MeshPhysicalMaterial({
      map: wood(WALNUT, S1),
      color: tint(0.85, 1.16, 1.5),
      vertexColors: true,
      roughness: 0.5,
      reflectivity: 0.32,
      envMapIntensity: 0.7,
    }),
  );

  const IN = 4.042;
  const TOP = -0.02;
  const frame = put(
    sweep(
      T,
      [
        [[IN, TOP], [4.54, TOP], ...arc(4.54, TOP - 0.022, 0.022, Math.PI / 2, 0, 5).slice(1)],
        [
          [4.562, TOP - 0.022],
          [4.566, TOP - 0.05],
        ],
        arc(4.7, -0.07, 0.134, Math.PI, Math.PI * 1.42, 9), // Kehle: fängt vorne das Lampenlicht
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
      ],
      0.2,
      3,
    ),
    new T.MeshPhysicalMaterial({
      map: wood(FRAME, S1),
      color: tint(0.86, 1.2, 1.6),
      vertexColors: true,
      roughness: 0.44,
      reflectivity: 0.34,
      envMapIntensity: 0.75,
    }),
    true,
  );
  frame.name = 'frame';
  // Unsichtbare Platte im Rahmen: schliesst seinen Schatten bis an die Kante, sonst sickert dort Licht auf den Tisch
  put(
    new T.PlaneGeometry(9.2, 9.2).rotateX(-Math.PI / 2).translate(0, -0.05, 0),
    new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false, depthWrite: false }),
    true,
  ).name = 'caster';
  put(
    sweep(
      T,
      [
        [
          [3.996, -0.012],
          [IN, -0.012],
        ],
        [
          [IN, -0.012],
          [IN, -0.03],
        ],
      ],
      0.2,
      4,
    ),
    new T.MeshStandardMaterial({
      color: lin(C.brass).multiply(tint(0.92, 1, 1.25)),
      metalness: 1,
      roughness: 0.42,
      envMapIntensity: 1.1,
    }),
  );

  /* Koordinaten: nur links und unten, aus Sicht von Weiss */
  const LAB = mobile ? 128 : 256;
  const labels = ['abcdefgh', '12345678'].map((s, i) => {
    const c = document.createElement('canvas');
    c.width = i ? LAB * 0.5 : LAB * 8;
    c.height = i ? LAB * 8 : LAB * 0.5;
    const t = tex(c);
    const m = new T.Mesh(
      new T.PlaneGeometry(i ? 0.5 : 8, i ? 8 : 0.5),
      new T.MeshBasicMaterial({
        map: t,
        color: lin(C.brass),
        transparent: true,
        opacity: 0.6,
        toneMapped: false,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(i ? -4.3 : 0, TOP + 0.0015, i ? 0 : 4.3);
    board.add(m);
    return { s, c, t, i };
  });
  function drawLabels() {
    for (const { s, c, t, i } of labels) {
      const g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.font = `italic 400 ${LAB * 0.29}px Newsreader, Georgia, serif`;
      [...s].forEach((ch, k) =>
        i
          ? g.fillText(ch, c.width / 2, (7.5 - k) * LAB + LAB * 0.095)
          : g.fillText(ch, (k + 0.5) * LAB, c.height / 2 + LAB * 0.08),
      );
      t.needsUpdate = true;
    }
  }
  drawLabels();
  try {
    document.fonts.load('italic 400 48px Newsreader', 'abcdefgh12345678').then(
      () => {
        drawLabels();
        invalidate();
      },
      () => {},
    );
  } catch {}

  /* Tisch: breite Dielen, Maserung quer zum Blick. Er reicht bis in den Nebel und löst sich erst dort im Bühnenverlauf auf. */
  {
    const W = 2.36;
    const R = 60;
    const m = mesh3(T);
    const r = rng(61);
    for (let k = -26; k < 26; k++) {
      const z = k * W + 0.7;
      const ou = r();
      const ov = r();
      const f = r() < 0.5 ? -1 : 1;
      const tone = 0.8 + r() * 0.34; // je Diele eigener Ausschnitt und Ton
      const v = (x, y) => m.v(x, y, 0, 0, 0, 1, ou + (f * x) / 9, ov + (y - z) / 6.5, tone);
      m.quad(v(-R, z), v(R, z), v(R, z + W), v(-R, z + W));
    }
    // Grundhelligkeit aus der Maserung selbst statt aus der Umgebung: deren 8-Bit-Stufen gäben im Dunkeln farbige Flecken
    const map = wood(TABLE, S1);
    const mat = new T.MeshPhysicalMaterial({
      map,
      vertexColors: true,
      reflectivity: 0.25,
      color: tint(1.04, 1.24, 1.5),
      emissive: tint(0.5, 0.56, 0.68),
      emissiveMap: map,
      roughness: 0.6,
      envMapIntensity: 0,
      transparent: true,
      depthWrite: false,
      dithering: true,
    });
    mat.extensions = { derivatives: true };
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vTable;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTable=position.xy;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vTable;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 tq=abs(vTable)-vec2(${EDGE.toFixed(2)});float td=length(max(tq,0.))+min(max(tq.x,tq.y),0.);
          float shade=mix(.4,1.,smoothstep(-.06,.42,td));                                  // Kontaktschatten direkt am Rahmen
          float jd=abs(fract((vTable.y-.7)/${W.toFixed(2)}+.5)-.5)*${W.toFixed(2)},jw=fwidth(vTable.y);
          shade*=1.-.72*(1.-smoothstep(.008,.022+jw,jd))*min(1.,.03/max(jw,.0001));        // Fuge, verliert sich in der Ferne
          diffuseColor.rgb*=shade;
          diffuseColor.a*=1.-smoothstep(mix(fogNear,fogFar,.45),fogFar,fogDepth);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=shade*vColor*(1.35+1.75*exp(-pow(length(vTable)/11.5,2.)));',
        );
    }; // Lichtkreis läuft weit und weich aus
    const t = new T.Mesh(m.geo(), mat);
    t.name = 'table';
    t.rotation.x = -Math.PI / 2;
    t.position.y = FLOOR;
    t.receiveShadow = true;
    t.renderOrder = -1;
    scene.add(t);
  }

  canvas.style.cssText =
    'display:block;width:100%;height:100%;outline:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent';
  container.appendChild(canvas);

  /* --- Kamera --- */
  const size = { w: 1, h: 1 };
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  let tall = false;
  let room = 0;
  let dirty = true;
  const NEAR = {
    theta: 2e-5,
    phi: 2e-5,
    zoom: 2e-5,
    dist: 2e-4,
    mx: 0.02,
    my: 0.02,
    ax: 0.02,
    ay: 0.02,
  }; // darunter gilt das Ziel als erreicht
  const goal = { theta: 0, phi: POLAR.wide, zoom: 1, dist: 20, mx: 0, my: 0, ax: 0, ay: 0 };
  const cur = { ...goal }; // m: Mitte des freien Rechtecks, a: Mitte des Bretts im Bild
  const sway = { amp: 0, t: 0 };
  let rest = 0;
  let live = reduced ? 0 : 1; // rest: Zeitpunkt der letzten Eingabe; live: 1 = Leben, 0 = Stillstand
  const now = () => performance.now();
  const poke = () => {
    rest = now();
    wake();
  };
  const lull = (t) => 1 - smooth(clamp((t - rest - LULL) / FADE, 0, 1));

  const hull = () =>
    room
      ? HULL.concat([-1, 1].flatMap((s) => [-3.5, 3.5].map((z) => [s * (EDGE + room), FLOOR, z])))
      : HULL;
  function refit() {
    dirty = false;
    const { w, h } = size;
    const pad = clamp(min(w, h) * 0.026, 8, 24);
    const fw = max(60, w - inset.left - inset.right);
    const fh = max(60, h - inset.top - inset.bottom);
    const f = h / 2 / tan((camera.fov * Math.PI) / 360);
    const a = fit(hull(), goal.theta, goal.phi, f, max(40, fw - 2 * pad), max(40, fh - 2 * pad));
    goal.dist = a.dist;
    goal.ax = a.x;
    goal.ay = a.y;
    goal.mx = inset.left + fw / 2 - w / 2;
    goal.my = inset.top + fh / 2 - h / 2;
  }

  function aim(cam, theta, phi, dist) {
    cam.position.set(
      LOOK[0] + sin(theta) * sin(phi) * dist,
      LOOK[1] + cos(phi) * dist,
      LOOK[2] + cos(theta) * sin(phi) * dist,
    );
    cam.lookAt(LOOK[0], LOOK[1], LOOK[2]);
    cam.updateMatrixWorld();
  }
  const fogFor = (d) => {
    scene.fog.near = d + 3;
    scene.fog.far = d + 24;
  };

  const azimuth = () => cur.theta + SWAY * sway.amp * sin((sway.t / SWAY_PERIOD) * TAU);
  function place() {
    const z = cur.zoom;
    const d = cur.dist / z;
    aim(camera, azimuth(), cur.phi, d);
    fogFor(d);
    // Brettmitte in die Mitte des freien Rechtecks schieben, auch beim Zoomen
    camera.setViewOffset(size.w, size.h, cur.ax * z - cur.mx, cur.ay * z - cur.my, size.w, size.h);
  }

  // Alles sofort am Ziel, oder nur Abstand und Bildmitte: laufende Drehung, Zoom und Schwanken bleiben dann unberührt
  function settle() {
    if (dirty) refit();
    Object.assign(cur, goal);
    place();
    invalidate();
  }
  function settleFit() {
    refit();
    for (const n of ['dist', 'mx', 'my', 'ax', 'ay']) cur[n] = goal[n];
    place();
    invalidate();
  }
  // Liefert 2, wenn die Kamera unterwegs ist, 1 beim blossen Schwanken, sonst 0
  function step(dt, t) {
    if (dirty) refit();
    const k = reduced ? 1 : 1 - pow(1 - DAMP, dt * 0.06);
    let hot = 0;
    for (const n in goal) {
      const d = goal[n] - cur[n];
      if (d) {
        hot = 2;
        cur[n] = abs(d) < NEAR[n] ? goal[n] : mix(cur[n], goal[n], k);
      }
    }
    if (!reduced) {
      const idle = !drag && t - rest > SWAY_AFTER;
      const l = lull(t);
      const a = idle ? l : 0;
      live = abs(l - live) < 0.004 ? l : mix(live, l, 1 - exp(-dt / 300));
      if (sway.amp || a > 0.01) {
        sway.amp = mix(sway.amp, a, 1 - pow(1 - (idle ? 0.012 : DAMP), dt * 0.06));
        sway.t += dt;
        if (a < 0.01 && sway.amp < 2e-3) sway.amp = sway.t = 0;
        hot = hot || 1;
      }
    }
    if (hot) place();
    return hot;
  }

  const turn = (d) => {
    goal.theta += d;
    dirty = true;
    poke();
    if (reduced) settle();
  };
  const tilt = (d) => {
    goal.phi = clamp(goal.phi + d, POLAR_MIN, POLAR_MAX);
    dirty = true;
    poke();
    if (reduced) settle();
  };
  const zoom = (k) => {
    goal.zoom = clamp(goal.zoom * k, ZOOM_MIN, ZOOM_MAX);
    poke();
    if (reduced) settle();
  };
  // Blick von der Seite einer Farbe
  function face(color) {
    // aktuelle Lage auf den nächsten vollen Umlauf beziehen: so ist der Weg nie länger als eine halbe Drehung
    const at = color === 'b' ? Math.PI : 0;
    goal.theta = at + round((cur.theta - at) / TAU) * TAU;
    goal.phi = tall ? POLAR.tall : POLAR.wide;
    goal.zoom = 1;
    dirty = true;
    poke();
    if (reduced) settle();
  }
  function setInsets(i, instant) {
    let same = true;
    for (const n in inset) {
      const v = max(0, (i && i[n]) || 0);
      if (abs(v - inset[n]) > 0.5) {
        same = false;
        inset[n] = v;
      }
    }
    if (!same) {
      dirty = true;
      wake();
    }
    if (!running || reduced) settle();
    else if (instant) settleFit();
  }

  /* --- Grösse und Bildqualität --- */
  // Höchstens 2. Auf kleinen Schirmen mit Verhältnis 3 wirken die feinen Rillen der weissen Figuren damit gestrichelt:
  // dort bis 3, solange es insgesamt wenige Bildpunkte bleiben. watch() nimmt es zurück, wenn das Gerät nicht mitkommt.
  let cap = 3;
  let dpr = 0;
  const most = () => clamp(floor(Math.sqrt(PIXELS / size.w / size.h) * 2) / 2, 2, 3);
  const ratio = () => min(window.devicePixelRatio || 1, cap, most());
  function applySize() {
    dpr = window.devicePixelRatio;
    renderer.setPixelRatio(ratio());
    renderer.setSize(size.w, size.h, false);
    invalidate();
  }
  function resize() {
    const w = max(1, container.clientWidth);
    const h = max(1, container.clientHeight);
    const first = size.w === 1 && size.h === 1;
    const portrait = w < h;
    if (w === size.w && h === size.h && renderer.getPixelRatio() === ratio()) {
      touchMode();
      return;
    }
    size.w = w;
    size.h = h;
    if (first || portrait !== tall) {
      // Startwinkel wechselt mit dem Format, eigene Neigung bleibt erhalten
      const d = (portrait ? POLAR.tall : POLAR.wide) - (tall ? POLAR.tall : POLAR.wide);
      tall = portrait;
      goal.phi = clamp(goal.phi + d, POLAR_MIN, POLAR_MAX);
      cur.phi = clamp(cur.phi + d, POLAR_MIN, POLAR_MAX);
    }
    camera.fov = tall ? FOV.tall : FOV.wide;
    camera.aspect = w / h;
    touchMode();
    applySize();
    settleFit();
    if (running) draw(now());
  } // nie ein leeres Bild zeigen

  // Bleibt die Bildrate in Bewegung unter 54, Pixelverhältnis stufenweise senken und die Schatten eines Zugs seltener rechnen.
  // Bringt eine Stufe nichts (z. B. Stromsparmodus mit 30 fps), zurück und Ruhe. Gemessen werden nur Bilder, die ohne Pause aufeinander folgen.
  const perf = {
    n: 0,
    sum: 0,
    slow: 0,
    before: 0,
    last: 0,
    off: false,
    gap: false,
    skip: 0,
    lean: false,
  };
  function watch(dt) {
    if (perf.off || window.ARCLINE_FIXED_QUALITY === true) return;
    if (perf.skip) {
      perf.skip--;
      return;
    } // die ersten Bilder nach einem Wechsel messen noch die alte Auflösung
    const gap = dt > 1000;
    const again = gap && perf.gap;
    perf.gap = gap; // eine einzelne Pause (Tab im Hintergrund) zählt nicht, lauter lange Bilder schon
    if (gap && !again) {
      perf.n = perf.sum = perf.slow = 0;
      return;
    }
    perf.n++;
    perf.sum += dt;
    if (perf.sum < 1200 || perf.n < 3) return;
    const fps = (perf.n * 1000) / perf.sum;
    perf.n = perf.sum = 0;
    if (perf.before) {
      // erstes Fenster nach einer Senkung: hat es geholfen?
      if (fps < perf.before * 1.08) {
        cap = perf.last;
        perf.off = true;
        applySize();
        return;
      }
      perf.before = 0;
    }
    perf.slow = fps < 54 ? perf.slow + 1 : 0;
    const r = ratio();
    if (perf.slow >= (r > 2 ? 1 : 2)) {
      perf.slow = 0;
      perf.lean = true;
      if (r <= 1) {
        perf.off = true;
        return;
      }
      perf.before = fps;
      perf.last = r;
      cap = r > 2 ? 2 : r > 1.5 ? 1.5 : r > 1.25 ? 1.25 : 1;
      perf.skip = 2;
      applySize();
    }
  }

  /* --- Bildschleife: gezeichnet wird nur, wenn sich etwas geändert hat --- */
  // raf: bestelltes Bild (-1: läuft gerade), nap: Blick im Stillstand, need: Bild muss neu, shade: Schatten auch, full/soft: Art der letzten Bewegung
  let subs = [];
  let override = null;
  let running = false;
  let raf = 0;
  let nap = 0;
  let last = 0;
  let need = true;
  let again = false;
  let full = false;
  let soft = false;
  let shade = true;
  let shadeAt = -1e9;
  let lost = false;
  let hoverAt = null;
  let hoverDirty = false;
  function next() {
    raf = requestAnimationFrame(tick);
  }
  function wake() {
    soft = false;
    again = true;
    if (!running || raf) return;
    clearTimeout(nap);
    nap = 0;
    last = 0;
    next();
  }
  function invalidate() {
    need = true;
    wake();
  }
  const shadows = () => {
    if (shade) {
      shade = false;
      renderer.shadowMap.needsUpdate = true;
    }
  };
  const due = (t) => shade && (!perf.lean || t - shadeAt >= LEAN);
  function draw(t) {
    need = false;
    if (lost) return;
    if (due(t)) {
      shadeAt = t;
      shadows();
    }
    renderer.render(scene, camera);
  }
  function tick(t) {
    if (soft && !need && t - last < SOFT) return next(); // nur Schwanken und Pulsieren: 30 Bilder pro Sekunde genügen
    const dt = last ? max(0, t - last) : 16.7;
    const busy = full;
    last = t;
    raf = -1;
    again = false;
    let hot = 0;
    try {
      if (window.devicePixelRatio !== dpr) S.resize(); // anderer Bildschirm: nicht überall kommt dafür ein resize
      hot = step(dt, t);
      if (hoverDirty) {
        hoverDirty = false;
        if (S.onHover && !drag) hoverAt ? S.onHover(hoverAt[0], hoverAt[1]) : S.onHover(null);
      }
      for (const f of subs) {
        const r = f(dt, t);
        if (r === true) hot = 2;
        else if (r === 'soft') hot = hot || 1;
      }
      if (override) {
        hot = 2;
        shadows();
        if (!override(dt, t)) draw(t);
      } else if (need || hot || due(t)) {
        if (busy && hot === 2) watch(dt);
        draw(t);
      }
    } finally {
      full = hot === 2 && !override;
      soft = hot === 1 && !again;
      if (hot || need || shade || again || override) next();
      else {
        raf = 0;
        nap = setTimeout(() => {
          nap = 0;
          last = 0;
          next();
        }, NAP);
      }
    }
  }

  /* --- Zeiger --- */
  const ptr = new Map();
  let drag = false;
  let moved = false;
  let pinch = 0;
  let cursor = '';
  let panY = false;
  const paint = () => {
    canvas.style.cursor = drag ? 'grabbing' : cursor;
  };
  function touchMode() {
    panY = window.matchMedia ? matchMedia('(max-width:760px)').matches : mobile;
    canvas.style.touchAction = panY ? 'pan-y' : 'none';
  }
  const spread = () => {
    const [a, b] = [...ptr.values()];
    return max(20, hypot(a.x - b.x, a.y - b.y));
  };
  const release = (e) => {
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!ptr.size) {
      moved = false;
      drag = false;
    }
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    poke();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    if (ptr.size === 2) {
      moved = true;
      drag = false;
      pinch = spread();
      paint();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') {
        hoverAt = [e.clientX, e.clientY];
        hoverDirty = true;
        poke();
      }
      return;
    }
    if (ptr.size >= 2) {
      p.x = e.clientX;
      p.y = e.clientY;
      const s = spread();
      if (pinch) zoom(s / pinch);
      pinch = s;
      return;
    }
    if (!drag) {
      if (moved || hypot(e.clientX - p.x0, e.clientY - p.y0) < TAP) return;
      drag = moved = true;
      p.x = e.clientX;
      p.y = e.clientY;
      paint();
      if (S.onHover && hoverAt) {
        hoverAt = null;
        S.onHover(null);
      }
      return;
    }
    const k = 5.2 / clamp(size.h, 480, 900);
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    turn(-dx * k);
    if (dy && !(panY && e.pointerType === 'touch')) tilt(-dy * k * 0.8);
  }); // auf dem Handy gehört senkrecht der Seite
  const end = (e, ok) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    ptr.delete(e.pointerId);
    release(e);
    poke();
    if (ptr.size) return; // nach einer Zwei-Finger-Geste dreht der übrige Finger nicht weiter
    pinch = 0;
    const tap = ok && !moved;
    drag = false;
    moved = false;
    paint();
    if (tap && S.onTap) S.onTap(e.clientX, e.clientY, e);
  };
  canvas.addEventListener('pointerup', (e) => end(e, true));
  canvas.addEventListener('pointercancel', (e) => end(e, false));
  canvas.addEventListener('lostpointercapture', (e) => {
    if (ptr.has(e.pointerId)) end(e, false);
  });
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !ptr.size) {
      hoverAt = null;
      hoverDirty = true;
    }
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? size.h : 1);
      zoom(exp(-clamp(d, -240, 240) * (e.ctrlKey ? 0.008 : 0.0011)));
    },
    { passive: false },
  );
  for (const n of ['touchstart', 'touchmove']) {
    canvas.addEventListener(
      n,
      (e) => {
        if (e.touches.length > 1 && e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
  }
  for (const n of ['gesturestart', 'gesturechange']) {
    canvas.addEventListener(n, (e) => e.preventDefault(), { passive: false });
  }
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    studio();
    touchShadows();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) invalidate();
  });
  addEventListener('pageshow', () => invalidate());

  /* --- Abfragen --- */
  const caster = new T.Raycaster();
  const ndc = new T.Vector2();
  const tmp = new T.Vector3();
  function ray(x, y) {
    const b = canvas.getBoundingClientRect();
    ndc.set(((x - b.left) / (b.width || 1)) * 2 - 1, 1 - ((y - b.top) / (b.height || 1)) * 2);
    caster.setFromCamera(ndc, camera);
    return caster;
  }
  function pickSquare(rc) {
    const { origin: o, direction: d } = rc.ray;
    if (d.y > -1e-6) return null;
    const t = -o.y / d.y;
    if (t < 0) return null;
    const f = floor(o.x + d.x * t + 4);
    const k = floor(4 - o.z - d.z * t);
    return f < 0 || f > 7 || k < 0 || k > 7 ? null : { sq: 'abcdefgh'[f] + (k + 1), distance: t };
  }
  function project(v) {
    tmp.copy(v).applyMatrix4(camera.matrixWorldInverse);
    const front = tmp.z < -camera.near;
    tmp.applyMatrix4(camera.projectionMatrix);
    const x = ((tmp.x + 1) / 2) * size.w;
    const y = ((1 - tmp.y) / 2) * size.h;
    return { x, y, visible: front && x >= 0 && y >= 0 && x <= size.w && y <= size.h };
  }

  /* --- Schnappschuss für die Postkarte --- */
  function backdrop(g, w, h) {
    // radial-gradient(120% 90% at 55% 35%, …)
    g.fillStyle = '#0a0705';
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w * 0.55, h * 0.35);
    g.scale(w * 1.2, h * 0.9);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, '#241811');
    r.addColorStop(0.6, '#120d09');
    r.addColorStop(1, '#0a0705');
    g.fillStyle = r;
    g.fillRect(-2, -2, 4, 4);
    g.restore();
  }
  function snapshot({ width = 1200, height = 1000, hide = [] } = {}) {
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const g = out.getContext('2d');
    g.imageSmoothingQuality = 'high';
    backdrop(g, width, height);
    const was = hide.filter(Boolean).map((o) => [o, o.visible]);
    const near = scene.fog.near;
    const far = scene.fog.far;
    const pr = renderer.getPixelRatio();
    const over = min(
      2,
      renderer.capabilities.maxTextureSize / max(width, height),
      mobile ? 1.5 : 2,
    );
    const cam = new T.PerspectiveCamera(30, width / height, 0.5, 120);
    const phi = 0.74;
    const f = height / 2 / tan((cam.fov * Math.PI) / 360);
    const pad = height * 0.045;
    const a = fit(HULL, 0, phi, f, width - 2 * pad, height - 2 * pad);
    aim(cam, 0, phi, a.dist);
    cam.setViewOffset(width, height, a.x, a.y, width, height);
    try {
      shadows();
      was.forEach(([o]) => {
        o.visible = false;
      });
      fogFor(a.dist);
      renderer.setPixelRatio(over);
      renderer.setSize(width, height, false);
      renderer.render(scene, cam);
      g.drawImage(canvas, 0, 0, width, height);
    } finally {
      was.forEach(([o, v]) => {
        o.visible = v;
      });
      scene.fog.near = near;
      scene.fog.far = far;
      renderer.setPixelRatio(pr);
      renderer.setSize(size.w, size.h, false);
      draw(now());
      last = 0;
    } // sofort neu zeichnen, sonst blitzt es leer auf
    return out;
  }

  function touchShadows() {
    shade = true;
    invalidate();
  }

  const S = {
    scene,
    camera,
    renderer,
    canvas,
    lin,
    ray,
    pickSquare,
    project,
    resize,
    setInsets,
    tilt,
    zoom,
    face,
    white: () => face('w'),
    azimuth,
    poke,
    snapshot,
    onTap: null,
    onHover: null,
    // (dt,t)=>true: hat selbst gezeichnet, das Brett wird in diesem Bild übersprungen. Solange gesetzt, läuft jedes Bild
    get override() {
      return override;
    },
    set override(f) {
      override = f || null;
      invalidate();
    },
    invalidate,
    wake, // Bild muss neu / nur die onFrame-Funktionen sollen laufen
    live: () => live, // 1 = eben war eine Eingabe, 0 = Stillstand: ruhige Bewegungen hängen sich daran
    pos: (sq, y = 0) => new T.Vector3(sq.charCodeAt(0) - 100.5, y, 4.5 - sq.charCodeAt(1) + 48),
    size: () => ({ w: size.w, h: size.h }),
    rotate: turn,
    flip: () => turn(Math.PI),
    // Zusatz: seitlicher Platz neben dem Rahmen (in Feldern), den das Einpassen freihält, z. B. für geschlagene Figuren
    setRoom(r) {
      r = max(0, r || 0);
      if (r !== room) {
        room = r;
        dirty = true;
        wake();
        if (!running || reduced) settle();
      }
    },
    // fn gibt true zurück, wenn sie etwas bewegt hat, 'soft' bei ruhiger Bewegung. Im Stillstand läuft sie noch viermal pro Sekunde
    onFrame(fn) {
      subs = subs.concat(fn);
      wake();
      return () => {
        subs = subs.filter((f) => f !== fn);
      };
    },
    setCursor(c) {
      if (c !== cursor) {
        cursor = c || '';
        paint();
      }
    },
    touchShadows,
    start() {
      if (running) return;
      running = true;
      poke();
      invalidate();
    },
  };
  resize();
  settle();
  return S;
}

export const Scene = { create };
