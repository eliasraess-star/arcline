/** The mark on a dark tile, for the browser tab and the home screen. */
import { LOGO_SHAPES } from '../src/ui/logo.js';

const SIZE = 64;
const MARK = 44; // the mark is drawn in 44 units

/**
 * @param margin  free space around the mark, of 64
 * @param radius  corner of the tile, 0 when the system cuts it out itself
 */
export function logoTile({ margin = 10, radius = 14 } = {}) {
  const scale = (SIZE - 2 * margin) / MARK;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">`,
    '<defs><radialGradient id="g" cx=".42" cy=".32" r=".75">',
    '<stop stop-color="#33221a"/><stop offset=".62" stop-color="#17100b"/><stop offset="1" stop-color="#0e0906"/>',
    '</radialGradient></defs>',
    `<rect width="${SIZE}" height="${SIZE}" rx="${radius}" fill="url(#g)"/>`,
    `<g transform="translate(${margin} ${margin}) scale(${scale})">${LOGO_SHAPES}</g></svg>`,
  ].join('');
}

/** For the tab: small, so the mark fills the tile. */
export const favicon = () => logoTile({ margin: 5, radius: 12 });
