/** The opponent: how it is served by the engine, and how the lower levels choose their moves */
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { Chess } from 'chess.js';
import { choose, LEVELS } from '../src/chess/opponent.js';
import { dice, finish, moves, play, ROOT, test } from './chess-helpers.js';
import { createLive, FakeWorker, tick, until } from './fake-worker.js';

const createQuick = (options) => createLive({ calm: 0, ...options });
const byHand = async (check) => {
  FakeWorker.answersAtOnce = false;
  try {
    return await check();
  } finally {
    FakeWorker.answersAtOnce = true;
  }
};
const newWorker = async (action) => {
  const { count } = FakeWorker;
  action();
  await until(() => FakeWorker.count > count && FakeWorker.last.isBusy);
  return FakeWorker.last;
};

/* ---------- Its place in the engine ---------- */
await test('its move goes first, its options end with it, then the ratings go on', () =>
  byHand(async () => {
    const live = createQuick();
    const line = moves('a4 a5 h4 h5 Rh3 Rh6 Rb3 Rb6');
    const worker = await newWorker(() => live.engine.follow(line));
    const lastSearch = () => worker.searches[worker.searches.length - 1];
    for (const [level, variations] of [
      [1, 256],
      [2, 256],
      [3, 1],
    ]) {
      const reply = live.engine.play(line, level);
      await until(() => !lastSearch().go.includes('depth 16') && worker.isBusy);
      const search = lastSearch();
      assert.strictEqual(search.variations, variations);
      assert.strictEqual(search.fen, play(line).fen());
      assert(Number(/movetime (\d+)/.exec(search.go)[1]) <= 1000);
      worker.answer();
      const san = await reply;
      assert(play(line).moves().includes(san), san);
      await until(() => worker.isBusy);
      assert(lastSearch().go.includes('depth 16'));
    }
    FakeWorker.answersAtOnce = true;
    worker.answer();
    await until(() => live.isRated(line));
    const ratings = worker.searches.filter((search) => search.go.includes('depth 16'));
    assert(ratings.every((search) => search.variations === 1));
    assert.strictEqual(live.starts, 1);
    assert.strictEqual(worker.log.filter((entry) => entry === 'stop').length, 3);
  }));

await test('called off, replaced by another request, nothing to play', () =>
  byHand(async () => {
    const live = createQuick();
    const line = moves('a4 a5 h4');
    const cancelled = live.engine.play(line, 1);
    live.engine.cancel();
    live.engine.cancel();
    assert.strictEqual(await cancelled, null);
    const replaced = live.engine.play(line, 1);
    await until(() => live.starts && FakeWorker.last.isBusy);
    const worker = FakeWorker.last;
    const second = live.engine.play(line, 3);
    assert.strictEqual(await replaced, null);
    assert.strictEqual(worker.log[worker.log.length - 1], 'stop');
    await until(() => worker.isBusy);
    assert.strictEqual(worker.variations, 1);
    worker.answer();
    assert(await second);
    assert.strictEqual(await live.engine.play(line, 0), null);
    assert.strictEqual(await live.engine.play(moves('f3 e5 g4 Qh4#'), 2), null);
    // the move is known already, but it has not been played yet
    const slow = createLive({ calm: 200 });
    FakeWorker.answersAtOnce = true;
    const late = slow.engine.play(line, 3);
    await until(() => slow.starts && FakeWorker.last.searches.length);
    await tick(5);
    slow.engine.cancel();
    assert.strictEqual(await late, null);
  }));

await test('without an engine there is no move, after a crash there is a second attempt', () =>
  byHand(async () => {
    const line = moves('a4 a5 h4');
    const none = createQuick({ start: () => Promise.reject(new Error('gone')) });
    assert.strictEqual(await none.engine.play(line, 2), null);
    assert.strictEqual(await none.engine.play(line, 3), null);
    const live = createQuick();
    let reply;
    const worker = await newWorker(() => (reply = live.engine.play(line, 2)));
    FakeWorker.answersAtOnce = true;
    worker.onerror({ preventDefault() {} });
    assert(await reply);
    assert.strictEqual(live.starts, 2);
  }));

/* ---------- How the lower levels choose ---------- */
const [, easy, medium] = LEVELS;
/** Lets a level choose many times. `verdictsOf(move)` gives the centipawns per depth */
function chooseOften(text, verdictsOf, level) {
  const random = dice(5);
  const game = new Chess();
  const past = moves(text).map((san) => game.move(san));
  const all = game.moves({ verbose: true });
  const table = new Map(
    all.map((move) => [move.from + move.to + (move.promotion || ''), verdictsOf(move)]),
  );
  const counts = {};
  const times = 2000;
  for (let i = 0; i < times; i++) {
    const san = choose(all, table, level, past, game.fen().split(' ')[0], random);
    counts[san] = (counts[san] || 0) + 1;
  }
  return (san) => ((counts[san] || 0) / times) * 100;
}
const perDepth = (...values) => [undefined, ...values.map((value) => [false, value])];
const always = (value) => perDepth(...Array(7).fill(value));
const even = () => always(0);

