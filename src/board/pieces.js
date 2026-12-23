/* Figuren: Geometrien, Material, Züge, Geschlagene. → Pieces
   Auf dem Brett stehen vorgerechnete, vereinfachte Netze aus slim.js: eines je Figur, sieht gleich aus, ein Viertel der Dreiecke. */
import * as THREE from 'three';
import { Slim } from './slim.js';

/* Figurensatz: Drehteile (Lathe) + modellierte Köpfe (SDF + Surface Nets). three.js r128 */
function buildPieceGeometries(T) {
  const V = (x, y) => new T.Vector2(Math.max(0, x), y);
  const SEG = 96;
  // Profil-Baukasten: jede Kante bekommt eine Mini-Fase, damit das Licht sauber bricht
  const P = () => {
    const a = [];
    const o = {
      a,
      to(x, y) {
        a.push([x, y]);
        return o;
      },
      edge(x, y, b = 0.006) {
        a.push([x - b * 0.3, y - b], [x, y - b * 0.3], [x, y + b * 0.3], [x - b * 0.3, y + b]);
        return o;
      },
      bead(x, y, r, n = 10) {
        for (let i = 0; i <= n; i++) {
          const t = -Math.PI / 2 + (Math.PI * i) / n;
          a.push([x + Math.cos(t) * r, y + Math.sin(t) * r]);
        }
        return o;
      },
      curve(x0, y0, cx, cy, x1, y1, n = 16) {
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const u = 1 - t;
          a.push([
            u * u * x0 + 2 * u * t * cx + t * t * x1,
            u * u * y0 + 2 * u * t * cy + t * t * y1,
          ]);
        }
        return o;
      },
      geo() {
        return new T.LatheGeometry(
          a.map((p) => V(...p)),
          SEG,
        );
      },
    };
    return o;
  };
  // gemeinsamer Fuss: Plinthe, Kehle, Wulst, Karnies
  const foot = (w, neck, y1) =>
    P()
      .to(0, 0)
      .to(w - 0.012, 0)
      .to(w, 0.012)
      .to(w, 0.05)
      .to(w - 0.01, 0.062)
      .to(w - 0.03, 0.066)
      .bead(w - 0.038, 0.088, 0.02)
      .to(w - 0.045, 0.112)
      .curve(w - 0.05, 0.114, w - 0.075, 0.19, w - 0.15, 0.205)
      .to(w - 0.155, 0.212)
      .bead(w - 0.165, 0.226, 0.013)
      .curve(w - 0.17, 0.242, neck + 0.015, 0.29, neck, y1);
  const G = {};
  G.p = [
    foot(0.33, 0.085, 0.43)
      .to(0.088, 0.44)
      .edge(0.165, 0.462)
      .to(0.15, 0.474)
      .bead(0.118, 0.486, 0.012)
      .to(0.09, 0.5)
      .curve(0.09, 0.5, 0.085, 0.51, 0.092, 0.52)
      .geo(),
    (() => {
      const s = new T.SphereGeometry(0.148, 64, 40);
      s.scale(1, 0.97, 1);
      s.translate(0, 0.645, 0);
      return s;
    })(),
  ];
  // Turm: Schaft, Gesims, acht einzeln gefaste Zinnen, vertiefte Plattform
  G.r = [
    foot(0.36, 0.175, 0.5)
      .curve(0.175, 0.5, 0.172, 0.58, 0.2, 0.62)
      .bead(0.2, 0.632, 0.012)
      .to(0.21, 0.648)
      .curve(0.21, 0.65, 0.225, 0.69, 0.268, 0.7)
      .edge(0.272, 0.712)
      .to(0.272, 0.775)
      .to(0.268, 0.781)
      .to(0.2, 0.781)
      .to(0.196, 0.777)
      .to(0.19, 0.735)
      .to(0, 0.728)
      .geo(),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const h = 0.27;
    const s = new T.Shape();
    s.absarc(0, 0, 0.262, a - h, a + h, false);
    s.absarc(0, 0, 0.206, a + h, a - h, true);
    s.closePath();
    const g = new T.ExtrudeGeometry(s, {
      depth: 0.085,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 3,
      curveSegments: 14,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.779, 0);
    G.r.push(g);
  }
  // Dame: gekelchte Krone mit neun geschwungenen Zacken
  const crown = P()
    .to(0.1, 0.86)
    .curve(0.1, 0.86, 0.125, 1.0, 0.225, 1.1)
    .to(0.232, 1.112)
    .to(0.224, 1.12)
    .to(0.2, 1.112)
    .curve(0.2, 1.112, 0.15, 1.075, 0, 1.07)
    .geo();
  {
    const p = crown.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const r = Math.hypot(x, z);
      const k =
        Math.max(0, Math.min(1, (y - 1.0) / 0.1)) * Math.max(0, Math.min(1, (r - 0.15) / 0.05));
      if (k > 0) {
        const c = Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 4.5)), 0.8);
        const f = 1 + k * 0.06 * (c - 0.4);
        p.setXYZ(i, x * f, y + k * 0.062 * (c - 0.55), z * f);
      }
    }
    crown.computeVertexNormals();
  }
  const collar = (o, y, w, n) =>
    o
      .curve(n, y - 0.03, n + 0.012, y - 0.008, w - 0.012, y - 0.006, 10)
      .edge(w, y + 0.002)
      .to(w - 0.02, y + 0.014)
      .bead(w - 0.045, y + 0.028, 0.014)
      .to(w - 0.075, y + 0.044)
      .bead(w - 0.085, y + 0.056, 0.011)
      .to(w - 0.1, y + 0.07);
  G.q = [
    collar(foot(0.375, 0.1, 0.735), 0.775, 0.205, 0.1)
      .to(0.1, 0.865)
      .geo(),
    crown,
    (() => {
      const s = new T.SphereGeometry(0.105, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);
      s.scale(1, 0.75, 1);
      s.translate(0, 1.07, 0);
      return s;
    })(),
    (() => {
      const s = new T.SphereGeometry(0.042, 32, 24);
      s.translate(0, 1.178, 0);
      return s;
    })(),
  ];
  // König: höhere Krone, Kuppel, Tatzenkreuz mit Fase
  const cross = (() => {
    const s = new T.Shape();
    const n = 0.018;
    const w = 0.05;
    const L = 0.088;
    s.moveTo(-n, -n);
    [
      [-w, -L],
      [w, -L],
      [n, -n],
      [L, -w],
      [L, w],
      [n, n],
      [w, L],
      [-w, L],
      [-n, n],
      [-L, w],
      [-L, -w],
      [-n, -n],
    ].forEach(([x, y]) => s.lineTo(x, y));
    const g = new T.ExtrudeGeometry(s, {
      depth: 0.026,
      bevelEnabled: true,
      bevelSize: 0.007,
      bevelThickness: 0.009,
      bevelSegments: 4,
    });
    g.translate(0, 1.395, -0.013);
    return g;
  })();
  G.k = [
    collar(foot(0.385, 0.108, 0.795), 0.835, 0.215, 0.108)
      .to(0.108, 0.925)
      .curve(0.108, 0.925, 0.13, 1.07, 0.212, 1.155)
      .bead(0.208, 1.168, 0.012)
      .to(0.2, 1.182)
      .curve(0.2, 1.184, 0.16, 1.24, 0.05, 1.258)
      .to(0.034, 1.264)
      .bead(0.026, 1.28, 0.014)
      .to(0.02, 1.3)
      .to(0, 1.302)
      .geo(),
    cross,
  ];

  /* --- SDF-Werkzeug für Läufer und Springer --- */
  const { hypot, min, max, abs, sin, cos } = Math;
  const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
  const su = (a, b, k) => {
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - h * h * k * 0.25;
  };
  const ss = (a, b, k) => -su(-a, b, k);
  const ell = (x, y, z, a, b, c) => {
    const k0 = hypot(x / a, y / b, z / c);
    const k1 = hypot(x / a / a, y / b / b, z / c / c);
    return k1 ? (k0 * (k0 - 1)) / k1 : -min(a, b, c);
  };
  // Kapsel mit zwei Radien, Tiefe z um fz gestaucht
  const cap = (x, y, z, ax, ay, bx, by, ra, rb, fz = 1) => {
    const dx = bx - ax;
    const dy = by - ay;
    const t = cl(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return hypot(x - ax - dx * t, y - ay - dy * t, z / fz) - (ra + (rb - ra) * t);
  };
  function nets(f, b, h) {
    // Surface Nets, ohne Tabellen
    const n = [0, 1, 2].map((i) => Math.ceil((b[i + 3] - b[i]) / h) + 1);
    const [X, Y, Z] = n;
    const D = new Float32Array(X * Y * Z);
    const id = (i, j, k) => i + X * (j + Y * k);
    for (let k = 0; k < Z; k++) {
      for (let j = 0; j < Y; j++) {
        for (let i = 0; i < X; i++) D[id(i, j, k)] = f(b[0] + i * h, b[1] + j * h, b[2] + k * h);
      }
    }
    const vi = new Int32Array(X * Y * Z).fill(-1);
    const pos = [];
    const idx = [];
    for (let k = 0; k < Z - 1; k++) {
      for (let j = 0; j < Y - 1; j++) {
        for (let i = 0; i < X - 1; i++) {
          let c = 0;
          let sx = 0;
          let sy = 0;
          let sz = 0;
          const e = (a, b2, c2, d, e2, f2) => {
            const p = D[id(i + a, j + b2, k + c2)];
            const q = D[id(i + d, j + e2, k + f2)];
            if (p < 0 !== q < 0) {
              const t = p / (p - q);
              sx += a + (d - a) * t;
              sy += b2 + (e2 - b2) * t;
              sz += c2 + (f2 - c2) * t;
              c++;
            }
          };
          for (let u = 0; u < 2; u++) {
            for (let v = 0; v < 2; v++) {
              e(0, u, v, 1, u, v);
              e(u, 0, v, u, 1, v);
              e(u, v, 0, u, v, 1);
            }
          }
          if (c) {
            vi[id(i, j, k)] = pos.length / 3;
            pos.push(b[0] + (i + sx / c) * h, b[1] + (j + sy / c) * h, b[2] + (k + sz / c) * h);
          }
        }
      }
    }
    const quad = (a, b2, c, d, fl) =>
      fl ? idx.push(a, b2, c, a, c, d) : idx.push(a, c, b2, a, d, c);
    for (let k = 1; k < Z - 1; k++) {
      for (let j = 1; j < Y - 1; j++) {
        for (let i = 1; i < X - 1; i++) {
          const s = D[id(i, j, k)] < 0;
          if (s !== D[id(i + 1, j, k)] < 0) {
            quad(
              vi[id(i, j - 1, k - 1)],
              vi[id(i, j, k - 1)],
              vi[id(i, j, k)],
              vi[id(i, j - 1, k)],
              s,
            );
          }
          if (s !== D[id(i, j + 1, k)] < 0) {
            quad(
              vi[id(i - 1, j, k - 1)],
              vi[id(i - 1, j, k)],
              vi[id(i, j, k)],
              vi[id(i, j, k - 1)],
              s,
            );
          }
          if (s !== D[id(i, j, k + 1)] < 0) {
            quad(
              vi[id(i - 1, j - 1, k)],
              vi[id(i, j - 1, k)],
              vi[id(i, j, k)],
              vi[id(i - 1, j, k)],
              s,
            );
          }
        }
      }
    }
    const g = new T.BufferGeometry();
    const N = new Float32Array(pos.length);
    const q = h * 0.6;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      const a = f(x + q, y, z) - f(x - q, y, z);
      const b2 = f(x, y + q, z) - f(x, y - q, z);
      const c = f(x, y, z + q) - f(x, y, z - q);
      const l = hypot(a, b2, c) || 1;
      N[i] = a / l;
      N[i + 1] = b2 / l;
      N[i + 2] = c / l;
    }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(N, 3));
    g.setIndex(idx);
    return g;
  }
  // Läufer: Mitra mit schrägem Einschnitt
  const mitre = (x, y, z) => {
    const r = hypot(x, z);
    const Y = y - 0.8;
    const d = Y > 0 ? ell(r, Y, 0, 0.142, 0.235, 0.142) : ell(r, Y, 0, 0.142, 0.13, 0.142);
    const u = (x - 0.05) * 0.52 + (y - 0.9) * 0.854;
    const v = (x - 0.05) * 0.854 - (y - 0.9) * 0.52;
    return ss(d, max(abs(v) - 0.013, -u - 0.075), 0.008);
  };
  G.b = [
    collar(foot(0.345, 0.088, 0.555), 0.592, 0.185, 0.088)
      .to(0.08, 0.69)
      .geo(),
    nets(mitre, [-0.17, 0.65, -0.17, 0.17, 1.06, 0.17], 0.0085),
    (() => {
      const s = new T.SphereGeometry(0.036, 32, 24);
      s.translate(0, 1.058, 0);
      return s;
    })(),
  ];
  // Springer: Blick nach +x. Hals, Schädel, Maul, Kiefer, Ohren, Mähne, Auge, Nüster, Maulspalte
  const MANE = [
    [-0.045, 0.9],
    [-0.12, 0.845],
    [-0.18, 0.76],
    [-0.212, 0.66],
    [-0.22, 0.55],
    [-0.205, 0.44],
    [-0.19, 0.35],
  ];
  const horse = (x, y, z) => {
    const s = abs(z);
    let d = cap(x, y, z, -0.03, 0.27, -0.075, 0.5, 0.2, 0.165, 0.78);
    d = su(d, cap(x, y, z, -0.075, 0.5, -0.015, 0.76, 0.16, 0.115, 0.74), 0.08);
    d = su(d, cap(x, y, z, -0.01, 0.79, 0.2, 0.6, 0.112, 0.068, 0.8), 0.05);
    d = su(d, ell(x - 0.045, y - 0.685, s - 0.035, 0.092, 0.1, 0.062), 0.035);
    d = su(d, cap(x, y, z, 0.19, 0.612, 0.232, 0.572, 0.066, 0.058, 0.86), 0.03);
    d = su(d, ell(x - 0.09, y - 0.42, z, 0.1, 0.15, 0.11), 0.09);
    d = su(d, cap(x, y, s - 0.05, -0.045, 0.86, -0.062, 0.975, 0.036, 0.008, 0.8), 0.022);
    d = ss(d, cap(x, y, s - 0.066, -0.022, 0.885, -0.05, 0.955, 0.013, 0.004), 0.012);
    // Mähne: Kamm entlang des Nackens mit schrägen Strähnen
    let q = 9;
    let L = 0;
    let acc = 0;
    for (let i = 0; i < MANE.length - 1; i++) {
      const [ax, ay] = MANE[i];
      const [bx, by] = MANE[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const l = hypot(dx, dy);
      const t = cl(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1);
      const e = hypot(x - ax - dx * t, y - ay - dy * t);
      if (e < q) {
        q = e;
        L = acc + l * t;
      }
      acc += l;
    }
    const out = q * (x + y * 0.18 < -0.09 ? 1 : 0.8); // Strähnen laufen schräg nach unten
    d = su(
      d,
      hypot(q / 1.25, z / 1.05) - 0.062 + 0.0105 * (0.5 + 0.5 * sin(L * 62 + out * 48)),
      0.012,
    );
    d = su(d, cap(x, y, s, 0.005, 0.895, 0.05, 0.82, 0.028, 0.018, 1), 0.02); // Stirnlocke
    d = su(d, ell(x - 0.072, y - 0.765, s - 0.086, 0.04, 0.016, 0.016), 0.014); // Brauenbogen
    d = ss(d, ell(x - 0.077, y - 0.738, s - 0.098, 0.03, 0.022, 0.02), 0.01); // Augenhöhle
    d = ss(d, ell(x - 0.246, y - 0.607, s - 0.042, 0.017, 0.012, 0.02), 0.012); // Nüster
    d = ss(d, max(abs(y - 0.566 - (x - 0.24) * -0.42) - 0.008, 0.16 - x), 0.014); // Maulspalte
    d = ss(d, cap(x, y, s - 0.1, 0.02, 0.6, 0.115, 0.635, 0.012, 0.006), 0.03); // Kieferkante
    return max(d, 0.255 - y);
  };
  G.n = [
    foot(0.36, 0.19, 0.262)
      .to(0.21, 0.268)
      .bead(0.215, 0.281, 0.013)
      .to(0.2, 0.296)
      .to(0, 0.3)
      .geo(),
    nets(horse, [-0.36, 0.24, -0.24, 0.34, 1.02, 0.24], 0.0085),
    ...[1, -1].map((k) => {
      const s = new T.SphereGeometry(0.0185, 24, 18);
      s.translate(0.077, 0.739, 0.079 * k);
      return s;
    }),
  ];
  return G;
}

