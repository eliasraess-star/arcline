/**
 * Finds openings by name, ECO code or moves, also mixed: 'najdorf be3', '1.e4 e5 evans'.
 * Forgives other spellings, German words and typing errors.
 */
import { tidyText } from './move-text.js';
import { createSearchIndex, plainMove } from './search-index.js';
import {
  distance,
  expand,
  FORGIVING,
  NO_MATCH,
  SLIP,
  splitWords,
  STRICT,
  VAGUE,
  VERY_FORGIVING,
} from './search-words.js';

const MOST_HITS = 40;
const DEEPEST = 40; // half-moves; the longest line of the map has 36
const LONGEST = 20000; // characters that are read at most
const DETOUR = 2.5; // points for a name that is not on the usual way
const HALF_WORD = 7; // cost of a word that may become 'opening' or the like

const MOVE = /^(?:[kqrbnsltd]?[a-h]?[1-8]?x?[a-h][1-8])$/;
const ECO = /^[a-e](?:\d\d|[09])$/;
const LINK = /#([\w.~=%-]{2,9000})/;
const EVERYTHING = { words: [], codes: [], phrase: '' };

/** A typed move without regard to upper and lower case, also with German piece letters */
function moveSpellings(text) {
  const move = plainMove(text);
  const piece = { s: 'n', l: 'b', t: 'r', d: 'q' }[move[0]];
  return piece ? [move, piece + move.slice(1)] : [move];
}

/**
 * @typedef {{id: number, eco: string, name: string, moves: string[]}} Hit
 *
 * @param {object} atlas contents of data/atlas.json
 * @param {object} map see openings.js
 * @param {ReturnType<import('./game-reader.js').createGameReader>} reader
 * @param {(link: string) => object|null} decode see links.js
 */
