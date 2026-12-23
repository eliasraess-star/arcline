/**
 * What a path looks like, and why. The same on both boards:
 *
 *   vermilion        the most played move
 *   strong or faint  how often the move is played
 *   dotted           a named variation that is hardly ever played
 *   brass star       Stockfish's first choice, see signs.js
 */
import { BRASS, VERMILION } from './colours.js';

const THIN = 0.016;
const THICK = 0.06; // on top, for a move everybody plays
const FAINT = 0.3;
/** The most played path, and every path the pointer is on. */
export const BRIGHT = 0.95;
const DOT = 0.034;

/** Half the most played share is drawn at 70 % strength: the eye sees the width, not the area. */
const strength = (share) => Math.sqrt(Math.min(1, Math.max(0, share)));

/** Without counted games the number of named variations behind a move has to do. */
function shareOf(route, routes) {
  if (typeof route.share === 'number') return route.share;
  if (!route.weight) return 0;
  const top = Math.max(...routes.map((r) => r.weight || 0));
  return (0.5 * Math.log(route.weight + 1)) / Math.log(top + 1);
}

/**
 * @param {object} route
 * @param {object[]} routes all of them, most played first
 * @returns {{colour: string, radius: number, opacity: number, ring: number, first: boolean,
 *   dotted: boolean}} radius in squares, ring: opacity of the ring on the target
 */
export function lookOf(route, routes) {
  const first = route.index === 0 && route.share !== null && route.kind !== 'theory';
  const dotted = route.kind === 'theory';
  const s = strength(shareOf(route, routes));
  const look = { first, dotted, colour: first ? VERMILION : BRASS };
  if (dotted) return { ...look, radius: DOT, opacity: 0.6, ring: 0.3 };
  const opacity = first ? BRIGHT : FAINT + 0.5 * s;
  return { ...look, radius: THIN + THICK * s, opacity, ring: Math.min(BRIGHT, opacity * 1.4) };
}

/** The same in words, for screen readers. */
export function inWords(route, routes) {
  const { first, dotted } = lookOf(route, routes);
  const words = [`Play ${route.san}`];
  const label = route.label || route.name;
  if (label) words.push(label);
  if (first) words.push('most played');
  if (typeof route.share === 'number' && !dotted) {
    const percent = Math.round(route.share * 100);
    words.push(percent ? `${percent} % of games` : 'less than 1 % of games');
  }
  if (dotted) words.push('hardly ever played');
  if (route.engine) words.push("Stockfish's first choice");
  return words.join(', ');
}

/** Paths that get a label: the most played ones, and always Stockfish's choice. */
export const labelled = (routes, count) =>
  routes.filter((route, i) => i < count || (route.engine && count > 0));

/** Outline of the star in a box of 12 by 12. */
export const STAR = 'M6 .9 7.5 4.2l3.6.4-2.7 2.4.8 3.6L6 8.8l-3.2 1.8.8-3.6L.9 4.6l3.6-.4z';
