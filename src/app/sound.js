/** Plays the sound of the moves. Silent until the first gesture, asleep when nothing happens. */
import { renderMove } from './knock.js';

const LEVEL = 0.42; // up to here the output is unchanged, above it bends softly
const VOICES = 4; // sounds at the same time
const SLEEP = 20000; // ms without a move until the audio device is released
const LATE = 250; // ms: rather silent than late
const GESTURES = ['pointerdown', 'mousedown', 'pointerup', 'touchend', 'click', 'keydown'];

/** Soft limiter: never more than 1.5 × LEVEL, no matter how many sounds meet. */
function createOutput(context) {
  const shaper = context.createWaveShaper();
  const volume = context.createGain();
  const steps = 2048;
  shaper.curve = Float32Array.from({ length: steps + 1 }, (_, i) => {
    const value = (i / steps) * 2 - 1;
    const size = Math.abs(value);
    if (size <= LEVEL) return value;
    return Math.sign(value) * LEVEL * (1 + 0.5 * Math.tanh((size - LEVEL) / (LEVEL * 0.5)));
  });
  shaper.connect(volume);
  volume.connect(context.destination);
  return { input: shaper, gain: volume.gain };
}

export function createSound() {
  let on = true;
  let context = null;
  let output = null;
  let sleepTimer = 0;
  let crowd = 0;
  let lastBorn = 0;
  const voices = [];

  const sleep = () => {
    clearTimeout(sleepTimer);
    if (context && context.state === 'running') context.suspend().catch(() => {});
  };
  const sleepLater = () => {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(sleep, on ? SLEEP : 200);
  };

  /** Only out of a gesture, otherwise browsers complain. After a phone call every gesture brings it back. */
  function wake() {
    const Context = window.AudioContext || window.webkitAudioContext;
    const activation = navigator.userActivation;
    if (!Context || (activation && !activation.hasBeenActive)) return;
    try {
      if (!context) {
        // iOS: music goes on, and the mute switch counts
        if (navigator.audioSession) navigator.audioSession.type = 'ambient';
        context = new Context({ latencyHint: 'interactive' });
        output = createOutput(context);
      }
      if (context.state !== 'running') context.resume().catch(() => {});
      sleepLater();
    } catch {
      context = null;
    }
  }
  for (const name of GESTURES) {
    addEventListener(
      name,
      (event) => {
        if (on && event.isTrusted && event.key !== 'Escape') wake();
      },
      { capture: true, passive: true },
    );
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sleep();
  });

  function start(samples, born) {
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    const source = context.createBufferSource();
    const volume = context.createGain();
    const { gain } = volume;
    source.connect(volume);
    volume.connect(output.input);
    // Quick sequences do not build up: the denser, the quieter. Too many voices: the oldest one goes
    crowd = crowd * Math.exp((lastBorn - born) / 300) + 1;
    lastBorn = born;
    gain.value = 1 / (1 + 0.45 * (crowd - 1));
    while (voices.length >= VOICES) {
      const oldest = voices.shift();
      oldest.gain.setTargetAtTime(0, context.currentTime, 0.004);
      oldest.source.stop(context.currentTime + 0.03);
    }
    buffer.getChannelData(0).set(samples);
    source.buffer = buffer;
    const voice = { source, gain };
    voices.push(voice);
    source.onended = () => {
      volume.disconnect();
      const index = voices.indexOf(voice);
      if (index >= 0) voices.splice(index, 1);
    };
    source.start();
    sleepLater();
  }

  /** @param move from chess.js, check: '', 'check' or 'mate', back: taken back */
  function move(played, check, back) {
    if (!on || !context || !played || document.hidden) return;
    const born = performance.now();
    const play = () => {
      if (!on || context.state !== 'running' || performance.now() - born > LATE) return;
      start(renderMove(played, check, { back, rate: context.sampleRate }), born);
    };
    if (context.state === 'running') play();
    else context.resume().then(play, () => {});
  }

  function toggle() {
    on = !on;
    if (on) {
      wake();
      if (output) {
        output.gain.cancelScheduledValues(0);
        output.gain.setValueAtTime(1, context.currentTime);
      }
      move({ piece: 'p', to: 'e4', flags: 'n' }, ''); // the button answers with a sound
    } else if (context) {
      output.gain.setTargetAtTime(0, context.currentTime, 0.012);
      sleepLater();
    }
    return on;
  }

  return { on: () => on, move, toggle, state: () => (context ? context.state : 'none') };
}