export function createSearch(atlas, map, reader, decode) {
  const { P } = atlas;
  let built = null;
  const index = () => built || (built = createSearchIndex(atlas));

  /* ---------- Understanding the question ---------- */
  /** @param {number} shortest slips are forgiven in words of this length and more */
  function understand(text, shortest) {
    const { entries } = index();
    const typed = splitWords(text.replace(/\b\d{1,3}\s?(?:\.+|\u2026)/g, ' '))
      .slice(0, 16)
      .map((word) => word.slice(0, 30))
      .flatMap(expand);
    const last = typed[typed.length - 1]; // still being typed: 'scotch op' already looks for 'opening'
    const words = [];
    const codes = [];
    for (const word of new Set(typed)) {
      if (ECO.test(word)) codes.push(word.toUpperCase());
      else words.push(understandWord(word, word === last, shortest));
    }
    const phrase = typed.join(' ');
    const isLiteral = entries.some((entry) => entry.padded.includes(` ${phrase}`));
    if (isLiteral || words.every((word) => word.vague >= 0)) {
      for (const word of words) word.vague = -1; // 'english attack' is really a name
    }
    return { words, codes, phrase };
  }

  /**
   * How well a typed word fits every word of the map. `vague` is what it costs to ignore the word,
   * -1 when it must fit.
   */
  function understandWord(word, isLast, shortest) {
    const { wordIds, behindMoves } = index();
    const isMove = MOVE.test(word);
    let fit = fitAll(word, shortest);
    if (!fit.direct && shortest === STRICT && !isMove) fit = fitAll(word, FORGIVING);
    const { costs, direct, exact } = fit;
    const vagueWords = [...VAGUE.keys()];
    const meant = vagueWords.find((vague) => vague === word || costs[wordIds.get(vague)] === 0);
    const mayBecome =
      (isLast || (!exact && word.length > 2)) && vagueWords.some((vague) => vague.startsWith(word));
    return {
      text: word,
      costs,
      behind: isMove ? behindMoves(moveSpellings(word)) : null,
      isJoined: !direct && word.length > 6, // perhaps 'kingsindian'
      vague: meant ? VAGUE.get(meant) : mayBecome ? HALF_WORD : -1,
    };
  }

  function fitAll(word, shortest) {
    const { vocabulary, synonyms } = index();
    const costs = new Float32Array(vocabulary.length);
    let direct = false;
    let exact = false;
    vocabulary.forEach((known, i) => {
      let cost = distance(word, known, shortest);
      for (const other of synonyms[i]) {
        if (cost <= 0) break;
        const isStem = other.length > 3 && word.startsWith(other);
        cost = Math.min(cost, isStem ? 0 : distance(word, other, shortest));
      }
      costs[i] = cost;
      if (cost < SLIP) direct = true;
      if (!cost) exact = true;
    });
    return { costs, direct, exact };
  }

  /* ---------- Rating the answers ---------- */
  /** Points of a name: well known and well met. -Infinity = does not fit */
  function points(entry, id, question) {
    const { fame } = index();
    const { words, codes, phrase } = question;
    if (codes.length && !codes.some((code) => entry.eco.startsWith(code))) return -Infinity;
    let sum = fame[id] - 0.2 * entry.words.length;
    for (const word of words) {
      const cost = costOf(word, entry, id);
      if (cost === NO_MATCH) return -Infinity;
      sum -= cost;
    }
    if (!phrase) return sum;
    if (entry.text === phrase) return sum + 200;
    if (!entry.padded.includes(` ${phrase}`)) return sum;
    const starts = entry.text.startsWith(phrase) ? Math.min(2, fame[id] / 2) : 0;
    return sum + (words.length > 1 ? 6 : 0) + starts;
  }

  function costOf(word, entry, id) {
    let cost = NO_MATCH;
    for (const known of entry.words) cost = Math.min(cost, word.costs[known]);
    if (cost > 0 && word.behind) cost = word.behind[id] ? 0.5 : NO_MATCH;
    if (cost === NO_MATCH && word.isJoined && entry.text.replace(/ /g, '').includes(word.text)) {
      return 5;
    }
    return cost === NO_MATCH && word.vague >= 0 ? word.vague : cost;
  }

  /** Best first: points, then short names, then short ways */
  function rank(view, question, accept = () => true) {
    const { entries } = index();
    const found = [];
    entries.forEach((entry, i) => {
      const id = view.best[i];
      if (id < 0 || !accept(id)) return;
      const score = points(entry, id, question) - (view.usual[id] ? 0 : DETOUR);
      if (score > -Infinity) {
        found.push({ id, score, length: entry.name.length, depth: view.depth[id] });
      }
    });
    return found.sort(
      (a, b) => b.score - a.score || a.length - b.length || a.depth - b.depth || a.id - b.id,
    );
  }

  /* ---------- Searching ---------- */
  function createCollector() {
    const { entries, usualLine } = index();
    const hits = [];
    const names = new Set();
    const isFull = () => hits.length >= MOST_HITS;
    const add = (id, movesTo) => {
      const { eco, name } = entries[P[id][1]];
      if (isFull() || names.has(name)) return;
      names.add(name);
      hits.push({ id, eco, name, moves: movesTo() });
    };
    /** Everything behind `line` that answers the question */
    const addAll = (view, line, question, accept) => {
      for (const { id } of rank(view, question, accept)) {
        if (isFull()) break;
        add(id, () => line.concat(usualLine(view.start, id)));
      }
    };
    /** Forgives nothing at first, then more and more, until something is found */
    const addWords = (view, line, text) => {
      const before = hits.length;
      for (const shortest of [STRICT, FORGIVING, VERY_FORGIVING]) {
        const question = understand(text, shortest);
        if (question.words.length || question.codes.length) addAll(view, line, question);
        if (hits.length > before || !question.words.length) return;
      }
    };
    return { hits, add, addAll, addWords };
  }

  /** Reads the moves at the beginning and notes where on the map they lead */
  function readMoves(text) {
    const link = LINK.exec(text);
    const linked = link && decode(link[1]);
    const place = { id: 0, named: null }; // named = the last position with a name of its own
    const source = linked ? linked.line.slice(0, DEEPEST).join(' ') : text;
    const reading = reader.read(source, 0, DEEPEST, (game, ply) => {
      place.id = map.find(game);
      if (place.id >= 0 && P[place.id][1] >= 0) place.named = { id: place.id, ply };
    });
    return { ...reading, ...place };
  }

  /**
   * @param {string} input what somebody has typed or pasted
   * @returns {Hit[]} the best first, every name once
   */
  function search(input) {
    if (typeof input !== 'string') return [];
    const text = tidyText(input.slice(0, LONGEST));
    const query = text.trim();
    // Even an empty search builds the index: whoever opens the search does not wait after typing
    const { reachableFrom } = index();
    if (!query) return [];
    const { hits, add, addAll, addWords } = createCollector();
    const code = /^[a-e]\d$/i.test(query) ? query.toUpperCase() : ''; // 'c4' is a move and half an ECO code
    const addCode = () => {
      if (code) addAll(reachableFrom(0), [], { ...EVERYTHING, codes: [code] });
    };

    const { line, id, named, numbers, stop, tags, at } = readMoves(text);
    if (!line.length && !numbers && query !== '1') {
      if (code) addCode();
      else addWords(reachableFrom(0), [], query.slice(0, 300));
      return hits;
    }

    // Moves, perhaps with words or half a move behind them. Also '1.' and '1.e': somebody begins to type
    const rest = stop === 'end' || tags ? '' : text.slice(at).trim();
    if (id >= 0 && !rest) {
      if (P[id][1] >= 0) add(id, () => line.slice());
      if (code && query[0] < 'a') addCode();
      addAll(reachableFrom(id), line, EVERYTHING);
      addCode();
    } else if (id >= 0) {
      const view = reachableFrom(id);
      if (/^\S{1,5}$/.test(rest)) {
        const next = index().nextBy(id, moveSpellings(rest));
        if (next.size) addAll(view, line, EVERYTHING, (goal) => next.has(view.first[goal]));
      }
      addWords(view, line, rest);
    }
    if (!hits.length && rest) addWords(reachableFrom(0), [], query.slice(0, 300));
    if (!hits.length && named && (!rest || numbers > 1)) {
      add(named.id, () => line.slice(0, named.ply)); // off the map: the last known name
    }
    return hits;
  }

  return search;
}
