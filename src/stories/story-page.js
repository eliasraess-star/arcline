/** /stories/<slug>/: the page of one opening. */
import { gameBlock, stepsBlock, variationsBlock } from './board-block.js';
import { diagram } from './diagram.js';
import { template, markup } from './html.js';
import { boardLink, lineText, moveLabel } from './line.js';
import { isWide, picture } from './picture.js';
import { createNotes, plain } from './prose.js';
import { PERSON, SERIES, author, document } from './shell.js';

const SIDE = { white: 'An opening for White', black: 'A defence for Black' };

const figure = (photo, { notes, sizes, lazy, name = 'photo' }) => {
  const shape = isWide(photo) ? 'wide' : 'tall';
  return template`<figure class="${name} ${name}--${shape}">
${picture(photo, { root: '../', sizes, lazy })}
<figcaption>${notes.text(photo.caption)} <span class="credit">${plain(photo.credit)}</span></figcaption>
</figure>`;
};

/** The position of the opening as a printed diagram. */
const printed = (story, name) => {
  const last = moveLabel(story.line, story.line.length);
  return template`<figure class="${name}">${markup(diagram(story.placement, `${plain(story.name)}. `))}<figcaption>After ${last}</figcaption></figure>`;
};

const opener = (
  story,
  photo,
  notes,
) => template`<header class="opener opener--${photo && isWide(photo) ? 'wide' : 'tall'}">
<p class="opener__year">${story.year}</p>
<h1 class="opener__title">${plain(story.name)}</h1>
${photo ? figure(photo, { notes, sizes: '(max-width: 760px) 100vw, 52vw', lazy: false, name: 'opener__photo' }) : printed(story, 'opener__photo opener__photo--tall')}
<div class="opener__text">
<p class="opener__tagline">${notes.text(story.tagline)}</p>
<p class="opener__lead">${notes.text(story.lead)}</p>
<dl class="facts">
<div><dt>Moves</dt><dd><a href="../../${boardLink(story.line)}">${lineText(story.line)}</a></dd></div>
${story.also && story.also.length > 0 && template`<div><dt>Also called</dt><dd>${story.also.map(plain).join(', ')}</dd></div>`}
<div><dt>Side</dt><dd>${SIDE[story.side]}</dd></div>
<div><dt>Code</dt><dd>${story.eco}</dd></div>
</dl>
</div>
</header>`;

/** The first words after the drop cap stand in capitals, as in print. */
function begin(paragraph) {
  const text = String(paragraph);
  const words = /^(?:[^\s<]+\s){3}[^\s<.,;:]+/.exec(text);
  return words
    ? markup(`<span class="caps">${words[0]}</span>${text.slice(words[0].length)}`)
    : paragraph;
}

function chapter(section, { notes, story, photo, first }) {
  const body = section.body.map((text) => notes.text(text));
  if (first) body[0] = begin(body[0]);
  return template`<section class="chapter" aria-labelledby="${section.id}">
<div class="chapter__side">
<h2 id="${section.id}">${plain(section.title)}</h2>
${section.id === 'idea' && story.photos.length > 0 && printed(story, 'print')}
</div>
<div class="prose${first ? ' prose--first' : ''}">
${body.map((text) => template`<p>${text}</p>\n`)}</div>
${photo && figure(photo, { notes, sizes: '(max-width: 760px) 100vw, 1100px', name: 'plate-photo' })}
</section>`;
}

const steps = (story) => template`<section class="steps" aria-labelledby="steps">
<h2 id="steps">Move by move</h2>
${stepsBlock(story)}
</section>`;

const people = (
  story,
  notes,
  photoOf,
) => template`<section class="chapter people" aria-labelledby="people">
<div class="chapter__side"><h2 id="people">The people</h2></div>
<ul class="people__list" role="list">
${story.people.map((person) => {
  const photo = person.photo && photoOf(person.photo);
  return template`<li class="person${photo ? ' person--photo' : ''}">
${photo && template`<div class="person__photo">${picture(photo, { root: '../', sizes: '200px' })}</div>`}
<div class="person__text">
<h3>${plain(person.name)}</h3>
${person.years && template`<p class="person__years">${plain(person.years)}</p>`}
<p>${notes.text(person.text)}</p>
</div>
</li>`;
})}
</ul>
</section>`;

const variations = (story, notes) => template`<section class="spread" aria-labelledby="variations">
<h2 id="variations">Main variations</h2>
${variationsBlock(story, { notes, root: '../../' })}
</section>`;

const games = (story, notes) => template`<section class="games" aria-labelledby="games">
<h2 id="games" class="games__head">Famous games</h2>
${story.games.map(
  (game) => template`<article class="game" aria-labelledby="${game.id}">
<header class="game__head">
<h3 id="${game.id}">${plain(game.title)}</h3>
<div class="game__text">
<p class="game__players"><span>${plain(game.white)}</span> <span class="game__result">${game.result}</span> <span>${plain(game.black)}</span></p>
<p class="game__place">${[game.place, game.year].filter(Boolean).join(', ')}</p>
<p>${notes.text(game.text)}${notes.cite(game.sources, game.text)}</p>
</div>
</header>
${gameBlock(story, game, { notes, root: '../../' })}
</article>`,
)}
</section>`;

