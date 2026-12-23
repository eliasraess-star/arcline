/**
 * The pages of the Opening Stories:  node tools/build.js && node test/story-pages.test.js
 *
 * First the templates and the built files, without a browser. Then one story in Chromium:
 * the board, a whole game, the keyboard, phones, and the same without WebGL.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { template, webLink } from '../src/stories/html.js';
import { readStory, storyList } from '../src/stories/model.js';
import { createNotes, plain } from '../src/stories/prose.js';
import { loadStories } from '../tools/build-stories.js';
import { ROOT as DIST, open } from './browser.js';

const FIRST_LOAD = 250; // KB for a whole story without the board
const SITE = /^https:\/\/eliasraess-star\.github\.io\/arcline\//;
const only = process.argv[2];

async function check(name, run) {
  if (only && !name.includes(only)) return;
  const began = Date.now();
  await run();
  console.log(`ok  ${name}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
}
const until = (page, run, argument) => page.waitForFunction(run, argument, { timeout: 45000 });
const count = (text, pattern) => (text.match(pattern) || []).length;
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

const stories = await loadStories();
const pages = ['stories/index.html', ...stories.map(({ slug }) => `stories/${slug}/index.html`)];
const read = (name) => readFileSync(path.join(DIST, name), 'utf8');

const SAMPLE = {
  slug: 'sample',
  name: 'Sample',
  eco: 'C20',
  moves: 'e4 e5',
  tagline: 'One [book].',
  lead: 'Two.',
  year: 1900,
  sections: [],
  sources: [{ id: 'book', title: 'Book', url: 'https://example.org/' }],
};

await check('markup in the content is escaped', () => {
  assert.equal(
    String(template`<p>${'<img onerror="x">'}</p>`),
    '<p>&lt;img onerror=&quot;x&quot;&gt;</p>',
  );
  const notes = createNotes(SAMPLE.sources, 'sample');
  assert.match(String(notes.text('a <b> [book].')), /^a &lt;b&gt;\.<a class="mark" /);
  assert.throws(() => webLink('javascript:alert(1)'), /Not a web address/);
  assert.throws(() => webLink('https://example.org/"onclick="x'), /Not a web address/);
});

await check('mistakes in the content stop the build', () => {
  const notes = createNotes(SAMPLE.sources, 'sample');
  assert.throws(() => notes.text('Nobody says so [nobody].'), /sample: no source .*\[nobody\]/);
  assert.throws(() => readStory({ ...SAMPLE, moves: 'e4 e4' }), /Illegal move 1…\u00a0e4/);
  assert.throws(() => readStory({ ...SAMPLE, lead: '' }), /lead is missing/);
  const game = { title: 'T', result: '1-0', moves: 'e4 e5', moments: [{ ply: 3, text: '' }] };
  assert.throws(() => readStory({ ...SAMPLE, games: [game] }), /no move 3/);
});

await check('typography: quotes, moves and marks', () => {
  assert.equal(plain(`Elias' "game" [book], it's`), 'Elias’ “game”, it’s');
  assert.equal(plain('after 4. Bxc6 and 5... Qd4'), 'after 4.\u00a0Bxc6 and 5…\u00a0Qd4');
  const notes = createNotes([{ id: 'a' }, { id: 'b' }], 'sample');
  const text = String(notes.text('First [b]. Second [a, b].'));
  assert.deepEqual(all(text, />(\d)<\/a>/g), ['1', '2', '1']);
  assert.deepEqual(
    notes.list().map(({ id, uses }) => [id, uses]),
    [
      ['b', 2],
      ['a', 1],
    ],
  );
});

await check('every story has its page and its place in the lists', () => {
  assert.ok(stories.length > 0, 'no stories in content/stories/');
  const files = readdirSync(path.join(DIST, 'assets'));
  const list = JSON.parse(read(`assets/${files.find((name) => /^stories-.*\.json$/.test(name))}`));
  assert.deepEqual(list, storyList(stories));
  const map = read('sitemap.xml');
  const contents = read('stories/index.html');
  for (const { slug } of stories) {
    assert.ok(existsSync(path.join(DIST, 'stories', slug, 'index.html')), slug);
    assert.ok(map.includes(`stories/${slug}/</loc>`), `${slug} is not in the sitemap`);
    assert.ok(contents.includes(`href="${slug}/"`), `${slug} is not on the contents page`);
  }
});

await check('links, footnotes, pictures and heads', () => {
  for (const name of pages) {
    const text = read(name);
    const ids = all(text, /\sid="([^"]+)"/g);
    assert.equal(new Set(ids).size, ids.length, `${name}: an id is used twice`);
    for (const target of all(text, /href="([^"]+)"/g)) {
      if (/^(https?:|data:)/.test(target)) continue;
      const [to, hash] = target.split('#');
      if (!to) {
        assert.ok(ids.includes(hash), `${name}: nothing at #${hash}`);
        continue;
      }
      const file = path.join(DIST, path.dirname(name), to, /\/$/.test(to) ? 'index.html' : '');
      assert.ok(existsSync(file), `${name}: ${target} leads nowhere`);
    }
    for (const image of all(text, /(<img [^>]+>)/g)) {
      assert.match(image, / width="\d+" height="\d+" alt="/, `${name}: ${image}`);
      const sources = all(image, /src(?:set)?="([^"]+)"/g).flatMap((list) => list.split(', '));
      for (const source of sources.map((entry) => entry.split(' ')[0])) {
        assert.ok(existsSync(path.join(DIST, path.dirname(name), source)), `${name}: ${source}`);
      }
    }
    assert.equal(count(text, /<h1[ >]/g), 1, `${name}: one h1`);
    assert.ok(
      !/\sstyle="|<style|\son\w+="|{{|undefined|NaN|\[object/.test(text),
      `${name}: leftovers`,
    );
    assert.equal(
      count(text, /<script(?! type="(?:module" src="|application\/ld\+json"))/g),
      0,
      name,
    );
    assert.match(text, /http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;/);
    const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(text)[1]);
    assert.equal(data.author.name, 'Elias Raess');
    const [canonical] = all(text, /rel="canonical" href="([^"]+)"/g);
    assert.equal(`${canonical.replace(SITE, '')}index.html`, name);
    const [preview] = all(text, /property="og:image" content="([^"]+)"/g);
    assert.ok(existsSync(path.join(DIST, preview.replace(SITE, ''))), `${name}: ${preview}`);
    const [description] = all(text, /name="description" content="([^"]+)"/g);
    assert.ok(description.length > 30, `${name}: description`);
  }
});

await check('the first load of a story stays small', () => {
  for (const name of pages.slice(1)) {
    const text = read(name);
    const files = all(text, /(?:src|href)="((?:\.\.\/)+assets\/[^"]+\.(?:css|js|woff2))"/g);
    const fonts = all(
      read(
        path.join(
          path.dirname(name),
          files.find((f) => /css$/.test(f)),
        ),
      ),
      /url\(\.\/([^)]+)\)/g,
    )
      .filter((font) => !/-ext-/.test(font))
      .map((font) => path.join(DIST, 'assets', font));
    const [cover] = all(text, /<img src="([^"]+)"/g);
    const every = new Set([
      ...files.map((file) => path.join(DIST, path.dirname(name), file)),
      ...fonts,
      ...(cover ? [path.join(DIST, path.dirname(name), cover)] : []),
    ]);
    const size = [...every, path.join(DIST, name)].reduce((sum, file) => {
      const data = readFileSync(file);
      return sum + (/\.(?:js|css|html)$/.test(file) ? gzipSync(data).length : statSync(file).size);
    }, 0);
    assert.ok(size < FIRST_LOAD * 1024, `${name}: ${(size / 1024).toFixed(0)} KB`);
  }
});

/** Opens a page and notes every request that leaves the site. */
async function visit(name, options = {}) {
  const tab = await open({ path: name, ...options });
  const outside = [];
  tab.page.on('request', (request) => {
    if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(tab.base)) {
      outside.push(request.url());
    }
  });
  await tab.page.reload({ waitUntil: 'load' });
  return {
    ...tab,
    async finish() {
      assert.deepEqual(outside, [], 'requests to other sites');
      assert.deepEqual(tab.errors, [], 'the console is not empty');
      await tab.close();
    },
  };
}
const wide = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const here = '.viewer--game .move[aria-current]';
const told = stories.find((story) => story.games.length) || stories[0];
const page = `stories/${told.slug}/index.html`;

