// Zeichnet App-Symbole und Vorschaubild aus der fertigen Seite:  node tools/build.js && node tools/build-icons.js      (braucht Playwright)
// Springer, Brett, Licht und Schrift stammen aus der Seite selbst. Ändert sich dort etwas, einfach neu laufen lassen.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { open } = require('../test/browser');
const R = path.resolve(__dirname, '..');

/* --- PNG schreiben, ohne fremdes Werkzeug --- */
const TABLE = Int32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc = (b) => {
  let c = -1;
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
const chunk = (t, d) => {
  const b = Buffer.concat([Buffer.from(t, 'latin1'), d]);
  const o = Buffer.alloc(8 + b.length);
  o.writeUInt32BE(d.length);
  b.copy(o, 4);
  o.writeUInt32BE(crc(b), 4 + b.length);
  return o;
};
function png(w, h, kind, data, extra = []) {
  // kind: 2 RGB, 3 Palette, 6 RGBA
  const n = { 2: 3, 3: 1, 6: 4 }[kind];
  const row = w * n;
  const raw = Buffer.alloc((row + 1) * h);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = kind;
  const line = Buffer.alloc(row);
  for (let y = 0; y < h; y++) {
    let best = Infinity;
    const at = y * row;
    const up = y ? at - row : -1;
    for (const f of kind === 3 ? [0] : [0, 1, 2, 3, 4]) {
      let sum = 0; // je Zeile der Filter mit den kleinsten Resten
      for (let i = 0; i < row; i++) {
        const a = i >= n ? data[at + i - n] : 0;
        const b = y ? data[up + i] : 0;
        const c = i >= n && y ? data[up + i - n] : 0;
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const v =
          (data[at + i] -
            (f === 1
              ? a
              : f === 2
                ? b
                : f === 3
                  ? (a + b) >> 1
                  : f === 4
                    ? pa <= pb && pa <= pc
                      ? a
                      : pb <= pc
                        ? b
                        : c
                    : 0)) &
          255;
        line[i] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < best) {
        best = sum;
        raw[y * (row + 1)] = f;
        line.copy(raw, y * (row + 1) + 1);
      }
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    ...extra,
    chunk('IDAT', zlib.deflateSync(raw, { level: 9, memLevel: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const strip = (d, n) => {
  const o = Buffer.alloc((d.length / 4) * n);
  for (let i = 0, j = 0; i < d.length; i += 4) for (let k = 0; k < n; k++) o[j++] = d[i + k];
  return o;
};

// Palette mit 144 Farben, das hält og.png bei 300 KB: Startwerte aus dem Halbieren des Farbraums, mit k-means nachgezogen, Rest mit Floyd-Steinberg verteilt
const COLORS = 144;
const SPREAD = 0.6;
function indexed(w, h, rgb) {
  const some = [];
  for (let i = 0; i < w * h; i += 7) some.push([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]);
  const boxes = [some];
  while (boxes.length < COLORS) {
    let k = 0;
    let ch = 0;
    let top = -1;
    boxes.forEach((b, i) => {
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of b) {
          if (p[c] < lo) lo = p[c];
          if (p[c] > hi) hi = p[c];
        }
        const s = (hi - lo) * Math.sqrt(b.length);
        if (s > top) {
          top = s;
          k = i;
          ch = c;
        }
      }
    });
    const b = boxes[k].sort((p, q) => p[ch] - q[ch]);
    boxes.splice(k, 1, b.slice(0, b.length >> 1), b.slice(b.length >> 1));
  }
  const pal = new Float64Array(COLORS * 3);
  boxes.forEach((b, i) => {
    for (let c = 0; c < 3; c++) pal[i * 3 + c] = b.reduce((s, p) => s + p[c], 0) / b.length;
  });
  const near = (r, g, b) => {
    let k = 0;
    let top = 1e9;
    for (let i = 0; i < pal.length; i += 3) {
      const x = r - pal[i];
      const y = g - pal[i + 1];
      const z = b - pal[i + 2];
      const d = x * x * 0.9 + y * y * 1.4 + z * z * 0.7;
      if (d < top) {
        top = d;
        k = i;
      }
    }
    return k;
  };
  for (let t = 0; t < 6; t++) {
    const sum = new Float64Array(1024);
    for (const [r, g, b] of some) {
      const k = (near(r, g, b) / 3) * 4;
      sum[k] += r;
      sum[k + 1] += g;
      sum[k + 2] += b;
      sum[k + 3]++;
    }
    for (let i = 0; i < COLORS; i++) {
      if (sum[i * 4 + 3]) {
        for (let c = 0; c < 3; c++) pal[i * 3 + c] = sum[i * 4 + c] / sum[i * 4 + 3];
      }
    }
  }
  for (let i = 0; i < pal.length; i++) pal[i] = Math.round(pal[i]);
  const e = Float32Array.from(rgb);
  const out = Buffer.alloc(w * h);
  const cut = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const k = near(cut(e[i]), cut(e[i + 1]), cut(e[i + 2]));
      out[y * w + x] = k / 3;
      for (let c = 0; c < 3; c++) {
        const d = (cut(e[i + c]) - pal[k + c]) * SPREAD;
        if (x < w - 1) e[i + 3 + c] += (d * 7) / 16;
        if (y < h - 1) {
          if (x) e[i + w * 3 - 3 + c] += (d * 3) / 16;
          e[i + w * 3 + c] += (d * 5) / 16;
          if (x < w - 1) e[i + w * 3 + 3 + c] += d / 16;
        }
      }
    }
  }
  return png(w, h, 3, out, [chunk('PLTE', Buffer.from(pal))]);
}

/* --- Zeichnen, läuft in der Seite --- */
async function draw() {
  await OA.app.ready;
  await document.fonts.load('italic 400 132px Newsreader', 'Arcline');
  const T = THREE;
  const { S, R, P } = OA.app;
  const out = {};
  const ROUTE = '#ff5b35';
  S.override = () => true; // ab hier zeichnet nur noch dieses Skript
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    return [c, g];
  };
  const light = (g, w, h, x, y, rx, ry, stops) => {
    g.save();
    g.fillStyle = stops[2];
    g.fillRect(0, 0, w, h);
    g.translate(w * x, h * y);
    g.scale(w * rx, h * ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    stops.forEach((c, i) => q.addColorStop([0, 0.6, 1][i], c));
    g.fillStyle = q;
    g.fillRect(-3, -3, 6, 6);
    g.restore();
  };
  const shoot = (scene, cam, w, h) => {
    S.renderer.setPixelRatio(1);
    S.renderer.setSize(w, h, false);
    S.renderer.shadowMap.needsUpdate = true;
    S.renderer.render(scene, cam);
    return S.renderer.domElement;
  };
  const pixels = (c, g) => {
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768));
    return { w: c.width, h: c.height, data: btoa(s) };
  };

  /* Symbol: der Springer im Lampenlicht unter einem Bogen */
  OA.app.load([], 0);
  const stage = new T.Scene();
  const knight = P.at('g1').clone(true);
  stage.environment = S.scene.environment;
  knight.position.set(0, 0, 0);
  knight.rotation.y = 0.35;
  stage.add(knight);
  knight.traverse((m) => {
    if (m.isMesh) {
      m.material = m.material.clone();
      m.material.envMapIntensity = 0.62;
    }
  });
  const lamp = new T.SpotLight('#ffd6a0', 1.95, 0, 0.6, 0.8, 1);
  const spill = new T.DirectionalLight(ROUTE, 1.5); // der Bogen wirft etwas Licht auf Ohren und Stirn
  lamp.position.set(-4.5, 5.2, 3.2);
  lamp.target.position.set(0, 0.5, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.012;
  lamp.shadow.camera.near = 2;
  lamp.shadow.camera.far = 14;
  spill.position.set(3, 2.4, -3);
  stage.add(lamp, lamp.target, spill);
  const N = 1024;
  function icon(k) {
    // k: Grösse des Motivs. Kleiner für Symbole, die das System rund ausschneidet
    const [c, g] = sheet(N, N);
    const at = (y) => 0.56 + (y - 0.56) * k;
    const ax = (x) => 0.5 + (x - 0.5) * k;
    light(g, N, N, 0.42, 0.34, 0.8, 0.8, ['#3a261b', '#1a120c', '#0e0906']);
    g.strokeStyle = ROUTE;
    g.lineWidth = 0.066 * k * N;
    for (const [a, blur] of [
      [0.45, 0.09],
      [1, 0],
    ]) {
      g.globalAlpha = a;
      g.shadowColor = ROUTE;
      g.shadowBlur = blur * N;
      g.beginPath();
      g.moveTo(ax(0.035) * N, at(1.3) * N);
      g.quadraticCurveTo(0.5 * N, at(-0.95) * N, ax(0.965) * N, at(1.3) * N);
      g.stroke();
    }
    const cam = new T.PerspectiveCamera(16, 1, 0.1, 50);
    cam.position.set(0, 1.12, 6);
    cam.lookAt(0, 0.5, 0);
    cam.zoom = 1.36 * k;
    cam.setViewOffset(N * 2, N * 2, 0.01 * k * N * 2, -(at(0.7) - 0.5) * N * 2, N * 2, N * 2);
    g.drawImage(shoot(stage, cam, N * 2, N * 2), 0, 0, N, N);
    return c;
  }
  const small = (from, n, round) => {
    const [c, g] = sheet(n, n);
    if (round) {
      const r = n * 0.225;
      g.beginPath();
      g.moveTo(r, 0);
      g.arcTo(n, 0, n, n, r);
      g.arcTo(n, n, 0, n, r);
      g.arcTo(0, n, 0, 0, r);
      g.arcTo(0, 0, n, 0, r);
      g.clip();
    }
    g.drawImage(from, 0, 0, n, n);
    return pixels(c, g);
  };
  const full = icon(1);
  const safe = icon(0.84);
  for (const n of [192, 512]) {
    out[`icons/icon-${n}`] = small(full, n, true);
    out[`icons/maskable-${n}`] = small(safe, n);
  }
  out['icons/icon-180'] = small(full, 180);

  /* Vorschaubild: das Brett nach 1. e4 e5 2. Nf3 Nc6, der Bogen zeigt auf Bb5 */
  OA.app.load(['e4', 'e5', 'Nf3', 'Nc6'], 4);
  R.finish();
  R.marks.visible = false;
  const W = 1200;
  const H = 630;
  const [c, g] = sheet(W, H);
  const far = 23;
  const turn = 0.24;
  const tilt = 1;
  const look = new T.Vector3(0, 0.2, 0.2);
  const cam = new T.PerspectiveCamera(22, W / H, 0.5, 140);
  cam.position.setFromSphericalCoords(far, tilt, turn).add(look);
  cam.lookAt(look);
  cam.setViewOffset(W, H, -0.185 * W, -0.012 * H, W, H);
  S.scene.fog.near = far + 3;
  S.scene.fog.far = far + 24;
  light(g, W, H, 0.6, 0.35, 1.2, 0.9, ['#241811', '#120d09', '#0a0705']);
  g.drawImage(shoot(S.scene, cam, W * 2, H * 2), 0, 0, W, H);
  const veil = g.createLinearGradient(0, 0, W * 0.42, 0);
  veil.addColorStop(0, 'rgba(14,9,6,.6)');
  veil.addColorStop(0.55, 'rgba(14,9,6,.33)');
  veil.addColorStop(1, 'rgba(14,9,6,0)');
  g.fillStyle = veil;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#f4ecdc';
  g.font = 'italic 400 132px Newsreader';
  g.fillText('Arcline', 72, 336);
  out.og = pixels(c, g);
  return out;
}

(async () => {
  const a = await open({ width: 900, height: 700, reduced: true });
  try {
    const made = await a.page.evaluate(draw);
    if (a.errors.length) throw new Error(a.errors.join('\n'));
    fs.mkdirSync(path.join(R, 'icons'), { recursive: true });
    for (const [name, { w, h, data }] of Object.entries(made)) {
      const d = Buffer.from(data, 'base64');
      const clear = /icon-(192|512)/.test(name);
      const b =
        name === 'og'
          ? indexed(w, h, strip(d, 3))
          : png(w, h, clear ? 6 : 2, strip(d, clear ? 4 : 3));
      fs.writeFileSync(path.join(R, `${name}.png`), b);
      console.log(`${name}.png`, `${w}x${h}`, `${(b.length / 1024).toFixed(0)} KB`);
    }
  } finally {
    await a.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
