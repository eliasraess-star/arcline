/** Running text of a story: typographic quotes, unbreakable moves and numbered source marks. */
import { escape, template, markup } from './html.js';

const NBSP = '\u00a0';
const MARK = /\s*\[([^\]]*)\]/g;
const BEFORE_STOP = /((?:\s*\[[^\]]*\])+)([.,;:!?]+[”’]?)/g;

/** Straight quotes become curly ones, and «4. Bxc6» never breaks after the number. */
export const polish = (text) =>
  String(text)
    .replace(/(^|[\s([“‘–—])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([“–—])'/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/(\b\d{1,3}\.(?:\.\.|…)?)\s(?=[KQRBNO]|[a-h][1-8x])/g, `$1${NBSP}`)
    .replace(/(\b\d{1,3})\.\.\./g, '$1…');

/**
 * Numbers the sources in the order in which the page first mentions them.
 * A mark that names no source stops the build.
 */
export function createNotes(sources, where) {
  const byId = new Map(sources.map((source) => [source.id, source]));
  const used = new Map(); // id → {number, uses}

  function cite(id, follows) {
    if (!byId.has(id)) throw new Error(`${where}: no source for the mark [${id}]`);
    if (!used.has(id)) used.set(id, { ...byId.get(id), number: used.size + 1, uses: 0 });
    const source = used.get(id);
    source.uses++;
    const { number, uses } = source;
    return template`<a class="mark${follows && ' mark--next'}" id="mark-${number}-${uses}" href="#source-${number}" role="doc-noteref" aria-label="Source ${number}">${number}</a>`;
  }

  return {
    /** Text with marks such as [hooper] or [hooper, murray] → markup with footnote links. */
    text(value) {
      const text = polish(value).replace(BEFORE_STOP, '$2$1'); // the number follows the full stop
      let out = '';
      let from = 0;
      for (const match of text.matchAll(MARK)) {
        const ids = match[1].split(',').map((id) => id.trim());
        const follows = from > 0 && match.index === from;
        out += escape(text.slice(from, match.index));
        out += ids.map((id, i) => cite(id, follows || i > 0)).join('');
        from = match.index + match[0].length;
      }
      return markup(out + escape(text.slice(from)));
    },
    /** Marks for the sources of a whole passage, without those its text already names. */
    cite: (ids, text = '') =>
      (ids || [])
        .filter((id) => !text.includes(id))
        .map((id, i) => cite(id, i > 0 || /\]\W*$/.test(text))),
    /** Cited sources in order, then the ones that are only listed. */
    list: () => [
      ...used.values(),
      ...sources
        .filter(({ id }) => !used.has(id))
        .map((source, i) => ({ ...source, number: used.size + i + 1, uses: 0 })),
    ],
  };
}

/** The same text without its marks, for titles, descriptions and alt texts. */
export const plain = (value) => polish(String(value).replace(MARK, ''));