const WOOD = { w: { hex: '#e8d3ab', roughness: 0.36 }, b: { hex: '#2b1c14', roughness: 0.3 } }; // Buchsbaum, Ebenholz
const TURN = { n: 0.75, b: 0.75 }; // Springer und Läufer schräg, Schwarz zusätzlich um π
const HOP = 0.45;
const KNIGHT_HOP = 0.9;
const FLY = 1.35; // Bogenhöhen: Zug, Springer, Geschlagene über die Figuren hinweg
const LAND = 0.016; // ab dieser Resthöhe steht die Figur fürs Auge: nach 86 % der Zeit, der Springer nach 89 %
const ROOK_SWING = 1; // Rochade: der Turm schwingt hinter dem König vorbei
const TAKEN = 0.8;
const TABLE = -0.36; // Geschlagene: Skala und Tischhöhe
const TRAY = { x: 5.3, z: -3.5, row: 0.74, step: 0.74 }; // erste Reihe, Beginn hinten; grösster Fuss mal .8 = .616 breit
// Trefferkörper je Typ: Zylinder [Radius, Höhe] für Fuss und Körper
const BODY = {
  p: [
    [0.33, 0.24],
    [0.17, 0.8],
  ],
  r: [
    [0.36, 0.24],
    [0.28, 0.88],
  ],
  n: [
    [0.36, 0.3],
    [0.3, 1],
  ],
  b: [
    [0.345, 0.24],
    [0.19, 1.1],
  ],
  q: [
    [0.375, 0.24],
    [0.24, 1.23],
  ],
  k: [
    [0.385, 0.24],
    [0.225, 1.5],
  ],
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2);
const other = (c) => (c === 'w' ? 'b' : 'w');

