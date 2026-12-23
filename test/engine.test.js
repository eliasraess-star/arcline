/** The running engine: which positions it rates and when, how it starts, sleeps and fails */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import {
  dice,
  finish,
  milliseconds,
  moves,
  play,
  randomGame,
  SLOW,
  test,
} from './chess-helpers.js';
import { createLive, FakeWorker, tick, until } from './fake-worker.js';

/** FEN of every position of a line */
const fensOf = (line) => {
  const game = new Chess();
  return [game.fen(), ...line.map((san) => (game.move(san), game.fen()))];
};
/** Runs a check with a worker that only answers when told to */
async function byHand(check) {
  FakeWorker.answersAtOnce = false;
  try {
    return await check();
  } finally {
    FakeWorker.answersAtOnce = true;
  }
}
const newWorker = async (action) => {
  const { count } = FakeWorker;
  action();
  await until(() => FakeWorker.count > count && FakeWorker.last.isBusy);
  return FakeWorker.last;
};

/* ---------- Which positions ---------- */
await test('nothing is started as long as the map knows the answer', async () => {
  const live = createLive();
  const najdorf = moves('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6');
  live.engine.follow(najdorf);
  live.engine.follow(najdorf, 4);
  live.engine.follow(null);
  live.engine.routes(najdorf, ['Be3', 'Bg5']);
  await tick(5);
  assert.deepStrictEqual([live.starts, live.engine.status(), live.statuses], [0, 'off', []]);
});

await test('the last move first, every position once, right sign, no work after mate', async () => {
  const live = createLive();
  const line = moves('e4 e5 Bc4 a6 Qh5 a5 Qxf7#');
  assert.strictEqual(live.engine.ratings(line)[6].score.mate, 0);
  live.engine.follow(line);
  await until(() => live.isRated(line));
  const fens = fensOf(line);
  const order = FakeWorker.last.rated().map((fen) => fens.indexOf(fen));
  assert.strictEqual(live.starts, 1);
  assert(live.updates && live.updates < order.length);
  assert.strictEqual(order[0], 6);
  assert(!order.includes(7));
  assert.strictEqual(new Set(order).size, order.length);
  live.engine.follow(line);
  await tick(3);
  assert.strictEqual(FakeWorker.last.rated().length, order.length);
  const pawnUp = moves('e4 a5 Bc4 h5 Bxf7+');
  live.engine.follow(pawnUp);
  await until(() => live.isRated(pawnUp));
  assert.deepStrictEqual(live.engine.ratings(pawnUp)[4].score, { cp: 100 });
  return `order ${order.join(', ')}`;
});

await test('from the move on the board outwards, limited by nodes and not by time', async () => {
  const live = createLive();
  const line = moves('a4 a5 h4 h5 Rh3 Rh6 Rb3 Rb6 Rg3 Rg6 Rc3 Rc6 Rd3 Rd6');
  live.engine.follow(line, 8);
  await until(() => live.isRated(line));
  const fens = fensOf(line);
  const order = FakeWorker.last.rated().map((fen) => fens.indexOf(fen));
  assert.deepStrictEqual(order.slice(0, 6), [8, 7, 9, 6, 10, 5]);
  for (const { go } of FakeWorker.last.searches) {
    assert.match(go, /^go depth 16 nodes \d+ movetime \d+$/);
  }
});

await test('another line stops the old search, and its late answer does not count', () =>
  byHand(async () => {
    const live = createLive();
    const one = moves('a4 a5 h4 h5 Rh3');
    const other = moves('h4 h5 a4 a5 Ra3 Ra6');
    const worker = await newWorker(() => live.engine.follow(one));
    const first = worker.fen;
    const stops = () => worker.log.filter((line) => line === 'stop').length;
    live.engine.follow(other);
    assert.strictEqual(stops(), 1);
    await until(() => worker.isBusy);
    assert.notStrictEqual(worker.fen, first);
    assert.strictEqual(live.updates, 0);
    assert.strictEqual(live.engine.ratings(one)[4], null);
    live.engine.follow([...other, 'b3']);
    assert.strictEqual(stops(), 1); // the running search is still needed
    live.engine.follow(null);
    assert.strictEqual(stops(), 2);
    await tick(3);
    assert(!worker.isBusy);
    assert.strictEqual(live.updates, 0);
    FakeWorker.answersAtOnce = true;
    live.engine.follow(one);
    await until(() => live.isRated(one));
    assert.strictEqual(live.starts, 1);
  }));

await test('one step back: the search makes way if it is not needed for that move', () =>
  byHand(async () => {
    const live = createLive();
    const line = moves('a4 a5 h4 h5 Rh3 Rh6 Rb3 Rb6 Rg3 Rg6');
    const fens = fensOf(line);
    const worker = await newWorker(() => live.engine.follow(line, 10));
    const stops = () => worker.log.filter((entry) => entry === 'stop').length;
    assert.strictEqual(worker.fen, fens[10]);
    live.engine.follow(line, 10);
    assert.strictEqual(stops(), 0);
    live.engine.follow(line, 9);
    assert.strictEqual(stops(), 1);
    await until(() => worker.isBusy);
    assert.strictEqual(worker.fen, fens[9]);
    live.engine.follow(line, 10);
    assert.strictEqual(stops(), 1);
    live.engine.follow(null);
  }));

