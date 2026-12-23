/* Wege am Brett: Bögen, Zielringe, Schilder und die Markierungen der Auswahl. */
import * as THREE from 'three';
const ROUTE = '#ff5b35';
const BRASS = '#e9c98f';
const IVORY = '#f4ecdc';
const INK = '#1c1512';
const GROW = 650;
const STAGGER = 45;
const PULSE = 3400;
const SEGS = 48;
const Y = 0.12;
const RING_Y = 0.006;
const MARK_Y = 0.004;
const KEEP = 3;
const ENTER = 12; // Abstand in px: sichtbar bleiben / wieder erscheinen (Hysterese)
// Köpfe der Figuren (Höhe der Mitte, Radius in Feldern): die eigenen sollen unter keinem Schild verschwinden
const HEAD = {
  p: [0.65, 0.15],
  n: [0.78, 0.2],
  b: [0.86, 0.15],
  r: [0.74, 0.22],
  q: [1.05, 0.2],
  k: [1.15, 0.2],
};
const HIT = 4; // HIT: Trefferrand der Schilder in px, wie .sign::after
const EDGE = 8;
const REFRESH = 200; // Randabstand offener Schilder, Takt für die Hindernisse in ms
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const out = (t) => 1 - Math.pow(1 - t, 3);
const sm = (t) => t * t * (3 - 2 * t);

