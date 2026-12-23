/**
 * Stockfish's verdicts that were worked out beforehand, unpacked from data/evals.json.
 * Written by tools/build-evals.js. Nothing here needs a running engine.
 */
import { DIGITS, squareName } from './position.js';

const MIDDLE = 2048;
export const MAX_CENTIPAWNS = 1900; // anything beyond is a mate: 1901 = mate in 1

const number = (text, at) => DIGITS.indexOf(text[at]) * 64 + DIGITS.indexOf(text[at + 1]);
const score = (value) =>
  Math.abs(value) > MAX_CENTIPAWNS
    ? { mate: value - Math.sign(value) * MAX_CENTIPAWNS }
    : { cp: value };

/**
 * @param {{pos: string, promo: object, moves?: string}} evals the contents of data/evals.json
 */
export function createEvaluations(evals) {
  const known = [];

  /**
   * Verdict on a position of the map, as seen by White:
   * `{cp | mate, move: {from, to, promotion} | null}`, or null when the position is not on the map.
   */
  function at(id) {
    if (id < 0 || 4 * id >= evals.pos.length) return null;
    if (!known[id]) {
      const [from, to] = [2, 3].map((k) => DIGITS.indexOf(evals.pos[4 * id + k]));
      known[id] = {
        ...score(number(evals.pos, 4 * id) - MIDDLE),
        move:
          from === to
            ? null
            : { from: squareName(from), to: squareName(to), promotion: evals.promo[id] || 'q' },
      };
    }
    return known[id];
  }

  // Often played moves that leave the map: 'id san:score san:score …', one position per line
  let leaving = null;
  /** Verdict after the move `san` from position `id`, when that move leaves the map. Or null. */
  function after(id, san) {
    if (!leaving) {
      leaving = new Map();
      for (const row of (evals.moves || '').split('\n')) {
        const [from, ...moves] = row.split(' ');
        for (const move of moves) {
          const cut = move.lastIndexOf(':');
          leaving.set(`${from} ${move.slice(0, cut)}`, score(Number(move.slice(cut + 1))));
        }
      }
    }
    return leaving.get(`${id} ${san}`) || null;
  }

  return { at, after };
}
