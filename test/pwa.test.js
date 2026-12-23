/**
 * Checks offline use and the change from one version to the next:  node test/pwa.test.js
 *
 * Most checks use a tiny stand-in for the site: the real service worker (sw.js, build-worker.js)
 * and the real offline.js around a few one-line files. So a new version takes milliseconds and
 * the server can misbehave on command. The last check opens the real site without a network.
 */
import assert from 'node:assert/strict';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test as check } from 'node:test';
import * as esbuild from 'esbuild';
import { PATIENCE, buildWorker } from '../tools/build-worker.js';
import { DIST, serve } from '../tools/serve.js';
import { launch } from './browser.js';

const BASE = '/arcline/';
const AGES = 20_000; // patience for all checks that are not about time: a busy machine is slow as well
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const temporary = mkdtempSync(path.join(tmpdir(), 'arcline-'));
let browser;

before(async () => (browser = await launch()));
after(async () => {
  await browser.close();
  rmSync(temporary, { recursive: true });
});

/* --- The stand-in --- */

const document = (title, version, up = '', body = '') => `<!doctype html>
<!-- Arcline -->
<html lang="en"><head><title>${title}</title><link rel="icon" href="data:,">
<link rel="stylesheet" href="${up}assets/style-${version}.css">
<script type="module" src="${up}assets/app-${version}.js"></script></head><body>${body}</body></html>
`;

/** Builds a version of the stand-in into a folder of its own. */
async function release(version, patience = AGES) {
  const folder = mkdtempSync(path.join(temporary, `${version}-`));
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `import { goOffline, loadPart } from './src/app/offline.js';
        window.part = () => loadPart(() => import('./part-${version}.js')).then((m) => m.default);
        goOffline();`,
      resolveDir: path.resolve(import.meta.dirname, '..'),
    },
    bundle: true,
    format: 'esm',
    external: ['./part-*'],
    write: false,
  });
  const files = {
    'index.html': document(`Board ${version}`, version),
    '404.html': '<!doctype html><title>Not here</title>',
    'manifest.webmanifest': '{"name":"Arcline"}',
    'journey.json': '{"rating":657}',
    'arcline.html': 'x'.repeat(1000),
    'icons/icon-192.png': 'icon',
    [`assets/app-${version}.js`]: outputFiles[0].text,
    [`assets/part-${version}.js`]: `export default 'part of ${version}'`,
    [`assets/style-${version}.css`]: `body { --version: ${version} }`,
    'assets/atlas-same.json': '{}',
    'assets/engine-1/engine.js': 'engine',
    'assets/engine-1/engine.wasm': 'wasm'.repeat(1000),
    'stories/photos/morphy.jpg': 'photo',
  };
  for (const name of ['ruy-lopez', 'caro-kann']) {
    files[`stories/${name}/index.html`] = document(
      `${name} ${version}`,
      version,
      '../../',
      '<img src="../photos/morphy.jpg" alt="">',
    );
  }
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    writeFileSync(path.join(folder, name), text);
  }
  await buildWorker(folder, { patience });
  return folder;
}
const core = (version) =>
  [
    '404.html',
    `assets/app-${version}.js`,
    'assets/atlas-same.json',
    `assets/part-${version}.js`,
    `assets/style-${version}.css`,
    'index.html',
    'manifest.webmanifest',
  ].sort();
const ENGINE = ['assets/engine-1/engine.js', 'assets/engine-1/engine.wasm'];

/** A server with one version on it, and a browser that has never been there. */
async function setUp(t, root, options = {}) {
  const requests = [];
  const site = await serve(root, {
    base: BASE,
    before: async (request, response, name) => {
      requests.push(name);
      return site.trouble?.(name, response, request);
    },
  });
  const context = await browser.newContext(options);
  const tab = await context.newPage();
  t.after(async () => {
    await context.close();
    site.closeAllConnections();
    site.close();
  });
  return {
    site,
    context,
    tab,
    /** What the server was asked for since the last call. */
    asked: () => requests.splice(0).filter((name) => name !== 'sw.js'),
    offline: () => {
      site.closeAllConnections();
      site.trouble = (name, response) => response.destroy() || true;
    },
    online: () => (site.trouble = null),
  };
}

