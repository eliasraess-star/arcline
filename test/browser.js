/**
 * Opens the built site in a browser, for all tests that need one:
 *
 *   import { open } from './browser.js';
 *   const { page, errors, close } = await open({ width: 390, height: 844, mobile: true });
 *
 * Without a graphics card the processor draws the 3D board. What a machine on GitHub needs more
 * than a second for looks the same to a test in a quarter of the size, so that is the default.
 * Ask for `sharp: true` if the picture itself matters.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import playwright from 'playwright';
import { DIST as ROOT, serve } from '../tools/serve.js';

export { ROOT, serve };

const CHROMIUM = [
  '--use-angle=swiftshader', // WebGL without a graphics card
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--disable-gpu-compositing', // only WebGL goes that way, the page itself is drawn faster without
  '--disable-gpu-rasterization',
  '--disable-accelerated-2d-canvas',
];
const NOISE = /GPU stall due to ReadPixels|GL Driver Message|WEBGL_debug_renderer_info/;

/** Firefox only draws in 3D without a graphics card if it is told to, and if it has a screen. */
const FIREFOX = {
  headless: !process.env.DISPLAY,
  firefoxUserPrefs: { 'webgl.force-enabled': true, 'security.sandbox.content.level': 0 },
};

/** Starts a browser: chromium, firefox or webkit. BROWSER sets the default. */
export function launch(kind = process.env.BROWSER || 'chromium') {
  return playwright[kind].launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: kind === 'chromium' ? CHROMIUM : [],
    ...(kind === 'firefox' && FIREFOX),
  });
}

/**
 * Serves the site, opens a page and collects everything that goes wrong in it.
 * @param {object} [options]
 * @param {string} [options.kind] chromium, firefox or webkit
 * @param {string} [options.path] page to open, relative to the site
 * @param {string} [options.query] what follows the path, `?…` or `#…`
 * @param {boolean} [options.file] opens arcline.html from the disk, like a double click
 * @param {number} [options.width] size of the window
 * @param {number} [options.height]
 * @param {boolean} [options.sharp] full resolution with smooth edges, for screenshots
 * @param {number} [options.dpr] device pixel ratio
 * @param {boolean} [options.mobile] touch screen
 * @param {boolean} [options.reduced] prefers reduced motion
 * @param {boolean} [options.fixed] keeps the render quality from adapting to the slow machine
 * @param {boolean} [options.three] false: a browser without WebGL
 * @param {boolean} [options.intro] shows the introduction, which otherwise counts as seen
 * @param {string} [options.root] folder of the site
 */
export async function open({
  kind,
  file = false,
  path: name = file ? 'arcline.html' : 'index.html',
  query = '',
  width = 1440,
  height = 900,
  sharp = false,
  dpr = sharp ? 1 : 0.5,
  mobile = false,
  reduced = false,
  fixed = true,
  three = true,
  intro = false,
  root = ROOT,
} = {}) {
  const server = await serve(root);
  const browser = await launch(kind);
  const chromium = browser.browserType().name() === 'chromium';
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: mobile,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    ...(chromium && {
      isMobile: mobile,
      permissions: ['clipboard-read', 'clipboard-write'],
    }),
  });
  context.setDefaultTimeout(60_000);
  await context.addInitScript(
    ([fixed, three, smooth, intro]) => {
      if (fixed) window.ARCLINE_FIXED_QUALITY = true;
      if (!intro && location.protocol !== 'about:') localStorage.setItem('arcline-intro', 'seen');
      if (three && smooth) return;
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (!/webgl/.test(type)) return getContext.call(this, type, options);
        return three ? getContext.call(this, type, { ...options, antialias: false }) : null;
      };
    },
    [fixed, three, sharp, intro],
  );

  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => {
    const text = `${message.type()}: ${message.text()}`;
    if (/^(error|warning)/.test(text) && !NOISE.test(text)) errors.push(text);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.stack || error}`));
  await page.goto((file ? pathToFileURL(path.join(root, name)).href : server.url + name) + query);

  const close = async () => {
    await browser.close();
    server.close();
  };
  return { browser, ctx: context, page, errors, base: server.url, close };
}
