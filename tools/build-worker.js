/**
 * Writes sw.js: the service worker with the list of all files it may keep.
 * Runs last, over the finished folder, so the list and the files always belong together.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

/** The oldest browsers the README promises. */
export const TARGET = ['chrome93', 'firefox98', 'safari15.4'];
/** ms the page waits for the network when there is a stored one. */
export const PATIENCE = 2500;

const SOURCE = path.resolve(import.meta.dirname, '../src/app/sw.js');
/** Not for offline use: the single-file version, link previews, what only robots read, and what changes by itself. */
const LEAVE_OUT =
  /^(sw\.js|arcline\.html|robots\.txt|sitemap\.xml|journey\.json|\.nojekyll|og\.\w+|og\/.*)$/;
/** Stored on the first visit: the start page and what it is made of. Everything else follows when it is used. */
const CORE = /^(index\.html|404\.html|manifest\.webmanifest|assets\/[^/]+)$/;

/**
 * @param {string} dist the finished site
 * @param {object} [options]
 * @param {number} [options.patience]
 * @param {string[]} [options.later] files below dist/assets that the start page does without
 */
export async function buildWorker(dist, { patience = PATIENCE, later = [] } = {}) {
  const names = readdirSync(dist, { recursive: true })
    .map((name) => name.split(path.sep).join('/'))
    .filter((name) => !LEAVE_OUT.test(name) && statSync(path.join(dist, name)).isFile())
    .sort();
  const files = names.map((name) => {
    const hash = createHash('sha256').update(readFileSync(path.join(dist, name)));
    return [name, `sha256-${hash.digest('base64')}`];
  });
  const { outputFiles } = await esbuild.build({
    entryPoints: [SOURCE],
    bundle: true,
    minify: true,
    write: false,
    target: TARGET,
    logLevel: 'warning',
    define: {
      __PATIENCE__: String(patience),
      __FILES__: JSON.stringify(Object.fromEntries(files)),
      __CORE__: JSON.stringify(names.filter((name) => CORE.test(name) && !later.includes(name))),
    },
  });
  writeFileSync(path.join(dist, 'sw.js'), outputFiles[0].text);
}
