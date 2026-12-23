// Gemeinsamer Test-Helfer. Chromium mit Software-WebGL.
//   import { open } from './browser.js'; const {page,errors,close}=await open({path:'index.html',width:1440,height:900});
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
export const ROOT = path.resolve(import.meta.dirname, '../dist');
const TYPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
export function serve(root) {
  return new Promise((ok) => {
    const s = http
      .createServer((q, r) => {
        const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
        fs.readFile(f, (e, b) => {
          if (e) {
            r.writeHead(404);
            return r.end();
          }
          r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' });
          r.end(b);
        });
      })
      .listen(0, '127.0.0.1', () => ok(s));
  });
}
export async function open(o = {}) {
  const {
    file = false,
    path: p = file ? 'arcline.html' : 'index.html',
    width = 1440,
    height = 900,
    dpr = 1,
    mobile = false,
    reduced = false,
    fixed = true,
    three = true,
    root = ROOT,
    query = '',
  } = o; // file: wie per Doppelklick öffnen
  const srv = await serve(root);
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  const errors = [];
  // Schwacher Rechner: alle Fristen vervierfachen. Geprüft wird dasselbe
  if (process.env.CI) {
    page.setDefaultTimeout(120000);
    const f = page.waitForFunction.bind(page);
    page.waitForFunction = (fn, x, o = {}) => f(fn, x, { ...o, timeout: 4 * (o.timeout || 30000) });
  }
  page.on('console', (m) => {
    if (
      ['error', 'warning'].includes(m.type()) &&
      !/GPU stall due to ReadPixels|GL Driver Message/.test(m.text())
    ) {
      errors.push(`${m.type()}: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.stack || e}`));
  if (fixed) {
    await page.addInitScript(() => {
      window.ARCLINE_FIXED_QUALITY = true;
    });
  }
  if (!three) {
    await page.addInitScript(() => {
      const f = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (k, ...a) {
        return /webgl/.test(k) ? null : f.call(this, k, ...a);
      };
    });
  } // ohne WebGL
  await page.goto(file ? pathToFileURL(path.join(root, p)).href : base + p + query, {
    waitUntil: 'load',
  });
  return {
    browser,
    ctx,
    page,
    errors,
    base,
    close: async () => {
      await browser.close();
      srv.close();
    },
  };
}
