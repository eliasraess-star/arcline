/**
 * How good is a move? Compares Stockfish's verdict before and after it.
 * A verdict is `{cp}` or `{mate}` as seen by White, in centipawns or moves until mate.
 */

export const STEPS = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
const LOSSES = [
  [15, 'blunder'],
  [10, 'mistake'],
  [5, 'inaccuracy'],
]; // from this loss of winning chances on, in per cent

/** White's winning chance in per cent, with the formula of Lichess. Mate counts like ten pawns. */
export function winningChance({ cp, mate }) {
  const value = mate === undefined ? Math.max(-1000, Math.min(1000, cp)) : mate > 0 ? 1000 : -1000;
  return 100 / (1 + Math.exp(-0.00368208 * value));
}

/** The grade for a loss of winning chances, without looking at mates or material */
export function gradeForLoss(loss) {
  const found = LOSSES.find(([least]) => loss >= least);
  return found ? found[1] : 'good';
}

/**
 * Winning chances are capped, so in decided positions they see no difference any more. This is the
 * least severe step that applies on top of them: mate allowed, mate missed, much material given away.
 * @param {object} before verdict before the move, or (with `afterBest`) after the best move
 * @param {object} now verdict after the move that was played
 * @param {1|-1} side 1 when White has moved, -1 for Black
 * @param {boolean} [afterBest]
 * @returns {number} index in STEPS
 */
export function leastStep(before, now, side, afterBest = false) {
  // from the mover's view: a positive mate is one he gives
  const mateBefore = before.mate === undefined ? 0 : before.mate * side;
  const mateNow = now.mate === undefined ? 0 : now.mate * side;
  const cpBefore = side * before.cp;
  const cpNow = side * now.cp;
  if (mateBefore > 0) {
    if (mateNow > 0) {
      if (mateNow <= (afterBest ? mateBefore : mateBefore - 1)) return 0;
      return !afterBest && mateBefore === 1 ? 2 : 1; // slower, or a mate in one overlooked
    }
    if (mateBefore > 5) return 1;
    return mateNow < 0 || cpNow < 700 ? 4 : cpNow < 1000 ? 3 : 2;
  }
  if (mateNow < 0) {
    if (mateBefore < 0) return mateNow <= mateBefore ? 0 : mateNow === -1 ? 2 : 1; // sooner than needed
    if (mateNow < -5) return 1;
    return cpBefore > -700 ? 4 : cpBefore > -1000 ? 3 : 2;
  }
  if (mateBefore || mateNow) return 0;
  const drop = cpBefore - cpNow;
  if (drop >= 500 && cpNow < cpBefore * (cpBefore > 0 ? 0.6 : 1.6)) return 2;
  return drop >= 200 && Math.abs(cpBefore) > 600 ? 1 : 0;
}

/** The more severe of a grade and a step */
export const atLeast = (grade, step) => STEPS[Math.max(STEPS.indexOf(grade), step)];