await check('contents page, and nothing sticks out on small screens', async () => {
  const tab = await visit('stories/index.html', { width: 320, height: 640, mobile: true });
  assert.equal(await wide(tab.page), 0);
  assert.equal(await tab.page.locator('.entry').count(), stories.length);
  for (const { slug } of stories) {
    await tab.page.goto(`${tab.base}stories/${slug}/index.html`);
    assert.equal(await wide(tab.page), 0, `${slug} is wider than the screen`);
  }
  await tab.finish();
});

await check('a whole game on the flat board, with buttons and keys', async () => {
  const tab = await visit(page, { width: 1100, height: 760, reduced: true });
  const viewer = tab.page.locator('.viewer--game').first();
  const line = told.games[0].line;
  assert.equal(await tab.page.locator('canvas').count(), 0, 'the board is there too early');
  await viewer.locator('.plate').scrollIntoViewIfNeeded();
  await until(tab.page, () => document.querySelector('.viewer--game .plate.is-alive canvas'));
  assert.equal(await tab.page.locator('canvas').count(), 1, 'one living board');

  const at = () => tab.page.locator(here).first().getAttribute('data-ply').then(Number);
  assert.equal(await at(), told.games[0].start);
  const top = await tab.page.evaluate(() => scrollY);
  await viewer.locator('[data-do="play"]').click();
  await until(
    tab.page,
    ([css, from]) => Number(document.querySelector(css).dataset.ply) >= from + 2,
    [here, told.games[0].start],
  );
  await viewer.locator('[data-do="play"]').click();
  assert.equal(await viewer.locator('[data-do="play"]').textContent(), 'Play');

  await viewer.locator('.move').first().click();
  assert.equal(await at(), 1);
  const reached = await tab.page.evaluate(
    async ([css, length]) => {
      const forward = document.querySelector('.viewer--game [data-do="forward"]');
      const seen = [];
      for (let i = 1; i < length; i++) {
        forward.click();
        await new Promise((done) => setTimeout(done));
        seen.push(document.querySelector(css).textContent);
      }
      return seen;
    },
    [here, line.length],
  );
  assert.deepEqual(reached, line.slice(1));
  assert.equal(await viewer.locator('[data-do="forward"]').getAttribute('aria-disabled'), 'true');
  const last = told.games[0].moments.at(-1);
  if (last) assert.ok((await viewer.locator('.moment').textContent()).includes(last.label));
  assert.ok((await viewer.locator('[data-open]').getAttribute('href')).startsWith('../../#'));

  await tab.page.keyboard.press('ArrowLeft');
  assert.equal(await at(), line.length - 1);
  await tab.page.evaluate(() => document.activeElement.blur());
  await tab.page.keyboard.press('ArrowLeft');
  assert.equal(await at(), line.length - 2, 'the keys need no click on the board');
  await tab.page.keyboard.press('ArrowRight');
  assert.equal(await at(), line.length - 1);
  await viewer.locator('[data-do="start"]').click();
  assert.equal(await viewer.locator('.move[aria-current]').count(), 0);
  await viewer.locator('[data-do="end"]').click();
  assert.equal(await at(), line.length);
  assert.equal(await tab.page.evaluate(() => scrollY), top, 'the page jumped');
  await tab.page.locator('.viewer--game canvas').hover();
  await tab.page.mouse.wheel(0, 300);
  await until(tab.page, (from) => scrollY > from, top);
  await tab.finish();
});

