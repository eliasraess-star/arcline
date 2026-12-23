/** The mark on a dark tile, for the browser tab and the home screen. */
import { MARK } from '../src/ui/logo.js';

const SIZE = 64;

/**
 * @param width   width of the mark, of 64
 * @param radius  corner of the tile, 0 when the system cuts it out itself
 */
export function logoTile({ width = 46, radius = 14 } = {}) {
  const scale = width / MARK.width;
  const x = (SIZE - width) / 2;
  const y = (SIZE - MARK.height * scale) / 2 - 0.5;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">`,
    '<defs><radialGradient id="g" cx=".42" cy=".32" r=".75">',
    '<stop stop-color="#33221a"/><stop offset=".62" stop-color="#17100b"/><stop offset="1" stop-color="#0e0906"/>',
    '</radialGradient></defs>',
    `<rect width="${SIZE}" height="${SIZE}" rx="${radius}" fill="url(#g)"/>`,
    `<path fill="#f4ecdc" fill-rule="evenodd" transform="translate(${x} ${y}) scale(${scale})" d="${MARK.path}"/></svg>`,
  ].join('');
}

/** For the tab: small, so the mark fills the tile. */
export const favicon = () => logoTile({ width: 58, radius: 12 });