function create(S, o) {
  const T = THREE;
  const { signs: host, onPlay, onHover, obstacles } = o;
  const reduced = !!o.reduced;
  const group = new T.Group();
  const marks = new T.Group();
  group.name = 'routes';
  marks.name = 'marks';
  S.scene.add(group, marks);
  let maxSigns = o.maxSigns == null ? 3 : o.maxSigns;
  let arcs = [];
  let signs = [];
  let current = [];
  let keep = [];
  let targets = [];
  let off = null;
  let t0 = -1;
  let settled = false;
  let listHot = null;
  let signHot = null;
  let blocks = [];
  let blocksAt = -1e9;
  let markT = -1;

  /* --- Bleibende Teile: Ringe, Punkte, Scheiben --- */
  // Rotationsflächen aus Stützstellen [Radius, Farbe, Deckkraft]; Farbe und Deckkraft stecken in den Ecken
  function radial(stops, n = 64) {
    const pos = [];
    const col = [];
    const idx = [];
    const w = n + 1;
    for (const [r, c, a] of stops) {
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2;
        pos.push(Math.cos(t) * r, 0, -Math.sin(t) * r);
        col.push(c.r, c.g, c.b, a);
      }
    }
    for (let s = 0; s < stops.length - 1; s++) {
      if (stops[s + 1][0] > stops[s][0]) {
        for (let i = 0; i < n; i++) {
          const a = s * w + i;
          const b = a + w;
          idx.push(a, b, b + 1, a, b + 1, a + 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    return g;
  }
  const basic = (p) =>
    new T.MeshBasicMaterial(
      Object.assign({ transparent: true, depthWrite: false, toneMapped: false, fog: false }, p),
    );
  const W = new T.Color(1, 1, 1);
  const iv = S.lin(IVORY);
  const ink = S.lin(INK);
  const flat = {
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  };
  const K = new T.Color(0, 0, 0);
  const halo = (a, b) =>
    radial([
      [a - 0.018, K, 0],
      [a, K, 0.36],
      [a, W, 1],
      [b, W, 1],
      [b, K, 0.36],
      [b + 0.018, K, 0],
    ]);
  const ringGeo = { free: halo(0.272, 0.302), taken: halo(0.42, 0.452) };
  // Dunkler Saum aussen, damit Elfenbein auch auf Ahorn steht
  const markGeo = {
    ring: radial(
      [
        [0.37, ink, 0],
        [0.405, ink, 0.45],
        [0.405, iv, 1],
        [0.45, iv, 1],
        [0.45, ink, 0.45],
        [0.5, ink, 0],
      ],
      80,
    ),
    dot: radial(
      [
        [0, iv, 1],
        [0.115, iv, 1],
        [0.115, ink, 0.5],
        [0.19, ink, 0],
      ],
      40,
    ),
    disc: radial(
      [
        [0, iv, 0.5],
        [0.44, iv, 0.5],
        [0.452, iv, 0.95],
        [0.47, iv, 0.95],
        [0.47, ink, 0.4],
        [0.5, ink, 0],
      ],
      80,
    ),
  };
  const markMat = basic(flat);
  // Leere Dreiecke halten die beiden Shaderprogramme am Leben. Sonst würden sie nach jedem
  // dispose() neu übersetzt und jeder Zug begänne mit einem Ruckler.
  const nil = new T.BufferGeometry();
  nil.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(9), 3));
  const nilc = nil.clone();
  nilc.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12), 4));
  for (const [g, m] of [
    [nil, basic()],
    [nilc, basic(flat)],
  ]) {
    const k = new T.Mesh(g, m);
    k.frustumCulled = false;
    k.name = 'keeper';
    group.add(k);
  }

  /* --- Bögen --- */
  function build(r, n, top, taken) {
    const a = S.pos(r.from, Y);
    const b = S.pos(r.to, Y);
    const d = a.distanceTo(b);
    const c = a.clone().add(b).multiplyScalar(0.5);
    c.y = 0.3 + d * 0.22;
    const first = r.index === 0;
    const curve = new T.QuadraticBezierCurve3(a, c, b);
    const rad = first ? 12 : 8;
    const radius = (first ? 0.045 : 0.018) + (0.022 * Math.log(r.weight + 2)) / Math.log(top + 2);
    const geo = new T.TubeGeometry(curve, SEGS, radius, rad, false);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const base = first ? 0.95 : 0.35;
    const color = S.lin(first ? ROUTE : BRASS);
    const mesh = new T.Mesh(geo, basic({ color, opacity: base }));
    mesh.renderOrder = 20 + n - r.index;
    group.add(mesh);
    const arc = {
      r,
      first,
      base,
      op: base,
      mesh,
      step: rad * 6,
      order: mesh.renderOrder,
      delay: r.index * STAGGER,
      curve,
      from: a,
      to: b,
      grown: 0,
      ring: null,
      glow: null,
    };
    if (!taken.has(r.to)) {
      taken.add(r.to);
      const m = new T.Mesh(
        /c/.test((r.move && r.move.flags) || '') ? ringGeo.taken : ringGeo.free,
        basic(Object.assign({ color, opacity: 0 }, flat)),
      );
      m.position.copy(S.pos(r.to, RING_Y));
      m.renderOrder = 10 + (first ? 1 : 0);
      m.visible = false;
      group.add(m);
      arc.ring = m;
    }
    if (first) {
      arc.glow = glow(a, b, color);
      group.add(arc.glow);
    }
    return arc;
  }
  // Widerschein der Empfehlung auf dem Holz: ein weich auslaufendes Band unter dem Bogen
  function glow(a, b, color) {
    const N = 24;
    const M = 12;
    const half = 0.46;
    const dir = b.clone().sub(a);
    dir.y = 0;
    const len = dir.length();
    dir.normalize();
    const px = -dir.z;
    const pz = dir.x;
    const pos = [];
    const col = [];
    const idx = [];
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= M; j++) {
        const u = i / N;
        const v = (j / M) * 2 - 1;
        const x = a.x + dir.x * len * u;
        const z = a.z + dir.z * len * u;
        const e = sm(clamp(u / 0.25, 0, 1)) * sm(clamp((1 - u) / 0.12, 0, 1));
        const f = Math.pow(1 - v * v, 3);
        pos.push(x + px * v * half, RING_Y - 0.001, z + pz * v * half);
        col.push(1, 1, 1, e * f);
      }
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const p = i * (M + 1) + j;
        const q = p + M + 1;
        idx.push(p, p + 1, q + 1, p, q + 1, q);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    const m = new T.Mesh(g, basic(Object.assign({ color, opacity: 0 }, flat)));
    m.renderOrder = 5;
    m.userData = { n: N, step: M * 6 };
    return m;
  }

  /* --- Schilder --- */
  function sign(r, arc) {
    const el = document.createElement('button');
    const san = document.createElement('span');
    const name = document.createElement('span');
    const label = r.label || r.name || '';
    el.type = 'button';
    el.className = `sign${r.index === 0 ? ' sign--first' : ''}`;
    el.setAttribute('aria-label', `Play ${r.san}${label ? `, ${label}` : ''}`);
    san.className = 'sign__san';
    san.textContent = r.san;
    name.className = 'sign__name';
    name.textContent = label;
    el.append(san, name);
    el.style.visibility = 'hidden'; // bis zum ersten Erscheinen, sonst blitzt es beim Messen auf
    const s = {
      r,
      arc,
      el,
      index: r.index,
      w: 0,
      h: 0,
      now: 0,
      shown: false,
      hover: false,
      focus: false,
      open: false,
      active: false,
      left: -1e9,
      at: 0.5,
      to: -1,
      x: 0,
      y: 0,
      ok: false,
      tf: '',
      max: '',
    };
    const hot = () => {
      const i = s.hover || s.focus ? s.index : signHot === s.index ? null : signHot;
      if (i !== signHot) {
        signHot = i;
        if (onHover) onHover(i);
      }
      S.wake();
    };
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      s.hover = true;
      hot();
    });
    el.addEventListener('pointerleave', () => {
      s.hover = false;
      hot();
    });
    el.addEventListener('focus', () => {
      let v = true;
      try {
        v = el.matches(':focus-visible');
      } catch {}
      s.focus = v;
      hot();
    });
    el.addEventListener('blur', () => {
      s.focus = false;
      hot();
    });
    el.addEventListener('click', () => {
      if (s.shown && onPlay) onPlay(s.index);
    });
    return s;
  }
  // Grösse im geschlossenen Zustand, für alle zusammen: ein einziges Layout
  function measure() {
    for (const s of signs) {
      if (!s.active) {
        s.w = s.now = s.el.offsetWidth;
        s.h = s.el.offsetHeight;
      }
    }
  }
  const watch =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver((list) => {
          for (const e of list) {
            const s = signs.find((q) => q.el === e.target);
            if (!s) continue;
            const b = e.borderBoxSize && (e.borderBoxSize[0] || e.borderBoxSize);
            const w = b ? b.inlineSize : s.el.offsetWidth;
            const h = b ? b.blockSize : s.el.offsetHeight;
            if (!w) continue;
            s.now = w;
            if (!s.active && performance.now() - s.left > 600) {
              s.w = w;
              s.h = h;
            }
          }
          S.wake();
        })
      : null;
  function buildSigns() {
    dropSigns();
    if (!host) return;
    signs = current.slice(0, maxSigns).map((r) => sign(r, arcs[r.index]));
    if (!signs.length) return;
    const f = document.createDocumentFragment();
    for (const s of signs) f.append(s.el);
    host.append(f);
    measure();
    for (const s of signs) {
      conceal(s);
      if (watch) watch.observe(s.el);
    }
    mirror();
    blocksAt = -1e9;
  }
  function dropSigns() {
    if (!signs.length) return;
    const held = signs.some((s) => s.el === document.activeElement);
    const was = signHot;
    signHot = null;
    for (const s of signs) {
      if (watch) watch.unobserve(s.el);
      s.el.remove();
    }
    signs = [];
    // Fokus nicht verlieren: zurück aufs Brett, dort spielt Enter weiter
    if (held) {
      const st = S.canvas && S.canvas.closest('[tabindex]');
      if (st) st.focus({ preventScroll: true });
    }
    if (was != null && onHover) onHover(null);
  }
  function conceal(s) {
    s.shown = false;
    s.el.classList.add('is-hidden');
    s.el.tabIndex = -1;
    s.el.setAttribute('aria-hidden', 'true');
  }
  function reveal(s) {
    s.shown = true;
    s.el.style.visibility = '';
    s.el.classList.remove('is-hidden');
    s.el.tabIndex = 0;
    s.el.removeAttribute('aria-hidden');
  }
  function mirror() {
    for (const s of signs) {
      const v = listHot === s.index;
      if (v !== s.open) {
        s.open = v;
        s.el.classList.toggle('is-open', v);
      }
    }
  }

  const hits = (a, b, p) =>
    a[0] < b[2] + p && a[2] > b[0] - p && a[1] < b[3] + p && a[3] > b[1] - p;
  function readBlocks(now) {
    if (now - blocksAt < REFRESH) return;
    blocksAt = now;
    const list = obstacles ? obstacles() || [] : [];
    if (!list.length) {
      blocks = [];
      return;
    }
    const c = S.canvas.getBoundingClientRect();
    blocks = Array.from(list)
      .filter((r) => r && r.width && r.height)
      .map((r) => [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]);
  }
  // Stelle auf dem Bogen, 0.5 = Scheitel. Kurze Bögen nicht zudecken: dort rückt das Schild nach oben, bis es auf dem Bogen sitzt
  function spot(s, t) {
    const p = S.project(s.arc.curve.getPoint(t, tmp));
    const a = S.project(s.arc.from);
    const b = S.project(s.arc.to);
    p.y -=
      sm(clamp((100 - Math.hypot(a.x - b.x, a.y - b.y)) / 50, 0, 1)) * (s.h / 2 + 2) * (2 - 2 * t);
    return p;
  }
  // Mitten auf dem Bogen, ausser das Schild läge dort auf dem Kopf einer eigenen Figur: dann so weit wie nötig Richtung Ziel
  function settleSpots() {
    const heads = keep.map((k) => {
      const [y, r] = HEAD[k.type];
      const c = S.project(S.pos(k.sq, y));
      const e = S.project(S.pos(k.sq, y + r));
      return [c.x, c.y, Math.max(3, Math.abs(c.y - e.y) * 1.1)];
    });
    for (const s of signs) {
      if (!s.w || s.active) continue;
      let best = 1e9;
      let to = 0.5;
      const cost = (t, pad) => {
        const p = spot(s, t);
        const X = s.w / 2 + HIT + pad;
        const Y = s.h / 2 + HIT + pad;
        let n = 0;
        for (const [x, y, r] of heads) {
          const u = X + r - Math.abs(p.x - x);
          const v = Y + r - Math.abs(p.y - y);
          if (u > 0 && v > 0) n += Math.min(1, Math.min(u, v) / (2 * r));
        }
        return n;
      };
      for (let t = 0.5; t < 1.01; t += 0.1) {
        const c = cost(t, Math.abs(t - s.to) < 0.01 ? -2 : 0);
        if (c < best - 0.05) {
          best = c;
          to = t;
        }
        if (c <= 0) break;
      }
      if (s.to < 0) s.at = to;
      s.to = to;
    }
  }
  const tmp = new T.Vector3();
  // Liefert true, solange ein Schild noch auf dem Weg zu seiner Stelle ist
  function place(now, dt = 1e9) {
    if (!signs.length) return false;
    let busy = false;
    if (now - blocksAt >= REFRESH) settleSpots();
    readBlocks(now);
    const { w, h } = S.size(); // erst lesen …
    // Bei gewählter Figur geben Schilder die legalen Felder frei
    const free = targets.map((q) => S.project(S.pos(q)));
    for (const s of signs) {
      const d = s.to - s.at;
      if (d && s.to >= 0) {
        s.at = reduced || Math.abs(d) < 0.002 ? s.to : s.at + d * (1 - Math.exp(-dt / 120));
        busy = true;
      }
      const p = spot(s, s.at);
      s.x = p.x;
      s.y = p.y;
      s.ok =
        !free.some(
          (f) => Math.abs(f.x - p.x) < s.w / 2 + HIT + 6 && Math.abs(f.y - p.y) < s.h / 2 + HIT + 6,
        ) &&
        p.visible !== false &&
        s.arc.grown > 0.55 &&
        s.w > 0;
      const a = s.shown && (s.hover || s.focus || s.open);
      if (a !== s.active) {
        s.active = a;
        if (!a) s.left = now;
      }
    }
    // … dann ordnen: das offene Schild zuerst, damit es nicht unter dem Zeiger verschwindet, sonst nach Rang
    const done = [];
    const order = signs.slice().sort((a, b) => b.active - a.active || a.index - b.index);
    for (const s of order) {
      const pad = s.shown ? KEEP : ENTER;
      const q = [s.x - s.w / 2, s.y - s.h / 2, s.x + s.w / 2, s.y + s.h / 2];
      const ok =
        s.ok &&
        q[0] >= pad &&
        q[1] >= pad &&
        q[2] <= w - pad &&
        q[3] <= h - pad &&
        !blocks.some((b) => hits(q, b, pad)) &&
        !done.some((b) => hits(q, b, pad));
      s.ok = ok;
      let x = s.x;
      let max = '';
      if (ok && (s.active || s.now > s.w + 1)) {
        // offen: in den freien Streifen auf dieser Höhe schieben
        let l = EDGE;
        let r = w - EDGE;
        for (const b of blocks) {
          if (q[1] < b[3] + KEEP && q[3] > b[1] - KEEP) {
            if ((b[0] + b[2]) / 2 > s.x) r = Math.min(r, b[0] - EDGE);
            else l = Math.max(l, b[2] + EDGE);
          }
        }
        const half = Math.min(s.now, r - l) / 2;
        x = clamp(x, l + half, Math.max(l + half, r - half));
        max = `${Math.floor(Math.max(r - l, s.w))}px`;
        q[0] = x - half;
        q[2] = x + half;
      } // Nachbarn weichen dem offenen Schild
      if (ok) done.push(q);
      // … und schreiben, nur was sich ändert
      const tf = `translate(${x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%)`;
      const z = s.active ? '2' : '';
      if (max !== s.max) {
        s.max = max;
        s.el.style.maxWidth = max;
      }
      if (tf !== s.tf && (ok || s.shown || !s.tf)) {
        s.tf = tf;
        s.el.style.transform = tf;
      }
      if (z !== s.el.style.zIndex) s.el.style.zIndex = z;
      if (ok !== s.shown) (ok ? reveal : conceal)(s);
    }
    return busy;
  }

  /* --- Bild für Bild --- */
  // Liefert true, solange sich etwas bewegt, 'soft' beim blossen Pulsieren, sonst nichts: dann steht das Bild
  let puls = 0;
  function tick(dt, now) {
    let hot = false;
    let soft = false;
    if (arcs.length) {
      if (t0 < 0) t0 = now;
      const e = reduced ? 1e9 : now - t0;
      const on = listHot != null ? listHot : signHot;
      const mix = reduced ? 1 : 1 - Math.exp(-dt / 70);
      const live = reduced ? 0 : S.live();
      // Das Pulsieren schläft mit dem Schwanken ein und beginnt danach wieder von vorn
      if (e > GROW && live > 0) {
        puls += dt;
        soft = true;
      } else puls = 0;
      const q = live * (0.5 - 0.5 * Math.cos((puls / PULSE) * Math.PI * 2));
      let busy = false;
      for (const a of arcs) {
        if (!settled) {
          const t = clamp((e - a.delay) / GROW, 0, 1);
          const g = out(t);
          const n = Math.round(g * SEGS);
          if (t < 1) busy = true;
          a.grown = t;
          a.mesh.visible = n > 0;
          a.mesh.geometry.setDrawRange(0, n * a.step);
          if (a.glow) {
            const u = a.glow.userData;
            a.glow.geometry.setDrawRange(0, Math.round(g * u.n) * u.step);
          }
        }
        const h = on === a.r.index;
        const to = h ? 0.95 : a.base;
        const p = a.first ? q : 0;
        if (a.op !== to) {
          a.op = Math.abs(to - a.op) < 0.003 ? to : a.op + (to - a.op) * mix;
          hot = true;
        }
        a.dim = (a.dim || 0) + ((h ? 0 : p * 0.2) - (a.dim || 0)) * mix;
        a.mesh.material.opacity = a.op - a.dim;
        const ro = h && !a.first ? 20 + arcs.length - 0.5 : a.order;
        if (ro !== a.mesh.renderOrder) a.mesh.renderOrder = ro;
        if (a.glow) a.glow.material.opacity = 0.26 - p * 0.09;
        if (a.ring) {
          const k = clamp((e - a.delay - GROW * 0.6) / 320, 0, 1);
          const v = out(k);
          if (k < 1) busy = true;
          a.ring.visible = k > 0;
          a.ring.scale.setScalar(0.7 + 0.3 * v);
          a.ring.material.opacity = Math.min(0.95, a.op * (a.first ? 1 : 1.5)) * v;
        }
      }
      if (busy || !settled) hot = true;
      settled = !busy;
      if (place(now, dt)) S.wake();
    }
    if (markT !== -1) {
      if (markT === -2) markT = now;
      const k = reduced ? 1 : clamp((now - markT) / 160, 0, 1);
      const v = out(k);
      hot = true;
      markMat.opacity = v;
      for (const m of marks.children) m.scale.setScalar(0.8 + 0.2 * v);
      if (k >= 1) markT = -1;
    }
    if (!arcs.length && markT === -1) stop();
    return hot || (soft && 'soft');
  }
  function run() {
    if (!off) off = S.onFrame(tick);
  }
  function stop() {
    if (off) {
      const f = off;
      off = null;
      f();
    }
  }

  /* --- Nach aussen --- */
  function clear() {
    dropSigns();
    for (const a of arcs) {
      for (const m of [a.mesh, a.ring, a.glow]) {
        if (m) {
          group.remove(m);
          if (m !== a.ring) m.geometry.dispose();
          m.material.dispose();
        }
      }
    }
    arcs = [];
    current = [];
    keep = [];
    listHot = null;
    t0 = -1;
    settled = false;
    puls = 0;
    if (markT === -1) stop();
    S.invalidate();
  }
  // own: eigene Figuren [{sq,type}], deren Köpfe frei bleiben sollen
  function show(routes, own) {
    clear();
    current = routes || [];
    keep = own || [];
    if (!current.length) return;
    const top = Math.max(...current.map((r) => r.weight));
    const taken = new Set();
    arcs = current.map((r, i) =>
      build(r.index === i ? r : Object.assign({}, r, { index: i }), current.length, top, taken),
    );
    for (const a of arcs) {
      a.mesh.visible = false;
      if (a.glow) a.glow.geometry.setDrawRange(0, 0);
    }
    buildSigns();
    run();
  }
  // Wachsende Bögen sofort fertig zeichnen, für die Postkarte
  function finish() {
    if (!arcs.length || settled) return;
    const now = performance.now();
    t0 = now - GROW * 1.6 - 320 - STAGGER * arcs.length;
    tick(16, now);
    S.invalidate();
  }
  function hover(i) {
    listHot = i == null ? null : i;
    mirror();
    S.wake();
  }
  function deselect() {
    targets = [];
    while (marks.children.length) marks.remove(marks.children[0]);
    markT = -1;
    if (!arcs.length) stop();
    S.invalidate();
  }
  function select(sq, list) {
    deselect();
    targets = (list || []).map((t) => t.sq);
    const add = (geo, q, order) => {
      const m = new T.Mesh(geo, markMat);
      m.position.copy(S.pos(q, MARK_Y));
      m.renderOrder = order;
      marks.add(m);
    };
    for (const t of list || []) add(t.capture ? markGeo.disc : markGeo.dot, t.sq, 7);
    add(markGeo.ring, sq, 8);
    markMat.opacity = reduced ? 1 : 0;
    markT = -2;
    run();
  }
  function setMaxSigns(n) {
    if (n === maxSigns) return;
    maxSigns = n;
    if (arcs.length) {
      buildSigns();
      S.wake();
    }
  }
  // Schriften können nach dem ersten Messen eintreffen
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', () => {
      if (signs.length) {
        measure();
        S.wake();
      }
    });
  }

  return { show, clear, finish, hover, select, deselect, setMaxSigns, group, marks };
}
export const Routes = { create };