// Abstand auf dem Strahl bis zum stehenden Zylinder (Mantel und Deckel), sonst Infinity
function hitCylinder(o, d, c, r, h) {
  const x = o.x - c.x;
  const y = o.y - c.y;
  const z = o.z - c.z;
  const a = d.x * d.x + d.z * d.z;
  const b = x * d.x + z * d.z;
  const q = x * x + z * z - r * r;
  let best = Infinity;
  if (d.y < 0) {
    const t = (h - y) / d.y;
    const u = x + t * d.x;
    const v = z + t * d.z;
    if (t >= 0 && u * u + v * v <= r * r) best = t;
  }
  const disc = b * b - a * q;
  if (a > 1e-9 && disc >= 0) {
    const t = (-b - Math.sqrt(disc)) / a;
    const v = y + t * d.y;
    if (t >= 0 && v >= 0 && v <= h && t < best) best = t;
  }
  return best;
}

function create(S, GEO, opts) {
  const reduced = !!(opts && opts.reduced);
  const group = new THREE.Group();
  group.name = 'pieces';
  S.scene.add(group);
  const material = {};
  for (const c of ['w', 'b']) {
    material[c] = new THREE.MeshPhysicalMaterial({
      color: S.lin(WOOD[c].hex),
      roughness: WOOD[c].roughness,
      metalness: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.7,
    });
  }

  const board = new Map(); // Feld → Group
  const taken = { w: [], b: [] }; // Geschlagene nach Farbe, in Reihenfolge
  const spare = {}; // abgelegte Groups je 'wq', zur Wiederverwendung
  let run = null; // laufende Animation

  function take(color, type) {
    const key = color + type;
    let g = spare[key] && spare[key].pop();
    if (!g) {
      g = new THREE.Group();
      g.name = key;
      g.userData = { color, type };
      for (const geo of GEO[type]) {
        const m = new THREE.Mesh(geo, material[color]);
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      }
      if (TURN[type]) g.rotation.y = TURN[type] + (color === 'b' ? Math.PI : 0);
    }
    g.scale.setScalar(1);
    g.visible = true;
    group.add(g);
    return g;
  }
  function drop(g) {
    group.remove(g);
    const key = g.name;
    (spare[key] = spare[key] || []).push(g);
  }

  // Platz neben dem Brett: Weiss rechts, Schwarz links, Reihen zu acht von hinten nach vorn
  function slot(color, i) {
    return new THREE.Vector3(
      (color === 'w' ? 1 : -1) * (TRAY.x + Math.floor(i / 8) * TRAY.row),
      TABLE,
      TRAY.z + (i % 8) * TRAY.step,
    );
  }

  /* Eine Spur beschreibt den Weg einer Group von e=0 (vor dem Zug) bis e=1 (nach dem Zug).
     Zurücknehmen spielt dieselben Spuren rückwärts. An den Enden gelten die exakten Werte. */
  function pose(k, e) {
    const g = k.g;
    const end = e <= 0 ? k.a : e >= 1 ? k.b : null;
    if (end) g.position.copy(end);
    else {
      const h = Math.sin(Math.PI * e);
      const p = k.fly ? e * e * (3 - 2 * e) : e; // Geschlagene: erst heben, dann gleiten, dann absetzen
      g.position.set(
        k.a.x + (k.b.x - k.a.x) * p,
        k.a.y + (k.b.y - k.a.y) * e + k.lift * h,
        k.a.z + (k.b.z - k.a.z) * p + (k.swing || 0) * h,
      );
    }
    const u = k.late ? Math.max(0, 2 * e - 1) : e;
    const s = u <= 0 ? k.s0 : u >= 1 ? k.s1 : k.s0 + (k.s1 - k.s0) * u;
    g.visible = s > 0.001;
    g.scale.setScalar(Math.max(s, 0.001));
  }

  // Zug auf Feldliste und Geschlagene anwenden; liefert Spuren und die danach überflüssige Group
  function apply(m, back) {
    const start = back ? m.to : m.from;
    const mover = board.get(start);
    const foe = other(m.color);
    const tracks = [];
    const prey = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to; // Feld des Geschlagenen
    if (!mover || mover.userData.color !== m.color) {
      throw new Error(`pieces: no ${m.color} piece on ${start}`);
    }
    if (m.captured && !(back ? taken[foe].length : board.has(prey))) {
      throw new Error(`pieces: nothing captured on ${prey}`);
    }
    const a = S.pos(m.from);
    const b = S.pos(m.to);
    const lift = m.piece === 'n' ? KNIGHT_HOP : HOP;
    let gone = null;
    let stay = mover;
    board.delete(start);
    if (m.promotion) {
      // Bauer und neue Figur wechseln in der zweiten Weghälfte
      stay = take(m.color, back ? 'p' : m.promotion);
      gone = mover;
      const pawn = back ? stay : mover;
      const made = back ? mover : stay;
      tracks.push(
        { g: pawn, a, b, lift, s0: 1, s1: 0, late: true },
        { g: made, a, b, lift, s0: 0, s1: 1, late: true },
      );
    } else tracks.push({ g: mover, a, b, lift, s0: 1, s1: 1 });
    if (m.captured) {
      const list = taken[foe];
      let v;
      if (back) {
        v = list.pop();
        board.set(prey, v);
      } else {
        v = board.get(prey);
        board.delete(prey);
        list.push(v);
      }
      tracks.push({
        g: v,
        a: S.pos(prey),
        b: slot(foe, back ? list.length : list.length - 1),
        lift: FLY,
        fly: true,
        s0: 1,
        s1: TAKEN,
      });
    }
    board.set(back ? m.from : m.to, stay);
    const side = m.flags.includes('k') ? ['h', 'f'] : m.flags.includes('q') ? ['a', 'd'] : null;
    if (side) {
      const [f, t] = side.map((x) => x + m.from[1]);
      const rook = board.get(back ? t : f);
      board.delete(back ? t : f);
      board.set(back ? f : t, rook);
      tracks.push({
        g: rook,
        a: S.pos(f),
        b: S.pos(t),
        lift: 0,
        swing: m.color === 'w' ? ROOK_SWING : -ROOK_SWING,
        s0: 1,
        s1: 1,
      });
    }
    return { tracks, gone, back };
  }

  // Aufsetzen der ziehenden Figur melden, genau einmal je Zug
  function land(r) {
    const f = r.onLand;
    r.onLand = null;
    if (f) f();
  }
  function finish() {
    const r = run;
    run = null;
    if (!r) return;
    for (const k of r.tracks) pose(k, r.back ? 0 : 1);
    if (r.gone) drop(r.gone);
    S.touchShadows();
    try {
      land(r);
    } finally {
      r.done();
    }
  }

  function play(m, back, opts) {
    const ms = opts && opts.ms !== undefined ? opts.ms : 420;
    finish(); // läuft noch etwas, zuerst sauber abschliessen
    return new Promise((done) => {
      // Fehler in apply() lehnt die Promise ab
      run = Object.assign(apply(m, back), { ms, done, t0: null, onLand: opts && opts.onLand });
      if (reduced || !(ms > 0)) return finish();
      for (const k of run.tracks) pose(k, back ? 1 : 0);
      S.touchShadows();
    });
  }

  S.onFrame((dt, now) => {
    if (!run) return false;
    if (run.t0 === null) run.t0 = now; // Uhr beginnt mit dem ersten gezeichneten Bild
    const t = (now - run.t0) / run.ms;
    if (t >= 1) finish();
    else {
      const e = ease(Math.max(0, t));
      for (const k of run.tracks) pose(k, run.back ? 1 - e : e);
      S.touchShadows();
      if (e > 0.5 && run.tracks[0].lift * Math.sin(Math.PI * e) < LAND) land(run);
    }
    return true;
  });

  return {
    group,
    sync(line, ply, ChessCtor) {
      const game = new ChessCtor();
      const lost = { w: [], b: [] };
      const n = ply === undefined ? line.length : ply;
      for (let i = 0; i < n; i++) {
        const m = game.move(line[i], { sloppy: true });
        if (!m) throw new Error(`pieces: illegal move ${line[i]}`);
        if (m.captured) lost[other(m.color)].push(m.captured);
      }
      finish();
      for (const g of [...board.values(), ...taken.w, ...taken.b]) drop(g);
      board.clear();
      game.board().forEach((row, r) =>
        row.forEach((p, f) => {
          if (!p) return;
          const sq = 'abcdefgh'[f] + (8 - r);
          const g = take(p.color, p.type);
          g.position.copy(S.pos(sq));
          board.set(sq, g);
        }),
      );
      for (const c of ['w', 'b']) {
        taken[c] = lost[c].map((type, i) => {
          const g = take(c, type);
          g.position.copy(slot(c, i));
          g.scale.setScalar(TAKEN);
          return g;
        });
      }
      S.touchShadows();
    },
    // opts: {ms, onLand}. onLand kommt, wenn die ziehende Figur sichtbar aufsetzt, spätestens beim Abschliessen
    move: (m, opts) => play(m, false, opts),
    unmove: (m, opts) => play(m, true, opts),
    settle: finish, // laufenden Zug sofort abschliessen
    // exact: nur wenn der Strahl die sichtbare Figur wirklich trifft. Die Zylinder wählen vor, das Netz entscheidet, die vorderste gilt.
    pick(raycaster, exact) {
      const { origin, direction } = raycaster.ray;
      const near = [];
      for (const [sq, g] of board) {
        let distance = Infinity;
        for (const [r, h] of BODY[g.userData.type]) {
          distance = Math.min(distance, hitCylinder(origin, direction, g.position, r, h));
        }
        if (distance < Infinity) near.push({ sq, distance });
      }
      if (exact) {
        for (const n of near) {
          const hit = raycaster.intersectObject(board.get(n.sq), true)[0];
          n.distance = hit ? hit.distance : Infinity;
        }
      }
      return (
        near.filter((n) => n.distance < Infinity).sort((a, b) => a.distance - b.distance)[0] || null
      );
    },
    at: (sq) => board.get(sq) || null,
  };
}

