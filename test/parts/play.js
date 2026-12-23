/** Playing: by click, by key, through the menu, in a hurry, and all the special moves. */
import assert from 'node:assert/strict';
import { moves } from '../app.js';

const ITALIAN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6 d2d3 e8g8 c1g5 h7h6 g5h4 d7d6';
const EN_PASSANT = 'e2e4 a7a6 e4e5 d7d5 e5d6 c7d6';

/** A whole game with real clicks, then a few steps back. Also run on the 2D board and on a phone. */
async function clickThrough(app, options) {
  for (const [game, step] of [
    [ITALIAN, 4],
    [EN_PASSANT, 2],
  ]) {
    await app.load([]);
    for (const move of moves(game)) await app.clickMove(move, options);
    await app.free();
    await app.page.waitForTimeout(700);
    await app.boardIsRight();
    await app.press(',', step);
    await app.page.waitForTimeout(700);
    await app.free();
    await app.boardIsRight();
    assert.equal((await app.state()).ply, moves(game).length - step);
  }
}

export async function start(app, done) {
  const { eco, name, moves: text, routes } = await app.card();
  assert.deepEqual([eco, name, text], ['B27', 'Sicilian Defense', '1. e4 c5 2. Nf3']);
  assert(routes.includes('d6') && routes.includes('Nc6'), routes.join());
  await app.boardIsRight();
  done('first visit starts with the Sicilian', routes.join(', '));
}

export async function clicks(app, done) {
  await clickThrough(app);
  done('two games with real clicks');
}

export async function phone(app, done) {
  await clickThrough(app, { touch: true });
  const { width, scroll } = await app.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  assert.equal(scroll, width, 'the page can be moved sideways');
  done('two games with taps on a phone');
}

export async function flat(app, done) {
  assert(await app.evaluate(() => Arcline.app.board.flat));
  await clickThrough(app);
  await app.clickMove('b1c3');
  done('2D: two games with real clicks');
  await app.evaluate(() => Arcline.app.S.flip());
  await app.page.waitForTimeout(400);
  await app.clickMove('a6a5');
  await app.boardIsRight();
  done('2D: turned around');
  await app.page.setViewportSize({ width: 700, height: 900 });
  await app.page.waitForTimeout(400);
  await app.clickMove('d2d4');
  done('2D: after a change of size');
}

export async function castling(app, done) {
  const cases = {
    short: ['e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O', { g1: 'wk', f1: 'wr', g8: 'bk', f8: 'br' }],
    long: ['d4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O', { c1: 'wk', d1: 'wr', c8: 'bk', d8: 'br' }],
  };
  for (const [name, [line, expected]] of Object.entries(cases)) {
    await app.load([]);
    for (const san of moves(line)) assert(await app.play(san), san);
    for (const [square, piece] of Object.entries(expected)) {
      const found = await app.evaluate((at) => Arcline.app.state.game.get(at), square);
      assert.equal(found.color + found.type, piece);
    }
    await app.boardIsRight();
    done(`castling ${name}`);
  }
}

export async function promotion(app, done) {
  const before = moves('a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6');
  for (const [piece, san] of [
    ['n', 'bxa8=N'],
    ['r', 'bxa8=R'],
    ['b', 'bxa8=B'],
    ['q', 'bxa8=Q'],
  ]) {
    await app.load(before);
    await app.clickMove(`b7a8${piece}`);
    assert.equal((await app.state()).line.at(-1), san);
    await app.page.waitForTimeout(500);
    await app.boardIsRight();
  }
  done('queen, rook, bishop and knight');
  await app.load(before);
  await app.click('b7');
  await app.click('a8');
  await app.page.waitForSelector('.promotion');
  await app.press('Escape');
  await app.page.waitForSelector('.promotion', { state: 'detached' });
  assert.equal((await app.state()).ply, before.length);
  done('Escape leaves the pawn where it is');
}

export async function mate(app, done) {
  await app.load([]);
  for (const san of moves('f3 e5 g4 Qh4#')) assert(await app.play(san), san);
  const { note } = await app.card();
  assert.equal(note, 'Checkmate');
  await app.boardIsRight();
  done('checkmate');
}

export async function keys(app, done) {
  await app.load([]);
  await app.evaluate(() => document.querySelector('#stage').focus());
  await app.press('Enter');
  await app.page.waitForFunction(() => Arcline.app.state.ply === 1);
  const [first] = (await app.state()).line;
  done('Enter plays the first path', first);
  await app.press('Backspace');
  await app.page.waitForFunction(() => Arcline.app.state.ply === 0);
  for (const key of 'g1f3') await app.press(key);
  await app.page.waitForFunction(() => Arcline.app.state.line[0] === 'Nf3');
  done('squares can be typed');
}

/** No click gets lost, and board and game stay the same. */
export async function hurry(app, done) {
  const line = moves('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7');
  await app.load(line);
  await app.press(',', 6);
  assert.equal((await app.state()).ply, 4);
  await app.press('.', 5);
  assert.equal((await app.state()).ply, 9);
  await app.page.waitForTimeout(1200);
  await app.boardIsRight();
  done('back and forward in a hurry');

  await app.load(line, 2);
  await app.play('Bc4');
  await app.press(',');
  await app.page.waitForTimeout(900);
  assert.deepEqual((await app.state()).line, line);
  done('a different move taken back restores the old line');

  // Leave the line, jump forward on the curve, leave it again and go back: line and board belong together
  await app.load(line, 6);
  for (const san of ['d3', 'd6']) await app.play(san);
  await app.evaluate(() => Arcline.app.jump(1, true));
  await app.free();
  for (const san of ['c5', 'Nc3']) await app.play(san);
  await app.press(',');
  await app.page.waitForTimeout(900);
  const history = await app.evaluate(() => {
    const { state } = Arcline.app;
    return [state.line.slice(0, state.ply), state.game.history()];
  });
  assert.deepEqual(history, [
    ['e4', 'c5'],
    ['e4', 'c5'],
  ]);
  await app.boardIsRight();
  done('left the line twice');
}

