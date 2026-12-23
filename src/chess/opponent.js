/**
 * How the opponent chooses its move on the two lower levels.
 *
 * Stockfish rates all moves at every shallow depth. The opponent then plays what looks good at a
 * glance, and overlooks the same things people overlook.
 */

/**
 * The levels. 0 = no opponent, 3 = Stockfish itself.
 *   sight  how many half-moves deep it looks, drawn for each move. What goes wrong later, it misses
 *   blur   how far a move can be misjudged, in per cent of winning chances. Less in decided games
 *   taste  how much it likes natural moves: developing, castling, recapturing
 *   slip   how often it misses that a piece can be captured from far away
 *   mate   how often it sees a mate in one
 */
export const LEVELS = [
  null,
  { sight: [1, 1, 1, 2, 2], blur: 15, taste: 1, slip: 0.3, mate: 0.85 },
  { sight: [2, 3, 3, 4, 4], blur: 8, taste: 0.4, slip: 0.02, mate: 0.98 },
  null,
];

const PRICE = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/**
 * What a move seems to be worth to the side that plays it. Unlike the winning chance this has no
 * cap, otherwise nobody would make progress in a won position.
 */
function appeal([isMate, value]) {
  const cp = isMate
    ? Math.sign(value) * (4000 - 50 * Math.min(20, Math.abs(value)))
    : Math.max(-3000, Math.min(3000, value));
  return 100 / (1 + Math.exp(-0.00368208 * cp)) + cp / 100;
}

/** How natural a pawn move by this file is in the opening */
const PAWN_TASTE = { a: -2, b: 1, c: 1, d: 3, e: 3, f: -1, g: -1, h: -2 };

/**
 * How natural a move is, in per cent of winning chances.
 * @param {object} move as chess.js describes it
 * @param {object[]} past the moves so far
 * @param {string} board first field of the FEN
 */
export function naturalness(move, past, board) {
  const last = past[past.length - 1];
  const own = past[past.length - 2];
  const early = past.length < 24;
  const homeRank = move.color === 'w' ? '1' : '8';
  let value = 0;
  if (move.captured) value += last && last.captured && last.to === move.to ? 8 : 2; // everybody recaptures
  if (move.san.endsWith('+')) value += 2;
  if (move.san[0] === 'O') value += 6;
  else if (move.piece === 'k' && /q/i.test(board)) value -= 6;
  if (own && own.to === move.from) value -= own.from === move.to ? 6 : early ? 2 : 0; // back and forth
  if (early) {
    if (move.piece === 'r') value -= 3;
    if ('nb'.includes(move.piece) && move.from[1] === homeRank) {
      value += /[ah]/.test(move.to[0]) ? -1 : 4;
    }
    if (move.piece === 'p' && !move.captured) value += PAWN_TASTE[move.from[0]];
  } else if (move.piece === 'p' && board.replace(/[^nbrq]/gi, '').length < 5) {
    value += 3; // in the endgame the pawns run
  }
  return value;
}

/** Can a piece of the other side that stands right beside column x, row y capture there? */
function hasNearAttacker(grid, x, y, whiteMoves) {
  const pieceAt = (column, row) => (grid[row] || '')[column] || '-';
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const piece = pieceAt(x + dx, y + dy);
      const type = piece.toLowerCase();
      if (piece === '-' || (piece === type) !== whiteMoves) continue;
      const across = Math.abs(dx);
      const along = Math.abs(dy);
      const close = across < 2 && along < 2;
      if (type === 'p' && across === 1 && dy === (whiteMoves ? -1 : 1)) return true;
      if (type === 'n' && across * along === 2) return true;
      if (type === 'b' && close && across === along) return true;
      if (type === 'r' && close && across !== along) return true;
      if ((type === 'q' || type === 'k') && close) return true;
    }
  }
  return false;
}

/**
 * Value of the piece the opponent of `move` would capture with `reply`, if that is easy to miss.
 * Pawns, knights and anything next to the piece are always seen, rook and queen are watched better.
 */
function overlooked(move, reply, grid, random) {
  const x = reply.charCodeAt(2) - 97;
  const y = 8 - reply[3];
  const target = reply.slice(2, 4);
  const distance = Math.max(Math.abs(reply.charCodeAt(0) - 97 - x), Math.abs(8 - reply[1] - y));
  const type = target === move.to ? move.piece : target === move.from ? '' : (grid[y] || '')[x];
  const price = PRICE[(type || '').toLowerCase()];
  if (!price || price < 3 || distance < 3) return 0;
  if (hasNearAttacker(grid, x, y, move.color === 'w')) return 0;
  return price > 3 && random() < 0.5 ? 0 : price;
}

/**
 * Picks a move the way a person of this level would.
 * @param {object[]} moves all legal moves, as chess.js describes them
 * @param {Map<string, Array>} table move 'e2e4' → per depth [is it a mate?, number, reply 'e7e5']
 * @param {object} level one of LEVELS
 * @param {object[]} past the moves so far
 * @param {string} board first field of the FEN
 * @returns {string|null} the move, e.g. 'Nf3'
 */
export function choose(moves, table, level, past, board, random = Math.random) {
  const depth = level.sight[Math.floor(random() * level.sight.length)];
  const seesMate = random() < level.mate;
  const slips = random() < level.slip;
  const grid = board.replace(/\d/g, (n) => '-'.repeat(n)).split('/');
  const options = [];
  for (const move of moves) {
    const verdicts = table.get(move.from + move.to + (move.promotion || ''));
    if (!verdicts || (move.promotion && move.promotion !== 'q')) continue;
    if (move.san.endsWith('#')) {
      if (seesMate) return move.san;
      if (moves.length > 1) continue;
    }
    let seen = Math.min(depth, verdicts.length - 1);
    while (seen && !verdicts[seen]) seen--;
    if (!verdicts[seen]) continue;
    const answered = verdicts.find((verdict) => verdict && verdict[2]);
    options.push({ move, verdict: verdicts[seen], reply: answered && answered[2] });
  }
  const best = Math.max(...options.map((option) => appeal(option.verdict)));
  const chance = Math.max(0, Math.min(1, best / 100));
  const fog = level.blur * Math.min(1, 0.3 + 3.5 * chance * (1 - chance));
  let choice = null;
  let most = -Infinity;
  for (const { move, verdict, reply } of options) {
    let value = appeal(verdict);
    if (slips && reply && !verdict[0]) {
      const hoped = [false, verdict[1] + 100 * overlooked(move, reply, grid, random)];
      value = Math.max(value, Math.min(best, appeal(hoped)));
    }
    const noise = (random() + random() + random()) / 1.5 - 1;
    value += level.taste * naturalness(move, past, board) + fog * noise;
    if (value > most) {
      most = value;
      choice = move.san;
    }
  }
  return choice;
}
