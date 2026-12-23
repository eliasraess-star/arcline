/**
 * Real Firefox and real WebKit on a machine where Playwright cannot download its own:
 *
 *   node test/webdriver.js firefox      opens the site, prints what the browser can do, takes a picture
 *   WEBDRIVER=1 node test/smoke.js webkit
 *
 * Firefox needs geckodriver (FIREFOX and GECKODRIVER may point to the programs), WebKit the Debian
 * package webkit2gtk-driver, and both need Xvfb, because without a screen they have no WebGL.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, serve } from './browser.js';

const LIMIT = 90_000; // ms for a page to load or a script to answer
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const random = (from, to) => from + Math.floor(Math.random() * (to - from));

const DRIVERS = {
  firefox: {
    command: (port) => [process.env.GECKODRIVER || 'geckodriver', '--port', port],
    capabilities: {
      browserName: 'firefox',
      'moz:firefoxOptions': {
        binary: process.env.FIREFOX,
        prefs: { 'webgl.force-enabled': true, 'security.sandbox.content.level': 0 },
      },
    },
  },
  webkit: {
    command: (port) => ['WebKitWebDriver', `--port=${port}`],
    capabilities: {
      browserName: 'MiniBrowser',
      'webkitgtk:browserOptions': {
        binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser',
        args: ['--automation'],
      },
    },
  },
};

/**
 * Opens the site like open() in browser.js. The result has the same shape, as far as WebDriver
 * can do it: `page.goto`, `page.evaluate`, `page.screenshot`, `base` and `close`.
 */
export async function connect(kind, { path: name = 'index.html', file = false, root = ROOT } = {}) {
  const { command, capabilities } = DRIVERS[kind];
  const port = String(random(4500, 7500));
  const screen = `:${random(100, 900)}`;
  const env = {
    ...process.env,
    DISPLAY: screen,
    GDK_BACKEND: 'x11',
    LIBGL_ALWAYS_SOFTWARE: '1',
    WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1',
  };
  const children = [spawn('Xvfb', [screen, '-screen', '0', '1600x1200x24'], { stdio: 'ignore' })];
  await wait(700);
  const [program, ...args] = command(port);
  children.push(spawn(program, args, { env, stdio: 'ignore' }));
  const server = await serve(root);
  let session = '';

  const call = async (method, address, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${address}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const { value } = await response.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  const close = async () => {
    if (session) await call('DELETE', session).catch(() => {});
    server.closeAllConnections();
    server.close();
    for (const child of children.reverse()) child.kill();
  };
  const page = {
    goto: (url) => call('POST', `${session}/url`, { url }),
    async evaluate(job, argument = null) {
      const { value, error } = await call('POST', `${session}/execute/async`, {
        script: `const [argument, done] = arguments;
          Promise.resolve(argument).then(${job}).then(
            (value) => done({ value: value === undefined ? null : value }),
            (error) => done({ error: String(error) }));`,
        args: [argument],
      });
      if (error) throw new Error(error);
      return value;
    },
    async screenshot({ path: to }) {
      const picture = await call('GET', `${session}/screenshot`);
      mkdirSync(path.dirname(to), { recursive: true });
      writeFileSync(to, Buffer.from(picture, 'base64'));
    },
  };

  try {
    for (let tries = 20; !session; tries--) {
      await wait(300);
      try {
        const { sessionId } = await call('POST', '/session', {
          capabilities: { alwaysMatch: capabilities },
        });
        session = `/session/${sessionId}`;
      } catch (error) {
        if (!tries || !/fetch failed/.test(error)) throw error; // the driver is still starting
      }
    }
    await call('POST', `${session}/timeouts`, { script: LIMIT, pageLoad: LIMIT });
    await call('POST', `${session}/window/rect`, { width: 1200, height: 800 }).catch(() => {});
    await page.goto(file ? pathToFileURL(path.join(root, 'arcline.html')).href : server.url + name);
    return { page, base: server.url, errors: [], close };
  } catch (error) {
    await close();
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kind = process.argv[2] || 'firefox';
  const { page, close } = await connect(kind, { file: process.argv[3] === 'file' });
  try {
    await page.evaluate(() => Arcline.app.ready);
    const facts = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      return { browser: navigator.userAgent, webgl: gl && gl.getParameter(gl.VERSION) };
    });
    console.log(kind, facts);
    await wait(2500);
    await page.screenshot({ path: path.join(import.meta.dirname, 'shots', `${kind}.png`) });
  } finally {
    await close();
  }
}
