/**
 * Rates the moves of a line and plays the opponent. Positions of the map come from the store
 * (data/evals.json), all others are given to Stockfish, one at a time, in a worker that only runs
 * when it is needed. Runs in the browser and in Node, without DOM.
 */
import { choose, LEVELS } from './opponent.js';
import { createRatings } from './ratings.js';
import { createStockfish } from './stockfish.js';

// Limits for one position: depth and nodes, so that a verdict does not depend on how busy the
// computer is. The time is only an emergency brake
const LIMIT = 'depth 16 nodes 250000 movetime 1800';
const REMEMBER = 3000; // verdicts of the running engine that are kept
const BUNDLE = 500; // ms in which results far from the current move are collected

const PONDER = 1500; // ms: about how long the opponent may take, waiting for the engine included
const CALM = 500; // ms: no reply comes faster than this
const HANGS = [6000, 2000]; // ms without a reply until the engine counts as hung

const uciOf = (move) => move.from + move.to + (move.promotion || '');
const moveOf = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });

/**
 * @param {object} options
 * @param {object} options.evals contents of data/evals.json
 * @param {object} options.data the map, see openings.js
 * @param {Function} options.Chess constructor of chess.js
 * @param {() => Promise<Worker>} options.start creates the Stockfish worker
 * @param {() => void} options.onUpdate new ratings are there
 * @param {(status: import('./stockfish.js').Status) => void} [options.onStatus]
 */
