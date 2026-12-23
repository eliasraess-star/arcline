/**
 * The openings menu: search and famous openings, below that the stories and «Elias' Picks».
 * On a phone it is a sheet from the bottom. Searching raises it to the top, and it ends above the keyboard,
 * because visualViewport knows which part of the window the keyboard leaves free.
 */
import { element, textElement } from './dom.js';
import { icon } from './icons.js';
import { createPicks, isPick } from './picks.js';
import { createSearch } from './search.js';

/** @param {object} o see ui.js. storiesUrl leads to the page with all stories */
export function createMenu({
  sheets,
  opener,
  lines,
  search,
  actions,
  isBusy,
  say,
  journey,
  storiesUrl,
}) {
  const sheet = sheets.add({
    id: 'menu',
    label: 'Openings',
    openers: [opener],
    onOpen(byFinger) {
      sheet.node.classList.remove('is-tall');
      field.clear();
      room();
      loadJourney();
      return byFinger ? null : field.field; // a finger should see the list first, not the keyboard
    },
    onKey: (event) => !extras.contains(event.target) && field.onKey(event),
  });
  const { node } = sheet;
  const head = element('div', 'menu__head', node);
  head.append(sheet.close);
  const body = element('div', 'menu__body', node);

  const choose = (run, told) => {
    sheets.shut(true);
    if (told) say(told, { tone: 'problem' }); // only part of the game could be read
    if (run && !isBusy()) run();
  };
  const field = createSearch({
    head,
    body,
    home: lines
      .map((line, i) => ({ name: line.name, run: () => actions.line(i) }))
      .filter((line) => !isPick(line.name)),
    search,
    open: (moves) => actions.open(moves),
    paste: (text) => actions.paste(text),
    done: choose,
    onQuery(isEmpty) {
      extras.hidden = !isEmpty;
    },
    onFocus: () => room(true),
  });
  head.prepend(field.field);

  const extras = element('div', 'menu__extras', body);
  const stories = element('a', 'menu__stories', extras);
  stories.href = storiesUrl;
  stories.hidden = true;
  textElement('span', 'menu__name', stories, 'Opening Stories');
  textElement('span', 'menu__hint', stories, 'Every opening has a story');
  stories.insertAdjacentHTML('beforeend', icon('onward'));
  const picks = createPicks({
    parent: extras,
    play: (moves, side) =>
      choose(() => actions.open(moves, { side: side === 'Black' ? 'b' : 'w' })),
  });

  // The rating is only fetched when somebody looks at it, and only once
  let asked = false;
  async function loadJourney() {
    if (asked || !journey) return;
    asked = true;
    try {
      picks.setJourney(await journey());
    } catch {
      asked = false; // no network: perhaps the next time
    }
  }

  const visible = window.visualViewport;
  function room(tall) {
    if (tall) node.classList.add('is-tall');
    if (!sheets.isOpen(sheet)) return;
    node.style.setProperty('--seen', `${Math.round(visible ? visible.height : innerHeight)}px`);
    node.style.setProperty('--from', `${Math.round(visible ? visible.offsetTop : 0)}px`);
  }
  if (visible) {
    for (const name of ['resize', 'scroll']) visible.addEventListener(name, () => room());
  }

  return {
    sheet,
    room,
    isOpen: () => sheets.isOpen(sheet),
    /** One line below the search field, for example what is wrong with a pasted game. */
    tell: field.tell,
    setStories(list) {
      stories.hidden = !list.length;
      picks.setStories(list);
    },
  };
}
