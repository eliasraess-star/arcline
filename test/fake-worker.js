/** Stands in for the Stockfish worker: speaks its language, answers at once or when it is told to */
import assert from 'node:assert';
import { Chess } from 'chess.js';
import { Engine } from '../src/chess/engine.js';
import { createMap, evals } from './chess-helpers.js';

const map = createMap();
const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const MULTI_PV = /^setoption name MultiPV value (\d+)/;

/** Material as Stockfish would see it, in centipawns, from White's view */
const material = (fen) =>
  [...fen.split(' ')[0]].reduce(
    (sum, sign) => sum + (VALUES[sign.toLowerCase()] || 0) * (sign < 'a' ? 100 : -100),
    0,
  );
const uci = (move) => move.from + move.to + (move.promotion || '');

export class FakeWorker {
  static last = null;
  static count = 0;
  /** Answer every search at once? Otherwise a test calls answer() */
  static answersAtOnce = true;

  constructor() {
    FakeWorker.last = this;
    FakeWorker.count++;
    this.log = [];
    this.searches = []; // {go, fen, variations}
    this.isBusy = false;
    this.variations = 1;
    this.isTerminated = false;
  }

  say(...lines) {
    setTimeout(() => this.isTerminated || lines.forEach((data) => this.onmessage({ data })), 0);
  }

  postMessage(line) {
    this.log.push(line);
    if (line === 'uci') this.say('id name Fake', 'uciok');
    else if (line === 'isready') this.say('readyok');
    else if (line === 'stop') {
      if (this.isBusy) this.answer();
    } else if (line !== 'ucinewgame' && !line.startsWith('setoption name Hash')) {
      assert(!this.isBusy, `${line} during a search`);
      this.obey(line);
    }
  }

  obey(line) {
    const options = MULTI_PV.exec(line);
    if (options) this.variations = Number(options[1]);
    else if (line.startsWith('position fen ')) this.fen = line.slice(13);
    else if (line.startsWith('position startpos moves')) {
      const game = new Chess();
      for (const text of line.split(' ').slice(3)) {
        const [from, to, promotion] = [text.slice(0, 2), text.slice(2, 4), text[4] || 'q'];
        assert(game.move({ from, to, promotion }), text);
      }
      this.fen = game.fen();
    } else {
      assert(line.startsWith('go '), line);
      this.isBusy = true;
      this.searches.push({ go: line, fen: this.fen, variations: this.variations });
      if (FakeWorker.answersAtOnce) this.answer();
    }
  }

  answer() {
    this.isBusy = false;
    const game = new Chess(this.fen);
    const all = game.moves({ verbose: true });
    const score = material(this.fen) * (game.turn() === 'w' ? 1 : -1);
    const infos = all
      .slice(0, this.variations)
      .flatMap((move, i) =>
        [1, 2, 3].map(
          (depth) =>
            `info depth ${depth} seldepth 3 multipv ${i + 1} score cp ${score - i} nodes 1 pv ${uci(move)} x`,
        ),
      );
    this.say(...infos, 'info depth 10 score cp 9999 lowerbound pv x', `bestmove ${uci(all[0])}`);
  }

  terminate() {
    this.isTerminated = true;
  }

  /** Positions that were rated, without the searches for the opponent */
  rated() {
    return this.searches.filter((search) => search.go.includes('depth 16')).map(({ fen }) => fen);
  }
}

/** An engine with a fake worker, and what it has reported so far */
export function createLive(options = {}) {
  const live = { starts: 0, updates: 0, statuses: [] };
  live.engine = Engine.create({
    evals,
    data: map,
    Chess,
    start: () => {
      live.starts++;
      return Promise.resolve(new FakeWorker());
    },
    onUpdate: () => live.updates++,
    onStatus: (status) => live.statuses.push(status),
    ...options,
  });
  live.isRated = (line) => live.engine.ratings(line).every(Boolean);
  return live;
}

export const tick = (ms = 1) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until something is true */
export async function until(isTrue) {
  for (let i = 0; i < 8000 && !isTrue(); i++) await tick();
  assert(isTrue(), `waited in vain: ${isTrue}`);
}
