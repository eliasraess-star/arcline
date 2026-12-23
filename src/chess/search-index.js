/**
 * The map as the search needs it: all moves in flat arrays, the words of all names, how well known
 * a name is, and the usual way from one position to another. Built when somebody opens the search.
 */
import { simplify, SYNONYMS } from './search-words.js';

/** A move without the signs that nobody types */
export const plainMove = (san) => san.replace(/[+#x=]/g, '').toLowerCase();

/** @param {{names: string[], P: Array}} atlas contents of data/atlas.json */
export function createSearchIndex({ names, P }) {
  const size = P.length;

  /* ---------- Moves ---------- */
  // Move k leads with san[k] (plain[k]: as people type it) from source[k] to target[k].
  // firstOut[a] … firstOut[a + 1] are the moves from position a,
  // into[firstIn[z] … firstIn[z + 1]] are the moves that lead to position z
  const san = [];
  const source = [];
  const target = [];
  const firstOut = new Int32Array(size + 1);
  const firstIn = new Int32Array(size + 2);
  for (let id = 0; id < size; id++) {
    for (const edge of P[id][4] ? P[id][4].split(' ') : []) {
      const cut = edge.lastIndexOf(':');
      const to = Number(edge.slice(cut + 1));
      san.push(edge.slice(0, cut));
      source.push(id);
      target.push(to);
      firstIn[to + 2]++;
    }
    firstOut[id + 1] = san.length;
  }
  for (let id = 2; id < size + 2; id++) firstIn[id] += firstIn[id - 1];
  const into = new Int32Array(target.length);
  for (let k = 0; k < target.length; k++) into[firstIn[target[k] + 1]++] = k;
  const plain = plainMove(san.join(' ')).split(' ');

  /* ---------- Names ---------- */
  const wordIds = new Map();
  const { entries, byName } = readNames(names, wordIds);
  const vocabulary = [...wordIds.keys()];
  const synonyms = vocabulary.map((word) => SYNONYMS.get(word) || []);
  // The name that counts in a position: its own, or the one of its named predecessor
  const nameParts = P.map((_, id) => {
    while (id >= 0 && P[id][1] < 0) id = P[id][2];
    return id < 0 ? ['', ''] : entries[P[id][1]].parts;
  });

  const weight = Float64Array.from(P, (entry) => Math.log2(entry[3] + 1));
  const { order, usualParent } = usualWays();
  const fame = famesOf();

  /** The most common way to every position: through those with the most named positions ahead */
  function usualWays() {
    const depth = new Int16Array(size).fill(-1);
    const total = new Float64Array(size);
    const parent = new Int32Array(size);
    const found = [0];
    depth[0] = 0;
    for (let i = 0; i < found.length; i++) {
      const from = found[i];
      for (let k = firstOut[from]; k < firstOut[from + 1]; k++) {
        const to = target[k];
        const sum = total[from] + weight[to];
        if (depth[to] < 0) {
          depth[to] = depth[from] + 1;
          found.push(to);
        } else if (depth[to] <= depth[from] || sum <= total[to]) continue;
        total[to] = sum;
        parent[to] = from;
      }
    }
    return { order: found, usualParent: parent };
  }

  /**
   * How well known a name is in a position. Half of it is the weight on the map. The rest: what
   * comes through here on the usual way (detours like 2... Nf6 lead into everything), and how many
   * names continue this one (Najdorf: 24).
   */
  function famesOf() {
    const flow = P.map((entry) => (entry[1] >= 0 ? 1 : 0));
    for (let i = order.length - 1; i > 0; i--) flow[usualParent[order[i]]] += flow[order[i]];
    const longer = new Map();
    const open = [];
    for (const text of Array.from(byName.values(), (entry) => entry.text).sort()) {
      while (open.length && !text.startsWith(`${open[open.length - 1]} `)) open.pop();
      open.push(text);
      for (const shorter of open) longer.set(shorter, (longer.get(shorter) || 0) + 1);
    }
    return P.map((entry, id) => {
      if (entry[1] < 0) return 0;
      const continued = Math.log2(longer.get(entries[entry[1]].text));
      return (2 * weight[id] + Math.log2(flow[id]) + continued) / 4;
    });
  }

  /* ---------- Ways ---------- */
  const views = new Map(); // the starting position, and the last other one

  /**
   * What can be reached from a position: `depth`, `first` = position after the first step,
   * `best` = for every name the position with the most weight, `usual` = does the most common way
   * lead through here? 1. Nf3 can turn into anything, but whoever plays it means Réti.
   */
  function reachableFrom(start) {
    if (views.has(start)) return views.get(start);
    const depth = new Int16Array(size).fill(-1);
    const first = new Int32Array(size);
    const best = new Int32Array(names.length).fill(-1);
    const found = [start];
    depth[start] = 0;
    for (let i = 0; i < found.length; i++) {
      const from = found[i];
      const name = P[from][1];
      if (name >= 0 && (best[name] < 0 || P[from][3] > P[best[name]][3])) best[name] = from;
      for (let k = firstOut[from]; k < firstOut[from + 1]; k++) {
        const to = target[k];
        if (depth[to] >= 0) continue;
        depth[to] = depth[from] + 1;
        first[to] = from === start ? to : first[from];
        found.push(to);
      }
    }
    const usual = new Uint8Array(size);
    usual[start] = 1;
    for (const id of order) if (id && usual[usualParent[id]]) usual[id] = 1;
    const view = { start, depth, first, best, usual };
    for (const other of views.keys()) if (other) views.delete(other);
    views.set(start, view);
    return view;
  }

  /**
   * The most common moves from one position to another, searched backwards: few of them, through
   * positions with much weight, and early in the opening that gives the target its name.
   */
  function usualLine(start, goal) {
    const [family, variation] = nameParts[goal];
    const seen = new Map([[start, { cost: 0, move: -1 }]]);
    const visit = (id) => {
      if (seen.has(id)) return seen.get(id);
      const entry = { cost: Infinity, move: -1 };
      seen.set(id, entry);
      const [ownFamily, ownVariation] = nameParts[id];
      const kinship = ownFamily !== family ? 0 : ownVariation === variation ? 6 : 4;
      const step = 30 - 0.7 * weight[id] - kinship;
      for (let i = firstIn[id]; i < firstIn[id + 1]; i++) {
        const cost = visit(source[into[i]]).cost + step;
        if (cost < entry.cost) Object.assign(entry, { cost, move: into[i] });
      }
      return entry;
    };
    visit(goal);
    const line = [];
    for (let id = goal; id !== start;) {
      const { move } = seen.get(id);
      line.push(san[move]);
      id = source[move];
    }
    return line.reverse();
  }

  /** Marks all positions that can be reached through one of these moves */
  function behindMoves(moves) {
    const marked = new Uint8Array(size);
    const found = [];
    const mark = (id) => {
      if (marked[id]) return;
      marked[id] = 1;
      found.push(id);
    };
    for (let k = 0; k < target.length; k++) if (moves.includes(plain[k])) mark(target[k]);
    for (let i = 0; i < found.length; i++) {
      for (let k = firstOut[found[i]]; k < firstOut[found[i] + 1]; k++) mark(target[k]);
    }
    return marked;
  }

  /** Positions one step away, by a move that begins like one of these texts */
  function nextBy(id, beginnings) {
    const found = new Set();
    for (let k = firstOut[id]; k < firstOut[id + 1]; k++) {
      if (beginnings.some((text) => plain[k].startsWith(text))) found.add(target[k]);
    }
    return found;
  }

  return {
    entries,
    vocabulary,
    wordIds,
    synonyms,
    fame,
    reachableFrom,
    usualLine,
    behindMoves,
    nextBy,
  };
}

/** Splits all names into words. All at once, that is much faster than one by one */
function readNames(names, wordIds) {
  const all = simplify(names.map((full) => full.slice(4)).join('\n'))
    .replace(/[^a-z0-9\n-]+/g, ' ')
    .replace(/ -|- /g, ' ')
    .replace(/ +(?=\n)/g, '');
  const hyphened = all.split('\n');
  const texts = all.replace(/-/g, ' ').split('\n');
  const idOf = (word) => {
    if (!wordIds.has(word)) wordIds.set(word, wordIds.size);
    return wordIds.get(word);
  };
  const byName = new Map();
  const entries = names.map((full, i) => {
    const eco = full.slice(0, 3);
    const name = full.slice(4);
    if (byName.has(name)) return { ...byName.get(name), eco };
    const text = texts[i];
    const words = text.split(' ');
    if (hyphened[i] !== text) {
      // 'carokann', 'nimzoindian'
      for (const word of hyphened[i].split(' ')) {
        if (word.includes('-')) words.push(word.replace(/-/g, ''));
      }
    }
    const wordList = [...new Set(words)].map(idOf);
    const entry = { name, eco, text, padded: ` ${text}`, parts: name.split(/[:,] */) };
    entry.words = wordList;
    byName.set(name, entry);
    return entry;
  });
  return { entries, byName };
}
