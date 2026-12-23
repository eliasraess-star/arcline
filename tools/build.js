/**
 * Builds the site into dist/:  npm run build
 *
 *   dist/index.html + assets/   web build, small first load, large parts on demand
 *   dist/arcline.html           everything in one file, runs from a double click
 *
 * Same sources and same package-lock.json give the same bytes.
 */
import { createHash } from 'node:crypto';
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import { buildStories, loadStories, storyList } from './build-stories.js';
import { TARGET, buildWorker } from './build-worker.js';
import { favicon } from './logo-tile.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://eliasraess-star.github.io/arcline/'; // only for link previews
const ENGINE = 'engine-19.0.2';

const file = (name) => path.join(ROOT, name);
const read = (name) => readFileSync(file(name), 'utf8').trim();
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);
const integrity = (text) => `sha256-${createHash('sha256').update(text).digest('base64')}`;
const emit = (name, data) => {
  const to = path.join(DIST, name);
  mkdirSync(path.dirname(to), { recursive: true });
  writeFileSync(to, data);
};

const DATA = {
  atlas: read('data/atlas.json'),
  evals: read('data/evals.json'),
  popularity: read('data/popularity.json'),
};
const stories = await loadStories();
const STORY_LIST = JSON.stringify(storyList(stories));
const STOCKFISH = 'vendor/stockfish/stockfish-19-lite-single';

const shared = {
  absWorkingDir: ROOT,
  bundle: true,
  minify: true,
  target: TARGET,
  charset: 'utf8',
  logLevel: 'warning',
  legalComments: 'none',
};

const page = (parts) => {
  let html = read('src/index.html')
    .replaceAll('{{url}}', SITE)
    .replace('{{favicon}}', `data:image/svg+xml,${encodeURIComponent(favicon())}`);
  for (const [name, value] of Object.entries(parts)) {
    html = html.replace(`{{${name}}}`, () => value);
  }
  const open = /\{\{\w+\}\}/.exec(html);
  if (open) throw new Error(`Nothing for ${open[0]}`);
  return `${html}\n`;
};
const policy = (rules) =>
  Object.entries({
    'default-src': "'none'",
    'base-uri': "'none'",
    'form-action': "'none'",
    ...rules,
  })
    .map(([name, value]) => `${name} ${value}`)
    .join('; ');

async function buildWeb() {
  const assets = { engine: `${ENGINE}/stockfish.js` };
  for (const [name, text] of Object.entries({ ...DATA, stories: STORY_LIST })) {
    assets[name] = `${name}-${hash(text)}.json`;
    emit(`assets/${assets[name]}`, text);
  }
  cpSync(file('public/engine/stockfish.js'), path.join(DIST, 'assets', ENGINE, 'stockfish.js'), {
    recursive: true,
  });
  cpSync(
    file(`${STOCKFISH}.js`),
    path.join(DIST, 'assets', ENGINE, `${path.basename(STOCKFISH)}.js`),
  );
  cpSync(file(`${STOCKFISH}.wasm`), path.join(DIST, 'assets', ENGINE, 'stockfish.wasm'));

  const { metafile } = await esbuild.build({
    ...shared,
    entryPoints: {
      app: 'src/app/main.js',
      style: 'src/ui/index.css',
      story: 'src/stories/story.js',
      'story-style': 'src/stories/stories.css',
    },
    outdir: 'dist/assets',
    entryNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    assetNames: '[name]-[hash]',
    format: 'esm',
    splitting: true,
    metafile: true,
    loader: { '.woff2': 'file' },
    define: { __WEB__: 'true', __ASSETS__: JSON.stringify(assets) },
  });
  const made = Object.entries(metafile.outputs);
  const of = (entry) => made.find(([, o]) => o.entryPoint === entry)[0].replace('dist/', '');
  const app = of('src/app/main.js');
  // Everything the first picture needs, the shared chunks of the 3D board included
  const chunksOf = (name) => [
    name,
    ...metafile.outputs[`dist/${name}`].imports
      .filter(({ kind }) => kind === 'import-statement')
      .flatMap(({ path: chunk }) => chunksOf(chunk.replace('dist/', ''))),
  ];
  const early = new Set(chunksOf(of('src/board/board3d.js')));
  early.delete(app);
  const style = of('src/ui/index.css');
  // The data sets off before the program has arrived. Not with <link rel="preload">: Safari would
  // load it a second time, and so would every browser as soon as the service worker is there
  const data = Object.fromEntries(Object.keys(DATA).map((n) => [n, `assets/${assets[n]}`]));
  const start = `var arclineData=${JSON.stringify(data)};for(const n in arclineData)(arclineData[n]=fetch(arclineData[n])).catch(()=>{})`;

  emit(
    'index.html',
    page({
      csp: policy({
        'script-src': `'self' 'wasm-unsafe-eval' '${integrity(start)}'`,
        'worker-src': "'self'",
        'style-src': "'self'",
        'font-src': "'self'",
        'img-src': "'self' data: blob:",
        'manifest-src': "'self'",
        'connect-src': "'self'",
      }),
      styles: [
        `<script>${start}</script>`,
        `<link rel="stylesheet" href="${style}">`,
        '<link rel="manifest" href="manifest.webmanifest">',
        '<link rel="apple-touch-icon" href="icons/icon-180.png">',
        ...[...early].map((name) => `<link rel="modulepreload" href="${name}">`),
      ].join('\n'),
      scripts: `<script type="module" src="${app}"></script>`,
    }),
  );

  const font = (name) => made.find(([to]) => to.includes(`/${name}-`))[0].replace('dist/', '');
  buildStories({
    stories,
    emit,
    site: SITE,
    icon: `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(favicon())}">`,
    policy: policy({
      'script-src': "'self'",
      'style-src': "'self'",
      'font-src': "'self'",
      'img-src': "'self' data:",
      'manifest-src': "'self'",
    }),
    assets: {
      style: of('src/stories/stories.css'),
      script: of('src/stories/story.js'),
      fonts: [font('newsreader-text'), font('newsreader-display-italic')],
    },
  });

  // Files of the story pages alone: kept once somebody has read a story, not before
  const wanted = new Set([app, style].flatMap((entry) => [...needs(metafile, `dist/${entry}`)]));
  return Object.keys(metafile.outputs)
    .filter((name) => !wanted.has(name))
    .map((name) => name.replace('dist/', ''));
}