/** Opens an address and says what is there and how long it took. */
async function open(tab, address) {
  const began = Date.now();
  await tab.goto(address, { waitUntil: 'load' });
  const version = await tab.evaluate(() =>
    getComputedStyle(globalThis.document.body).getPropertyValue('--version').trim(),
  );
  return { title: await tab.title(), version, ms: Date.now() - began };
}

/** The names of all stored files, fingerprints cut off. */
const stored = (tab) =>
  tab.evaluate(async (base) => {
    const cache = await caches.open(`arcline 2 ${location.origin}${base}`);
    return (await cache.keys())
      .map(({ url }) => url.split('?')[0].slice(location.origin.length + base.length))
      .sort();
  }, BASE);

/** Asks again and again until the answer is true. */
async function until(what, ask) {
  for (const end = Date.now() + 15_000; Date.now() < end; await wait(50)) if (await ask()) return;
  assert.fail(`In vain: ${what}`);
}

/** Waits until exactly these files are stored. */
async function untilStored(tab, names) {
  const expected = [...names].sort();
  await until(`stores ${expected}`, async () => `${await stored(tab)}` === `${expected}`).catch(
    async () => assert.deepEqual(await stored(tab), expected),
  );
}

/** Waits until a service worker that has stored these files is in charge of the page. */
const untilActive = (tab, names) =>
  until(`a worker with ${names}`, async () => {
    const files = await stored(tab);
    return (
      names.every((name) => files.includes(name)) &&
      (await tab.evaluate(async () => {
        const { installing, waiting, active } = await navigator.serviceWorker.ready;
        const { controller } = navigator.serviceWorker;
        return !installing && !waiting && active.state === 'activated' && controller === active;
      }))
    );
  });

/** After a first visit: exactly these files are stored, and the worker answers from now on. */
async function untilReady(tab, names) {
  await untilStored(tab, names);
  await untilActive(tab, names);
}

/** A check that hangs has failed. */
const test = (name, job) => check(name, { timeout: 60_000 }, job);

/* --- Checks --- */

