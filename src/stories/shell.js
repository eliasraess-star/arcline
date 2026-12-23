/** What all story pages share: head, masthead, foot. */
import { LOGO, WORDMARK } from '../ui/logo.js';
import { FIGURE_SHEET } from './figures.js';
import { template, json, markup } from './html.js';

export const PERSON = {
  name: 'Elias Raess',
  linkedin: 'https://www.linkedin.com/in/elias-raess',
  github: 'https://github.com/eliasraess-star',
};
export const SERIES = 'Opening Stories';
export const MOTTO = 'Every opening has a story';

export const author = {
  '@type': 'Person',
  name: PERSON.name,
  url: PERSON.linkedin,
  sameAs: [PERSON.linkedin, PERSON.github],
};

const SOURCE = 'https://github.com/eliasraess-star/arcline';

/**
 * @param {object} page
 * @param {string} page.root     way back to the main page, '../' or '../../'
 * @param {string} page.path     address of this page below the site, 'stories/…/'
 * @param {string} page.title    for the tab and for search engines
 * @param {string} page.heading  for link previews
 * @param {object} page.image    {url, width, height, alt} for link previews
 * @param {object} page.data     JSON-LD
 * @param {object} site          {url, policy, icon, style, script, fonts}
 */
export const document = (page, site) => template`<!doctype html>
<!-- Arcline. Copyright 2026 Elias Raess. GPL-3.0-or-later. Source code: ${SOURCE} -->
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${site.policy}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#f4ecdc">
<title>${page.title}</title>
<meta name="description" content="${page.description}">
<meta name="author" content="${PERSON.name}">
<link rel="canonical" href="${site.url}${page.path}">
<meta property="og:type" content="${page.type}">
<meta property="og:site_name" content="Arcline">
<meta property="og:title" content="${page.heading}">
<meta property="og:description" content="${page.description}">
<meta property="og:url" content="${site.url}${page.path}">
<meta property="og:locale" content="en_GB">
<meta property="og:image" content="${site.url}${page.image.url}">
<meta property="og:image:width" content="${page.image.width}">
<meta property="og:image:height" content="${page.image.height}">
<meta property="og:image:alt" content="${page.image.alt}">
<meta name="twitter:card" content="summary_large_image">
${markup(site.icon)}
<link rel="apple-touch-icon" href="${page.root}icons/icon-180.png">
<link rel="manifest" href="${page.root}manifest.webmanifest">
${site.fonts.map((font) => template`<link rel="preload" as="font" type="font/woff2" crossorigin href="${page.root}${font}">\n`)}<link rel="stylesheet" href="${page.root}${site.style}">
<script type="module" src="${page.root}${site.script}"></script>
<script type="application/ld+json">${json(page.data)}</script>
</head>
<body class="${page.kind}">
<a class="skip" href="#content">Skip to the text</a>
${page.diagrams && markup(FIGURE_SHEET)}
${masthead(page)}
<main id="content">
${page.body}
</main>
${foot(page)}
</body>
</html>
`;

const masthead = ({ root, kind }) => template`<header class="masthead">
<a class="brand" href="${root}" aria-label="Arcline by Elias Raess, to the board">${markup(LOGO)}${markup(WORDMARK)}<span class="brand__by">by ${PERSON.name}</span></a>
<nav aria-label="Arcline"><a href="${kind === 'contents' ? './' : '../'}"${kind === 'contents' && markup(' aria-current="page"')}>${SERIES}</a><a href="${root}">The board</a></nav>
</header>`;

const foot = ({ root, back }) => template`<footer class="foot">
<p class="foot__ask"><a href="${PERSON.linkedin}" rel="me noopener">What’s your favourite opening? Let’s connect.</a></p>
<p class="foot__line"><a href="${back || root}">Back to the board</a><span>Arcline by ${PERSON.name}</span></p>
</footer>`;
