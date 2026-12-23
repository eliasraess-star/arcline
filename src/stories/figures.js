/** The six pieces of the flat board, once per page. Every diagram refers to them. */
import { SHAPES } from '../board/2d/shapes.js';

const figure = ([type, { outline, details, dots }]) =>
  `<symbol id="fig-${type}" viewBox="-50 0 100 100"><path d="${outline}"/><path class="lines" d="${details}"/>${dots
    .map(([x, y, r]) => `<circle class="dot" cx="${x}" cy="${y}" r="${r}"/>`)
    .join('')}</symbol>`;

export const FIGURE_SHEET = `<svg class="sheet" aria-hidden="true" focusable="false">${Object.entries(
  SHAPES,
)
  .map(figure)
  .join('')}</svg>`;