describe('the stand-in', { concurrency: 4 }, () => {
  test('first visit: stores the start page and its parts, nothing else', async (t) => {
    const { site, tab, asked, offline } = await setUp(t, await release('a'));
    await tab.goto(`${new URL('/', site.url)}`); // before the first visit there is a store of another project
    await tab.evaluate(() => caches.open('somebody else'));
    assert.equal((await open(tab, site.url)).title, 'Board a');
    await untilReady(tab, core('a'));
    const names = asked().filter((name) => name.startsWith('assets/'));
    assert.equal(names.length, new Set(names).size, `loaded twice: ${names}`);
    assert(await tab.evaluate(() => caches.has('somebody else')));

    await open(tab, site.url);
    assert.deepEqual(asked(), [''], 'a second visit only asks for the page');
    offline();
    const seen = await open(tab, `${site.url}index.html?from=link#e4`);
    assert.deepEqual([seen.title, seen.version], ['Board a', 'a']);
    assert.equal(await tab.evaluate(() => window.part()), 'part of a');
  });

  test('new version: there on the next visit, the old files go', async (t) => {
    const { site, tab } = await setUp(t, await release('a'));
    await open(tab, site.url);
    await untilReady(tab, core('a'));
    site.root = await release('b');
    const seen = await open(tab, site.url);
    assert.deepEqual([seen.title, seen.version], ['Board b', 'b']);
    await untilStored(tab, core('b'));
  });

  test('slow network: the stored page first, the new version one visit later', async (t) => {
    const { site, tab } = await setUp(t, await release('a', PATIENCE));
    await open(tab, site.url);
    await untilReady(tab, core('a'));
    site.root = await release('b', PATIENCE);
    site.trouble = (name) => (name === '' ? wait(PATIENCE + 4500) : null);
    const seen = await open(tab, site.url);
    assert.equal(seen.version, 'a');
    assert(seen.ms < PATIENCE + 3500, `${seen.ms} ms`);
    await untilActive(tab, core('b')); // meanwhile, in the background
    assert.equal(
      await tab.evaluate(() => window.part()),
      'part of a',
      'the old page still has its parts',
    );
    assert.equal(
      (await open(tab, site.url)).version,
      'b',
      'never old twice, even if the network stays slow',
    );
  });

  test('several windows: an old one keeps its files until it is closed', async (t) => {
    const { site, context, tab } = await setUp(t, await release('a'));
    await open(tab, site.url);
    await untilReady(tab, core('a'));
    site.root = await release('b'); // from now on part-a.js is gone from the server
    const second = await context.newPage();
    assert.equal((await open(second, site.url)).version, 'b');
    await untilActive(second, core('b'));
    await wait(500); // time enough to throw something away
    // The browser's own cache still has everything for ten minutes. That must not hide a mistake
    await (await context.newCDPSession(tab)).send('Network.clearBrowserCache');
    assert.equal(await tab.evaluate(() => window.part()), 'part of a');
    assert.equal(await second.evaluate(() => window.part()), 'part of b');
    await tab.close();
    await second.reload();
    await untilStored(second, core('b'));
  });

  test('no service worker: a page whose file is gone loads itself again', async (t) => {
    const { site, tab } = await setUp(t, await release('a'), { serviceWorkers: 'block' });
    await open(tab, `${site.url}#e4.e5`);
    site.root = await release('b');
    await Promise.all([
      tab.waitForEvent('load'),
      tab.evaluate(() => window.part()).catch(() => {}),
    ]);
    assert.equal(await tab.title(), 'Board b');
    assert.equal(new URL(tab.url()).hash, '#e4.e5');
    // Gone without a new version: an error, no loading in circles
    rmSync(path.join(site.root, 'assets/part-b.js'));
    await assert.rejects(tab.evaluate(() => window.part()));
    assert.equal(await tab.title(), 'Board b');
  });

  test('half a page and server errors: the stored page', async (t) => {
    const { site, tab } = await setUp(t, await release('a'));
    await open(tab, site.url);
    await untilReady(tab, core('a'));
    site.trouble = async (name, response) => {
      if (name) return false;
      response.writeHead(200, { 'content-type': 'text/html', 'content-length': 5000 });
      response.write('<!doctype html><title>Half');
      await wait(300);
      return response.destroy();
    };
    assert.equal((await open(tab, site.url)).title, 'Board a');
    site.trouble = (name, response) => !name && response.writeHead(503).end('busy');
    assert.equal((await open(tab, site.url)).title, 'Board a');
  });

  test('sign-in pages, redirects and missing pages are shown and never stored', async (t) => {
    const { site, tab, offline } = await setUp(t, await release('a'));
    await open(tab, site.url);
    await untilReady(tab, core('a'));
    site.trouble = (name, response) =>
      response
        .writeHead(200, { 'content-type': 'text/html' })
        .end('<!doctype html><title>Sign in</title>');
    assert.equal((await open(tab, site.url)).title, 'Sign in');
    assert.equal((await open(tab, `${site.url}stories/ruy-lopez/`)).title, 'Sign in');
    site.trouble = (name, response) =>
      !name && response.writeHead(301, { location: `${BASE}stories/caro-kann` }).end();
    assert.equal((await open(tab, site.url)).title, 'caro-kann a');
    assert.equal(tab.url(), `${site.url}stories/caro-kann/`);
    site.trouble = null;
    assert.equal((await open(tab, `${site.url}nonsense`)).title, 'Not here');
    offline();
    assert.equal((await open(tab, site.url)).title, 'Board a');
    assert.equal((await open(tab, `${site.url}nonsense`)).title, 'Not here');
  });

  test('a file that does not belong to the version is refused', async (t) => {
    const a = await release('a');
    const { site, tab } = await setUp(t, a);
    await open(tab, site.url);
    await untilReady(tab, core('a'));
    // While a version is being published the server may already have the new list and still the old page
    site.root = await release('b');
    const page = path.join(site.root, 'index.html');
    const right = readFileSync(page);
    cpSync(path.join(a, 'index.html'), page);
    const state = await tab.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const found = new Promise((done) =>
        registration.addEventListener('updatefound', () => done(registration.installing)),
      );
      await registration.update().catch(() => {});
      const worker = await found;
      while (worker.state === 'installing') await new Promise((done) => setTimeout(done, 50));
      return worker.state;
    });
    assert.equal(state, 'redundant');
    writeFileSync(page, right);
    assert.equal((await open(tab, site.url)).version, 'b');
    await untilStored(tab, core('b'));
  });

  test('stories: offline once read, and still after a new version', async (t) => {
    const { site, tab, offline, online } = await setUp(t, await release('a'));
    const story = `${site.url}stories/ruy-lopez/`;
    await open(tab, story); // the very first visit, no service worker yet
    const read = ['stories/photos/morphy.jpg', 'stories/ruy-lopez/index.html'];
    await untilReady(tab, [...core('a'), ...read]);
    offline();
    assert.deepEqual((await open(tab, story)).title, 'ruy-lopez a');
    assert.equal((await open(tab, `${site.url}stories/caro-kann/`)).title, 'Not here');
    online();
    site.root = await release('b');
    await open(tab, site.url); // only the start page
    await untilStored(tab, [...core('b'), ...read]);
    offline();
    const seen = await open(tab, story);
    assert.deepEqual([seen.title, seen.version], ['ruy-lopez b', 'b']);
    assert.equal(
      await tab.evaluate(() => fetch('../photos/morphy.jpg').then((r) => r.text())),
      'photo',
    );
  });

  test('Stockfish: stored when used, or in advance for those who stay', async (t) => {
    const root = await release('a');
    await t.test('when used', async (t) => {
      const { site, tab } = await setUp(t, root);
      await open(tab, site.url);
      await untilActive(tab, core('a'));
      await tab.evaluate(() => fetch('assets/engine-1/engine.wasm').then((r) => r.text()));
      await untilStored(tab, [...core('a'), 'assets/engine-1/engine.wasm']);
    });
    const cases = [
      { name: 'after a minute', after: 61_000, connection: {}, has: true },
      { name: 'not before', after: 30_000, connection: {}, has: false },
      { name: 'installed app', after: 6_000, installed: true, connection: {}, has: true },
      { name: 'saves data', after: 61_000, connection: { saveData: true }, has: false },
      { name: 'slow connection', after: 61_000, connection: { effectiveType: '3g' }, has: false },
    ];
    await Promise.all(
      cases.map(({ name, after, installed, connection, has }) =>
        t.test(name, async (t) => {
          const { site, tab } = await setUp(t, root);
          await tab.clock.install();
          await tab.addInitScript(
            ([connection, installed]) => {
              Object.defineProperty(navigator, 'connection', { value: connection });
              if (installed) navigator.standalone = true;
            },
            [connection, installed],
          );
          await open(tab, site.url);
          await untilStored(tab, core('a'));
          await tab.clock.runFor(after);
          if (!has) await wait(500);
          await untilStored(tab, has ? [...core('a'), ...ENGINE] : core('a'));
        }),
      ),
    );
  });

  test('rating: always the newest, the last known one offline', async (t) => {
    const { site, tab, offline } = await setUp(t, await release('a'));
    const rating = () =>
      tab.evaluate(() =>
        fetch('journey.json')
          .then((response) => response.json())
          .then((journey) => journey.rating),
      );
    await open(tab, site.url);
    await untilActive(tab, core('a'));
    assert.equal(await rating(), 657);
    writeFileSync(path.join(site.root, 'journey.json'), '{"rating":701}');
    assert.equal(await rating(), 701, 'no new version needed');
    offline();
    assert.equal(await rating(), 701);
  });

  test('full disk: the site works, and stores as soon as there is room', async (t) => {
    const { site, context, tab } = await setUp(t, await release('a'));
    const devtools = await context.newCDPSession(tab);
    const origin = new URL(site.url).origin;
    await devtools.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 });
    assert.equal((await open(tab, site.url)).title, 'Board a');
    await wait(500);
    assert.equal(await tab.evaluate(() => window.part()), 'part of a');
    await devtools.send('Storage.overrideQuotaForOrigin', { origin });
    assert.equal((await open(tab, site.url)).title, 'Board a');
    await untilStored(tab, core('a'));
  });

  test('moving over from version 1', async (t) => {
    // Version 1 was one page of 4 MB with a service worker of its own. This is that worker, unchanged
    const one = mkdtempSync(path.join(temporary, 'one-'));
    cpSync(path.join(import.meta.dirname, 'fixtures/sw-version-1.txt'), path.join(one, 'sw.js'));
    writeFileSync(path.join(one, 'manifest.webmanifest'), '{"name":"Arcline"}');
    writeFileSync(
      path.join(one, 'index.html'),
      `<!doctype html>\n<!-- Arcline. -->\n<html><head><title>Version 1</title><link rel="icon" href="data:,">
<link rel="manifest" href="manifest.webmanifest"></head>
<script>navigator.serviceWorker.register('sw.js')</script></html>\n`,
    );
    const two = await release('b');
    const setUpOne = async (t) => {
      const all = await setUp(t, one);
      await open(all.tab, all.site.url);
      await until('version 1 is stored', () =>
        all.tab.evaluate((url) => caches.match(url).then(Boolean), all.site.url),
      );
      await all.tab.evaluate(() => navigator.serviceWorker.ready);
      assert.equal((await open(all.tab, all.site.url)).title, 'Version 1');
      all.site.root = two;
      return all;
    };
    const isOver = async ({ site, tab, offline }) => {
      await untilActive(tab, core('b'));
      assert.deepEqual(await tab.evaluate(() => caches.keys()), [`arcline 2 ${site.url}`]);
      offline();
      assert.equal((await open(tab, site.url)).title, 'Board b');
      assert.equal(await tab.evaluate(() => window.part()), 'part of b');
    };
    await Promise.all([
      t.test('on a good network at once', async (t) => {
        const all = await setUpOne(t);
        assert.equal((await open(all.tab, all.site.url)).title, 'Board b');
        await isOver(all);
      }),
      t.test('on a slow one with the second visit', async (t) => {
        const all = await setUpOne(t);
        all.site.trouble = (name) => (name === '' ? wait(5000) : null);
        assert.equal((await open(all.tab, all.site.url)).title, 'Version 1');
        await untilActive(all.tab, core('b'));
        all.site.trouble = null;
        assert.equal((await open(all.tab, all.site.url)).title, 'Board b');
        await isOver(all);
      }),
      t.test('with an old window still open', async (t) => {
        const all = await setUpOne(t);
        const second = await all.context.newPage();
        assert.equal((await open(second, all.site.url)).title, 'Board b');
        await untilStored(second, core('b'));
        assert.equal(await all.tab.title(), 'Version 1');
        assert.equal((await open(all.tab, all.site.url)).title, 'Board b');
        await isOver(all);
      }),
    ]);
  });
});

