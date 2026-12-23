/** What stays between visits, and the link that carries a game to somebody else. */
import { read, setAddress, write } from './notes.js';

const KEY = 'arcline';

export function createMemory({ state, library, sound }) {
  const fragment = ({ line, ply }) => (line.length ? `#${library.encode(line, ply)}` : '');
  // The game an address without '#' stands for: the one the page began with, or the start of a new one
  let unnamed = { line: [], ply: 0 };

  function address() {
    setAddress(fragment(state) || location.pathname + location.search);
    if (!state.line.length) unnamed = { line: [], ply: 0 };
  }

  return {
    /** Without ?board=…: whoever opens the link sees the board they like. */
    link: () => location.origin.replace(/^null$/, 'file://') + location.pathname + fragment(state),

    save() {
      const { line, ply, engine, foe, side } = state;
      write(KEY, JSON.stringify({ line, ply, engine, foe, side, sound: sound.on() }));
      address();
    },
    /** Puts the game on the board into the address, for instance in place of a broken link. */
    address,
    /** The page has begun without a link: going back to this address brings the game back. */
    begunWith({ line, ply }) {
      unnamed = { line, ply };
    },
    unnamed: () => unnamed,

    /** Does the address belong to this game? It may be shorter: links end after 300 moves. */
    isAt(game) {
      try {
        return location.hash === fragment(game);
      } catch {
        return false; // written down by somebody else
      }
    },

    /** The last visit, or an empty object. */
    last() {
      let last = null;
      try {
        last = JSON.parse(read(KEY));
      } catch {}
      if (!last || typeof last !== 'object') return {};
      const { line, ply, ...settings } = last;
      if (!Array.isArray(line)) return settings;
      const isPlace = Number.isInteger(ply) && ply >= 0 && ply <= line.length;
      return { ...settings, line, ply: isPlace ? ply : line.length };
    },
  };
}
