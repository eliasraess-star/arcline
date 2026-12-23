/** /stories/: the contents page. One line per opening, in the order of their history. */
import { STORIES_LOGO } from '../ui/logo.js';
import { diagram } from './diagram.js';
import { markup, template } from './html.js';
import { lineText } from './line.js';
import { picture } from './picture.js';
import { plain } from './prose.js';
import { MOTTO, SERIES, author, document } from './shell.js';

const COUNT =
  'No One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen'.split(
    ' ',
  );

/** A photograph, or the opening on the board. The line says all of it already, so neither is read out. */
function view(story, index) {
  if (!story.cover) {
    return template`<div class="entry__view" aria-hidden="true">${markup(diagram(story.placement))}</div>`;
  }
  const sizes = '(max-width: 760px) 84px, 200px';
  const image = picture(story.cover, { root: './', sizes, lazy: index > 2, decorative: true });
  return template`<div class="entry__view">${image}</div>`;
}

const entry = (story, index) =>
  template`<li class="entry">
<p class="entry__year">${story.year}</p>
<div class="entry__text">
<h2 class="entry__name"><a href="${story.slug}/">${plain(story.name)}</a></h2>
<p class="entry__tagline">${plain(story.tagline)}</p>
<p class="entry__moves">${lineText(story.line)}</p>
</div>
${view(story, index)}
</li>`;

export function contentsPage(stories, site) {
  const number = COUNT[stories.length] || stories.length;
  const description = `${MOTTO}: where the great chess openings come from, who shaped them, and the famous games to play through on a 3D board.`;
  const path = 'stories/';
  return document(
    {
      kind: 'contents',
      root: '../',
      diagrams: true,
      path,
      type: 'website',
      title: `${SERIES}: ${MOTTO.toLowerCase()} | Arcline`,
      heading: `${SERIES}. ${MOTTO}.`,
      description,
      image: site.share(null),
      data: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: SERIES,
        headline: MOTTO,
        description,
        url: site.url + path,
        inLanguage: 'en-GB',
        author,
        hasPart: stories.map((story) => ({
          '@type': 'Article',
          headline: plain(story.name),
          url: `${site.url}stories/${story.slug}/`,
        })),
      },
      body: template`<header class="cover">
<h1 class="cover__title">${SERIES}</h1>
${markup(STORIES_LOGO)}
<p class="cover__motto">${MOTTO}.</p>
<p class="cover__text">${number} openings in the order of their history: where they come from, who gave them their names, and the games that made them famous. Every game can be played through on the board.</p>
</header>
<ol class="entries" role="list">
${stories.map(entry)}
</ol>`,
    },
    site,
  );
}
