/**
 * Tapping and pointing at the board. What one sees counts: if the pointer is on a figure, it is that
 * figure and not the square behind it, unless only the square is a possible target. Otherwise the
 * square, and if that does nothing, the figure that was narrowly missed.
 */
export function createPointer({ board, routes, game, opponent, ui, stage, play, playRoute }) {
  const { scene } = board;
  const { state } = game;
  let selected = null;

  function select(square) {
    selected = square;
    const targets = new Map();
    for (const move of state.game.moves({ square, verbose: true })) {
      targets.set(move.to, { sq: move.to, capture: !!move.captured });
    }
    routes.select(square, [...targets.values()]);
  }
  function deselect() {
    if (!selected) return;
    selected = null;
    routes.deselect();
  }

  async function promote(moves, square) {
    const mine = game.turn;
    const spot = board.where(square);
    const piece = await ui.promote({ color: state.game.turn(), square, ...spot });
    if (mine !== game.turn) return;
    const move = moves.find(({ promotion }) => promotion === piece);
    if (move) play(move.san);
    else deselect();
  }

  /** What a tap on this square would do: a function, or null. */
  function intent(square) {
    if (!square || opponent.waiting()) return null;
    const { game: position } = state;
    if (selected) {
      if (square === selected) return deselect;
      const moves = position
        .moves({ square: selected, verbose: true })
        .filter(({ to }) => to === square);
      if (moves.length > 1) return () => promote(moves, square);
      if (moves.length) return () => play(moves[0].san);
    }
    const piece = position.get(square);
    if (piece && piece.color === position.turn()) return () => select(square);
    const leading = state.view.routes.filter(({ to }) => to === square);
    return leading.length === 1 ? () => playRoute(leading[0].index) : null;
  }
  const isTarget = (square) =>
    !!selected &&
    state.game.moves({ square: selected, verbose: true }).some(({ to }) => to === square);
  function aim(x, y) {
    const { piece, square, near } = board.hit(x, y);
    if (!piece) return intent(square) || intent(near);
    // The head of a piece can cover the square behind it, which may be the very target one is after
    return intent(piece) || (isTarget(square) ? intent(square) : null);
  }
  function tapSquare(square) {
    if (state.busy) return;
    const action = intent(square);
    if (action) action();
    else deselect();
  }

  scene.onTap = (x, y) => {
    if (document.activeElement !== stage) stage.focus({ preventScroll: true });
    ui.closeAll();
    if (state.busy) return;
    const action = aim(x, y);
    if (action) action();
    else deselect();
  };
  scene.onHover = (x, y) => scene.setCursor(x != null && !state.busy && aim(x, y) ? 'pointer' : '');

  // The second click of a double click on a path or a stop would hit the next position
  document.addEventListener(
    'click',
    (event) => {
      if (event.detail > 1 && game.echo() && event.target.closest('.route,.stop')) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  return {
    deselect,
    tapSquare,
    get selected() {
      return selected;
    },
  };
}
