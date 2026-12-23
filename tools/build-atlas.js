/**
 * Builds data/atlas.json, the map of all named openings, from data/openings/a.tsv … e.tsv
 * (github.com/lichess-org/chess-openings, CC0).
 *
 *   node tools/build-atlas.js [output]
 *
 * The file holds
 *   names  'ECO|name', sorted
 *   P      one entry per position: [hash of the position, own name | -1, named predecessor | -1,
 *          number of named positions ahead, 'SAN:position SAN:position …']. P[0] is the start.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';
import { fenPosition, hash } from '../src/chess/position.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const output = process.argv[2] || path.join(ROOT, 'data/atlas.json');

const rows = [...'abcde'].flatMap((letter) =>
  readFileSync(path.join(ROOT, `data/openings/${letter}.tsv`), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((row) => {
      const [eco, name, pgn] = row.split('\t');
      return { name: `${eco}|${name}`, moves: pgn.replace(/\d+\.+\s*/g, '').split(/\s+/) };
    }),
);
const names = [...new Set(rows.map((row) => row.name))].sort();
const numberOf = new Map(names.map((name, i) => [name, i]));

/* ---------- Positions, and the moves between them ---------- */
const positions = [];
const known = new Map(); // position → number
function numberFor(game, parent) {
  const position = fenPosition(game.fen());
  if (!known.has(position)) {
    known.set(position, positions.length);
    positions.push({ position, name: -1, parent, moves: new Map() });
  }
  return known.get(position);
}
numberFor(new Chess(), -1);
for (const row of rows) {
  const game = new Chess();
  let id = 0;
  for (const text of row.moves) {
    const move = game.move(text, { sloppy: true });
    if (!move) throw new Error(`${text} in ${row.moves.join(' ')}`);
    const next = numberFor(game, id);
    positions[id].moves.set(move.san, next);
    id = next;
  }
  if (positions[id].name < 0) positions[id].name = numberOf.get(row.name);
}

/* ---------- What the site wants to know about each ---------- */
function namedPredecessor(id) {
  if (id === 0 || positions[id].name >= 0) return -1;
  id = positions[id].parent;
  while (id > 0 && positions[id].name < 0) id = positions[id].parent;
  return id;
}
function namedAhead(id) {
  const seen = new Set([id]);
  const open = [id];
  let count = 0;
  while (open.length) {
    for (const next of positions[open.pop()].moves.values()) {
      if (seen.has(next)) continue;
      seen.add(next);
      open.push(next);
      if (positions[next].name >= 0) count++;
    }
  }
  return count;
}

const atlas = {
  names,
  P: positions.map(({ position, name, moves }, id) => [
    hash(position),
    name,
    namedPredecessor(id),
    namedAhead(id),
    [...moves].map(([san, to]) => `${san}:${to}`).join(' '),
  ]),
};
if (new Set(atlas.P.map((entry) => entry[0])).size !== positions.length) {
  throw new Error('Two positions share a hash');
}
writeFileSync(output, JSON.stringify(atlas));
console.log(`${rows.length} rows, ${positions.length} positions, ${names.length} names`);
