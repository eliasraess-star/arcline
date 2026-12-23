/**
 * Draws the logo file, the app icons and the picture for link previews:
 *   npm run build && node tools/build-icons.js
 *
 * The preview shows the real board, so run this again when its look changes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { LOGO, WORDMARK } from '../src/ui/logo.js';
import { ROOT, serve } from '../test/browser.js';
import { logoTile } from './logo-tile.js';

const PUBLIC = path.resolve(import.meta.dirname, '../public');
const PREVIEW = { width: 1200, height: 630 };
const LINE = ['e4', 'e5', 'Nf3', 'Nc6'];

const save = (name, data) => {
  writeFileSync(path.join(PUBLIC, name), data);
  console.log(name, `${(data.length / 1024).toFixed(0)} KB`);
};

async function drawIcons(browser) {
  const page = await browser.newPage();
  const draw = async (name, size, svg) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0">${svg.replace('<svg', '<svg style="display:block"')}`,
    );
    save(`icons/${name}-${size}.png`, await page.screenshot({ omitBackground: true }));
  };
  for (const size of [192, 512]) {
    await draw('icon', size, logoTile());
    await draw('maskable', size, logoTile({ width: 38, radius: 0 })); // the system cuts a circle out of it
  }
  await draw('icon', 180, logoTile({ radius: 0 })); // iOS rounds the corners itself
  await page.close();
}

async function drawPreview(browser) {
  const server = await serve(ROOT);
  const page = await browser.newPage({
    viewport: PREVIEW,
    deviceScaleFactor: 2, // drawn twice as fine and scaled down, for smooth edges
    bypassCSP: true,
    reducedMotion: 'reduce',
  });
  await page.addInitScript(() => {
    window.ARCLINE_FIXED_QUALITY = true;
    localStorage.setItem('arcline-intro', 'seen');
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  await page.evaluate(() => Arcline.app.ready);
  await page.addStyleTag({
    content: `
      #card, #board > :not(#stage), body > :not(main):not(.preview) { display: none !important }
      #board, #stage { position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important }
      .preview { position: fixed; inset: 0; padding: 0 0 0 72px; display: grid; align-content: center; color: #f4ecdc;
        background: linear-gradient(90deg, rgb(14 9 6 / .82), rgb(14 9 6 / .5) 30%, transparent 52%) }
      .preview svg { display: block; width: 210px; height: auto; margin: 0 }
      .preview .wordmark { width: 220px; margin: 16px 0 0 -4px }
      .preview span { font: 400 27px/1.4 'Instrument Sans'; margin-top: 22px; color: #e0d3bd }
      .preview i { font: italic 400 34px/1.2 Newsreader; margin-top: 20px; color: #e9c98f }`,
  });
  await page.evaluate(
    async ([logo, line]) => {
      const { app } = Arcline;
      app.load(line);
      document.body.insertAdjacentHTML(
        'beforeend',
        `<div class="preview">${logo}<i>by Elias Raess</i><span>Chess openings as glowing<br>paths on a wooden board</span></div>`,
      );
      app.S.resize();
      app.S.setInsets({ left: 430, right: 0, top: 0, bottom: 0 }, true);
      app.R.finish();
      await document.fonts.ready;
      await new Promise((done) => setTimeout(done, 1500));
    },
    [LOGO + WORDMARK, LINE],
  );
  save('og.jpg', await page.screenshot({ type: 'jpeg', quality: 88, scale: 'css' }));
  server.close();
}

mkdirSync(path.join(PUBLIC, 'icons'), { recursive: true });
save('logo.svg', `${LOGO.replace('currentColor', '#25160f')}\n`);
const browser = await chromium.launch();
try {
  await drawIcons(browser);
  await drawPreview(browser);
} finally {
  await browser.close();
}
