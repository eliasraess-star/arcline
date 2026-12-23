/* Klang: Holzfigur auf Holzbrett, gerechnet statt aufgenommen.
   Modale Synthese: Ein kurzer Kraftstoss (Berührzeit rund 1 ms) regt die Eigenschwingungen einer freien Holzplatte in Brettgrösse an.
   Die Frequenzverhältnisse sind die der Platte, also unharmonisch, und jede Schwingung verliert pro Periode gleich viel Energie:
   Hohes verklingt schneller als Tiefes. Genau daran erkennt das Ohr Holz. */

const { PI, abs, sin, cos, exp, max, min, round, tanh } = Math;

// Freie quadratische Platte, 47 × 47 × 1.8 cm Ahorn: Grundton in Hz, dann [Verhältnis, m, n, Paar]. Die Form dazu ist P_m(x)·P_n(y), bei Paaren ± vertauscht.
// Gleiche Verhältnisse liegen im echten Holz wegen der Faser leicht auseinander.
const BASE = 195;
const MODES = [
  [1, 1, 1, 0],
  [1.455, 2, 0, -1],
  [1.802, 2, 0, 1],
  [2.55, 2, 1, 0],
  [2.63, 1, 2, 0],
  [4.48, 3, 0, 0],
  [4.6, 0, 3, 0],
  [4.729, 2, 2, 0],
  [5.143, 3, 1, -1],
  [5.73, 3, 1, 1],
  [7.72, 3, 2, 0],
  [7.95, 2, 3, 0],
  [8.695, 4, 0, -1],
  [9.092, 4, 0, 1],
  [9.65, 4, 1, 0],
  [9.88, 1, 4, 0],
  [11.349, 3, 3, 0],
  [12.51, 4, 2, 1],
];
const PIECE = [
  [1480, 0.5],
  [2130, 0.42],
  [2890, 0.2],
]; // die Figur selbst: kurz und trocken
const LEGENDRE = [
  () => 1,
  (x) => x,
  (x) => 1.5 * x * x - 0.5,
  (x) => 2.5 * x * x * x - 1.5 * x,
  (x) => (35 * x * x * x * x - 30 * x * x + 3) / 8,
];
const MASS = { p: 0.9, n: 1, b: 0.98, r: 1.04, q: 1.1, k: 1.14 }; // schwere Figuren liegen länger auf und klingen dunkler
const LEVEL = 0.42;
const VOICES = 4;
const SLEEP = 20000;
const LATE = 250;

// Eine Berührung ab Sekunde at in out rechnen. tc: Berührzeit in ms, pitch: Tonlage, loss: Verlust je Schwingung, damp: Verlust durch den Tisch, body: Anteil der Figur
function strike(
  out,
  rate,
  { at = 0, gain, tc, pitch = 1, loss = 0.052, damp = 38, body = 0.5, x = 0, y = 0 },
  rnd,
) {
  const from = round(at * rate);
  const room = out.length - from;
  const n = max(4, round((tc / 1000) * rate));
  const push = new Float32Array(n + 1);
  const part = new Float32Array(room);
  // Kraftstoss wie bei zwei gewölbten Körpern, leicht rau. Gebraucht wird seine Änderung, so bleibt kein Gleichanteil
  let was = 0;
  for (let i = 1; i <= n; i++) {
    const p = i < n ? Math.pow(sin((PI * i) / n), 1.5) * (1 + (rnd() - 0.5) * 0.22) : 0;
    push[i] = p - was;
    was = p;
  }
  const ring = (f, g, l, d) => {
    if (f > rate * 0.42 || abs(g) < 1e-4) return;
    const w = (2 * PI * f) / rate;
    const k = d + PI * f * l;
    const r = exp(-k / rate);
    const a = 2 * r * cos(w);
    const b = r * r;
    const s = g * sin(w);
    const end = min(room, n + round((9.5 / k) * rate));
    for (let i = 0, p = 0, q = 0; i < end; i++) {
      const v = (i <= n ? push[i] * s : 0) + a * p - b * q;
      q = p;
      p = v;
      part[i] += v;
    }
  };
  // Brett und, etwas verstimmt und leiser, die Tischplatte darunter: dicht genug, dass kein einzelner Ton heraussticht
  for (const [q, m, k, pair] of MODES) {
    const P = LEGENDRE;
    const g = pair ? 0.7 * (P[m](x) * P[k](y) + pair * P[k](x) * P[m](y)) : P[m](x) * P[k](y);
    const f = BASE * q * pitch * (1 + (rnd() - 0.5) * 0.014);
    const lift = q / (q + 2.2);
    ring(f, (g + 0.1) * lift, loss, damp);
    ring(f * 1.117, (0.3 - 0.55 * g) * lift, loss * 1.15, damp * 1.3);
  }
  for (const [f, g] of PIECE) ring(f * pitch * (1 + (rnd() - 0.5) * 0.05), g * body, 0.075, 60);
  let top = 0;
  for (const v of part) top = max(top, abs(v));
  if (top) {
    for (let i = 0, s = (gain * (1 + (rnd() - 0.5) * 0.16)) / top; i < room; i++) {
      out[from + i] += part[i] * s;
    }
  }
}

