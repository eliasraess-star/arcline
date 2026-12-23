/** Search field with a list of openings (combobox). It also takes a whole game, typed or pasted. */
import { element, focusOn, setAttribute, setAttributes, setText } from './dom.js';
import { looksLikeGame, plain, searchedLetters } from './wording.js';

const ASK = 'Search or paste a game';
const NOTHING = 'Nothing found';
const PASTED = 9; // more new letters than this at once were pasted, even if the phone does not say so

/**
 * @param {object} options
 * @param {{name: string, run: Function}[]} options.home what the list shows before a search
 * @param {(text: string) => {eco: string, name: string, moves: string[]}[]} options.search
 * @param {(text: string) => boolean} options.paste takes a game. False when it cannot be read
 * @param {(run: Function|null, told?: string) => void} options.done something was chosen: close the menu,
 *   then run. told is what the status line said about a game that was taken
 * @param {(isEmpty: boolean) => void} options.onQuery
 */
export function createSearch({ head, body, home, search, open, paste, done, onQuery, onFocus }) {
  const field = element('input', 'menu__field', head);
  field.type = 'text';
  field.placeholder = ASK;
  const list = element('div', 'menu__list', body);
  list.id = 'menu-list';
  setAttributes(list, { role: 'listbox', 'aria-label': 'Openings' });
  const status = element('p', 'menu__status', body);
  status.setAttribute('role', 'status');
  setAttributes(field, {
    role: 'combobox',
    'aria-label': ASK,
    'aria-autocomplete': 'list',
    'aria-controls': list.id,
    'aria-expanded': 'true',
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: 'go',
  });

  let hits = [];
  let options = [];
  let picked = -1;
  let typed = '';

  const tell = (words) => {
    setText(status, words);
    status.hidden = !words;
  };

  function writeMarked(node, name, words) {
    const found = searchedLetters(name, words);
    let part = null;
    [...name].forEach((character, i) => {
      if (!part || found[i] !== found[i - 1]) {
        part = found[i] ? element('mark', '', node) : document.createTextNode('');
        node.append(part);
      }
      part.textContent += character;
    });
  }
  function addOption(hit, index, words) {
    const option = element('div', 'menu__item', list);
    option.id = `menu-${index}`;
    option.setAttribute('role', 'option');
    writeMarked(element('span', 'menu__name', option), hit.name, words);
    if (hit.eco) writeMarked(element('span', 'menu__eco', option), hit.eco, words);
    return option;
  }
  function fill(query) {
    const words = plain(query)
      .split(/[\s,:;.()]+/)
      .filter(Boolean);
    const isGame = looksLikeGame(query);
    hits = query ? search(query).map((hit) => ({ ...hit, run: () => open(hit.moves) })) : home;
    list.textContent = '';
    body.scrollTop = 0;
    options = hits.map((hit, i) => addOption(hit, i, words));
    list.hidden = !hits.length;
    setAttribute(field, 'aria-expanded', !!hits.length);
    tell(query && !hits.length && !isGame ? NOTHING : '');
    pick(query && hits.length && !isGame ? 0 : -1); // Enter takes the first one, unless it is a game
    onQuery(!query);
  }
  function pick(index, scroll) {
    picked = index;
    options.forEach((option, i) => option.setAttribute('aria-selected', i === index));
    setAttribute(field, 'aria-activedescendant', index < 0 ? null : options[index].id);
    if (!scroll || index < 0) return;
    // Only the list scrolls, never the page behind it
    const option = options[index].getBoundingClientRect();
    const box = body.getBoundingClientRect();
    if (option.top < box.top) body.scrollTop -= box.top - option.top + 4;
    else if (option.bottom > box.bottom) body.scrollTop += option.bottom - box.bottom + 4;
  }
  const choose = (index) => hits[index] && done(hits[index].run);

  /** Tries the text as a game. A problem may already have been told (see tell). */
  function take(text) {
    tell('');
    const taken = paste(text);
    if (taken) done(null, status.textContent);
    return taken;
  }
  // Enter: the picked opening, otherwise a game, otherwise the first opening
  function enter() {
    const query = field.value.trim();
    if (picked >= 0) return choose(picked);
    if (!query || (looksLikeGame(query) && take(query))) return;
    if (hits.length && status.hidden) return choose(0);
    if (status.hidden) tell(NOTHING);
  }

  field.addEventListener('input', () => {
    const query = field.value.trim();
    const added = query.length - typed.length;
    typed = query;
    if (added > PASTED && looksLikeGame(query) && take(query)) return;
    const problem = status.textContent;
    fill(query);
    if (problem && problem !== NOTHING && added > PASTED) tell(problem);
  });
  field.addEventListener('paste', (event) => {
    const text = event.clipboardData && event.clipboardData.getData('text');
    if (text && looksLikeGame(text) && take(text)) event.preventDefault();
  });
  field.addEventListener('focus', onFocus);
  // The focus stays in the field, and the keyboard of a phone stays up
  list.addEventListener('mousedown', (event) => event.preventDefault());
  list.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const index = options.indexOf(event.target.closest('.menu__item'));
    if (index >= 0 && index !== picked) pick(index);
  });
  list.addEventListener('click', (event) =>
    choose(options.indexOf(event.target.closest('.menu__item'))),
  );

  return {
    field,
    tell,
    clear() {
      field.value = typed = '';
      fill('');
    },
    /** Keys for the list, from anywhere in the menu that has no use for them itself. */
    onKey(event) {
      const isEmpty = !field.value;
      const count = hits.length;
      const target = {
        ArrowDown: (picked + 1) % count,
        ArrowUp: (picked < 0 ? count : picked + count - 1) % count,
        PageDown: Math.min(count - 1, picked + 6),
        PageUp: Math.max(0, picked - 6),
        Home: isEmpty ? 0 : null,
        End: isEmpty ? count - 1 : null,
      }[event.key];
      if (event.key === 'Enter') {
        enter();
        return true;
      }
      if (target != null) {
        if (count) pick(target, true);
        return true;
      }
      if (event.key.length === 1 && event.key !== ' ' && event.target !== field) focusOn(field);
      return false;
    },
  };
}
