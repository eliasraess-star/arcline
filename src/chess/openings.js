/**
 * The map of openings: finds a position, names it and lists the moves that lead on from it.
 * Runs in the browser and in Node, without DOM.
 */
import { createEvaluations } from './evaluations.js';
import { familyOf, moveText, shortName } from './opening-names.js';
import { playSan } from './play-san.js';
import { COMMON, createPopularity, PLAYED } from './popularity.js';
import { canCaptureEnPassant, fenPosition, hash } from './position.js';

const LINES = [
  ['Najdorf Sicilian', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['Italian Game', 'e4 e5 Nf3 Nc6 Bc4'],
  ['Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5'],
  ["Queen's Gambit Declined", 'd4 d5 c4 e6'],
  ['Caro-Kann', 'e4 c6 d4 d5'],
  ["King's Indian", 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'],
  ['London System', 'd4 d5 Nf3 Nf6 Bf4'],
].map(([name, moves]) => ({ name, moves: moves.split(' ') }));

/**
 * @typedef {object} Route a move that leads on from a position
 * @property {number} index place in the list, 0 = most played
 * @property {number} id position after the move, -1 when it leaves the map
 * @property {string} san the move, e.g. 'Nf3'
 * @property {string} from
 * @property {string} to
 * @property {string} name full opening name after the move, '' when the move has none
 * @property {string} label short form of the name for signs, '' when the move has none
 * @property {string} eco
 * @property {number|null} share 0…1 of the games that reached this position, null without data
 * @property {number|null} games number of games that reached this position
 * @property {'played'|'theory'} kind played in at least 1 % of the games, or hardly ever
 * @property {boolean} engine Stockfish's first choice
 * @property {number} weight number of named positions behind the move
 * @property {object} move the move as chess.js describes it
 */

/**
 * @param {{names: string[], P: Array}} atlas contents of data/atlas.json
 * @param {Function} Chess constructor of chess.js
 * @param {{popularity?: object, evals?: object}} [facts] contents of data/popularity.json and
 *   data/evals.json. Without them there are no shares and no first choice of Stockfish.
 */
function create(atlas, Chess, { popularity, evals } = {}) {
  // P[id] = [hash, own name | -1, named predecessor | -1, named positions ahead, 'SAN:id SAN:id …']
  const { names, P } = atlas;
  const played = popularity ? createPopularity(popularity) : null;
  const engine = evals ? createEvaluations(evals) : null;
  const byKey = new Map(P.map((entry, id) => [entry[0], id]));
  const key = (game) => hash(fenPosition(game.fen()));
  const edges = (id) =>
    P[id][4]
      ? P[id][4].split(' ').map((edge) => {
          const cut = edge.lastIndexOf(':');
          return { san: edge.slice(0, cut), to: Number(edge.slice(cut + 1)) };
        })
      : [];
  const isNamed = (id) => P[id][1] >= 0;

  /* ---------- Finding a position ---------- */
  /** Number of the position on the map, or -1 */
  function find(game) {
    const id = byKey.get(key(game));
    return id === undefined ? findLoosely(game) : id;
  }

  // When the exact search finds nothing: chess.js notes an en passant square after every double
  // step, even if nobody can capture there, so 1. Nf3 c5 2. e4 and 1. e4 c5 2. Nf3 have different
  // keys. The same position with another square only counts when no such capture is legal on either
  // side. If several fit, one with a name of its own goes first, then the one with more ahead.
  function findLoosely(game) {
    const [board, turn, castling, passing] = game.fen().split(' ');
    const rank = turn === 'w' ? 6 : 3;
    let best = -1;
    for (const file of '-abcdefgh') {
      const position = [board, turn, castling, file === '-' ? file : file + rank].join(' ');
      const id = byKey.get(hash(position));
      if (id === undefined) continue;
      const stored = replay(id);
      // a different position that happens to have the same hash, or a capture is possible
      if (fenPosition(stored.fen()) !== position || canCaptureEnPassant(stored)) continue;
      const better =
        best < 0 || (isNamed(id) !== isNamed(best) ? isNamed(id) : P[id][3] > P[best][3]);
      if (better) best = id;
    }
    return best >= 0 && passing !== '-' && canCaptureEnPassant(game) ? -1 : best;
  }

  // Plays a stored position from the start. arrival[id] = the first move that leads there
  const spare = new Chess();
  let arrival = null;
  function replay(id) {
    if (!arrival) {
      arrival = [];
      P.forEach((_, from) => {
        for (const { san, to } of edges(from)) if (!arrival[to]) arrival[to] = { san, from };
      });
    }
    const sans = [];
    for (; id > 0; id = arrival[id].from) sans.push(arrival[id].san);
    spare.reset();
    while (sans.length) playSan(spare, sans.pop());
    return spare;
  }

  /** `{eco, name, own}` of a position, own = the name was given to exactly this position. Or null */
  function nameOf(id) {
    if (!P[id]) return null;
    const own = isNamed(id);
    while (id >= 0 && !isNamed(id)) id = P[id][2];
    if (id < 0) return null; // starting position
    const full = names[P[id][1]];
    const cut = full.indexOf('|');
    return { eco: full.slice(0, cut), name: full.slice(cut + 1), own };
  }

  /* ---------- Moves that lead on ---------- */
  /** Moves worth showing that are not on the map: often played, or Stockfish's first choice */
  function extras(game, legal, numbers, first, known) {
    const often = numbers
      ? [...numbers.shares].filter(([, share]) => share >= COMMON).map(([san]) => san)
      : [];
    return [...new Set([...often, first])]
      .filter((san) => legal.has(san) && !known.has(san))
      .map((san) => {
        game.move(legal.get(san));
        const to = find(game); // another order of moves may lead back to the map
        game.undo();
        return { san, to };
      });
  }

  /** @returns {Route[]} most played first; without data the one with the most named positions ahead */
  function routesFrom(game, id) {
    if (id < 0) return [];
    const legal = new Map(game.moves({ verbose: true }).map((move) => [move.san, move]));
    const mapped = edges(id);
    const sansOnMap = mapped.map((edge) => edge.san);
    const numbers = played && played.at(id, sansOnMap);
    const first = firstChoice(id, legal);
    const here = nameOf(id);
    const all = mapped
      .filter((edge) => legal.has(edge.san))
      .concat(extras(game, legal, numbers, first, new Set(sansOnMap)));

    const siblings = new Map();
    const routes = all.map(({ san, to }) => {
      const move = legal.get(san);
      const { eco, name } = (to >= 0 && nameOf(to)) || { eco: '', name: '' };
      if (name) siblings.set(familyOf(name), (siblings.get(familyOf(name)) || 0) + 1);
      const share = numbers ? numbers.shares.get(san) || 0 : null;
      return {
        index: 0,
        id: to,
        san,
        from: move.from,
        to: move.to,
        name,
        label: '',
        eco,
        share,
        games: numbers ? numbers.games : null,
        kind: share >= PLAYED ? 'played' : 'theory',
        engine: san === first,
        weight: to < 0 ? 0 : P[to][3] + (isNamed(to) ? 1 : 0),
        move,
      };
    });
    // sort() is stable: what is equal keeps the order of the source files
    routes.sort((a, b) => b.share - a.share || b.weight - a.weight);
    routes.forEach((route, index) => {
      route.index = index;
      if (!route.name) return;
      const count = siblings.get(familyOf(route.name));
      route.label = shortName(route.name, here ? here.name : '', count);
    });
    return routes;
  }

  function firstChoice(id, legal) {
    const verdict = engine && engine.at(id);
    if (!verdict || !verdict.move) return '';
    const { from, to, promotion } = verdict.move;
    for (const [san, move] of legal) {
      const same = move.from === from && move.to === to;
      if (same && (!move.promotion || move.promotion === promotion)) return san;
    }
    return '';
  }
  const routes = (game) => routesFrom(game, find(game));

  /* ---------- Describing a line ---------- */
  // A board of its own that remembers the last line and only plays the difference.
  // line = moves as given, sans = as chess.js writes them, ids[i] = position after i half-moves
  const board = { game: new Chess(), line: [], sans: [], ids: [0], ply: 0 };
  function follow(line, ply) {
    let same = 0;
    while (same < line.length && same < board.line.length && board.line[same] === line[same]) {
      same++;
    }
    if (same < line.length) {
      seek(same);
      board.line.length = board.sans.length = same;
      board.ids.length = same + 1;
      for (let i = same; i < line.length; i++) {
        const move = playSan(board.game, line[i]);
        if (!move) throw new Error(`Illegal move ${line[i]} at ply ${i + 1}`);
        board.line.push(line[i]);
        board.sans.push(move.san);
        board.ids.push(find(board.game));
        board.ply++;
      }
    }
    seek(ply);
  }
  function seek(ply) {
    for (; board.ply > ply; board.ply--) board.game.undo();
    for (; board.ply < ply; board.ply++) playSan(board.game, board.line[board.ply]);
  }

  /** The named positions a line passes; the last one up to `ply` is current */
  function stopsOf(line, ply) {
    const stops = [];
    let current = null;
    for (let i = 1; i <= line.length; i++) {
      const id = board.ids[i];
      if (id < 0 || !isNamed(id)) continue;
      const { eco, name } = nameOf(id);
      const stop = { ply: i, name, eco, current: false };
      stops.push(stop);
      if (i <= ply) current = stop;
    }
    if (current) current.current = true;
    return stops;
  }

  /**
   * Everything the card and the board need to know about a line at one point.
   * @param {string[]} line moves from the starting position
   * @param {number} [ply] number of half-moves on the board, all of them if left out
   * @returns {{eco: string, name: string, soft: boolean, moves: string, routes: Route[],
   *   note: string, stops: object[], canBack: boolean, postEco: string}} soft = not on the map
   */
  function describe(line, ply = line.length) {
    ply = Math.max(0, Math.min(ply, line.length));
    follow(line, ply);
    const { game, ids, sans } = board;
    const id = ids[ply];
    const soft = id < 0;
    let last = ply;
    while (ids[last] < 0) last--; // the starting position is always on the map
    const known = nameOf(ids[last]);
    const over = game.in_checkmate() ? 'Checkmate' : game.in_draw() ? 'Draw' : '';
    const ways = over ? [] : routesFrom(game, id);
    return {
      eco: soft ? 'Off the map' : known ? known.eco : '',
      name: known ? known.name : 'Starting position',
      soft,
      moves: moveText(sans.slice(0, ply)),
      routes: ways,
      note: over || (!soft && !ways.some((way) => way.id >= 0) ? 'End of the line' : ''),
      stops: stopsOf(line, ply),
      canBack: ply > 0,
      postEco: known ? known.eco : '',
    };
  }

  /**
   * One of the routes by chance, as often as people play it.
   * Without numbers the named positions ahead decide.
   */
  function pickRandom(list, random = Math.random) {
    if (!list.length) return null;
    const sum = (measure) => list.reduce((total, route) => total + measure(route), 0);
    const byShare = (route) => route.share || 0;
    const measure = sum(byShare) > 0 ? byShare : (route) => route.weight;
    const likely = list.filter((route) => measure(route) > 0);
    let left = random() * sum(measure);
    for (const route of likely) if ((left -= measure(route)) < 0) return route;
    return likely.pop() || list[0];
  }

  /** Where the shares come from: `{month, filter, games}`, or null without data */
  const source = played && played.about;
  return { key, find, nameOf, routes, describe, pickRandom, source, LINES };
}

export const Data = { create, LINES };