const spot = (sq) => ({ x: (sq.charCodeAt(0) - 100.5) / 4.7, y: (sq.charCodeAt(1) - 52.5) / 4.7 });
// Welche Berührungen ein Zug auslöst. Zeiten in Sekunden
function plan(mv, check, back, rnd) {
  const w = MASS[mv.promotion || mv.piece] || 1;
  const at = spot(back ? mv.from : mv.to);
  const flags = mv.flags || '';
  const jit = (a, b) => a + rnd() * b;
  const land = (o = {}) => ({ ...at, gain: 0.235 * w, tc: 1.2 * w, ...o });
  if (back) return [land({ gain: 0.1, tc: 1.55, body: 0.25 })];
  let hits;
  if (mv.captured) {
    hits = [
      land({ gain: 0.245, tc: 0.62, pitch: 1.28, body: 1.5, loss: 0.05 }),
      land({ at: jit(0.04, 0.008), gain: 0.29 * w, tc: 0.92, body: 0.9 }),
    ];
  } // Figur an Figur, dann aufs Brett
  else if (/[kq]/.test(flags)) {
    const f = flags.includes('k') ? 'f' : 'd';
    hits = [land(), land({ ...spot(f + mv.to[1]), at: jit(0.086, 0.008), gain: 0.21, tc: 1.08 })];
  } // König, dann Turm
  else hits = [land(), land({ at: jit(0.011, 0.007), gain: 0.04, tc: 0.9 })]; // aufgesetzt, der Fuss kippt noch kaum hörbar nach
  if (mv.promotion) {
    hits = [
      ...hits.map((h) => ({ ...h, gain: h.gain * 0.5, tc: h.tc * 0.85 })),
      land({ at: jit(0.105, 0.01), gain: 0.275, tc: 1.25 }),
    ];
  } // Bauer, dann die neue Figur
  const last = max(...hits.map((h) => h.at || 0));
  if (check === 'check') {
    hits.push({
      ...at,
      at: last + jit(0.082, 0.008),
      gain: 0.072,
      tc: 0.7,
      pitch: 1.5,
      loss: 0.022,
      body: 0.2,
    });
  } // ein Fingerknöchel, weit weg
  if (check === 'mate') {
    hits.push({
      ...at,
      at: last + jit(0.15, 0.01),
      gain: 0.21,
      tc: 2.3,
      pitch: 0.66,
      loss: 0.011,
      damp: 6,
      body: 0.05,
    });
  } // tief, klingt aus
  return hits;
}

// Fertiger Klang als Samples: endet von selbst in Stille, die letzten 12 ms werden sicher auf null geführt
function render(mv, check, { back = false, rate = 48000, rnd = Math.random } = {}) {
  const hits = plan(mv, check, back, rnd);
  const long = max(...hits.map((h) => (h.at || 0) + (h.damp ? 0.62 : 0.11)));
  const out = new Float32Array(round(long * rate));
  const n = round(0.012 * rate);
  for (const h of hits) strike(out, rate, h, rnd);
  for (let i = 0; i < n; i++) out[out.length - 1 - i] *= 0.5 - 0.5 * cos((PI * i) / n);
  return out;
}