test('the real site: can be installed, plays and calculates offline', async (t) => {
  assert(existsSync(DIST), 'run npm run build first');
  const { site, context, tab, offline } = await setUp(t, DIST, {
    viewport: { width: 900, height: 600 },
    deviceScaleFactor: 0.5,
  });
  const errors = [];
  tab.on('pageerror', (error) => errors.push(String(error)));
  await tab.addInitScript(() => (window.ARCLINE_FIXED_QUALITY = true));
  await tab.goto(site.url);
  await untilActive(tab, ['index.html']);
  const devtools = await context.newCDPSession(tab);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors, []);
  await tab.evaluate(() => navigator.serviceWorker.controller.postMessage({ wants: 'engine' }));
  const engine = readdirSync(DIST, { recursive: true }).filter((name) => /engine-.*\//.test(name));
  await untilActive(tab, engine);

  offline();
  await tab.reload();
  await tab.evaluate(() => Arcline.app.ready);
  await tab.evaluate(() => Arcline.app.load(['e4', 'e5', 'Nf3', 'Nc6']));
  await tab.evaluate(() => Arcline.app.play('Bc4'));
  assert.equal(await tab.locator('.card__name').textContent(), 'Italian Game');
  assert(await tab.evaluate(() => Boolean(Arcline.app.P.at('c4'))));
  // Nobody has rated this one in advance, so Stockfish has to
  await tab.evaluate(() => Arcline.app.load(['a4', 'h5', 'a5', 'h4']));
  await tab.waitForFunction(() => Arcline.app.E.ratings(Arcline.app.state.line).every(Boolean));
  assert.deepEqual(errors, []);
});
