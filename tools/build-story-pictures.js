/**
 * Pictures made from the photographs in public/stories/:  node tools/build-story-pictures.js
 *
 *   public/stories/web/<photo>-….webp   480 and 960 px wide, the ones the pages show
 *   public/og/<slug>.jpg                1200 × 630, for link previews
 *
 * They are kept in the repository, so a normal build needs no browser. Run this again after
 * a photograph, a name or the logo has changed.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { template, markup } from '../src/stories/html.js';
import { plain } from '../src/stories/prose.js';
import { MOTTO, PERSON, SERIES } from '../src/stories/shell.js';
import { LOGO } from '../src/ui/logo.js';
import { copiesOf, loadStories } from './build-stories.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const file = (name) => path.join(ROOT, name);
const TYPE = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const inline = (name) =>
  `data:${TYPE[path.extname(name)]};base64,${readFileSync(file(name)).toString('base64')}`;
const write = (name, data) => {
  mkdirSync(path.dirname(file(name)), { recursive: true });
  writeFileSync(file(name), data);
};

const STYLE = `
@font-face{font-family:Display;font-style:italic;src:url(${inline('public/fonts/newsreader-display-italic.woff2')})}
@font-face{font-family:Text;font-style:italic;src:url(${inline('public/fonts/newsreader-text-italic.woff2')})}
@font-face{font-family:Sans;src:url(${inline('public/fonts/instrument-sans.woff2')})}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#f4ecdc;color:#1c1512;position:relative}
.logo{width:58px;height:58px;display:block}
.brand{position:absolute;left:64px;top:56px;display:flex;gap:16px;align-items:center;font:italic 38px/1 Text}
h1{position:absolute;left:58px;font:italic 400 132px/.9 Display;letter-spacing:-.03em;text-wrap:balance;bottom:150px}
p{position:absolute;left:64px;bottom:60px;font:400 25px/1.3 Sans;color:#6b5a4c}
p b{font-weight:400;color:#1c1512}p b.apart{margin-left:18px}
img{position:absolute;right:0;top:0;width:430px;height:630px;object-fit:cover;object-position:50% 25%;filter:grayscale(1) contrast(1.04);mix-blend-mode:multiply}`;

const card = (title, photo) => {
  // The longest word has to fit beside the photograph
  const room = photo ? 650 : 1080;
  const longest = Math.max(...title.split(/\s/).map((word) => word.length));
  const size = Math.min(photo ? 132 : 172, Math.floor(room / (longest * 0.44)));
  return String(template`<!doctype html><meta charset="utf-8"><style>${markup(STYLE)} h1{width:${room + 20}px;font-size:${size}px}</style>
<div class="brand">${markup(LOGO)}Arcline</div><h1>${title}</h1>
<p>${photo ? SERIES : `${MOTTO}.`} <b${!photo && markup(' class="apart"')}>by ${PERSON.name}</b></p>${photo && template`<img src="${inline(`public/stories/${photo.file}`)}">`}`);
};

/** A picture in shades of grey, `width` pixels wide. */
async function shrink(page, source, width) {
  const data = await page.evaluate(
    async ([from, wide]) => {
      const image = new Image();
      image.src = from;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = wide;
      canvas.height = Math.round((image.naturalHeight / image.naturalWidth) * wide);
      const pen = canvas.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.filter = 'grayscale(1)';
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', wide > 600 ? 0.7 : 0.76);
    },
    [source, width],
  );
  return Buffer.from(data.split(',')[1], 'base64');
}

const stories = await loadStories();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const print = async (name, title, photo) => {
    await page.setContent(card(title, photo));
    await page.evaluate(() => document.fonts.ready);
    write(`public/og/${name}.jpg`, await page.screenshot({ type: 'jpeg', quality: 84 }));
  };
  await print('stories', SERIES, null);
  for (const story of stories) await print(story.slug, plain(story.name), story.photos[0]);

  for (const photo of stories.flatMap((story) => story.photos)) {
    const source = inline(`public/stories/${photo.file}`);
    for (const { file: name, width } of copiesOf(photo)) {
      write(`public/stories/${name}`, await shrink(page, source, width));
    }
  }
} finally {
  await browser.close();
}
console.log(`${stories.length + 1} link previews, public/stories/web/ is up to date`);