await test('a game of 200 half-moves: nothing blocks, reports come in bundles, memory is limited', async () => {
  const random = dice(5);
  const longGame = () => randomGame(200, random, { peaceful: true });
  const line = longGame();
  assert.strictEqual(line.length, 200);
  const live = createLive({ keep: 300 });
  const first = milliseconds(() => live.engine.ratings(line));
  const follow = milliseconds(() => live.engine.follow(line, 100));
  const again = milliseconds(() => live.engine.ratings(line));
  assert(
    first < 60 * SLOW && follow < 15 * SLOW && again < 3 * SLOW,
    `${first} ${follow} ${again}`,
  );
  await until(() => live.isRated(line));
  const rated = () => FakeWorker.last.rated();
  assert.deepStrictEqual(rated().slice(0, 2), [fensOf(line)[100], fensOf(line)[99]]);
  assert(live.updates >= 3 && live.updates < 20, `${live.updates} reports`);
  const count = rated().length;
  live.engine.follow(line, 60);
  await tick(3);
  assert.strictEqual(rated().length, count); // ratings stay, even if the position is forgotten
  const rate = async (list) => {
    live.engine.follow(list);
    await until(() => live.isRated(list));
  };
  const other = longGame();
  await rate(other);
  const both = rated().length;
  assert(both > count + 150);
  await rate(other.slice(0, 150));
  assert.strictEqual(rated().length, both);
  await rate(line);
  assert(rated().length > both + 60); // the oldest ones were forgotten and are rated again
  return `ratings ${first.toFixed(0)} ms, follow ${follow.toFixed(1)} ms, ${live.updates} reports`;
});

/* ---------- Starting, sleeping, failing ---------- */
const UNKNOWN = moves('a4 a5 Ra3 h5');

await test('status: off, loading, busy, ready, and off again after a while without work', async () => {
  const live = createLive({ sleepAfter: 40 });
  assert.strictEqual(live.engine.status(), 'off');
  live.engine.follow(UNKNOWN);
  assert.strictEqual(live.engine.status(), 'loading');
  await until(() => live.isRated(UNKNOWN));
  await until(() => live.engine.status() === 'ready');
  assert.deepStrictEqual(live.statuses, ['loading', 'ready', 'busy', 'ready']);
  const worker = FakeWorker.last;
  await until(() => live.engine.status() === 'off');
  assert(worker.isTerminated);
  assert(live.isRated(UNKNOWN)); // what is known stays known
  // the next unknown position wakes it up quietly
  const next = [...UNKNOWN, 'h4', 'Ra6'];
  live.engine.follow(next);
  await until(() => live.isRated(next));
  assert.strictEqual(live.starts, 2);
  await until(() => live.engine.status() === 'off');
  assert.strictEqual(await live.engine.play(UNKNOWN, 3).then(Boolean), true);
  assert.strictEqual(live.starts, 3);
});

await test('it does not fall asleep during a search', () =>
  byHand(async () => {
    const live = createLive({ sleepAfter: 20 });
    const worker = await newWorker(() => live.engine.follow(UNKNOWN));
    await tick(60);
    assert.deepStrictEqual([live.engine.status(), worker.isTerminated], ['busy', false]);
  }));

await test('no engine at all: two attempts, then it says so and stays quiet', async () => {
  const live = createLive({
    start: () => {
      live.starts++;
      return Promise.reject(new Error('gone'));
    },
  });
  for (let i = 0; i < 4; i++) {
    live.engine.follow(UNKNOWN);
    await tick(3);
  }
  assert.strictEqual(live.starts, 2);
  assert.strictEqual(live.engine.status(), 'failed');
  assert.strictEqual(live.statuses.pop(), 'failed');
  assert.strictEqual(live.engine.ratings(UNKNOWN)[3], null);
  // whoever asks for the engine again gets another attempt
  live.engine.warm();
  assert.strictEqual(live.engine.status(), 'loading');
  await tick(3);
  assert.strictEqual(live.starts, 3);
});

await test('a crash is made good by a second start', () =>
  byHand(async () => {
    const live = createLive();
    const worker = await newWorker(() => live.engine.follow(UNKNOWN));
    let isHandled = false;
    worker.onerror({ preventDefault: () => (isHandled = true) });
    assert(isHandled && worker.isTerminated);
    assert.strictEqual(live.engine.status(), 'off');
    FakeWorker.answersAtOnce = true;
    live.engine.follow(UNKNOWN);
    await until(() => live.isRated(UNKNOWN));
    assert.strictEqual(live.starts, 2);
  }));

await test('the end of a game: mate, stalemate, repetition', async () => {
  const live = createLive();
  const repetition = moves('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8');
  const stalemate =
    'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6';
  const mate = moves('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#');
  for (const line of [mate, repetition, moves(stalemate)]) {
    assert(play(line).game_over());
    assert.strictEqual(await live.engine.play(line, 3), null);
  }
  assert.strictEqual(live.starts, 0);
  live.engine.follow(repetition);
  await until(() => live.isRated(repetition));
  assert.deepStrictEqual(live.engine.ratings(repetition)[7].score, { cp: 0 });
  // over the board a game may go on after a repetition
  const longer = [...repetition, ...moves('Nf3 Nf6 Rg1 a5')];
  live.engine.follow(longer);
  await until(() => live.isRated(longer));
});

finish();
