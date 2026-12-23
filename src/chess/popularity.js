/**
 * How often the moves of the map are played, unpacked from data/popularity.json.
 * Written by tools/build-popularity.js from the open database of lichess.org.
 */

/** Below this many games a percentage says nothing, so there is none. */
export const MIN_GAMES = 30;
/** From this share on a move counts as played, below it is theory. */
export const PLAYED = 0.01;
/** From this share on a move is shown even if it has no name … */
export const COMMON = 0.03;
/** … as long as this many games had it. */
export const MIN_MOVES = 5;

/**
 * @param {object} json the contents of data/popularity.json. `positions` has one entry per
 *   position of the map, separated by ';': the number of games, then the moves with their share
 *   in tenths of a percent. A named move is just a number, in the order of data/atlas.json;
 *   others carry their notation: '51200 612 301 4 Nf6:43'
 */
export function createPopularity(json) {
  const rows = json.positions.split(';');
  /**
   * @param {number} id position of the map
   * @param {string[]} named the moves of that position in the order of data/atlas.json
   * @returns {{games: number, shares: Map<string, number>} | null}
   */
  function at(id, named) {
    const row = rows[id];
    if (!row) return null;
    const [games, ...entries] = row.split(' ');
    const shares = new Map();
    entries.forEach((entry, i) => {
      const cut = entry.lastIndexOf(':');
      const san = cut < 0 ? named[i] : entry.slice(0, cut);
      shares.set(san, Number(entry.slice(cut + 1)) / 1000);
    });
    return { games: Number(games), shares };
  }
  const { month, filter, games } = json;
  return { at, about: { month, filter, games } };
}