function create({
  evals,
  data,
  Chess,
  start,
  onUpdate,
  onStatus,
  random = Math.random,
  calm = CALM,
  keep = REMEMBER,
  sleepAfter,
}) {
  const live = new Map(); // position → verdict, the most recently used last
  const board = createRatings({ evals, map: data, Chess, live });
  const { nodes } = board;
  const probe = new Chess();
  const now = () => performance.now();

  // One search at a time (job). The opponent's move (duel) goes first, then the ratings (queue).
  // The first `urgent` entries of the queue belong to the move on the board, `focus`
  let queue = [];
  let urgent = 0;
  let focus = 0;
  let duel = null;
  let job = null;
  let updateTimer = 0;

  const stockfish = createStockfish({
    start,
    onStatus,
    sleepAfter,
    onReady: pump,
    onLine: hear,
    onLost() {
      job = null;
      if (stockfish.status() === 'failed') settle(null);
      else if (isDuelOpen()) pump();
    },
  });
  const isDuelOpen = () => Boolean(duel && !duel.san);

  /* ---------- What to work on ---------- */
  /**
   * Rates everything that is still missing on this line: first the move on the board,
   * then its neighbours further and further away. Without a line all ratings stop.
   * @param {string[]|null} line
   * @param {number} [ply] number of half-moves on the board, all of them if left out
   */
  function follow(line, ply) {
    queue = [];
    urgent = 0;
    if (line) {
      board.follow(line);
      focus = Math.max(1, Math.min(line.length, ply === undefined ? line.length : ply));
      const seen = new Set();
      for (let distance = 0; distance <= line.length; distance++) {
        for (const i of distance ? [focus + distance, focus - distance] : [focus]) {
          if (i < 1 || i > line.length || board.rate(i)) continue;
          if (!nodes[i].over) enqueue(nodes[i], seen);
          enqueue(nodes[i - 1], seen); // also a draw by rule, if the game went on
        }
        if (!distance) urgent = queue.length;
      }
    } else {
      clearTimeout(updateTimer);
      updateTimer = 0;
    }
    pump();
  }

  function enqueue(node, seen) {
    if (seen.has(node.key)) return;
    seen.add(node.key);
    const verdict = live.get(node.key);
    if (verdict) {
      live.delete(node.key); // used again, so it moves to the end and is forgotten later
      live.set(node.key, verdict);
    } else queue.push(node);
  }

  /** Is the running search still wanted, and does nothing more important wait? */
  function isWanted() {
    if (job.duel) return job.duel === duel;
    if (isDuelOpen()) return false;
    return queue.some((node, i) => node.key === job.key && (!urgent || i < urgent));
  }

  /** Starts the next search, or stops the current one when it is no longer wanted */
  function pump() {
    if (job) {
      if (!job.stale && !isWanted()) {
        job.stale = true;
        stockfish.send('stop'); // goes on after its last answer
      }
      return;
    }
    const idle = !isDuelOpen() && !queue.length;
    if (!idle && !stockfish.isReady()) {
      stockfish.wake();
      if (stockfish.status() === 'failed') settle(null);
      return;
    }
    if (!idle) {
      // Clears the hash table: a verdict must not depend on what was on the board before
      stockfish.send('ucinewgame');
      if (isDuelOpen()) searchReply();
      else searchVerdict(queue[0]);
    }
    if (stockfish.isReady()) stockfish.setBusy(!idle);
  }

  function searchVerdict({ key, white, fen }) {
    job = { key, white, info: '', stale: false };
    stockfish.send(`position fen ${fen}`, `go ${LIMIT}`);
  }

  function searchReply() {
    const person = LEVELS[duel.level];
    const left = PONDER - (now() - duel.began);
    const time = Math.round(Math.max(200, Math.min(person ? 800 : 950, left)));
    job = { duel, table: new Map(), stale: false };
    watch(duel);
    if (person) stockfish.send('setoption name MultiPV value 256'); // only for this search
    stockfish.send(
      `position startpos moves ${duel.past.map(uciOf).join(' ')}`,
      `go ${person ? 'depth 7 ' : ''}movetime ${time}`,
    );
  }

  /* ---------- What the engine says ---------- */
  function hear(text) {
    if (!job) return;
    if (/ score (cp|mate) /.test(text) && !/bound/.test(text)) {
      if (job.duel) note(job.table, text);
      else job.info = text;
    } else if (text.startsWith('bestmove')) {
      const done = job;
      const best = moveOf(text.split(' ')[1]);
      job = null;
      stockfish.forgive();
      if (done.duel) {
        if (LEVELS[done.duel.level]) stockfish.send('setoption name MultiPV value 1');
        if (!done.stale) decide(done, best);
      } else if (!done.stale) remember(done, best);
      pump();
    }
  }

  /** Move → per depth [is it a mate?, number, reply] */
  function note(table, text) {
    const found = / depth (\d+) .* score (cp|mate) (-?\d+) .* pv (\S+)(?: (\S+))?/.exec(text);
    if (!found) return;
    const [, depth, kind, value, move, reply] = found;
    const verdicts = table.get(move) || [];
    verdicts[depth] = [kind === 'mate', Number(value), reply];
    table.set(move, verdicts);
  }

  function remember({ key, white, info }, best) {
    urgent -= queue.slice(0, urgent).filter((node) => node.key === key).length;
    queue = queue.filter((node) => node.key !== key);
    const score = / score (cp|mate) (-?\d+)/.exec(info);
    if (!score) return;
    live.set(key, { [score[1]]: (white ? 1 : -1) * score[2] || 0, move: best });
    if (live.size > keep) live.delete(live.keys().next().value);
    announce(key);
  }

  /** Reports new ratings: next to the move on the board at once, all others in bundles */
  function announce(key) {
    let changed = Boolean(updateTimer);
    let near = false;
    for (let i = 1; i < nodes.length; i++) {
      const isNew = !nodes[i].rating && (nodes[i].key === key || nodes[i - 1].key === key);
      if (isNew && board.rate(i)) {
        changed = true;
        if (Math.abs(i - focus) < 2) near = true;
      }
    }
    if (near || (changed && !queue.length)) flush();
    else if (changed && !updateTimer) updateTimer = setTimeout(flush, BUNDLE);
  }
  function flush() {
    clearTimeout(updateTimer);
    updateTimer = 0;
    onUpdate();
  }

  /* ---------- The opponent ---------- */
  /**
   * The opponent's reply to a line.
   * @param {string[]} line
   * @param {number} level 1 to 3, see opponent.js
   * @returns {Promise<string|null>} the move, null when it was called off or there is no engine
   */
  function play(line, level) {
    settle(null);
    const node = board.follow(line)[line.length];
    level = Math.min(LEVELS.length - 1, Math.round(level));
    if (node.over || !(level > 0)) {
      pump();
      return Promise.resolve(null);
    }
    return new Promise((done) => {
      const past = nodes.slice(1, line.length + 1).map((entry) => entry.move);
      duel = { done, level, fen: node.fen, past, began: now(), san: null, timer: 0, guard: 0 };
      pump();
    });
  }

  // If the engine hangs it counts as failed. In two steps, so that a laptop which has just been
  // opened again does not give up on it at once
  function watch(mine) {
    const [first, second] = HANGS;
    mine.guard = setTimeout(() => {
      mine.guard = setTimeout(() => {
        settle(null);
        stockfish.fail();
      }, second);
    }, first);
  }

  function decide({ duel: mine, table }, best) {
    probe.load(mine.fen);
    const person = LEVELS[mine.level];
    const [pieces] = mine.fen.split(' ');
    const own =
      person && choose(probe.moves({ verbose: true }), table, person, mine.past, pieces, random);
    const move = own ? null : probe.move(best);
    mine.san = own || (move && move.san);
    clearTimeout(mine.guard);
    if (!mine.san) return settle(null);
    const wait = mine.began + calm * (1 + random()) - now();
    mine.timer = setTimeout(() => settle(mine.san), Math.max(0, wait));
  }

  function settle(san) {
    const mine = duel;
    duel = null;
    if (!mine) return;
    clearTimeout(mine.timer);
    clearTimeout(mine.guard);
    mine.done(san);
  }

  /** Calls off the opponent's reply */
  function cancel() {
    if (!duel) return;
    settle(null);
    pump();
  }

  /** Starts the engine ahead of time, so that the opponent's first move does not have to wait */
  function warm() {
    if (stockfish.status() === 'failed') stockfish.forgive();
    stockfish.wake();
  }

  return {
    ratings: board.ratings,
    routes: board.routes,
    status: stockfish.status,
    follow,
    play,
    cancel,
    warm,
  };
}

export const Engine = { create };
