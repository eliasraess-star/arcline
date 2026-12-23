/**
 * Everything that turns text into lines and lines into text: search, pasted games, links, PGN.
 * Runs in the browser and in Node, without DOM.
 */
import { createGameReader } from './game-reader.js';
import { createLinks } from './links.js';
import { createGameParser } from './read-game.js';
import { createSearch } from './search.js';
import { createPgnWriter } from './write-pgn.js';

/**
 * @param {object} options
 * @param {object} options.json contents of data/atlas.json
 * @param {object} options.data the map, see openings.js
 * @param {Function} options.Chess constructor of chess.js
 */
function create({ json, data, Chess }) {
  const reader = createGameReader(Chess);
  const { encode, decode } = createLinks(Chess, reader);
  const { parse } = createGameParser(reader, decode);
  const search = createSearch(json, data, reader, decode);
  const pgn = createPgnWriter(Chess, data);
  return { search, parse, encode, decode, pgn };
}

export const Library = { create };
