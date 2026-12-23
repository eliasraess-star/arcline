/**
 * Where every piece stands and how it gets there. The same for both boards; what a piece looks like
 * is up to the set (3d/figures.js, 2d/figures.js):
 *
 *   create(color, type) → figure with {color, type}
 *   show(figure), hide(figure)
 *   place(figure, {x, y, z, scale, lift})   lift: 0 on the board, 1 highest point of a move
 *   slot(color, i) → {x, y, z}              place of a captured piece beside the board
 *   takenScale, rookSwing
 */
import { easeInOut, placeOf } from './maths.js';

const DURATION = 420;
/* Heights of the arcs: a move, a knight, a captured piece over the heads of the others */
const HOP = 0.45;
const KNIGHT_HOP = 0.9;
const FLY = 1.35;
const LANDED = 0.016; // below this height a piece stands on the board as far as the eye can tell
/** Room beside the board, in squares: one row of captured pieces from the start, two when needed. */
export const ONE_ROW = 1.05;
const TWO_ROWS = 1.75;
const ROW = 8;

const other = (color) => (color === 'w' ? 'b' : 'w');

/**
 * @param {object} stage the scene of the board
 * @param {object} set see above
 */
export function createPieces(stage, set, { reduced = false } = {}) {
  const board = new Map(); // square → figure
  const taken = { w: [], b: [] }; // captured pieces by their own colour, in order
  const spare = new Map(); // put away figures by colour and type
  let run = null; // the move that is on its way
  let played = []; // moves up to the present position

  function take(color, type) {
    const list = spare.get(color + type);
    const figure = (list && list.pop()) || set.create(color, type);
    set.show(figure);
    return figure;
  }
  function putAway(figure) {
    set.hide(figure);
    const key = figure.color + figure.type;
    if (!spare.has(key)) spare.set(key, []);
    spare.get(key).push(figure);
  }
  const stand = (figure, square) =>
    set.place(figure, { ...placeOf(square), y: 0, scale: 1, lift: 0 });
  /** Captured pieces go to their places beside the board. */
  function arrange() {
    for (const color of ['w', 'b']) {
      taken[color].forEach((figure, i) => {
        set.place(figure, { ...set.slot(color, i), scale: set.takenScale, lift: 0 });
      });
    }
  }
  function makeRoom() {
    const most = Math.max(taken.w.length, taken.b.length);
    stage.setRoom(most > ROW ? TWO_ROWS : ONE_ROW);
    stage.shineOn(taken.b.map((_, i) => set.slot('b', i)));
  }

  /**
   * A track is the way of one figure from e = 0, before the move, to e = 1, after it. Taking back
   * plays the same tracks the other way round. At both ends the exact places apply.
   */
  function pose(track, e) {
    const { figure, from, to, hop, flies, swing, late, fromScale, toScale } = track;
    const arc = e <= 0 || e >= 1 ? 0 : Math.sin(Math.PI * e);
    const along = flies ? e * e * (3 - 2 * e) : e; // captured: first up, then across, then down
    const u = late ? Math.max(0, 2 * e - 1) : e;
    set.place(figure, {
      x: from.x + (to.x - from.x) * along,
      y: from.y + (to.y - from.y) * e + hop * arc,
      z: from.z + (to.z - from.z) * along + swing * arc,
      scale: u <= 0 ? fromScale : u >= 1 ? toScale : fromScale + (toScale - fromScale) * u,
      lift: hop ? arc : 0,
    });
  }
  const track = (figure, from, to, more = {}) => ({
    figure,
    from: { y: 0, ...from },
    to: { y: 0, ...to },
    hop: 0,
    swing: 0,
    flies: false,
    late: false,
    fromScale: 1,
    toScale: 1,
    ...more,
  });

  /** Applies a move to the squares at once. Returns the tracks and the figure that is left over. */
  function apply(move, back) {
    const start = back ? move.to : move.from;
    const mover = board.get(start);
    const foe = other(move.color);
    const victimSquare = move.flags.includes('e') ? move.to[0] + move.from[1] : move.to;
    if (!mover || mover.color !== move.color) {
      throw new Error(`pieces: no ${move.color} piece on ${start}`);
    }
    if (move.captured && !(back ? taken[foe].length : board.has(victimSquare))) {
      throw new Error(`pieces: nothing captured on ${victimSquare}`);
    }
    const from = placeOf(move.from);
    const to = placeOf(move.to);
    const hop = move.piece === 'n' ? KNIGHT_HOP : HOP;
    const tracks = [];
    let left = null;
    let stays = mover;
    board.delete(start);
    if (move.promotion) {
      // Pawn and new piece change places in the second half of the way
      stays = take(move.color, back ? 'p' : move.promotion);
      left = mover;
      const [pawn, made] = back ? [stays, mover] : [mover, stays];
      tracks.push(
        track(pawn, from, to, { hop, late: true, toScale: 0 }),
        track(made, from, to, { hop, late: true, fromScale: 0 }),
      );
    } else tracks.push(track(mover, from, to, { hop }));
    if (move.captured) {
      const list = taken[foe];
      let victim;
      if (back) {
        victim = list.pop();
        board.set(victimSquare, victim);
      } else {
        victim = board.get(victimSquare);
        board.delete(victimSquare);
        list.push(victim);
      }
      const slot = set.slot(foe, back ? list.length : list.length - 1);
      tracks.push(
        track(victim, placeOf(victimSquare), slot, {
          hop: FLY,
          flies: true,
          toScale: set.takenScale,
        }),
      );
    }
    board.set(back ? move.from : move.to, stays);
    const castling = move.flags.includes('k') ? 'hf' : move.flags.includes('q') ? 'ad' : '';
    if (castling) {
      const [corner, beside] = [...castling].map((file) => file + move.from[1]);
      const rook = board.get(back ? beside : corner);
      board.delete(back ? beside : corner);
      board.set(back ? corner : beside, rook);
      // The rook swings round behind the king
      const swing = move.color === 'w' ? set.rookSwing : -set.rookSwing;
      tracks.push(track(rook, placeOf(corner), placeOf(beside), { swing }));
    }
    return { tracks, left, back };
  }

  /** Tells once per move that the moving piece has touched down. */
  function land(move) {
    const { onLand } = move;
    move.onLand = null;
    if (onLand) onLand();
  }
  /** Brings the move on its way to its end at once. */
  function settle() {
    const move = run;
    run = null;
    if (!move) return;
    for (const t of move.tracks) pose(t, move.back ? 0 : 1);
    if (move.left) putAway(move.left);
    makeRoom();
    stage.touchShadows();
    try {
      land(move);
    } finally {
      move.done();
    }
  }
  function play(move, back, { ms = DURATION, onLand } = {}) {
    settle();
    stage.changed();
    // An impossible move rejects the promise
    return new Promise((done) => {
      run = { ...apply(move, back), ms, done, onLand, began: null };
      if (back) played.pop();
      else played.push(move);
      if (!back) makeRoom();
      if (reduced || !(ms > 0)) return settle();
      for (const t of run.tracks) pose(t, back ? 1 : 0);
      stage.touchShadows();
    });
  }

  stage.onFrame((dt, now) => {
    if (!run) return false;
    if (run.began === null) run.began = now; // the clock starts with the first frame drawn
    const t = (now - run.began) / run.ms;
    if (t >= 1) {
      settle();
      return true;
    }
    const e = easeInOut(Math.max(0, t));
    for (const track of run.tracks) pose(track, run.back ? 1 - e : e);
    stage.touchShadows();
    if (e > 0.5 && run.tracks[0].hop * Math.sin(Math.PI * e) < LANDED) land(run);
    return true;
  });

  return {
    /** Sets up the position after `ply` moves of a line, without motion. */
    sync(line, ply = line.length, Chess) {
      const game = new Chess();
      const lost = { w: [], b: [] };
      const moves = [];
      for (const san of line.slice(0, ply)) {
        const move = game.move(san, { sloppy: true });
        if (!move) throw new Error(`pieces: illegal move ${san}`);
        moves.push(move);
        if (move.captured) lost[other(move.color)].push(move.captured);
      }
      settle();
      played = moves;
      stage.changed();
      for (const figure of [...board.values(), ...taken.w, ...taken.b]) putAway(figure);
      board.clear();
      game.board().forEach((row, r) =>
        row.forEach((piece, f) => {
          if (!piece) return;
          const square = 'abcdefgh'[f] + (8 - r);
          const figure = take(piece.color, piece.type);
          stand(figure, square);
          board.set(square, figure);
        }),
      );
      for (const color of ['w', 'b']) taken[color] = lost[color].map((type) => take(color, type));
      arrange();
      makeRoom();
      stage.touchShadows();
    },
    /** @param {{ms?: number, onLand?: () => void}} [options] onLand: when the piece touches down */
    move: (move, options) => play(move, false, options),
    unmove: (move, options) => play(move, true, options),
    settle,
    /** After the slots have changed, for instance because the phone was turned. */
    rearrange() {
      settle();
      arrange();
      makeRoom();
      stage.touchShadows();
    },
    at: (square) => board.get(square) || null,
    entries: () => board.entries(),
    /** The move that led here, null in the starting position. */
    last: () => played[played.length - 1] || null,
  };
}
