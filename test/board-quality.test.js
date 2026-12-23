// Picture quality on all kinds of devices, played without a browser: node test/board-quality.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS, LOWEST, createQuality, firstLevel, settingsFor } from '../src/board/3d/quality.js';

/** Moves the board for some seconds on a device that needs `cost(level)` ms per frame. */
function device(cost, options = {}) {
  const changes = [];
  const quality = createQuality({ level: 0, ...options, onChange: (level) => changes.push(level) });
  return {
    quality,
    changes,
    play(seconds, factor = 1) {
      for (let time = 0; time < seconds * 1000;) {
        const dt = Math.max(16.7, cost(quality.level()) * factor);
        quality.frame(dt);
        time += dt;
      }
      quality.rest();
    },
  };
}

test('a fast device stays at the best level', () => {
  const { play, changes } = device(() => 8);
  for (let i = 0; i < 20; i++) play(3);
  assert.deepEqual(changes, []);
});

test('a slow device goes down until it runs smoothly, and stays there', () => {
  const cost = [60, 40, 24, 12, 8];
  const { play, changes, quality } = device((level) => cost[level]);
  for (let i = 0; i < 40; i++) play(4);
  assert.equal(quality.level(), 3);
  // Once down, one try to go up again, and never more
  assert.deepEqual(changes, [1, 2, 3, 2, 3]);
});

test('a hard time at the beginning does not count for ever', () => {
  const cost = [9, 6, 4, 3, 2];
  const { play, quality } = device((level) => cost[level]);
  play(6, 4); // something else keeps the device busy
  const low = quality.level();
  assert.ok(low > 0);
  for (let i = 0; i < 30; i++) play(6);
  assert.equal(quality.level(), 0);
});

test('a limit of 30 frames a second is not blamed on the picture', () => {
  const { play, changes, quality } = device(() => 33.3);
  for (let i = 0; i < 20; i++) play(5);
  assert.equal(quality.level(), 0);
  assert.ok(changes.length <= 3, changes.join());
});

test('levels that look the same on this screen are skipped', () => {
  const screen = { pixelRatio: 1, width: 1440, height: 900, mobile: false };
  const text = (level) => JSON.stringify(settingsFor(level, screen));
  const cost = (level) => (level < 4 ? 40 : 10);
  const { play, changes } = device(cost, { differs: (a, b) => text(a) !== text(b) });
  play(12);
  play(12);
  // 0 and 1 are the same at a pixel ratio of 1, and so are 2 and 3 with 1024 shadows; then one try up
  assert.deepEqual(changes, [2, 4, 3, 4]);
});

test('fixed quality never changes, a pause does not count', () => {
  const fixed = device(() => 90, { fixed: true });
  fixed.play(20);
  assert.deepEqual(fixed.changes, []);
  const paused = device(() => 10);
  paused.play(1);
  paused.quality.frame(5000);
  paused.play(3);
  assert.deepEqual(paused.changes, []);
});

test('even one frame a second leads down', () => {
  const { play, quality } = device((level) => 1500 - level * 300);
  play(60);
  assert.equal(quality.level(), LOWEST);
});

test('where to begin', () => {
  assert.equal(firstLevel({ renderer: 'ANGLE (Google, SwiftShader driver)' }), LOWEST);
  assert.equal(firstLevel({ renderer: 'llvmpipe (LLVM 15, 256 bits)' }), LOWEST);
  assert.equal(firstLevel({ renderer: 'Apple GPU', cores: 6 }), 0);
  assert.equal(firstLevel({ renderer: 'Mali-T830', cores: 8, memory: 2 }), 2);
});

test('settings: fine on phones, not on large screens', () => {
  const at = (level, screen) => settingsFor(level, screen);
  const phone = { pixelRatio: 3, width: 390, height: 523, mobile: true };
  const laptop = { pixelRatio: 2, width: 1440, height: 900, mobile: false };
  const large = { pixelRatio: 3, width: 1440, height: 900, mobile: false };
  assert.deepEqual(at(0, phone), { ratio: 3, shadow: 1024, gap: 0 });
  assert.deepEqual(at(1, phone), { ratio: 2, shadow: 1024, gap: 0 });
  assert.deepEqual(at(0, laptop), { ratio: 2, shadow: 2048, gap: 0 });
  assert.equal(at(0, large).ratio, 2);
  for (let i = 1; i < LEVELS.length; i++) assert.ok(LEVELS[i].ratio < LEVELS[i - 1].ratio);
});
