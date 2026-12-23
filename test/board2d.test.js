// The flat board without a page: layout, piece drawings, and how pieces move: node test/board2d.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import { EDGE, TRAY, layout, viewOf } from '../src/board/2d/layout.js';
import { SHAPES } from '../src/board/2d/shapes.js';
import { placeOf, squareAt } from '../src/board/maths.js';
import { createPieces } from '../src/board/pieces.js';

const none = { top: 0, right: 0, bottom: 0, left: 0 };

test('the board with its trays always fits into the free part', () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 523],
    [320, 352],
    [300, 300],
    [844, 390],
    [2560, 1300],
  ]) {
    const inset = { top: 60, right: width > 800 ? 340 : 10, bottom: 28, left: 10 };
    const { cx, cy, unit, ahead } = layout({ width, height, inset });
    const across = (ahead ? EDGE : EDGE + TRAY.deep) * unit;
    const down = (ahead ? EDGE + TRAY.deep : EDGE) * unit;
    const name = `${width} × ${height}`;
    assert.ok(cx - across >= inset.left && cx + across <= width - inset.right, name);
    assert.ok(cy - down >= inset.top && cy + down <= height - inset.bottom, name);
    assert.ok(TRAY.out + TRAY.scale / 2 <= EDGE + TRAY.deep, 'pieces stay inside their tray');
  }
});

test('upright phones have the trays above and below, wide screens at the sides', () => {
  assert.equal(layout({ width: 390, height: 523, inset: none }).ahead, true);
  assert.equal(layout({ width: 1100, height: 800, inset: none }).ahead, false);
});

test('from square to pixel and back, from both sides', () => {
  const plan = layout({ width: 800, height: 700, inset: none });
  for (const theta of [0, Math.PI, 0.7]) {
    const view = viewOf(plan, theta);
    for (const square of ['a1', 'h1', 'a8', 'h8', 'e4']) {
      const { x, y } = view.toScreen(placeOf(square));
      const back = view.toBoard(x, y);
      assert.equal(squareAt(back.x, back.z), square);
    }
  }
  const white = viewOf(plan, 0).toScreen(placeOf('a1'));
  const black = viewOf(plan, Math.PI).toScreen(placeOf('a1'));
  assert.ok(white.x < 400 && white.y > 350 && black.x > 400 && black.y < 350);
  assert.equal(squareAt(4.2, 0), null);
});

test('six closed drawings that stay in their square', () => {
  assert.equal(Object.keys(SHAPES).length, 6);
  for (const [type, { outline }] of Object.entries(SHAPES)) {
    assert.match(outline, /^M.*Z$/, type);
    const numbers = outline.match(/-?\d+(\.\d+)?/g).map(Number);
    numbers.forEach((n, i) => {
      if (i % 2) assert.ok(n >= 5 && n <= 88, `${type} y ${n}`);
      else assert.ok(Math.abs(n) <= 32, `${type} x ${n}`);
    });
  }
});

/* --- Pieces on a board nobody sees --- */
function setUp() {
  const frames = [];
  const visible = new Set();
  const stage = {
    onFrame: (f) => frames.push(f),
    ...{ changed() {}, setRoom() {}, shineOn() {}, touchShadows() {} },
  };
  const set = {
    ...{ takenScale: 0.6, rookSwing: 0 },
    create: (color, type) => ({ color, type }),
    show: (f) => visible.add(f),
    hide: (f) => visible.delete(f),
    place: (f, pose) => Object.assign(f, pose),
    slot: (color, i) => ({ x: color === 'w' ? 5 : -5, y: 0, z: i }),
  };
  const pieces = createPieces(stage, set);
  let now = 0;
  const run = (ms) => {
    for (const end = now + ms; now < end; now += 16) for (const f of frames) f(16, now);
  };
  return { pieces, visible, run };
}
/** The board and the game agree, and every figure stands exactly on its square. */
function agree({ pieces, visible }, game, name) {
  let count = 0;
  for (const file of 'abcdefgh') {
    for (const rank of '12345678') {
      const square = file + rank;
      const piece = game.get(square);
      const figure = pieces.at(square);
      assert.equal(figure && figure.color + figure.type, piece && piece.color + piece.type, name);
      if (!figure) continue;
      count++;
      const { x, z } = placeOf(square);
      assert.deepEqual([figure.x, figure.z, figure.scale], [x, z, 1], `${name} ${square}`);
    }
  }
  const taken = game.history({ verbose: true }).filter((m) => m.captured).length;
  assert.equal(visible.size, count + taken, name);
}
const GAMES = {
  'both sides castle': 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O',
  'castling long': 'd4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O',
  'en passant': 'e4 a6 e5 d5 exd6 cxd6',
  'promotion with capture': 'a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=N Qxa8',
  'promotion to a queen': 'h4 g5 hxg5 h6 gxh6 Nf6 h7 Ng8 hxg8=Q',
};

for (const [name, line] of Object.entries(GAMES)) {
  test(`forwards and back: ${name}`, async () => {
    const world = setUp();
    const game = new Chess();
    world.pieces.sync([], 0, Chess);
    for (const san of line.split(' ')) {
      const landed = [];
      const move = game.move(san);
      const done = world.pieces.move(move, { onLand: () => landed.push(san) });
      world.run(500);
      await done;
      assert.deepEqual(landed, [san]);
      agree(world, game, san);
      assert.equal(world.pieces.last().san, move.san);
    }
    for (let move = game.undo(); move; move = game.undo()) {
      const done = world.pieces.unmove(move);
      world.run(500);
      await done;
      agree(world, game, `back ${move.san}`);
    }
    assert.equal(world.pieces.last(), null);
  });
}

test('quick clicks: the next move finishes the last one', async () => {
  const world = setUp();
  const game = new Chess();
  world.pieces.sync([], 0, Chess);
  const line = GAMES['promotion with capture'].split(' ');
  for (const san of line) {
    world.pieces.move(game.move(san));
    world.run(40);
  }
  world.pieces.settle();
  agree(world, game, 'end');
  for (let i = 0; i < 4; i++) {
    world.pieces.unmove(game.undo());
    world.run(40);
  }
  world.pieces.settle();
  agree(world, game, 'four back');
});

test('sync sets up any position, moves that do not fit are refused', async () => {
  const world = setUp();
  const line = GAMES['castling long'].split(' ');
  const game = new Chess();
  for (const san of line.slice(0, 9)) game.move(san);
  world.pieces.sync(line, 9, Chess);
  agree(world, game, 'nine moves');
  assert.throws(() => world.pieces.sync(['e4', 'Ke4'], 2, Chess), /illegal move/);
  await assert.rejects(world.pieces.move({ color: 'w', from: 'e5', to: 'e6', flags: 'n' }));
});
