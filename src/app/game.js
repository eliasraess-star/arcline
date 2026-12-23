/**
 * The game on the board: its state, its moves, and the rule that only one thing happens at a time.
 *
 * A single move counts at once and its piece glides after it, so nobody who is faster has to wait.
 * A sequence of moves (a line from the menu, a jump) locks the controls until it is through.
 */
import { Chess } from 'chess.js';
import { playSan } from '../chess/play-san.js';

const PAUSE = 260; // ms between the moves of a line from the menu
const QUICK = 170; // ms per move when stepping through several
const DOUBLE_CLICK = 520; // Windows counts up to 500 ms as a double click

/**
 * @param {object} parts
 * @param parts.board    from board3d.js or board2d.js
 * @param parts.sound    from sound.js
 * @param parts.reduced  true when the person wants less motion
 * @param parts.on       what the rest of the app does at certain moments:
 *   interrupt() before any change, busy(flag) around sequences, card() after each position,
 *   show() when the board has come to rest, save() when there is something to remember
 */
export function createGame({ board, sound, reduced, on }) {
  const { scene, pieces } = board;
  const state = {
    game: new Chess(), // the position on the board
    line: [], // all moves in SAN, also those ahead of the position
    ply: 0, // how many of them are played
    fork: null, // {line, ply} that was left by a different move; taking it back restores it
    busy: false, // a sequence is running
    view: null, // what the card shows
    engine: true, // ratings on or off
    foe: 0, // strength of the opponent, 0 = none
    side: 'w', // colour of the person when there is an opponent
    thinking: false, // the opponent is thinking
  };

  // Counts every change. Whoever waits for something remembers the number and gives up when it moved on
  let turn = 0;
  let began = -Infinity;
  function begin() {
    turn++;
    began = performance.now();
    state.thinking = false;
    on.interrupt();
    return turn;
  }

  // A sequence can be asked to come to its end at once, because somebody has opened something else
  let running = null;
  let hurry = false;
  let endPause = () => {};
  const wait = (ms) =>
    new Promise((done) => {
      endPause = done;
      setTimeout(done, ms);
    });
  async function finish() {
    if (!state.busy) return;
    hurry = true;
    endPause();
    pieces.settle();
    await running;
  }

  /**
   * Runs a sequence with the controls locked. Resolves to false when something else is running, or
   * when it was cut short by finish().
   */
  function run(job) {
    if (state.busy) return Promise.resolve(false);
    running = sequence(job);
    return running;
  }
  async function sequence(job) {
    begin();
    state.busy = true;
    on.busy(true);
    try {
      await job();
    } catch (error) {
      console.error(error);
      load(state.line, state.ply);
    }
    const undisturbed = !hurry;
    hurry = false;
    state.busy = false;
    on.busy(false);
    scene.poke();
    on.card();
    on.show();
    on.save();
    return undisturbed;
  }

  /** Makes a single change. Resolves to true if nothing else happened in the meantime. */
  async function single(change) {
    if (state.busy) return false;
    const mine = begin();
    try {
      const glide = change();
      on.card();
      on.save();
      await glide;
    } catch (error) {
      console.error(error);
      load(state.line, state.ply);
      on.card();
    }
    if (mine === turn && !state.busy) {
      scene.poke();
      on.show();
    }
    return mine === turn;
  }

  const timing = (ms) => (hurry ? { ms: 0 } : ms === undefined ? {} : { ms });
  const knock = (...sounds) => hurry || sound.move(...sounds);

  function forward(san, ms) {
    const { game, line, ply } = state;
    const move = playSan(game, san);
    if (!move) throw new Error(`Illegal move ${san}`);
    if (line[ply] !== move.san) {
      if (line.length > ply && (!state.fork || ply < state.fork.ply)) state.fork = { line, ply };
      state.line = [...line.slice(0, ply), move.san];
    }
    state.ply++;
    const check = game.in_checkmate() ? 'mate' : game.in_check() ? 'check' : '';
    return pieces.move(move, { ...timing(ms), onLand: () => knock(move, check) });
  }

  async function backward(ms) {
    const move = state.game.undo();
    if (!move) return;
    state.ply--;
    if (state.fork && state.ply <= state.fork.ply) {
      state.line = state.fork.line;
      state.fork = null;
    }
    await pieces.unmove(move, { ...timing(ms), onLand: () => knock(move, '', true) });
  }

  /** Sets a position at once. Throws when a move is illegal and leaves everything as it was. */
  function load(moves, ply = moves.length) {
    const game = new Chess();
    const line = moves.slice();
    for (let i = 0; i < ply; i++) {
      const move = playSan(game, line[i]);
      if (!move) throw new Error(`Illegal move ${line[i]}`);
      line[i] = move.san;
    }
    Object.assign(state, { game, line, ply, fork: null });
    pieces.sync(line, ply, Chess);
  }

  /** Plays moves from the start, one after the other. */
  function playFromStart(moves, { ms, pause }) {
    return run(async () => {
      load([]);
      on.card();
      for (const san of moves) {
        if (!reduced && !hurry) await wait(pause);
        await forward(san, ms);
        if (!hurry) on.card();
      }
    });
  }

  return {
    state,
    load,
    begin,
    run,
    /** Brings a running sequence to its end at once. Resolves when the controls are free. */
    finish,
    get turn() {
      return turn;
    },
    /** True right after a change: the second click of a double click never counts for the next position. */
    echo: () => performance.now() - began < DOUBLE_CLICK,
    over: () => state.game.game_over(),
    atEnd: () => state.ply === state.line.length,

    play: (san) => single(() => forward(san)),
    next: () => single(() => forward(state.line[state.ply])),
    back: () => single(() => backward()),
    backTwo: () =>
      run(async () => {
        await backward(QUICK);
        await backward(QUICK);
      }),
    /** Replaces the last move. */
    replace: (san) =>
      run(async () => {
        await backward(QUICK);
        await forward(san);
      }),
    /** A named line from the menu, at a pace one can follow. */
    playLine: (moves) => playFromStart(moves, { pause: PAUSE }),
    /** A hit of the search: brisk, about four seconds at most. */
    playMoves: (moves) =>
      playFromStart(moves, {
        ms: Math.max(70, Math.min(300, 4000 / moves.length - 40)),
        pause: 40,
      }),
    /** Goes to a position of the line. At once while the curve is dragged, otherwise move by move. */
    jump(ply, atOnce) {
      if (atOnce) {
        return run(async () => {
          const { fork } = state;
          load(state.line, ply);
          state.fork = fork;
        });
      }
      const far = Math.abs(ply - state.ply);
      const ms = far > 8 ? Math.max(30, 1400 / far) : QUICK;
      return run(async () => {
        while (state.ply > ply) await backward(ms);
        while (state.ply < ply) await forward(state.line[state.ply], ms);
      });
    },
  };
}
