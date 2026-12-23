/** The interface: puts the parts together and passes on what happens. It knows nothing about chess itself. */
import { createAbout } from './about.js';
import { createBoardText } from './board-text.js';
import { createCard } from './card.js';
import { createCompass } from './compass.js';
import { button, element, focusOn, setAttribute } from './dom.js';
import { createIntro } from './intro.js';
import { fillKey } from './key.js';
import { createMenu } from './menu.js';
import { createMessages } from './messages.js';
import { SITE } from './places.js';
import { createPostcardDialog } from './postcard-dialog.js';
import { createPromotion } from './promotion.js';
import { sharePage } from './sharing.js';
import { createSettings } from './settings.js';
import { createSheets } from './sheets.js';
import { drawLogo } from './start.js';
import { createSteady } from './steady.js';
import { createTools } from './tools.js';
import { createTooltip } from './tooltip.js';

const PHONE = '(max-width:760px)';
const GAP = 24; // between board, card and window
const STORIES_AFTER = 1200;

/**
 * What render() and rate() draw: the result of openings.describe() and what main.js adds to it.
 * @typedef {object} View
 * @property {string} name name of the opening
 * @property {string} eco
 * @property {boolean} soft off the map: the name belongs to an earlier position
 * @property {string[]} line all moves, also those after the position on the board
 * @property {number} ply half-moves played on the board
 * @property {string} [fen] for screen readers
 * @property {object[]} routes see routes.js
 * @property {object[]} stops named positions on the way
 * @property {boolean} engine moves are rated
 * @property {'off'|'loading'|'busy'|'ready'|'failed'} [engineState]
 * @property {({grade: string, score: object, best?: string}|null)[]} ratings one per move
 * @property {string[]} grades one per route
 * @property {0|1|2|3} foe level of the opponent
 * @property {'w'|'b'} side colour of the person
 * @property {boolean} thinking the opponent is
 * @property {boolean} [flat] the 2D board is shown
 * @property {string} design wood of the board, see board/designs.js
 * @property {boolean} sound
 */

/**
 * @param {object} options
 * @param {HTMLElement} options.board holds stage, title and compass
 * @param {HTMLElement} options.card
 * @param {{name: string}[]} options.lines famous openings for the menu
 * @param {{id: string, name: string, colours: string[]}[]} options.designs boards to choose from
 * @param {(text: string) => object[]} options.search
 * @param {Record<string, Function>} options.actions what the buttons do
 * @param {boolean} [options.web] opened from a server, not by double click
 * @param {() => Promise<object>} [options.journey] rating for «Road to 1300»
 * @param {() => Promise<object[]>} [options.stories] the openings that have a story
 * @param {string} [options.storiesUrl] the page with all stories
 */
