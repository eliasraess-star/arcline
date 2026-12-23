/**
 * Writes the pages of the Opening Stories as plain HTML: stories/, stories/<slug>/ and sitemap.xml.
 * Called by tools/build.js, which also bundles src/stories/story.js and stories.css.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { contentsPage } from '../src/stories/contents-page.js';
import { escape } from '../src/stories/html.js';
import { readStories, storyList } from '../src/stories/model.js';
import { storyPage } from '../src/stories/story-page.js';
import { plain } from '../src/stories/prose.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content/stories');
const PUBLIC = path.join(ROOT, 'public');
const has = (name) => existsSync(path.join(PUBLIC, name));

/** Light copies of a photograph, made by tools/build-story-pictures.js. Never larger than itself. */
export const copiesOf = ({ file, width }) =>
  [480, 960]
    .filter((size, i) => !i || width > 480)
    .map((size) => ({
      file: `web/${path.basename(file, path.extname(file))}-${size}.webp`,
      width: Math.min(size, width),
    }));

/** Reads and checks content/stories/*.js. An illegal move or an unknown source stops the build. */
export async function loadStories(folder = CONTENT) {
  if (!existsSync(folder)) return [];
  const files = readdirSync(folder)
    .filter((name) => /^[a-z0-9-]+\.js$/.test(name))
    .sort();
  const modules = await Promise.all(
    files.map((name) => import(pathToFileURL(path.join(folder, name)).href)),
  );
  const stories = readStories(modules.map((module) => module.default));
  for (const story of stories) {
    for (const photo of story.photos) {
      if (!has(`stories/${photo.file}`)) throw new Error(`${story.slug}: ${photo.file} is missing`);
      const copies = copiesOf(photo);
      if (copies.every(({ file }) => has(`stories/${file}`))) photo.copies = copies;
    }
  }
  return stories;
}

export { storyList };

/** Picture for link previews: the one of the story, else the one of the site. */
const share = (story) => {
  const own = `og/${story ? story.slug : 'stories'}.jpg`;
  return {
    url: has(own) ? own : 'og.jpg',
    width: 1200,
    height: 630,
    alt: `${story ? plain(story.name) : 'Opening Stories'}, by Elias Raess`,
  };
};

const sitemap = (site, paths) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((name) => `<url><loc>${escape(site + name)}</loc></url>`).join('\n')}
</urlset>
`;

/**
 * @param {object} options
 * @param {object[]} options.stories  from loadStories()
 * @param {(name: string, text: string) => void} options.emit  writes a file below dist/
 * @param {string} options.site       address of the site, with a slash at the end
 * @param {string} options.policy     content security policy
 * @param {{style: string, script: string, fonts: string[]}} options.assets  paths below dist/
 * @param {string} options.icon       the <link rel="icon"> of the main page
 */
export function buildStories({ stories, emit, site, policy, assets, icon }) {
  if (stories.length) {
    const shell = { url: site, policy, icon, share, ...assets };
    emit('stories/index.html', String(contentsPage(stories, shell)));
    stories.forEach((story, i) => {
      const next = stories.length > 1 && stories[(i + 1) % stories.length];
      emit(`stories/${story.slug}/index.html`, String(storyPage(story, next, shell)));
    });
  }
  const pages = stories.map(({ slug }) => `stories/${slug}/`);
  emit('sitemap.xml', sitemap(site, ['', ...(pages.length ? ['stories/', ...pages] : [])]));
}
