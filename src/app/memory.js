/** What stays between visits, and the link that carries a game to somebody else. */
const KEY = 'arcline';

export function createMemory({ state, library, sound }) {
  const fragment = () => (state.line.length ? `#${library.encode(state.line, state.ply)}` : '');

  return {
    /** Without ?board=…: whoever opens the link sees the board they like. */
    link: () => location.origin.replace(/^null$/, 'file://') + location.pathname + fragment(),

    /** Storage can be blocked or full, and Safari limits how often the address may change. Both are fine. */
    save() {
      const { line, ply, engine, foe, side } = state;
      try {
        localStorage.setItem(
          KEY,
          JSON.stringify({ line, ply, engine, foe, side, sound: sound.on() }),
        );
      } catch {}
      try {
        history.replaceState(null, '', fragment() || location.pathname + location.search);
      } catch {}
    },

    /** The last visit, or an empty object. */
    last() {
      try {
        return JSON.parse(localStorage.getItem(KEY)) || {};
      } catch {
        return {};
      }
    },
  };
}