// Ausgang: bis LEVEL unverändert, darüber weich gebogen. Mehr als LEVEL·1.5 kommt nie heraus, egal wie viele Klänge sich treffen
function wire(ctx) {
  const s = ctx.createWaveShaper();
  const g = ctx.createGain();
  const N = 2048;
  const curve = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const v = (i / N) * 2 - 1;
    const a = abs(v);
    curve[i] =
      a <= LEVEL ? v : (v < 0 ? -1 : 1) * LEVEL * (1 + 0.5 * tanh((a - LEVEL) / (LEVEL * 0.5)));
  }
  s.curve = curve;
  s.connect(g);
  g.connect(ctx.destination);
  return { input: s, out: g.gain };
}

function create() {
  let on = true;
  let ctx = null;
  let bus = null;
  let nap = 0;
  let crowd = 0;
  let then = 0;
  const voices = [];
  const still = () => {
    clearTimeout(nap);
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  };
  const later = () => {
    clearTimeout(nap);
    nap = setTimeout(still, on ? SLEEP : 200);
  };
  // Nur aus einer Geste heraus: vorher schweigt die Seite, sonst warnt der Browser. Nach Anruf oder Sperre («interrupted») holt sie jede Geste zurück
  function open() {
    const u = navigator.userActivation;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C || (u && !u.hasBeenActive)) return;
    try {
      if (!ctx) {
        if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // iOS: Musik läuft weiter, der Stummschalter gilt
        ctx = new C({ latencyHint: 'interactive' });
        bus = wire(ctx);
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      later();
    } catch (e) {
      ctx = null;
    }
  }
  for (const n of ['pointerdown', 'mousedown', 'pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(
      n,
      (e) => {
        if (on && e.isTrusted && e.key !== 'Escape') open();
      },
      { capture: true, passive: true },
    );
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) still();
  });

  function sound(samples, born) {
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    // Schnelle Folgen schaukeln sich nicht auf: Je dichter, desto leiser. Zu viele Stimmen: Die älteste geht
    crowd = crowd * exp((then - born) / 300) + 1;
    then = born;
    g.gain.value = 1 / (1 + 0.45 * (crowd - 1));
    while (voices.length >= VOICES) {
      const v = voices.shift();
      v.g.gain.setTargetAtTime(0, t, 0.004);
      v.src.stop(t + 0.03);
    }
    buf.getChannelData(0).set(samples);
    src.buffer = buf;
    src.connect(g);
    g.connect(bus.input);
    const me = { src, g };
    voices.push(me);
    src.onended = () => {
      g.disconnect();
      const i = voices.indexOf(me);
      if (i >= 0) voices.splice(i, 1);
    };
    src.start();
    later();
  }
  // mv: Zug aus chess.js, check: ''|'check'|'mate', back: zurückgenommen
  function move(mv, check, back) {
    if (!on || !ctx || !mv || document.hidden) return;
    const born = performance.now();
    const go = () => {
      if (on && ctx.state === 'running' && performance.now() - born < LATE) {
        try {
          sound(render(mv, check, { back, rate: ctx.sampleRate }), born);
        } catch {}
      }
    };
    if (ctx.state === 'running') go();
    else ctx.resume().then(go, () => {});
  } // zu spät geweckt: lieber still als verspätet

  return {
    on: () => on,
    move,
    toggle() {
      on = !on;
      if (on) {
        open();
        if (bus) {
          bus.out.cancelScheduledValues(0);
          bus.out.setValueAtTime(1, ctx.currentTime);
        }
        move({ piece: 'p', to: 'e4', flags: 'n' }, '');
      } // hörbare Antwort auf den Knopf
      else if (ctx) {
        bus.out.setTargetAtTime(0, ctx.currentTime, 0.012);
        later();
      }
      return on;
    },
    state: () => (ctx ? ctx.state : 'none'),
  };
}

export const Sound = { create, render, wire };