function create({
  board,
  card,
  lines,
  designs = [],
  search = () => [],
  actions,
  web = false,
  journey,
  stories,
  storiesUrl = web ? 'stories/' : `${SITE}stories/`,
}) {
  const phone = matchMedia(PHONE);
  let view = null;
  let busy = false;
  const isBusy = () => busy;
  drawLogo();

  const content = createCard({ card, phone, actions, isBusy });
  const text = createBoardText({ stage: board.querySelector('#stage'), card });
  const messages = createMessages();
  const promotion = createPromotion();
  const tooltip = createTooltip(document.body);

  const tools = createTools({
    card,
    tooltip,
    isBusy,
    run: {
      back: () => actions.back(),
      forward: () => actions.forward(),
      openings: (event) => sheets.toggle(menu.sheet, event),
      random: () => actions.random(),
      reset: () => actions.reset(),
      flip: () => actions.flip(),
      opponent: () => actions.foe(),
      evaluate: () => actions.engine(),
      share: () => actions.postcard(),
      settings: (event) => sheets.toggle(settings.sheet, event),
    },
  });
  const { back, forward, random, opponent, evaluate, openings, share } = tools.buttons;
  const steady = createSteady({
    card,
    tools: tools.node,
    buttons: [back, forward, random, opponent, evaluate],
    phone,
    onRelease: content.overflow,
  });
  const compass = createCompass({ board, showWhite: () => actions.white() });

  /* --- Sheets and dialogs --- */
  const sheets = createSheets({ card, phone });
  const menu = createMenu({
    sheets,
    opener: openings,
    lines,
    search,
    actions,
    isBusy,
    say,
    journey,
    storiesUrl,
  });
  const byline = board.querySelector('.title__by');
  const about = createAbout({ sheets, openers: [byline], shareSite });
  byline.addEventListener('click', (event) => sheets.toggle(about, event));
  const settings = createSettings({
    sheets,
    opener: tools.buttons.settings,
    designs,
    actions,
    startIntro: () => intro.restart(),
    openAbout: () => sheets.toggle(about),
  });

  const keyButton = button('text-btn', content.routes.foot, (event) => sheets.toggle(key, event));
  keyButton.textContent = 'Key';
  setAttribute(keyButton, 'aria-label', 'Key to the paths');
  const key = sheets.add({ id: 'key', label: 'Key to the paths', openers: [keyButton] });
  fillKey(element('div', 'key__body', key.node));

  const postcard = createPostcardDialog({ actions, onClose: () => focusOn(share) });
  const isOpen = () => sheets.isOpen() || postcard.isOpen() || promotion.isOpen();

  async function shareSite() {
    const shared = await sharePage({
      title: 'Arcline',
      text: 'Chess openings as glowing paths on a wooden board, by Elias Raess.',
      url: SITE,
    });
    if (shared === 'copied') say('Link copied.');
    else if (shared === false) say(`Please copy the address yourself: ${SITE}`);
  }

  /** One quiet line. While the menu is open it stands there, next to the field it is about. */
  function say(words, options) {
    if (menu.isOpen()) menu.tell(words);
    else messages.say(words, options);
  }

  const intro = createIntro({
    board,
    isCovered: isOpen,
    steps: [
      {
        words:
          'Each path is a move people play from here, the red one most of all. Choose one, or move a piece yourself.',
        find: () => board.querySelector('.sign--first:not(.is-hidden)') || board,
        sides: () => (phone.matches ? ['above', 'below'] : ['left', 'above', 'right']),
      },
      {
        words: 'The card names the opening and shows how often each move is played.',
        find: () => (phone.matches ? card.querySelector('.card__name') : card),
        sides: () => (phone.matches ? ['above'] : ['left', 'below']),
      },
      {
        words: stories
          ? 'Look up an opening here, read its story, or paste a game of your own.'
          : 'Look up an opening here, or paste a game of your own.',
        find: () => openings,
        sides: () => ['above', 'below'],
        opens: true,
      },
      {
        words: 'Share any position, as a link or as a postcard.',
        find: () => share,
        sides: () => (phone.matches ? ['above'] : ['below', 'above']),
        reveal: tools.reveal,
        opens: true,
      },
    ],
  });

  /* --- Drawing --- */
  const drawState = () => {
    tools.drawState(view);
    settings.draw(view);
  };
  function render(next) {
    const moved = view && (view.ply !== next.ply || view.line.join() !== next.line.join());
    view = next;
    steady.during(() => {
      text.draw(view);
      content.draw(view);
      drawState();
      tools.draw(view, view.line.length > 0);
      content.overflow();
    });
    if (moved) intro.moved();
    if (content.curve.hasWish) queueMicrotask(content.curve.follow); // after the caller has finished
  }
  /** Only the ratings, the opponent or a setting changed. */
  function rate(next) {
    const wasOn = view && view.engine;
    view = next;
    content.rate(view);
    drawState();
    if (wasOn === view.engine) return;
    content.moves.fit(true);
    steady.hold();
    content.overflow();
  }

  phone.addEventListener('change', () => {
    sheets.shut(false);
    steady.release();
    if (view) render(view);
  });
  addEventListener('resize', () => {
    content.refit();
    menu.room();
  });
  if (document.fonts) {
    const remeasure = () => {
      if (!view) return;
      content.moves.remeasure();
      content.overflow();
    };
    document.fonts.ready.then(remeasure);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', remeasure);
  }
  if (stories) {
    setTimeout(async () => {
      try {
        const found = await stories();
        const list = found.map((story) => ({ ...story, url: web ? story.url : SITE + story.url }));
        menu.setStories(list);
        content.setStories(list);
      } catch {} // no network: the stories simply do not show
    }, STORIES_AFTER);
  }

  /* --- Room for camera and signs. offset* instead of rectangles: does not depend on transitions --- */
  const title = board.querySelector('#title');
  const boxOf = (node) => {
    const origin = board.getBoundingClientRect();
    return new DOMRect(
      origin.left + node.offsetLeft,
      origin.top + node.offsetTop,
      node.offsetWidth,
      node.offsetHeight,
    );
  };
  function insets() {
    const box = board.getBoundingClientRect();
    const edge = card.getBoundingClientRect();
    if (phone.matches) {
      return {
        top: Math.max(compass.node.offsetTop + compass.node.offsetHeight, 0),
        right: 10,
        bottom: Math.max(0, Math.round(box.bottom - edge.top)) + 10,
        left: 10,
      };
    }
    const wordmark = title ? title.offsetTop + title.querySelector('h1').offsetHeight : 0;
    return {
      top: Math.round(wordmark + 8),
      right: Math.round(box.right - edge.left) + GAP,
      bottom: GAP,
      left: GAP,
    };
  }

  return {
    render,
    rate,
    compass: compass.turn,
    hover: content.routes.mark,
    busy(on) {
      busy = !!on;
      if (!busy) steady.renew();
    },
    insets,
    /** Rectangles the signs on the board keep clear of. */
    obstacles: () => [
      card.getBoundingClientRect(),
      ...(title ? [boxOf(title)] : []),
      boxOf(compass.node),
    ],
    postcard: (canvas, words) => {
      sheets.shut(false);
      postcard.open(canvas, words, !!view && view.line.length > 0);
    },
    say,
    promote: promotion.choose,
    intro: () => intro.offer(),
    closeAll() {
      sheets.shut(false);
      postcard.close();
      promotion.choose(null);
    },
    isOpen,
  };
}

export const UI = { create };