/* Zwei kleine Nacharbeiten an den fertigen Geometrien, der Code oben bleibt unverändert.
   Krone der Dame: beim Neuberechnen der Normalen ging der weiche Übergang an der Naht verloren.
   Bauer und Läufer: der Hals endet knapp unter dem Kopf, durch den Spalt sah man das Brett. */
function smoothSeam(geo) {
  const N = geo.attributes.normal;
  const rows = geo.parameters.points.length;
  const last = geo.parameters.segments * rows;
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    v.fromBufferAttribute(N, j)
      .add(w.fromBufferAttribute(N, last + j))
      .normalize();
    N.setXYZ(j, v.x, v.y, v.z);
    N.setXYZ(last + j, v.x, v.y, v.z);
  }
}
function closeNeck(geo, y) {
  // oberster Ring des Drehteils reicht bis in den Kopf
  const p = geo.attributes.position;
  const rows = geo.parameters.points.length;
  for (let i = rows - 1; i < p.count; i += rows) p.setY(i, y);
}

// Das Original in voller Auflösung: Vorlage für die vereinfachten Netze in src/slim.js, und Rückhalt, falls die fehlen
function fine(T) {
  const G = buildPieceGeometries(T);
  smoothSeam(G.q[1]);
  closeNeck(G.p[0], 0.54);
  closeNeck(G.b[0], 0.7);
  return G;
}
function buildGeometries(T) {
  if (Slim) {
    try {
      return Slim.read(T);
    } catch (e) {
      console.error(e);
    }
  }
  return fine(T);
}

export const Pieces = { buildGeometries, fine, create };
