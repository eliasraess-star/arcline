/**
 * Builds what the card and the board show from the state of the game.
 * card(): everything after a new position. refresh(): only ratings and switches. show(): paths on the board.
 */
export function createView({ game, openings, engine, sound, ui, board, routes }) {
  const { state } = game;

  function judge() {
    const { view, line, ply } = state;
    Object.assign(view, {
      line: line.slice(),
      ply,
      fen: state.game.fen(),
      canForward: ply < line.length,
      over: game.over(),
      flat: board.flat,
      design: state.design,
      sound: sound.on(),
      foe: state.foe,
      side: state.side,
      thinking: state.thinking,
      engine: state.engine,
      engineState: engine.status(),
      ratings: state.engine ? engine.ratings(line) : [],
      grades: state.engine
        ? engine.routes(
            line.slice(0, ply),
            view.routes.map(({ san }) => san),
          )
        : [],
    });
  }

  /** The person's pieces that can move: no label may cover their heads. */
  function movers() {
    const squares = new Set(state.game.moves({ verbose: true }).map(({ from }) => from));
    return [...squares].map((sq) => ({ sq, type: state.game.get(sq).type }));
  }

  return {
    card() {
      state.view = openings.describe(state.line, state.ply);
      judge();
      ui.render(state.view);
    },
    refresh() {
      if (!state.view) return;
      judge();
      ui.rate(state.view);
    },
    /** With an opponent the board stays free of hints. The paths are still in the card. */
    show() {
      board.scene.setInsets(ui.insets());
      if (state.foe) routes.clear();
      else routes.show(state.view.routes, movers());
      if (state.engine) engine.follow(state.line, state.ply);
    },
  };
}
