/** What the tests of src/chess/ share: the data, a map, a small test runner. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { Data } from '../src/chess/openings.js';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const readText = (file) => readFileSync(path.join(ROOT, file), 'utf8');
export const atlas = JSON.parse(readText('data/atlas.json'));
export const evals = JSON.parse(readText('data/evals.json'));
export const popularity = JSON.parse(readText('data/popularity.json'));

/** The map as the site uses it */
export const createMap = (facts = { popularity, evals }) => Data.create(atlas, Chess, facts);

/** Moves that lead on from every position of the map, straight from the file: [{san, to}] */
export const edges = atlas.P.map((entry) =>
  entry[4]
    ? entry[4].split(' ').map((edge) => {
        const [san, to] = edge.split(':');
        return { san, to: Number(to) };
      })
    : [],
);

/** Calls `see(id, game, line)` once for every position of the map */
export function visitMap(see) {
  const seen = new Set([0]);
  const game = new Chess();
  const line = [];
  (function visit(id) {
    see(id, game, line);
    for (const { san, to } of edges[id]) {
      if (seen.has(to)) continue;
      seen.add(to);
      assert(game.move(san), `${san} in ${game.fen()}`);
      line.push(san);
      visit(to);
      line.pop();
      game.undo();
    }
  })(0);
  return seen.size;
}

/** All rows of the source files: {eco, name, line} */
export const rows = [...'abcde'].flatMap((letter) =>
  readText(`data/openings/${letter}.tsv`)
    .trim()
    .split('\n')
    .slice(1)
    .map((row) => {
      const [eco, name, pgn] = row.split('\t');
      return { eco, name, line: pgn.replace(/\d+\.+\s*/g, '').split(/\s+/) };
    }),
);
export const allNames = [...new Set(atlas.names.map((full) => full.slice(4)))];

/** 'e4 e5 Nf3' → ['e4', 'e5', 'Nf3'], move numbers are ignored */
export const moves = (text) => text.split(/\s+/).filter((word) => word && !/^\d+\.$/.test(word));

/** A chess.js board after a line */
export function play(line) {
  const game = new Chess();
  for (const san of typeof line === 'string' ? moves(line) : line) {
    assert(game.move(san), `illegal: ${san}`);
  }
  return game;
}

/** Numbers between 0 and 1 that are the same in every run */
export function dice(seed) {
  return () => (seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 2 ** 32;
}

const SQUARES = [...'abcdefgh'].flatMap((file) => [...'12345678'].map((rank) => file + rank));
/**
 * A random game. chess.js needs long to list all moves, so a piece is drawn first.
 * @param {number} length half-moves; fewer if the game is over before
 * @param {() => number} random
 * @param {object} [wishes]
 * @param {string} [wishes.prefer] piece that is moved in half of the cases, 'p' leads to promotions
 * @param {string} [wishes.promoteTo] 'q', 'r', 'b' or 'n'
 * @param {boolean} [wishes.peaceful] captures nothing if possible, for long games
 */
export function randomGame(length, random, { prefer = '', promoteTo = 'q', peaceful } = {}) {
  const game = new Chess();
  const line = [];
  const pick = (list) => list[Math.floor(random() * list.length)];
  const isUnwanted = ({ promotion, captured }) =>
    (promotion && promotion !== promoteTo) || (peaceful && captured);
  while (line.length < length && !game.in_checkmate()) {
    const own = SQUARES.filter((square) => (game.get(square) || {}).color === game.turn());
    const preferred = random() < 0.5 ? own.filter((sq) => game.get(sq).type === prefer) : [];
    let options = [];
    let any = [];
    for (let k = 0; k < 40 && !options.length; k++) {
      const square = pick(k < 8 && preferred.length ? preferred : own);
      const all = game.moves({ square, verbose: true });
      options = all.filter((move) => !isUnwanted(move));
      if (all.length) any = all;
    }
    if (!options.length) options = any;
    if (!options.length) break;
    const king = game.turn() === 'w' ? 'e1' : 'e8';
    const castling = game
      .moves({ square: king, verbose: true })
      .filter((m) => /[kq]/.test(m.flags));
    line.push(game.move(pick(castling.length ? castling : options)).san);
  }
  return line;
}

export const milliseconds = (job) => {
  const began = performance.now();
  job();
  return performance.now() - began;
};
const sorted = (numbers) => [...numbers].sort((a, b) => a - b);
export const median = (numbers) => sorted(numbers)[numbers.length >> 1];
export const percentile95 = (numbers) => sorted(numbers)[Math.floor(numbers.length * 0.95)];
/** Time limits are for a normal computer; the machines of the CI are slower and shared */
export const SLOW = process.env.CI ? 5 : 2;

let failed = 0;
/** Runs one check. What it returns is shown next to its title */
export async function test(title, check) {
  const began = performance.now();
  try {
    const note = await check();
    const time = `${(performance.now() - began).toFixed(0)} ms`;
    console.log(`ok      ${title}${note ? `  [${note}]` : ''}  ${time}`);
  } catch (error) {
    failed++;
    console.log(`FAILED  ${title}\n${error.stack || error}`);
  }
}
/** To be called at the end. Ends the process, so that no forgotten timer keeps it alive */
export function finish() {
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
}
