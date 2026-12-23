/** Photographs with fixed proportions, so nothing jumps while they load. */
import { template } from './html.js';
import { plain } from './prose.js';

export const isWide = (photo) => photo.width > photo.height * 1.15;

/**
 * @param {object} photo from the story. `copies` are the light versions made by
 *   tools/build-story-pictures.js: [{file, width}], narrow ones first
 * @param {object} o
 * @param {string} o.root way to stories/
 * @param {string} o.sizes width on the page, for the browser's choice between the copies
 * @param {boolean} [o.lazy] loads only when it comes near the screen
 * @param {boolean} [o.decorative] the text next to it says the same
 */
export function picture(photo, { root, sizes, lazy = true, decorative = false }) {
  const copies = photo.copies || [];
  const main = copies.at(-1) || photo;
  const set = copies.map(({ file, width }) => `${root}${file} ${width}w`).join(', ');
  return template`<img src="${root}${main.file}"${set && template` srcset="${set}" sizes="${sizes}"`} width="${photo.width}" height="${photo.height}" alt="${decorative ? '' : plain(photo.alt)}"${lazy ? template` loading="lazy"` : template` fetchpriority="high"`} decoding="async">`;
}