/** Everything an output is made of or may load later. */
function needs(metafile, entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  const { imports, cssBundle } = metafile.outputs[entry];
  for (const { path: next, external } of imports) if (!external) needs(metafile, next, seen);
  if (cssBundle) needs(metafile, cssBundle, seen);
  return seen;
}

async function buildSingle() {
  const inline = async (entry, options) =>
    (
      await esbuild.build({ ...shared, entryPoints: [entry], write: false, ...options })
    ).outputFiles[0].text.trim();
  const js = await inline('src/app/main.js', {
    format: 'iife',
    logOverride: { 'empty-import-meta': 'silent' },
    define: { __WEB__: 'false', __ASSETS__: '{}' },
  });
  const css = await inline('src/ui/index.css', { loader: { '.woff2': 'dataurl' } });
  // MIT, OFL and GPL want their text to travel along, and this file is passed on by itself
  const licences = [
    ['Arcline and Stockfish: GPL-3.0', 'LICENSE'],
    ['three.js: MIT', 'node_modules/three/LICENSE'],
    ['chess.js: BSD-2-Clause', 'node_modules/chess.js/LICENSE'],
    ['Newsreader: OFL-1.1', 'vendor/fonts/Newsreader-OFL.txt'],
    ['Instrument Sans: OFL-1.1', 'vendor/fonts/InstrumentSans-OFL.txt'],
  ]
    .map(([name, from]) => `==== ${name} ====\n\n${read(from)}`)
    .join('\n\n\n');
  const text = (id, body, type = 'text/plain') => {
    if (/<\/script|<!--/i.test(body)) throw new Error(`${id} contains a forbidden tag`);
    return `<script type="${type}" id="${id}">${body}</script>`;
  };
  emit(
    'arcline.html',
    page({
      csp: policy({
        'script-src': "'unsafe-inline' 'wasm-unsafe-eval' blob:",
        'worker-src': 'blob:',
        'style-src': "'unsafe-inline'",
        'font-src': 'data:',
        'img-src': 'data: blob:',
        'connect-src': "'none'",
      }),
      styles: `<style>${css}</style>`,
      scripts: [
        text('atlas-data', DATA.atlas, 'application/json'),
        text('evals-data', DATA.evals, 'application/json'),
        text('popularity-data', DATA.popularity, 'application/json'),
        text('stories-data', STORY_LIST, 'application/json'),
        text('journey-data', read('public/journey.json'), 'application/json'),
        `<script>${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`,
        text('licences', licences),
        text('engine-js', read(`${STOCKFISH}.js`)),
        text('engine-wasm', readFileSync(file(`${STOCKFISH}.wasm`)).toString('base64')),
      ].join('\n'),
    }),
  );
}

function report() {
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  const html = readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const first = ['index.html', ...[...html.matchAll(/"(assets\/[^"]+)"/g)].map((m) => m[1])];
  const size = first.reduce(
    (sum, name) => sum + gzipSync(readFileSync(path.join(DIST, name))).length,
    0,
  );
  console.log(`dist/index.html    first load ${kb(size)} compressed (without fonts)`);
  console.log(`dist/arcline.html  ${kb(statSync(path.join(DIST, 'arcline.html')).size)}`);
}

export async function build() {
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  for (const name of readdirSync(file('public'))) {
    if (!['fonts', 'engine'].includes(name)) {
      cpSync(file(`public/${name}`), path.join(DIST, name), { recursive: true });
    }
  }
  const later = await buildWeb();
  await buildSingle();
  await buildWorker(DIST, { later });
  report();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
