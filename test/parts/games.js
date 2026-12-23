/** Openings, games and links: menu, search, pasting, sharing, and what is wrong with them. */
import assert from 'node:assert/strict';
import { moves } from '../app.js';

const FIELD = '.menu input';
const OPENINGS = '.icon-btn[aria-label="Openings"]';
const message = (app) =>
  app.page
    .waitForSelector('.message p')
    .then((node) => node.textContent())
    .finally(() => app.evaluate(() => document.querySelector('.message__close')?.click()));

export async function menu(app, done) {
  const { page } = app;
  await page.click(OPENINGS);
  await page.click('.menu__item >> text=Najdorf Sicilian');
  await app.free();
  const { eco, name } = await app.card();
  assert.deepEqual([eco, name], ['B90', 'Sicilian Defense: Najdorf Variation']);
  await app.boardIsRight();
  done('an opening from the menu', name);
}

export async function picks(app, done) {
  const { page } = app;
  await page.click(OPENINGS);
  await page.click('.menu >> text=/^Caro-Kann Defen[cs]e/');
  await app.free();
  assert.match((await app.card()).name, /Caro-Kann/);
  await page.click(OPENINGS);
  const links = await app.evaluate(() =>
    [...document.querySelectorAll('.menu a')].filter((a) => a.checkVisibility()).map((a) => a.href),
  );
  assert(links.includes('https://www.linkedin.com/in/elias-raess'), links.join());
  assert(links.includes('https://www.chess.com/member/elias-raess'), links.join());
  done("Elias' Picks", links.join(' '));
}

export async function search(app, done) {
  const { page } = app;
  await page.click(OPENINGS);
  await page.fill(FIELD, 'najdrof');
  await page.waitForFunction(() =>
    /Najdorf Variation/.test(document.querySelector('[role=option]')?.textContent),
  );
  await page.press(FIELD, 'Enter');
  await app.free();
  assert.match((await app.card()).name, /Najdorf/);
  await app.boardIsRight();
  done('a slip of the keyboard is forgiven');

  await page.click(OPENINGS);
  await page.fill(FIELD, 'qqqq');
  await page.waitForFunction(() => /Nothing found/.test(document.body.innerText));
  await page.fill(FIELD, '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4');
  await page.press(FIELD, 'Enter');
  await app.free();
  assert.match((await app.card()).name, /Nimzo-Indian/);
  done('a game in the search field');
}

export async function game(app, done, { base }) {
  const { page } = app;
  await app.paste(
    '[Event "x"]\n\n1. e4 {[%clk 0:05:00]} e5 2. Nf3 Nc6 3. Bc4 Nd4?! 4. h3 (4. Nxe5 Qg5) 4... Nxf3+ 5. Qxf3 a6 6. Qxf7# 1-0',
  );
  await app.free();
  assert.equal((await app.card()).note, 'Checkmate');
  await app.boardIsRight();
  done('pasted anywhere on the page');

  await app.rated();
  const curve = await page.waitForSelector('[role=slider]');
  await curve.focus();
  await app.press('ArrowLeft');
  await app.free();
  assert.equal((await app.state()).ply, 10);
  done('the curve leads to every position');

  const hash = await app.evaluate(() => location.hash);
  assert.equal(hash, '#e4.e5.Nf3.Nc6.Bc4.Nd4.h3.Nxf3.Qxf3.a6.Qxf7~10');
  await page.reload();
  await app.ready();
  const { ply, line } = await app.state();
  assert.deepEqual([ply, line.length], [10, 11]);
  await app.boardIsRight();
  done('still there after loading again');

  await page.goto('about:blank');
  await page.goto(`${base}index.html#d4.d5.c4`);
  await app.ready();
  assert.equal((await app.card()).name, "Queen's Gambit");
  const pgn = await app.evaluate(() => Arcline.app.L.pgn(Arcline.app.state.line));
  assert.match(pgn, /\[Opening "Queen's Gambit"\]/);
  done('a link from somebody else');
}

export async function links(app, done, { base }) {
  const { page } = app;
  const long = [];
  for (let i = 0; i < 40; i++) long.push('Nf3', 'Nf6', 'Ng1', 'Ng8');
  const line = [...moves('a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=N'), 'e5', ...long.slice(0, 150)];
  await app.load(line, 21);
  const hash = await app.evaluate(async () => {
    await Arcline.app.play(Arcline.app.state.line[21]);
    return location.hash;
  });
  await page.goto('about:blank');
  await page.goto(`${base}index.html${hash}`);
  await app.ready();
  const state = await app.state();
  assert.deepEqual([state.line.length, state.ply, state.line[8]], [line.length, 22, 'bxa8=N']);
  await app.boardIsRight();
  done('a long game with a promotion to a knight', `${hash.length} characters`);

  await page.goto('about:blank');
  await page.goto(`${base}index.html${hash.slice(0, -9)}`);
  await app.ready();
  assert.match(await message(app), /incomplete/);
  await app.boardIsRight();
  done('a link that was cut is explained');
}

export async function problems(app, done) {
  await app.paste('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Nf9 Nf6');
  let words = await message(app);
  assert.match(words, /Move 4.*Nf9/);
  await app.free();
  assert.equal((await app.state()).ply, 6);
  done('an impossible move', words);

  const before = await app.state();
  await app.paste('[Variant "Crazyhouse"]\n\n1. e4 e5 2. Nf3 Nc6 *');
  words = await message(app);
  assert.match(words, /Crazyhouse|rules|variant/i);
  done('another kind of chess', words);

  await app.paste(
    '[SetUp "1"]\n[FEN "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kxe4 2. Kd2 Kd4 *',
  );
  words = await message(app);
  assert.match(words, /position/i);
  assert.deepEqual((await app.state()).line, before.line);
  done('another starting position', words);
}
