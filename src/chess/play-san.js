/**
 * Playing a move by its notation, about six times faster than `game.move(san)`.
 *
 * chess.js writes down every possible move and compares the texts. Usually only one piece can be
 * meant, and then its square and the target are enough. Everything ambiguous or wrong takes the
 * slow way, so the result is always the same.
 */
const SAN = /^([KQRBN]?)([a-h]?)([1-8]?)x?([a-h])([1-8])(?:=([QRBN]))?[+#]?$/;

/** Can this piece get there on an empty board? `forward` is positive in the direction of its pawns. */
function reaches(type, files, ranks, forward) {
  switch (type) {
    case 'n':
      return files * ranks === 2;
    case 'b':
      return files === ranks;
    case 'r':
      return !files || !ranks;
    case 'q':
      return files === ranks || !files || !ranks;
    case 'k':
      return true;
    default:
      return forward > 0 && ranks < 3;
  }
}

const bare = (san) => san.replace(/[+#]$/, '');

/**
 * Plays `san` on `game` (chess.js) and returns the move, or null when it is not possible.
 * Same result as `game.move(san)`.
 */
export function playSan(game, san) {
  const parts = SAN.exec(san);
  if (parts) {
    const [, piece, fromFile, fromRank, file, rank, promotion] = parts;
    const type = (piece || 'P').toLowerCase();
    const turn = game.turn();
    const files = fromFile || (piece ? 'abcdefgh' : file);
    const candidates = [];
    for (const f of files) {
      for (const r of fromRank || '12345678') {
        const found = game.get(f + r);
        if (!found || found.type !== type || found.color !== turn) continue;
        const across = Math.abs(f.charCodeAt(0) - file.charCodeAt(0));
        const up = turn === 'w' ? rank - r : r - rank;
        if (reaches(type, across, Math.abs(up), up)) candidates.push(f + r);
      }
    }
    if (candidates.length === 1) {
      const move = game.move({
        from: candidates[0],
        to: file + rank,
        promotion: (promotion || 'Q').toLowerCase(),
      });
      if (move) {
        if (bare(move.san) === bare(san)) return move;
        game.undo();
      }
    }
  }
  return game.move(san);
}