/** Queen's Gambit: a second board on the ceiling after a quiet moment. Waking up does nothing else. */
export async function ceiling(app, done) {
  const { page } = app;
  await app.load(['d4', 'd5']);
  assert(await app.play('c4'));
  const { fen } = await app.state();
  await page.waitForFunction(() => document.body.classList.contains('is-asleep'));
  await page.waitForTimeout(1500);
  await page.mouse.click(400, 400);
  await page.waitForFunction(
    () => !Arcline.app.C.active() && !document.body.classList.contains('is-dreaming'),
  );
  assert.equal((await app.state()).fen, fen);
  await app.boardIsRight();
  done('the ceiling comes and goes');
}

/** Settings count at once, stay after loading again, and the game goes on in the other view. */
export async function settings(app, done) {
  const { page } = app;
  const colour = () =>
    app.evaluate(() => {
      const picture = Arcline.app.S.snapshot({ width: 300, height: 250 });
      const { data } = picture.getContext('2d').getImageData(0, 0, 300, 250);
      const sum = [0, 0, 0];
      data.forEach((value, i) => i % 4 < 3 && (sum[i % 4] += value));
      return sum.map((value) => value / (300 * 250));
    });
  const choose = async (name) => {
    await page.click('.icon-btn[aria-label="Settings"]');
    await page.click(`.choice__option:has-text("${name}")`);
  };
  await app.load(moves('e4 c6 d4'));
  await app.play('d5');
  await app.free();
  const [red, , blue] = await colour();
  await choose('Slate');
  await page.waitForTimeout(700);
  const [slateRed, , slateBlue] = await colour();
  assert(slateBlue / slateRed > (1.2 * blue) / red, 'the board is not bluer');
  done('another board at once');
  for (const [name, flat] of [
    ['2D', true],
    ['3D', false],
  ]) {
    await app.press('Escape');
    await Promise.all([page.waitForEvent('load'), choose(name)]);
    await app.ready();
    const found = await app.evaluate(() => [!!Arcline.app.board.flat, Arcline.app.state.design]);
    assert.deepEqual(found, [flat, 'slate']);
    assert.deepEqual((await app.state()).line, moves('e4 c6 d4 d5'));
    await app.boardIsRight();
    done(`${name}: same game, same board`);
  }
}

/** The graphics card stops: the board comes back with it, or continues flat, but only for this visit. */
export async function lost(app, done) {
  const { page } = app;
  const card = (action) =>
    app.evaluate((name) => {
      const { canvas } = Arcline.app.S;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      window.loss = window.loss || gl.getExtension('WEBGL_lose_context');
      window.loss[name]();
    }, action);
  await app.load(moves('d4 d5 c4'));
  await app.play('e6');
  await app.free();
  await card('loseContext');
  await page.waitForTimeout(500);
  await card('restoreContext');
  await page.waitForTimeout(700);
  const bright = await app.evaluate(() => {
    const picture = Arcline.app.S.snapshot({ width: 200, height: 160 });
    const { data } = picture.getContext('2d').getImageData(0, 0, 200, 160);
    return data.filter((value, i) => i % 4 === 0 && value > 120).length;
  });
  assert(bright > 2000, `only ${bright} bright points`);
  assert(await app.play('Nc3'));
  await app.free();
  await app.boardIsRight();
  done('comes back');

  await Promise.all([page.waitForEvent('load'), card('loseContext')]);
  await app.ready();
  assert(await app.evaluate(() => Arcline.app.board.flat));
  assert.deepEqual((await app.state()).line, moves('d4 d5 c4 e6 Nc3'));
  const kept = await app.evaluate(() => localStorage.getItem('arcline board'));
  assert.equal(kept, null, 'the next visit is flat as well');
  done('continues on the flat board');
}

/** Whoever picks up a piece and at once clicks its goal never hits a label that was still in the way. */
export async function labels(app, done) {
  let looked = 0;
  for (const line of ['', 'e4', 'e4 e5 Nf3 Nc6', 'd4 d5 c4', 'e4 c5 Nf3 d6 d4', 'c4 e5 Nc3']) {
    await app.load(line ? moves(line) : []);
    await app.page.waitForFunction(() => document.querySelector('.sign:not(.is-hidden)'));
    await app.page.waitForTimeout(500);
    const covered = await app.evaluate(async () => {
      const { board, state, S } = Arcline.app;
      const found = [];
      let count = 0;
      const all = state.game.moves({ verbose: true });
      for (const from of new Set(all.map((move) => move.from))) {
        const { x, y } = board.where(from);
        S.onTap(x, y); // no frame is drawn between this and the look at the goals
        for (const { to } of all.filter((move) => move.from === from)) {
          const goal = board.where(to);
          count++;
          if (document.elementFromPoint(goal.x, goal.y).closest('.sign')) found.push(from + to);
        }
        S.onTap(x, y);
        for (let i = 0; i < 4; i++) await new Promise((next) => requestAnimationFrame(next));
      }
      return { found, count };
    });
    assert.deepEqual(covered.found, [], line);
    looked += covered.count;
  }
  done('labels give way at once', `${looked} goals`);
}
