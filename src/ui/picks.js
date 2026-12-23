/** «Elias' Picks» in the openings menu: his two openings, the road to 1300 and a way to get in touch. */
import { button, element, outsideLink, setAttributes, setText, textElement } from './dom.js';
import { icon } from './icons.js';
import { CHESS_COM, LINKEDIN } from './places.js';
import { dateText, storyFor } from './wording.js';

const GOAL = 1300;
const PICKS = [
  {
    name: 'Ruy Lopez',
    side: 'White',
    moves: 'e4 e5 Nf3 Nc6 Bb5',
    why: 'I play it for the tradition. It is one of the oldest openings there is, and almost every world champion has played it.',
  },
  {
    name: 'Caro-Kann Defense',
    side: 'Black',
    moves: 'e4 c6 d4 d5',
    why: 'I like its solid structure. The pawns stay stable, and the bishop on c8 still gets out.',
  },
];

/** His two openings have a place of their own, so the list above leaves them out. */
export const isPick = (name) => PICKS.some((pick) => pick.name.startsWith(name));

/** @param {{parent: HTMLElement, play: (moves: string[], side: string) => void}} options */
export function createPicks({ parent, play }) {
  const section = element('section', 'picks', parent);
  section.setAttribute('aria-labelledby', 'picks-title');
  textElement('h2', 'menu__title', section, 'Elias\u2019 Picks').id = 'picks-title';

  const picks = PICKS.map((pick) => {
    const box = element('article', 'pick', section);
    const start = button('pick__play', box, () => play(pick.moves.split(' '), pick.side));
    textElement('span', 'pick__name', start, pick.name);
    textElement('span', `pick__side pick__side--${pick.side.toLowerCase()}`, start, pick.side);
    start.setAttribute('aria-label', `Play the ${pick.name} for ${pick.side} on the board`);
    const why = textElement('p', 'pick__why', box, `${pick.why} `);
    const story = textElement('a', 'text-link', why, 'Read the story');
    story.setAttribute('aria-label', `Read the story of the ${pick.name}`);
    story.hidden = true;
    return { ...pick, story };
  });

  const road = element('div', 'road', section);
  textElement('h3', 'road__title', road, `Road to ${GOAL} Elo`);
  // The line keeps its place while the rating is on its way, and stays empty without one
  const meter = element('div', 'road__meter', road);
  const done = element('span', 'road__done', meter);
  const best = element('span', 'road__best', meter);
  best.hidden = true;
  const numbers = element('p', 'road__numbers', road);
  const now = element('span', 'road__now', numbers);
  textElement('span', 'road__goal', numbers, String(GOAL));
  const note = element('p', 'road__note', road);
  const follow = outsideLink('text-link', road, CHESS_COM, 'Follow my journey');
  follow.insertAdjacentHTML('beforeend', icon('outside'));
  follow.setAttribute('aria-label', 'Follow my journey on Chess.com');

  const talk = element('p', 'picks__talk', section);
  textElement('span', '', talk, 'What\u2019s your favourite opening? ');
  const connect = outsideLink('text-link', talk, LINKEDIN, 'Let\u2019s connect.');
  connect.setAttribute('aria-label', 'Let\u2019s connect on LinkedIn');

  return {
    node: section,
    setStories(stories) {
      for (const pick of picks) {
        const story = storyFor(stories, pick.name);
        pick.story.hidden = !story;
        if (story) pick.story.href = story.url;
      }
    },
    /** @param {{rating: number, best?: number, goal?: number, date?: string, profile?: string}} journey */
    setJourney(journey) {
      if (!journey || !(journey.rating > 0)) return;
      const goal = journey.goal || GOAL;
      const part = (rating) => Math.min(1, rating / goal);
      const highest = journey.best > journey.rating ? journey.best : 0;
      const when = dateText(journey.date);
      if (journey.profile) follow.href = journey.profile;
      done.style.transform = `scaleX(${part(journey.rating).toFixed(4)})`;
      best.hidden = !highest;
      best.style.left = `${(part(highest) * 100).toFixed(2)}%`;
      setText(now, String(journey.rating));
      setText(
        note,
        [`Rapid on Chess.com${when ? `, ${when}` : ''}.`, highest && `Best ${highest}.`]
          .filter(Boolean)
          .join(' '),
      );
      setAttributes(meter, {
        role: 'meter',
        'aria-label': 'Rapid rating on Chess.com',
        'aria-valuemin': 0,
        'aria-valuemax': goal,
        'aria-valuenow': journey.rating,
        'aria-valuetext': `${journey.rating} of ${goal}${highest ? `, best ${highest}` : ''}`,
      });
    },
  };
}
