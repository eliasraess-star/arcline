/**
 * The opponent. Inside the map it answers with a move people play, drawn by how often they do.
 * Outside it asks Stockfish at the chosen strength.
 */
const LEVELS = 3;
const BAD = /mistake|blunder/;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export function createOpponent({ game, openings, engine, board, reduced, on }) {
  const { state } = game;

  /** True while the person has to wait: nobody moves for the opponent, not even before it starts to think. */
  const waiting = () =>
    state.thinking || (!!state.foe && state.game.turn() !== state.side && game.atEnd());

  async function choose() {
    const moves = state.line.slice(0, state.ply);
    const fair = ({ san }) => state.foe < 2 || !BAD.test(engine.routes(moves, [san])[0] || '');
    const known = state.view.routes.filter(fair);
    if (known.length) {
      await wait(reduced ? 250 : 600);
      return openings.pickRandom(known).san;
    }
    return engine.play(moves, state.foe);
  }

  /** Answers if it is the opponent's turn at the end of the line. */
  async function reply() {
    if (!state.foe || state.busy || game.over() || state.game.turn() === state.side) return;
    const mine = game.turn;
    state.thinking = true;
    on.refresh();
    const san = await choose().catch((error) => console.error(error));
    if (mine !== game.turn || !state.foe) return;
    state.thinking = false;
    if (san) {
      on.move(san);
    } else {
      state.foe = 0;
      on.unavailable();
    }
  }

  /** Off, then stronger with every press. The person keeps the side that is to move. */
  function cycle() {
    if (state.busy) return;
    if (!state.foe) state.side = game.over() ? 'w' : state.game.turn();
    const level = (state.foe + 1) % (LEVELS + 1);
    game.begin();
    state.foe = level;
    if (level === 1) greet();
    on.change();
    reply();
  }

  /** Turns the board to the person and gets the engine ready. */
  function greet() {
    board.scene.face(state.side);
    engine.warm();
  }

  return { waiting, reply, cycle, greet, valid: (level) => level > 0 && level <= LEVELS };
}
