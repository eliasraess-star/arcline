/**
 * The sound of a wooden piece on a wooden board, computed instead of recorded.
 *
 * Modal synthesis: a short push (contact of about 1 ms) excites the natural vibrations of a free wooden
 * plate the size of the board. The ratios are those of a plate, so they are not harmonic, and every
 * vibration loses the same share of energy per cycle: high notes die away faster than low ones.
 * That is what makes the ear say wood.
 */
const { PI, abs, cos, exp, max, min, round, sin } = Math;

// Free square plate, 47 × 47 × 1.8 cm of maple: base note in Hz, then [ratio, m, n, pair].
// The shape is P_m(x)·P_n(y), for pairs ± the same with m and n swapped.
// Equal ratios lie slightly apart, as they do in real wood because of the grain.
const BASE = 195;
const PLATE_MODES = [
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
// The piece itself, short and dry: [Hz, level]
const PIECE_MODES = [
  [1480, 0.5],
  [2130, 0.42],
  [2890, 0.2],
];
const LEGENDRE = [
  () => 1,
  (x) => x,
  (x) => 1.5 * x * x - 0.5,
  (x) => 2.5 * x * x * x - 1.5 * x,
  (x) => (35 * x * x * x * x - 30 * x * x + 3) / 8,
];
// Heavy pieces touch longer and sound darker
const WEIGHT = { p: 0.9, n: 1, b: 0.98, r: 1.04, q: 1.1, k: 1.14 };

/** The push of two curved bodies, slightly rough. Its change is what counts, so no constant part remains. */
function pushOf(length, random) {
  const push = new Float32Array(length + 1);
  let before = 0;
  for (let i = 1; i <= length; i++) {
    const force =
      i < length ? Math.pow(sin((PI * i) / length), 1.5) * (1 + (random() - 0.5) * 0.22) : 0;
    push[i] = force - before;
    before = force;
  }
  return push;
}

/** Adds one vibration, a resonator with two poles, to the samples. */
function ring(samples, rate, push, { frequency, level, loss, damping }) {
  if (frequency > rate * 0.42 || abs(level) < 1e-4) return;
  const contact = push.length - 1;
  const omega = (2 * PI * frequency) / rate;
  const decay = damping + PI * frequency * loss;
  const radius = exp(-decay / rate);
  const a = 2 * radius * cos(omega);
  const b = radius * radius;
  const input = level * sin(omega);
  const end = min(samples.length, contact + round((9.5 / decay) * rate));
  for (let i = 0, y1 = 0, y2 = 0; i < end; i++) {
    const y = (i <= contact ? push[i] * input : 0) + a * y1 - b * y2;
    y2 = y1;
    y1 = y;
    samples[i] += y;
  }
}

/**
 * Adds one touch to the output.
 * @param touch.at       start in seconds
 * @param touch.contact  how long the bodies touch, in ms
 * @param touch.loss     loss per vibration
 * @param touch.damping  loss through the table
 * @param touch.body     share of the piece itself
 * @param touch.x,y      place on the board, -1 to 1
 */
function strike(output, rate, touch, random) {
  const { at = 0, gain, contact, pitch = 1, loss = 0.052, damping = 38 } = touch;
  const { body = 0.5, x = 0, y = 0 } = touch;
  const from = round(at * rate);
  const samples = new Float32Array(output.length - from);
  const push = pushOf(max(4, round((contact / 1000) * rate)), random);

  // The board and, slightly out of tune and quieter, the table top below: dense enough that no single note sticks out
  for (const [ratio, m, n, pair] of PLATE_MODES) {
    const straight = LEGENDRE[m](x) * LEGENDRE[n](y);
    const shape = pair ? 0.7 * (straight + pair * LEGENDRE[n](x) * LEGENDRE[m](y)) : straight;
    const frequency = BASE * ratio * pitch * (1 + (random() - 0.5) * 0.014);
    const lift = ratio / (ratio + 2.2);
    ring(samples, rate, push, { frequency, level: (shape + 0.1) * lift, loss, damping });
    ring(samples, rate, push, {
      frequency: frequency * 1.117,
      level: (0.3 - 0.55 * shape) * lift,
      loss: loss * 1.15,
      damping: damping * 1.3,
    });
  }
  for (const [hertz, level] of PIECE_MODES) {
    const frequency = hertz * pitch * (1 + (random() - 0.5) * 0.05);
    ring(samples, rate, push, { frequency, level: level * body, loss: 0.075, damping: 60 });
  }

  let peak = 0;
  for (const value of samples) peak = max(peak, abs(value));
  if (!peak) return;
  const scale = (gain * (1 + (random() - 0.5) * 0.16)) / peak;
  for (let i = 0; i < samples.length; i++) output[from + i] += samples[i] * scale;
}

const placeOf = (square) => ({
  x: (square.charCodeAt(0) - 100.5) / 4.7,
  y: (square.charCodeAt(1) - 52.5) / 4.7,
});

/** Which touches a move consists of. */
function touchesOf(move, check, back, random) {
  const weight = WEIGHT[move.promotion || move.piece] || 1;
  const place = placeOf(back ? move.from : move.to);
  const flags = move.flags || '';
  const about = (time, spread) => time + random() * spread;
  const land = (change = {}) => ({
    ...place,
    gain: 0.235 * weight,
    contact: 1.2 * weight,
    ...change,
  });
  if (back) return [land({ gain: 0.1, contact: 1.55, body: 0.25 })];

  let touches;
  if (move.captured) {
    // piece against piece, then onto the board
    touches = [
      land({ gain: 0.245, contact: 0.62, pitch: 1.28, body: 1.5, loss: 0.05 }),
      land({ at: about(0.04, 0.008), gain: 0.29 * weight, contact: 0.92, body: 0.9 }),
    ];
  } else if (/[kq]/.test(flags)) {
    // king, then rook
    const rook = placeOf((flags.includes('k') ? 'f' : 'd') + move.to[1]);
    touches = [land(), land({ ...rook, at: about(0.086, 0.008), gain: 0.21, contact: 1.08 })];
  } else {
    // set down, the foot settles, hardly audible
    touches = [land(), land({ at: about(0.011, 0.007), gain: 0.04, contact: 0.9 })];
  }
  if (move.promotion) {
    // the pawn, then the new piece
    touches = touches.map((touch) => ({
      ...touch,
      gain: touch.gain * 0.5,
      contact: touch.contact * 0.85,
    }));
    touches.push(land({ at: about(0.105, 0.01), gain: 0.275, contact: 1.25 }));
  }

  const last = max(...touches.map(({ at = 0 }) => at));
  if (check === 'check') {
    // a knuckle, far away
    const knuckle = { gain: 0.072, contact: 0.7, pitch: 1.5, loss: 0.022, body: 0.2 };
    touches.push({ ...place, at: last + about(0.082, 0.008), ...knuckle });
  }
  if (check === 'mate') {
    // low, and it rings on
    const bell = { gain: 0.21, contact: 2.3, pitch: 0.66, loss: 0.011, damping: 6, body: 0.05 };
    touches.push({ ...place, at: last + about(0.15, 0.01), ...bell });
  }
  return touches;
}

/**
 * The finished sound as samples. It ends in silence by itself, the last 12 ms are led to zero.
 * @param move   from chess.js
 * @param check  '', 'check' or 'mate'
 */
export function renderMove(move, check, { back = false, rate = 48000, random = Math.random } = {}) {
  const touches = touchesOf(move, check, back, random);
  const length = max(...touches.map(({ at = 0, damping }) => at + (damping ? 0.62 : 0.11)));
  const output = new Float32Array(round(length * rate));
  for (const touch of touches) strike(output, rate, touch, random);
  const fade = round(0.012 * rate);
  for (let i = 0; i < fade; i++) output[output.length - 1 - i] *= 0.5 - 0.5 * cos((PI * i) / fade);
  return output;
}
