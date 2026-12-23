/** Changing one's mind: something else is opened, shared or chosen while a line is still being played. */
import assert from 'node:assert/strict';
import { moves } from '../app.js';

const OPENINGS = '.icon-btn[aria-label="Openings"]';
const NAJDORF = moves('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6');

export async function meanwhile(app, done) {
  const { page } = app;
  const startNajdorf = async () => {
    await page.click(OPENINGS);
    await page.click('.menu__item >> text=Najdorf Sicilian');
    await page.waitForFunction(() => Arcline.app.state.busy && Arcline.app.state.ply > 1);
  };
  const shows = async (line) => {
    await app.free();
    assert.deepEqual((await app.state()).line, line);
    assert.equal(
      await app.evaluate(() => location.hash),
      `#${line.join('.').replace(/[+#]/g, '')}`,
    );
    await app.boardIsRight();
  };

  await startNajdorf();
  await app.evaluate(() => {
    location.hash = '#d4.d5.c4';
  });
  await shows(moves('d4 d5 c4'));
  done('a link');

  await startNajdorf();
  await app.paste('1. c4 e5 2. Nc3 Nf6 *');
  await shows(moves('c4 e5 Nc3 Nf6'));
  done('a pasted game');

  await startNajdorf();
  await page.click(OPENINGS);
  await page.click('.menu__item >> text=Italian Game');
  await shows(moves('e4 e5 Nf3 Nc6 Bc4'));
  done('another opening from the menu');

  await startNajdorf();
  await page.click('.icon-btn[aria-label="Settings"]');
  await Promise.all([page.waitForEvent('load'), page.click('.choice__option:has-text("2D")')]);
  await app.ready();
  await shows(NAJDORF);
  done('the other view, and the line is complete');
}

/** The dialog keeps what it was opened with, and the opponent keeps out of games one only looks at. */
export async function onlooker(app, done) {
  const { page } = app;
  const copied = async (word) => {
    await page.click(`.postcard__tools >> text="${word}"`);
    await page.waitForTimeout(200);
    return app.evaluate(() => navigator.clipboard.readText());
  };
  await app.load(moves('e4 c5'));
  await page.click('.icon-btn[aria-label^="Share"]');
  await page.waitForSelector('.postcard[open]');
  await app.evaluate(() => Arcline.app.play('Nc3')); // like an opponent who has just made up his mind
  assert.match(await copied('Link'), /#e4\.c5$/);
  assert.doesNotMatch(await copied('PGN'), /Nc3/);
  await page.keyboard.press('Escape');
  done('link and PGN fit the picture');

  const choose = () => page.click('.icon-btn[aria-label^="Opponent"]');
  for (const [what, show, line] of [
    ['a pasted game', () => app.paste('1. e4 e5 2. Nf3 *'), 'e4 e5 Nf3'],
    ['a link', () => app.evaluate(() => (location.hash = '#d4.d5.c4')), 'd4 d5 c4'],
  ]) {
    await app.load([]);
    await choose();
    assert.equal((await app.state()).foe, 1);
    await show();
    await page.waitForTimeout(1500);
    const { foe, line: found } = await app.state();
    assert.deepEqual([foe, found], [0, moves(line)]);
    done(`the opponent leaves ${what} alone`);
  }
}

/** The postcard looks the same whatever the shape of the window, and no captured piece is cut off. */
export async function picture(app, done) {
  const { page } = app;
  const line = moves(
    'a3 h5 Nh3 e6 b4 Bxb4 axb4 Qg5 Nxg5 Rh6 Rxa7 Rxa7 Nxe6 dxe6 g4 hxg4 Rg1 Rxh2 Rxg4 Rxf2 Rxg7 Rxe2+ Bxe2 Nc6 Rxg8+ Ke7 Rxc8 Nxb4 Rxc7+ Kf6 Rxb7 Rxb7 Bc4 Nxc2+',
  );
  const take = async () => {
    await app.load(line);
    await page.waitForTimeout(500);
    return app.evaluate(() => {
      const { width, height } = { width: 360, height: 300 };
      const picture = Arcline.app.S.snapshot({ width, height });
      const { data } = picture.getContext('2d').getImageData(0, 0, width, height);
      return {
        data: [...data],
        taken: Arcline.app.state.game.history().join(' ').split('x').length - 1,
      };
    });
  };
  for (const kind of ['3d', '2d']) {
    if (kind === '2d') {
      await page.goto(`${page.url().split(/[?#]/)[0]}?board=2d`);
      await app.ready();
    }
    await page.setViewportSize({ width: 1200, height: 800 });
    const wide = await take();
    await page.setViewportSize({ width: 390, height: 844 });
    const tall = await take();
    const far = wide.data.filter((value, i) => Math.abs(value - tall.data[i]) > 40).length;
    assert(far < wide.data.length / 200, `${kind}: ${far} of ${wide.data.length} values differ`);
    await app.boardIsRight();
    done(`${kind}: the same picture upright and across`, `${wide.taken} captured, ${far} differ`);
  }
}