await test('it falls for what goes wrong behind its horizon, the better level does not', () => {
  // 4... Nd4 5. Nxe5 Qg5: Nxf7 wins at first sight and loses at the third
  const trap = (move) => {
    if (move.san === 'Nxf7') return perDepth(270, -17, -122, -512, -400, -421, -437);
    if (move.san === 'Bxf7+') return perDepth(211, 146, 146, 76, 31, 34, 30);
    return always(-300);
  };
  const text = 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5';
  const first = chooseOften(text, trap, easy);
  const second = chooseOften(text, trap, medium);
  assert(first('Nxf7') > 15 && first('Nxf7') < 75, first('Nxf7'));
  assert(second('Nxf7') < 8, second('Nxf7'));
  assert(first('Nxf7') + first('Bxf7+') > 97);
  return `the trap works in ${first('Nxf7').toFixed(0)} % and ${second('Nxf7').toFixed(0)} %`;
});

await test('nobody gives a piece away at once, nearly everybody sees a mate in one', () => {
  const hanging = (move) => (move.san === 'Ba6' ? always(-700) : even());
  for (const level of [easy, medium]) {
    assert.strictEqual(chooseOften('e4 e5', hanging, level)('Ba6'), 0);
  }
  const mate = (move) => (move.san === 'Qxf7#' ? [undefined, ...Array(7).fill([true, 1])] : even());
  const seen = [easy, medium].map((level) =>
    chooseOften('e4 e5 Qh5 Nc6 Bc4 Nf6', mate, level)('Qxf7#'),
  );
  assert(seen[0] > 75 && seen[0] < 95 && seen[1] > 95, seen.join(' '));
});

await test('it may miss a bishop from far away, never the knight next to the piece', () => {
  const lateLoss = (san, reply) => (move) =>
    move.san === san ? [undefined, ...Array(7).fill([false, -700, reply])] : even();
  const slip = { ...easy, slip: 1 };
  const far = chooseOften('e4 e5 d3 d6', lateLoss('Qg4', 'c8g4'), slip)('Qg4');
  const near = chooseOften('e4 e5 d3 d6', lateLoss('Bh6', 'g8h6'), slip)('Bh6');
  assert(far > 0 && far < 20, String(far));
  assert.strictEqual(near, 0);
});

await test('it promotes to a queen, and prefers natural moves among equal ones', () => {
  const promotion = (move) => (move.promotion ? always(900) : even());
  const queens = chooseOften('a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6', promotion, easy);
  assert.strictEqual(Math.round(queens('bxa8=Q') + queens('b8=Q')), 100);
  const free = chooseOften('e4 e5', even, easy);
  assert(free('Nf3') > free('Ke2') && free('Nf3') > free('Rh3'));
  const played = ['Nf3', 'Nc3', 'Bc4', 'd4', 'd3'].filter((san) => free(san) > 2);
  assert(played.length > 2, played.join(' '));
});

/* ---------- The real engine, as a process instead of a worker ---------- */
await test('real Stockfish: legal moves in time on all levels, and the same ratings', async () => {
  const children = [];
  const start = () => {
    const file = path.join(ROOT, 'vendor/stockfish/stockfish-19-lite-single.js');
    const child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'] });
    children.push(child);
    const worker = {
      postMessage: (line) => child.stdin.write(`${line}\n`),
      terminate: () => child.kill(),
    };
    let rest = '';
    child.stdout.on('data', (data) => {
      const lines = (rest + data).split('\n');
      rest = lines.pop();
      for (const line of lines) worker.onmessage({ data: line.trim() });
    });
    return Promise.resolve(worker);
  };
  try {
    const line = moves('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2');
    const undisturbed = createLive({ start });
    undisturbed.engine.follow(line);
    await until(() => undisturbed.isRated(line));
    const expected = undisturbed.engine.ratings(line);
    const live = createLive({ start });
    live.engine.follow(line);
    const times = [];
    for (const level of [1, 2, 3, 1]) {
      const began = Date.now();
      const san = await live.engine.play(line, level);
      times.push(Date.now() - began);
      assert(play(line).moves().includes(san), `${level} ${san}`);
      live.engine.follow(line, 8);
    }
    await until(() => live.isRated(line));
    assert.deepStrictEqual(live.engine.ratings(line), expected);
    assert.strictEqual(expected[8].grade, 'blunder');
    const most = process.env.CI ? 9000 : 4000;
    assert(
      times.every((time) => time >= 450 && time < most),
      times.join(' '),
    );
    assert.strictEqual(await live.engine.play(moves('f3 e5 g4'), 3), 'Qh4#');
    return `replies after ${times.join(', ')} ms`;
  } finally {
    children.forEach((child) => child.kill());
  }
});

finish();
