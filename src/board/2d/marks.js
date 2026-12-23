/** Marks on the flat board: the last move, the selected piece and where it may go. */
import { GOLD, INK, IVORY } from '../colours.js';
import { placeOf } from '../maths.js';

const TURN = Math.PI * 2;

export function createMarks() {
  let selected = null;
  let targets = [];
  let shown = 0;
  let last = [];

  function ring(g, { x, y }, r, width, unit) {
    const s = 0.8 + 0.2 * shown;
    g.beginPath();
    g.arc(x, y, r * unit * s, 0, TURN);
    g.lineWidth = Math.max(3, (width + 0.05) * unit);
    g.strokeStyle = INK;
    g.globalAlpha = 0.35 * shown;
    g.stroke();
    g.lineWidth = Math.max(1.6, width * unit);
    g.strokeStyle = IVORY;
    g.globalAlpha = shown;
    g.stroke();
  }
  function disc(g, { x, y }, r, unit, opacity) {
    const s = 0.8 + 0.2 * shown;
    g.beginPath();
    g.arc(x, y, r * unit * s, 0, TURN);
    g.fillStyle = IVORY;
    g.globalAlpha = opacity * shown;
    g.fill();
  }

  return {
    show(square, list) {
      selected = square;
      targets = list;
    },
    clear() {
      selected = null;
      targets = [];
    },
    draw(value) {
      shown = value;
    },
    /** @param {{from: string, to: string}|null} move */
    setLast(move) {
      last = move ? [move.from, move.to] : [];
    },
    /** On the wood, under everything else. */
    drawLast(g, view) {
      g.save();
      g.fillStyle = GOLD;
      g.globalAlpha = 0.36;
      g.translate(view.cx, view.cy);
      g.rotate(view.theta);
      g.scale(view.unit, view.unit);
      for (const square of last) {
        const { x, z } = placeOf(square);
        g.fillRect(x - 0.5, z - 0.5, 1, 1);
      }
      g.restore();
    },
    /** Under the pieces, above the arcs. */
    drawSelection(g, view) {
      if (!selected) return;
      const { unit } = view;
      g.save();
      for (const { sq, capture } of targets) {
        const at = view.toScreen(placeOf(sq));
        if (capture) {
          disc(g, at, 0.45, unit, 0.4);
          ring(g, at, 0.45, 0.03, unit);
        } else {
          g.shadowColor = 'rgba(28, 21, 18, 0.7)';
          g.shadowBlur = 0.08 * unit;
          disc(g, at, 0.115, unit, 1);
          g.shadowBlur = 0;
        }
      }
      ring(g, view.toScreen(placeOf(selected)), 0.455, 0.042, unit);
      g.restore();
    },
  };
}
