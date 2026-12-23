/** Ratings and the opponent: everything Stockfish has a hand in. */
import assert from 'node:assert/strict';
import { moves } from '../app.js';

const verdict = (app) =>
  app.evaluate(() => document.querySelector('.card__body').innerText.replace(/\s+/g, ' '));

export async function rating(app, done) {
  const { page } = app;
  const asked = [];
  page.on('request', (request) => asked.push(request.url()));
  await app.load(moves('f3 e5 g4'));
  assert.equal((await app.grades())[2], 'blunder');
  assert.match(await verdict(app), /Blunder/);
  assert(!asked.some((url) => /stockfish/.test(url)), 'Stockfish was loaded without need');
  done('known positions are rated without Stockfish');

  const line = moves('e4 e5 Nf3 Nc6 Bc4 Nd4 h3 Nxf3+ Qxf3 a6 Qxf7#');
  await app.load(line);
  await app.rated();
  const grades = await app.grades();
  assert.deepEqual(grades.slice(9), ['blunder', 'best']);
  assert.match(await verdict(app), /Best move/);
  done('others by Stockfish', grades.join(' '));

  // Whoever allows a mate in one is never praised
  for (const text of [
    'e4 Nc6 d4 Nb4 c3 a5 cxb4 c6 b5 f6 Nc3 g5',
    'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2',
  ]) {
    await app.load(moves(text));
    await page.waitForFunction(() => Arcline.app.E.ratings(Arcline.app.state.line).at(-1));
    assert(['mistake', 'blunder'].includes((await app.grades()).at(-1)), text);
  }
  done('a mate allowed is a mistake');

  await app.load(line);
  const button = '.icon-btn[aria-label="Evaluate the moves"]';
  await page.click(button);
  assert.doesNotMatch(await verdict(app), /Best move/);
  await page.click(button);
  assert.match(await verdict(app), /Best move/);
  done('ratings can be switched off');
}

export async function opponent(app, done) {
  const { page } = app;
  const answered = async () => {
    await page.waitForTimeout(50);
    await page.waitForFunction(() => {
      const { thinking, busy, game, side } = Arcline.app.state;
      return !thinking && !busy && game.turn() === side;
    });
  };
  await app.load([]);
  await page.click('.icon-btn[aria-label^="Opponent"]');
  assert.equal((await app.state()).foe, 1);
  assert(await app.play('e4'));
  await answered();
  assert.equal((await app.state()).ply, 2);
  const signs = await app.evaluate(
    () =>
      [...document.querySelectorAll('.sign')].filter((sign) =>
        sign.checkVisibility({ checkOpacity: true }),
      ).length,
  );
  assert.equal(signs, 0, 'hints while playing');
  done('answers from the map', (await app.card()).moves);

  await app.press('Backspace');
  await app.free();
  assert.equal((await app.state()).ply, 0);
  done('back takes both moves');

  await app.load(moves('a3 h5 Ra2 Rh6 b4 a6'));
  const began = Date.now();
  assert(await app.play('h3'));
  await answered();
  assert.deepEqual([(await app.state()).ply, (await app.state()).foe], [8, 1]);
  await app.boardIsRight();
  done('answers from Stockfish', `${((Date.now() - began) / 1000).toFixed(1)} s`);

  await page.reload();
  await app.ready();
  assert.deepEqual([(await app.state()).ply, (await app.state()).foe], [8, 1]);
  done('still there after loading again');

  // Nobody moves for the opponent, not even in the first instant
  await app.load([]);
  const both = await app.evaluate(async () => {
    const first = Arcline.app.play('e4');
    const second = await Arcline.app.play('a6');
    await first;
    return [second, Arcline.app.state.line[0]];
  });
  assert.deepEqual(both, [false, 'e4']);
  await answered();

  await app.load([]);
  await app.play('d4');
  await app.press(',');
  await page.waitForTimeout(900);
  assert.equal((await app.state()).ply, 0);
  await app.press('.');
  await page.waitForTimeout(600);
  await answered();
  assert.equal((await app.state()).ply, 2);
  done('taken back while it thinks, then played again');
}
