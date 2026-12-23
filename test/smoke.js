/**
 * The most important things, once, in any browser:  node test/smoke.js [chromium|firefox|webkit]
 *
 * Works through the page itself, without anything only one browser can do. So it runs on GitHub
 * with the Firefox and WebKit of Playwright, and with WEBDRIVER=1 in installed ones (webdriver.js).
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, open } from './browser.js';
import { connect } from './webdriver.js';

const kind = process.argv[2] || process.env.BROWSER || 'chromium';
const start = (options) =>
  process.env.WEBDRIVER ? connect(kind, options) : open({ kind, ...options });
const done = (what) => console.log(`ok  ${what}`);

// WebKit says so about modules it has used, and lists them twice, although it asks only once
const HARMLESS = /\.js was preloaded using link preload but not used/;

/** Starts the app, plays the recommended move with the keyboard and finds an opening despite a typo. */
async function board({ page, errors, close }, name) {
  try {
    await page.evaluate(async () => {
      while (!window.Arcline) await new Promise((next) => setTimeout(next, 50)); // WebKit is early
      await Arcline.app.ready;
    });
    const before = await page.evaluate(() => {
      const { state } = Arcline.app;
      return { ply: state.ply, name: state.view.name, flat: Boolean(state.view.flat) };
    });
    assert.equal(before.name, 'Sicilian Defense');
    done(`${name}: ${before.flat ? '2D' : '3D'} board`);
    const twice = await page.evaluate(() => {
      const names = performance.getEntriesByType('resource').map((entry) => entry.name);
      return names.filter((file, i) => /\.json$/.test(file) && names.indexOf(file) !== i);
    });
    assert.deepEqual(twice, [], 'data loaded twice');

    await page.evaluate(() => {
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
      document.getElementById('stage').dispatchEvent(enter);
    });
    await until(page, () => !Arcline.app.state.busy && Arcline.app.state.ply === 4);
    done(`${name}: a move`);

    await page.evaluate(() => {
      document.querySelector('[aria-label="Openings"]').click();
      const field = document.querySelector('input[type=search], input[role=combobox]');
      field.value = 'najdrof';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await until(page, () => /Najdorf/.test(document.querySelector('[role=option]')?.textContent));
    await page.evaluate(() => document.querySelector('[role=option]').click());
    await until(page, () => /Najdorf/.test(Arcline.app.state.view.name));
    done(`${name}: search`);
    const unexpected = errors.filter((text) => !HARMLESS.test(text));
    assert.deepEqual(unexpected, []);
    return before;
  } finally {
    await close();
  }
}

/** The contents page of the Opening Stories and the first story. */
async function stories({ page, errors, close }) {
  try {
    const story = await page.evaluate(() =>
      [...document.links].map(({ href }) => href).find((href) => /stories\/[\w-]+\/$/.test(href)),
    );
    await page.goto(story);
    const seen = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        heading: document.querySelector('h1').textContent.trim(),
        length: document.querySelector('main').textContent.length,
        font: getComputedStyle(document.querySelector('h1')).fontFamily,
      };
    });
    assert(seen.heading && seen.length > 1000, JSON.stringify(seen));
    assert.match(seen.font, /Newsreader/);
    assert.deepEqual(errors, []);
    done(`story page: ${seen.heading}`);
  } finally {
    await close();
  }
}

/** Asks again and again: not every browser can wait for a condition by itself. */
async function until(page, condition) {
  for (const end = Date.now() + 60_000; Date.now() < end;) {
    if (await page.evaluate(condition)) return;
    await new Promise((next) => setTimeout(next, 100));
  }
  assert.fail(`In vain: ${condition}`);
}

const { flat: isFlat } = await board(await start(), 'start page');
assert(!isFlat, 'no 3D board');
if (!process.env.WEBDRIVER) {
  const { flat } = await board(await start({ three: false }), 'without WebGL');
  assert(flat);
}
if (existsSync(path.join(ROOT, 'stories'))) await stories(await start({ path: 'stories/' }));
console.log(`${kind}: all passed`);
