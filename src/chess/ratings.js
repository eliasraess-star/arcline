/**
 * Grades for the moves of a line and for the moves that lead on from it. Positions of the map come
 * from data/evals.json, everything else from the verdicts the running engine has collected so far.
 */
import { createEvaluations } from './evaluations.js';
import { atLeast, gradeForLoss, leastStep, winningChance } from './grading.js';
import { playSan } from './play-san.js';

// Below this loss, in per cent of winning chances, a move is practically as good as the best one.
// The small engine in the browser varies more than the precomputed verdicts.
const EVEN = 2;
const EVEN_LIVE = 3;
const DOUBT = 1; // on the map this much uncertainty counts in favour of the move

/**
 * @typedef {object} Rating
 * @property {'best'|'good'|'inaccuracy'|'mistake'|'blunder'} grade
 * @property {{cp: number}|{mate: number}} score after the move, as seen by White
 * @property {string|null} best the better move, null when this was it
 */

/**
 * @param {object} options
 * @param {object} options.evals contents of data/evals.json
 * @param {object} options.map see openings.js
 * @param {Function} options.Chess constructor of chess.js
 * @param {Map<string, object>} options.live verdicts of the running engine, by position
 */
export function createRatings({ evals, map, Chess, live }) {
  const stored = createEvaluations(evals);
  const probe = new Chess();

  /* ---------- The line ---------- */
  // nodes[i] = the position after i half-moves. The board only plays the difference to the last line
  const game = new Chess();
  const line = [];
  const nodes = [createNode(null, null)];
  let ply = 0;

  function createNode(move, before) {
    const fen = game.fen();
    const fields = fen.split(' ');
    const id = map.find(game);
    return {
      move,
      san: move && move.san,
      id,
      fen,
      key: fields.slice(0, 4).join(' '),
      quiet: Number(fields[4]), // half-moves since the last capture or pawn move
      white: fields[1] === 'w',
      over: '',
      rating: null,
      grades: new Map(),
      // a move that leaves the map may have been rated beforehand
      known: stored.at(id) || (move && before.id >= 0 ? stored.after(before.id, move.san) : null),
    };
  }

  // Like game_over() of chess.js. That one plays the whole game again to count repetitions
  function ending(i, isLast) {
    const node = nodes[i];
    if (node.san.endsWith('#')) return 'mate';
    const [board] = node.key.split(' ');
    if (node.quiet >= 100 || (isLast && game.in_stalemate())) return 'draw';
    if (!/[pqr]/i.test(board) && game.insufficient_material()) return 'draw';
    let repeated = 1;
    for (let k = i - 2; k >= 0 && i - k <= node.quiet; k -= 2) {
      if (nodes[k].key === node.key) repeated++;
    }
    return repeated > 2 ? 'draw' : '';
  }

  function seek(target) {
    for (; ply > target; ply--) game.undo();
    for (; ply < target; ply++) playSan(game, line[ply]);
  }

  /** Makes `moves` the current line and returns its positions */
  function follow(moves) {
    let same = 0;
    while (same < moves.length && same < line.length && line[same] === moves[same]) same++;
    if (same === moves.length) return nodes;
    seek(same);
    line.length = same;
    nodes.length = same + 1;
    for (let i = same; i < moves.length; i++) {
      const move = playSan(game, moves[i]);
      if (!move) throw new Error(`Illegal move ${moves[i]} at ply ${i + 1}`);
      line.push(moves[i]);
      ply++;
      nodes.push(createNode(move, nodes[i]));
      nodes[ply].over = ending(ply, ply === moves.length);
    }
    return nodes;
  }

  /* ---------- Judging ---------- */
  /** The best move of a position in notation. Also looks up the verdict on the position after it. */
  function bestMove(verdict, fen) {
    if (verdict.san === undefined) {
      probe.load(fen);
      const move = verdict.move && probe.move(verdict.move);
      verdict.san = move ? move.san : '';
      verdict.next = move ? stored.at(map.find(probe)) : null;
    }
    return verdict.san;
  }

  /** @returns {Rating|null} null when a verdict is still missing */
  function judge(before, after, san) {
    if (after.over === 'mate') return { grade: 'best', score: { mate: 0 }, best: null };
    const known = stored.at(before.id);
    const draw = after.over === 'draw' ? { cp: 0 } : null;
    const isFirstChoice = known && san === bestMove(known, before.fen);
    // Both verdicts from the store, or both from the running engine: they are never mixed
    const now = draw || after.known || (isFirstChoice ? known : null);
    const fromStore = Boolean(known && now);
    const was = fromStore ? known : live.get(before.key);
    const is = fromStore ? now : draw || live.get(after.key);
    if (!was || !is) return null;

    const top = bestMove(known || was, before.fen);
    const side = before.white ? 1 : -1;
    let loss = side * (winningChance(was) - winningChance(is));
    let step = leastStep(was, is, side);
    if (fromStore && was.next) {
      // Two separate calculations differ a little. That must not harm a move of theory
      loss = Math.min(loss, side * (winningChance(was.next) - winningChance(is)));
      step = Math.min(step, leastStep(was.next, is, side, true));
    }
    const even = loss < (fromStore ? EVEN : EVEN_LIVE) && !step;
    const isBest = san === top || san === bestMove(was, before.fen) || even;
    const grade = isBest ? 'best' : atLeast(gradeForLoss(loss - (fromStore ? DOUBT : 0)), step);
    const { cp, mate } = draw || after.known || live.get(after.key) || is;
    return {
      grade,
      score: mate === undefined ? { cp } : { mate },
      best: isBest ? null : top || null,
    };
  }

  /** Rating of the i-th half-move of the current line (from 1), remembered once it is known */
  function rate(i) {
    const node = nodes[i];
    if (!node.rating) node.rating = judge(nodes[i - 1], node, node.san);
    return node.rating;
  }

  /** @returns {(Rating|null)[]} one entry per move of the line */
  function ratings(moves) {
    follow(moves);
    return moves.map((_, i) => rate(i + 1));
  }

  /** Grades of the moves `sans` that could follow on the line `moves` */
  function routes(moves, sans) {
    const before = follow(moves)[moves.length];
    return sans.map((san) => {
      if (before.grades.get(san)) return before.grades.get(san);
      seek(moves.length);
      const move = playSan(game, san);
      if (!move) return null;
      const after = createNode(move, before);
      after.over = game.in_checkmate() ? 'mate' : '';
      game.undo();
      const rating = judge(before, after, move.san);
      const grade = rating && rating.grade;
      before.grades.set(san, grade);
      return grade;
    });
  }

  return { follow, rate, ratings, routes, nodes };
}