await check('every move has its picture, and a click plays it', async () => {
  for (const { slug, steps, variations, games } of stories) {
    const text = read(`stories/${slug}/index.html`);
    const moments = games.reduce((sum, game) => sum + game.moments.length, 0);
    assert.ok(steps.length >= 4, `${slug}: pictures of the first moves`);
    assert.equal(count(text, /class="diagram__glow"/g), steps.length + variations.length + moments);
  }
  const tab = await visit(page, { width: 1100, height: 760, reduced: true });
  const shot = tab.page.locator('.viewer--game [data-shot]').nth(1);
  await shot.scrollIntoViewIfNeeded();
  await until(tab.page, () => document.querySelector('.viewer--game.is-live'));
  await shot.click();
  const { ply } = told.games[0].moments[1];
  await until(tab.page, ([css, to]) => document.querySelector(css)?.dataset.ply === to, [
    here,
    `${ply}`,
  ]);
  assert.ok(
    await tab.page.evaluate(
      () => document.querySelector('.viewer--game .plate').getBoundingClientRect().top > -50,
    ),
  );
  await tab.finish();
});

await check('variations on a phone', async () => {
  const tab = await visit(page, { width: 390, height: 800, mobile: true, three: false });
  const line = tab.page.locator('.line').last();
  await line.scrollIntoViewIfNeeded();
  await until(tab.page, () => document.querySelector('.viewer.is-live'));
  await line.locator('[data-do="pick"]').click();
  await until(tab.page, () => {
    const moves = document.querySelectorAll('.line:last-child .move');
    return moves[moves.length - 1].getAttribute('aria-current') === 'step';
  });
  assert.equal(await tab.page.locator('.line.is-picked').count(), 1);
  tab.errors.splice(0, tab.errors.length, ...tab.errors.filter((text) => !/webgl/i.test(text)));
  await tab.finish();
});
