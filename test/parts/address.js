/** The address and what the browser remembers: broken, missing, blocked, or not made by us. */
import assert from 'node:assert/strict';
import { moves } from '../app.js';

const words = (app) => app.evaluate(() => document.querySelector('.message p')?.textContent || '');

export async function address(app, done, { base }) {
  const { page } = app;
  const visit = async (hash) => {
    await page.goto('about:blank');
    await page.goto(`${base}index.html${hash}`);
    await app.ready();
  };
  const line = async () => (await app.state()).line;
  const hash = () => app.evaluate(() => location.hash);

  for (const broken of ['#e9.e5.Nf3.Nc6', '#e4/e5', '#e5']) {
    await visit(broken);
    assert.match(await words(app), /damaged/, broken);
    assert.equal(await hash(), '#e4.c5.Nf3');
  }
  await app.evaluate(() => (location.hash = '#Zz9.e5'));
  await page.waitForFunction(() => location.hash === '#e4.c5.Nf3');
  done('a link that is broken from its first move is explained');

  await app.evaluate(() => localStorage.clear());
  await visit('');
  assert.equal(await words(app), '');
  await app.evaluate(() => (location.hash = '#d4.d5'));
  await page.waitForFunction(() => Arcline.app.state.line.join() === 'd4,d5');
  await page.goBack();
  await page.waitForFunction(() => Arcline.app.state.line.join() === 'e4,c5,Nf3');
  done('back to the address without a link');

  const long = [];
  for (let i = 0; i < 151; i++) long.push('Nf3', 'Nf6', 'Ng1', 'Ng8');
  await app.load(long.slice(0, 603));
  await app.play('Ng8');
  await page.reload();
  await app.ready();
  assert.equal((await line()).length, 604);
  done('a game of more than 300 moves is still complete');

  for (const ply of ['"x"', '1.5', '-1', 'null', '{}']) {
    await visit('');
    await app.evaluate((value) => {
      localStorage.setItem('arcline', `{"line":["e4","e5"],"ply":${value}}`);
    }, ply);
    await visit('');
    assert.deepEqual([await line(), (await app.state()).ply], [moves('e4 e5'), 2], ply);
  }
  done('a note nobody can read does not block the page');
}

/** Without storage everything still survives the change to the other view. */
export async function blocked(app, done) {
  const { page } = app;
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    }
  });
  await page.reload();
  await app.ready();
  const settings = '.icon-btn[aria-label="Settings"]';
  await page.click(settings);
  await page.click('.choice__option:has-text("Slate")');
  if (await app.evaluate(() => Arcline.app.A.on())) await page.click('button:has-text("Sound")');
  await page.keyboard.press('Escape');
  await page.click('.icon-btn[aria-label^="New"]');
  await app.free();
  for (const [name, flat] of [
    ['2D', true],
    ['3D', false],
  ]) {
    await page.click(settings);
    await Promise.all([
      page.waitForEvent('load'),
      page.click(`.choice__option:has-text("${name}")`),
    ]);
    await app.ready();
    const found = await app.evaluate(() => {
      const { board, state, A } = Arcline.app;
      return { flat: board.flat, design: state.design, sound: A.on(), line: state.line };
    });
    assert.deepEqual(found, { flat, design: 'slate', sound: false, line: [] });
  }
  done('board, sound and position are the same after changing the view');
}

/** No WebGL: this is said once, and new people get their introduction all the same. */
export async function newcomer(app, done) {
  const { page } = app;
  assert.match(await words(app), /3D is not available/);
  await page.click('.message__close');
  await page.waitForSelector('.intro:not([hidden])');
  await page.reload();
  await app.ready();
  assert.equal(await words(app), '');
  done('told once, then introduced');
}