const ownNotes = (story, notes) => template`<section class="own" aria-labelledby="notes">
<h2 id="notes">Elias’ Notes</h2>
<div class="own__text">
${story.notes.map((text) => template`<p>${notes.text(text)}</p>\n`)}
</div>
</section>`;

const letter = (i) => (i < 26 ? String.fromCharCode(97 + i) : i + 1);
const sources = (list) => template`<section class="end" aria-labelledby="sources">
<h2 id="sources">Sources</h2>
<ol class="sources">
${list.map(
  ({
    number,
    uses,
    title,
    author: who,
    publisher,
    year,
    url,
  }) => template`<li id="source-${number}" value="${number}">
${who && `${plain(who)}, `}<cite>${url ? template`<a href="${url}" rel="noopener">${plain(title)}</a>` : plain(title)}</cite>${[publisher && plain(publisher), year].filter(Boolean).map((part) => `, ${part}`)}.
<span class="sources__back">${Array.from({ length: uses }, (_, i) => template`<a href="#mark-${number}-${i + 1}" role="doc-backlink" aria-label="Back to the text, source ${number}, place ${i + 1}">${uses > 1 ? letter(i) : '↑'}</a> `)}</span>
</li>
`,
)}</ol>
</section>`;

const photographs = (
  photos,
) => template`<section class="end end--photos" aria-labelledby="photographs">
<h2 id="photographs">Photographs</h2>
<ul class="sources" role="list">
${photos.map(
  ({
    caption,
    credit,
    licence,
    licenceUrl,
    source,
  }) => template`<li>${source ? template`<a href="${source}" rel="noopener">${plain(caption)}</a>` : plain(caption)} ${plain(credit)}. ${licenceUrl ? template`<a href="${licenceUrl}" rel="license noopener">${licence}</a>` : licence}.</li>
`,
)}</ul>
</section>`;

const onward = (next) => template`<nav class="next" aria-label="Next story">
<a href="../${next.slug}/"><span class="next__label">Next story</span> <span class="next__name">${plain(next.name)}</span> <span class="next__tagline">${plain(next.tagline)}</span></a>
</nav>`;

const cited = ({ title, author: who, publisher, year, url }) => ({
  '@type': 'CreativeWork',
  name: title,
  ...(who && { author: who }),
  ...(publisher && { publisher }),
  ...(year && { datePublished: String(year) }),
  ...(url && { url }),
});

export function storyPage(story, next, site) {
  const notes = createNotes(story.sources, story.slug);
  const photoOf = (id) => {
    const photo = story.photos.find((p) => p.id === id);
    if (!photo) throw new Error(`${story.slug}: no photo ${id}`);
    return photo;
  };
  const faces = new Set(story.people.map(({ photo }) => photo));
  const free = story.photos.filter((photo) => !faces.has(photo.id) && photo !== story.cover);
  const path = `stories/${story.slug}/`;
  const name = plain(story.name);
  const description = `${plain(story.tagline)} The story of the ${name}, and its famous games to play through on the board.`;
  const share = site.share(story);

  // Order matters: the source marks are numbered as the page is written
  const head = opener(story, story.cover, notes);
  const parts = [];
  const tell = (id) => {
    for (const section of story.sections.filter((s) => s.id === id)) {
      parts.push(chapter(section, { notes, story, photo: free.shift(), first: id === 'origin' }));
    }
  };
  parts.push(steps(story));
  tell('origin');
  tell('name');
  if (story.people.length) parts.push(people(story, notes, photoOf));
  tell('idea');
  if (story.variations.length) parts.push(variations(story, notes));
  if (story.games.length) parts.push(games(story, notes));
  if (story.notes) parts.push(ownNotes(story, notes));

  return document(
    {
      kind: 'story',
      diagrams: true,
      root: '../../',
      back: `../../${boardLink(story.line)}`,
      path,
      type: 'article',
      title: `${name}: the story of the opening | Arcline`,
      heading: `${name}. ${SERIES} by ${PERSON.name}.`,
      description,
      image: share,
      data: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: `${name}: the story of the opening`,
        description,
        url: site.url + path,
        mainEntityOfPage: site.url + path,
        image: site.url + share.url,
        inLanguage: 'en-GB',
        author,
        publisher: author,
        about: { '@type': 'Thing', name, ...(story.also && { alternateName: story.also }) },
        isPartOf: { '@type': 'CreativeWorkSeries', name: SERIES, url: `${site.url}stories/` },
        citation: story.sources.map(cited),
      },
      body: template`<article>
${head}
${parts}
<div class="ends">
${sources(notes.list())}
${story.photos.length > 0 && photographs(story.photos)}
</div>
</article>
${next && onward(next)}`,
    },
    site,
  );
}
