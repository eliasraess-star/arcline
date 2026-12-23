/**
 * The mark: four squares and one move, a quarter circle from the centre of one square to the next.
 * On paper the light squares disappear into the page, which is intended.
 * tools/build-icons.js makes public/logo.svg and the app icons from this drawing.
 */
const LIGHT = '#f4ecdc';
const DARK = '#5b3a26';
const ARC = '#ff5b35';

export const LOGO_SHAPES = [
  `<path fill="${LIGHT}" d="M22 0v22H0V3a3 3 0 0 1 3-3zM22 44V22h22v19a3 3 0 0 1-3 3z"/>`,
  `<path fill="${DARK}" d="M22 0h19a3 3 0 0 1 3 3v19H22zM22 44H3a3 3 0 0 1-3-3V22h22z"/>`,
  `<path fill="none" stroke="${ARC}" stroke-width="6.4" stroke-linecap="round" d="M11 33A22 22 0 0 1 33 11"/>`,
].join('');

/** Inline mark. Size and place come from CSS (class "logo"). */
export const LOGO = `<svg class="logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" aria-hidden="true" focusable="false">${LOGO_SHAPES}</svg>`;
