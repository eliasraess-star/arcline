/**
 * The interface:  node test/ui.test.js
 *
 * First the wording, without a page. Then the real interface in Chromium with a stand-in for board and
 * chess, so it needs no WebGL and takes a few seconds.
 */
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import {
  dateText,
  isMostPlayed,
  looksLikeGame,
  moveAloud,
  positionAloud,
  routeAloud,
  scoreText,
  searchedLetters,
  shareText,
  storyFor,
} from '../src/ui/wording.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (name) => readFileSync(path.join(ROOT, name), 'utf8');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

let failed = 0;
async function test(title, run) {
  const began = performance.now();
  try {
    await run();
    console.log(`ok      ${title}  ${(performance.now() - began).toFixed(0)} ms`);
  } catch (error) {
    failed++;
    console.log(`FAILED  ${title}\n${error.stack || error}`);
  }
}

/* --- Wording --- */
await test('Shares are short and never pretend to be nothing', () => {
  assert.deepEqual(
    [0.434, 0.03, 0.0099, 0, null, undefined].map(shareText),
    ['43 %', '3 %', '<1 %', '<1 %', '', ''].map((text) => text.replace(' ', '\u00a0')),
  );
});
await test('A path says the same to a screen reader as colour, line and star do to the eye', () => {
  const route = { index: 0, san: 'd6', label: 'Modern', name: 'Sicilian Defense: Modern' };
  assert.equal(
    routeAloud({ ...route, kind: 'played', share: 0.43, engine: true }),
    "Play d6, Sicilian Defense: Modern, most played, 43 percent, Stockfish's choice",
  );
  assert.equal(
    routeAloud({ ...route, index: 4, kind: 'theory', share: 0.002 }),
    'Play d6, Sicilian Defense: Modern, hardly played, under 1 percent',
  );
  assert.equal(routeAloud({ index: 1, san: 'h6', name: '', label: '', kind: 'played' }), 'Play h6');
  assert(!isMostPlayed({ index: 0, kind: 'theory' }), 'without games nothing is the most played');
});
await test('Moves, scores and dates', () => {
  const line = ['e4', 'c5', 'Nf3'];
  assert.deepEqual([moveAloud(line, 1), moveAloud(line, 2)], ['1... c5', '2. Nf3']);
  assert.deepEqual(
    [{ cp: 31 }, { cp: -120 }, { cp: 2 }, { mate: 3 }, { mate: -2 }, { mate: 0 }].map(scoreText),
    ['+0.3', '\u22121.2', '0.0', 'M3', '\u2212M2', ''],
  );
  assert.deepEqual(['2026-12-23', '2026-01-02T10:00:00Z', '', null, '2026-13-01'].map(dateText), [
    '23\u00a0Dec\u00a02026',
    '2\u00a0Jan\u00a02026',
    '',
    '',
    '',
  ]);
});
await test('The position in words', () => {
  const { white, black, turn } = positionAloud(START);
  assert.equal(
    white,
    'king e1, queen d1, rooks a1 h1, bishops c1 f1, knights b1 g1, pawns a2 b2 c2 d2 e2 f2 g2 h2',
  );
  assert(black.startsWith('king e8, queen d8, rooks a8 h8'), black);
  assert.equal(turn, 'White to move');
  assert.deepEqual(positionAloud('8/8/4k3/8/8/4K3/7p/8 b - - 0 1'), {
    white: 'king e3',
    black: 'king e6, pawn h2',
    turn: 'Black to move',
  });
});
await test('A game is told apart from a name', () => {
  for (const text of ['1. e4', 'e4 e5', '[Event "x"]', '#e4.e5', 'O-O', 'My game: 1. d4 Nf6']) {
    assert(looksLikeGame(text), text);
  }
  for (const text of ['Ruy Lopez', 'B90', 'E4', 'najdorf', 'c30 gambit']) {
    assert(!looksLikeGame(text), text);
  }
});
await test('Searched letters are marked at the start of words', () => {
  const marked = (name, ...words) =>
    [...name].filter((_, i) => searchedLetters(name, words)[i]).join('');
  assert.equal(marked("Queen's Gambit", 'queens', 'gam'), "Queen'sGam");
  assert.equal(marked('Göring Gambit', 'gor'), 'Gör');
  assert.equal(marked('Nimzo-Indian', 'indian'), 'Indian');
  assert.equal(marked('Sicilian', 'cil'), 'cil');
});
await test('The closest story wins, and only whole names count', () => {
  const stories = [
    { name: 'Sicilian Defense', names: ['Sicilian Defense'] },
    { name: 'Najdorf', names: ['Sicilian Defense: Najdorf Variation'] },
  ];
  const found = (name) => (storyFor(stories, name) || {}).name;
  assert.equal(found('Sicilian Defense: Najdorf Variation, English Attack'), 'Najdorf');
  assert.equal(found('Sicilian Defense: Open'), 'Sicilian Defense');
  assert.equal(found('Sicilian Defense Deferred'), undefined);
});

/* --- Rules for the files --- */
const styles = readdirSync(path.join(ROOT, 'src/ui/css'));
const scripts = readdirSync(path.join(ROOT, 'src/ui')).filter((name) => name.endsWith('.js'));
await test('No style attributes, which the security policy of the site forbids', () => {
  for (const name of ['src/index.html', ...scripts.map((script) => `src/ui/${script}`)]) {
    assert(!/\sstyle=["'`]/.test(read(name)), name);
  }
});
await test('Every style sheet is part of the page', () => {
  const index = read('src/ui/index.css');
  for (const name of styles) assert(index.includes(`./css/${name}`), name);
});
await test('Text colours have a contrast of at least 4.5 to 1', () => {
  const css = read('src/ui/css/base.css');
  const colour = (name) => new RegExp(`--${name}: #([0-9a-f]{6})`).exec(css)[1];
  const light = (hex) => {
    const [r, g, b] = [0, 2, 4]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [low, high] = [light(colour(a)), light(colour(b))].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  for (const name of ['ink', 'soft', 'faint']) assert(contrast(name, 'paper') >= 4.5, name);
  assert(contrast('paper', 'bg') >= 4.5);
  assert(contrast('star', 'paper') >= 3, 'the star is a sign, 3 to 1 is enough');
});

/* --- The interface with a stand-in for everything else --- */
const ROUTES = [
  ['d6', 0.43, 'Modern Variations'],
  ['Nc6', 0.22, 'Old Sicilian'],
  ['e6', 0.14, 'French Variation'],
  ['g6', 0.05, 'Hyperaccelerated Dragon'],
  ['Nf6', 0.03, 'Nimzowitsch Variation'],
  ['a6', 0.02, "O'Kelly Variation"],
  ['f5', 0.004, 'Brussels Gambit'],
].map(([san, share, label], index) => ({
  index,
  san,
  share,
  label,
  name: `Sicilian Defense: ${label}`,
  kind: share < 0.01 ? 'theory' : 'played',
  engine: san === 'a6',
}));
const VIEW = {
  eco: 'B27',
  name: 'Sicilian Defense',
  soft: false,
  note: '',
  line: ['e4', 'c5', 'Nf3'],
  ply: 3,
  fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
  routes: ROUTES,
  stops: [{ ply: 3, name: 'Sicilian Defense', eco: 'B27', current: true }],
  canBack: true,
  canForward: false,
  engine: true,
  engineState: 'ready',
  ratings: [{ grade: 'best', score: { cp: 30 } }, null, { grade: 'best', score: { cp: 30 } }],
  grades: [],
  foe: 0,
  side: 'w',
  sound: true,
  flat: false,
  design: 'walnut',
};
const STORIES = [
  { slug: 'sicilian', name: 'Sicilian Defense', names: ['Sicilian Defense'], url: 'stories/s/' },
  { slug: 'ruy-lopez', name: 'Ruy Lopez', names: ['Ruy Lopez'], url: 'stories/r/' },
];
const JOURNEY = { rating: 657, best: 718, goal: 1300, date: '2026-12-23' };

/** Runs in the page. */
function begin({ view, stories, journey }) {
  const calls = [];
  const note =
    (name, result) =>
    (...args) => {
      calls.push([name, ...args]);
      return result;
    };
  const names =
    'play hover back forward random flip reset line open better white engine foe sound view design postcard';
  const actions = Object.fromEntries(names.split(' ').map((name) => [name, note(name)]));
  actions.jump = note('jump', Promise.resolve(true));
  actions.paste = (text) => {
    calls.push(['paste', text]);
    if (text.includes('broken')) {
      window.ui.say('Move 2 is not possible.', { tone: 'problem' });
      return false;
    }
    if (text.includes('half')) window.ui.say('Read up to move 4.');
    return /e4/.test(text);
  };
  const ui = window.UI.create({
    board: document.querySelector('#board'),
    card: document.querySelector('#card'),
    designs: [
      { id: 'walnut', name: 'Walnut', colours: ['#dcb', '#643', '#321'] },
      { id: 'slate', name: 'Slate', colours: ['#ddc', '#567', '#234'] },
    ],
    lines: [{ name: 'Italian Game' }, { name: 'Ruy Lopez' }, { name: 'London System' }],
    search: (text) =>
      'ruy lopez'.startsWith(text) ? [{ eco: 'C60', name: 'Ruy Lopez', moves: ['e4', 'e5'] }] : [],
    web: true,
    actions,
    journey: async () => journey,
    stories: async () => stories,
  });
  Object.assign(window, { ui, calls, view });
  ui.render(view);
  document.body.classList.remove('is-loading');
  document.body.classList.add('is-keys');
}

const bundle = async (entry, contents) =>
  (
    await esbuild.build({
      absWorkingDir: ROOT,
      bundle: true,
      write: false,
      charset: 'utf8',
      logLevel: 'error',
      ...(contents
        ? { stdin: { contents, resolveDir: path.join(ROOT, 'src/ui') }, format: 'iife' }
        : { entryPoints: [entry], loader: { '.woff2': 'dataurl' } }),
    })
  ).outputFiles[0].text;
const script = await bundle(
  '',
  "import {UI} from './ui.js'; import {startProblem} from './start.js'; Object.assign(window,{UI,startProblem});",
);
const css = await bundle('src/ui/index.css');
const html = read('src/index.html')
  .replace(/<meta http-equiv[^>]+>/, '')
  .replace('{{styles}}', () => `<style>${css}</style>`)
  .replace('{{scripts}}', () => `<script>${script}</script>`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
/** A fresh page for every test, so none depends on another. */
async function withPage(run, { width = 1280, height = 800, phone = false, known = true } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.setDefaultTimeout(10000);
  await page.route('**/*', (route) =>
    route.request().url() === 'http://arcline.test/'
      ? route.fulfill({ contentType: 'text/html', body: html })
      : route.abort(),
  );
  if (known) await page.addInitScript(() => localStorage.setItem('arcline-intro', 'seen'));
  await page.goto('http://arcline.test/');
  await page.evaluate(begin, { view: VIEW, stories: STORIES, journey: JOURNEY });
  await run(page);
  assert.deepEqual(errors, []);
  await context.close();
}
const focused = (page) =>
  page.evaluate(() => {
    const node = document.activeElement;
    return node.getAttribute('aria-label') || node.textContent.trim();
  });
const calls = (page) => page.evaluate(() => window.calls);
const last = async (page) => (await calls(page)).filter(([name]) => name !== 'hover').pop();
const on = (title, run, options) => test(title, () => withPage(run, options));

await on(
  'Paths in the card: Stockfish\u2019s choice is always there, the rest on request',
  async (page) => {
    const rows = () => page.locator('.route:visible .route__san').allTextContents();
    assert.deepEqual(await rows(), ['d6', 'Nc6', 'e6', 'g6', 'a6']);
    await page.click('.route:visible >> nth=4');
    assert.deepEqual(await last(page), ['play', 5], 'the row plays its own path');
    await page.click('text=2 more');
    assert.equal((await rows()).length, 7);
    assert.match(await page.getAttribute('.route >> nth=6', 'class'), /route--rare/);
    await page.evaluate(() => window.ui.hover(5));
    assert.match(await page.getAttribute('.route >> nth=5', 'class'), /is-hover/);
  },
);

await on('Menu: arrows, Enter and Escape, with the focus back where it was', async (page) => {
  const openings = '.icon-btn[aria-label="Openings"]';
  await page.focus(openings);
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'Search or paste a game');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.deepEqual(await last(page), ['line', 2], 'his picks are not in the list above');
  assert.equal(await focused(page), 'Openings');
  await page.keyboard.press('Enter');
  await page.keyboard.type('ruy');
  await page.keyboard.press('Enter');
  assert.deepEqual(await last(page), ['open', ['e4', 'e5']]);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.menu').isVisible(), false);
  assert.equal(await focused(page), 'Openings');
});

await on('Menu: a broken game is explained beside the field', async (page) => {
  await page.click('.icon-btn[aria-label="Openings"]');
  await page.fill('.menu__field', '1. e4 broken');
  await page.keyboard.press('Enter');
  assert.equal(await page.textContent('.menu__status'), 'Move 2 is not possible.');
  assert(await page.locator('.menu').isVisible());
  await page.fill('.menu__field', 'zzz');
  assert.equal(await page.textContent('.menu__status'), 'Nothing found');
  await page.fill('.menu__field', '1. e4 half');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.menu').isVisible(), false);
  assert.equal(await page.innerText('.message'), 'Read up to move 4.');
});

await on('Elias\u2019 Picks: both openings, the road to 1300 and the ways to him', async (page) => {
  await page.click('.icon-btn[aria-label="Openings"]');
  await page.waitForSelector('.road__meter[role=meter]');
  assert.deepEqual(await page.locator('.pick__name').allTextContents(), [
    'Ruy Lopez',
    'Caro-Kann Defense',
  ]);
  assert.equal(await page.getAttribute('.road__meter', 'aria-valuetext'), '657 of 1300, best 718');
  assert.match(await page.textContent('.road__note'), /23\sDec\s2026/);
  await page.waitForSelector('.menu__stories:visible');
  assert.equal(
    await page.locator('.pick .text-link:visible').count(),
    1,
    'only stories that exist',
  );
  const links = await page
    .locator('.picks a[target=_blank]')
    .evaluateAll((all) => all.map((link) => link.href));
  assert.deepEqual(links, [
    'https://www.chess.com/member/elias-raess',
    'https://www.linkedin.com/in/elias-raess',
  ]);
  await page.click('.pick__play >> nth=1');
  assert.deepEqual(await last(page), ['open', ['e4', 'c6', 'd4', 'd5'], { side: 'b' }]);
});

await on('The card leads to the story of the opening', async (page) => {
  await page.waitForSelector('.card__story:visible');
  assert.match(await page.getAttribute('.card__story', 'href'), /stories\/s\/$/);
  await page.evaluate(() => window.ui.render({ ...window.view, name: 'Dutch Defense' }));
  assert.equal(await page.locator('.card__story').isVisible(), false);
});

await on('About opens from the name, Tab past the end closes it', async (page) => {
  await page.click('.title__by');
  assert(await page.locator('.about').isVisible());
  const text = await page.innerText('.about');
  assert(!/@/.test(text), 'no e-mail address');
  await page.locator('.about a').last().focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.about').isVisible(), false);
  assert.equal(await focused(page), 'by Elias Raess');
});

await on('Settings: view, wood and sound, with the keyboard as well', async (page) => {
  const settings = '.icon-btn[aria-label="Settings"]';
  await page.click(settings);
  assert(await page.locator('#settings').isVisible());
  assert(await page.getByRole('radio', { name: '3D' }).isChecked());
  assert(await page.getByRole('radio', { name: 'Walnut' }).isChecked());
  await page.click('.choice__option:has-text("Slate")');
  assert.deepEqual(await last(page), ['design', 'slate']);
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await last(page), ['design', 'walnut'], 'arrow keys go round');
  await page.click('.choice__option:has-text("2D")');
  assert.deepEqual(await last(page), ['view', '2d']);
  await page.click('#settings .about__row:has-text("Sound")');
  assert.deepEqual(await last(page), ['sound']);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#settings').isVisible(), false);
  assert.equal(await focused(page), 'Settings');
  await page.click(settings);
  await page.click('#settings .about__row:has-text("About")');
  assert(await page.locator('#about').isVisible());
  assert.equal(await page.locator('#settings').isVisible(), false);
});

await on(
  'Promotion: keyboard, letters, Escape, a click elsewhere and a new position',
  async (page) => {
    const ask = () =>
      page.evaluate(() => {
        window.answer = undefined;
        const request = { color: 'w', square: 'b8', x: 5, y: 30 };
        window.ui.promote(request).then((piece) => (window.answer = piece));
      });
    const answer = () => page.evaluate(() => window.answer);
    await page.focus('.icon-btn[aria-label="Openings"]');
    await ask();
    assert.equal(await focused(page), 'Queen');
    const box = await page.locator('.promotion').boundingBox();
    assert(box.x >= 0 && box.y >= 0, 'stays inside the window');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.equal(await answer(), 'r');
    assert.equal(await focused(page), 'Openings');
    await ask();
    await page.keyboard.press('n');
    assert.equal(await answer(), 'n');
    await ask();
    await page.keyboard.press('Escape');
    assert.equal(await answer(), null);
    await ask();
    await page.mouse.click(400, 400);
    assert.equal(await answer(), null);
    await ask();
    assert(await page.evaluate(() => window.ui.isOpen()));
    await page.evaluate(() => window.ui.promote(null));
    assert.equal(await answer(), null);
    await ask();
    await page.click('.promotion__piece >> nth=2');
    assert.equal(await answer(), 'b');
    assert.equal(await page.locator('.promotion').count(), 0);
  },
);

await on('Messages are announced, can act and can be sent away', async (page) => {
  await page.evaluate(() =>
    window.ui.say('Stockfish did not start.', {
      tone: 'problem',
      action: { label: 'Try again', run: () => window.calls.push(['again']) },
    }),
  );
  assert.equal(await page.getAttribute('.messages', 'aria-live'), 'assertive');
  await page.click('.message__action');
  assert.deepEqual(await last(page), ['again']);
  assert.equal(await page.locator('.message').count(), 0);
  await page.evaluate(() => window.ui.say('Link copied.'));
  await page.click('.message__close');
  assert.equal(await page.locator('.message').count(), 0);
});

await on(
  'Introduction: four notes, no stolen focus, only once, again from the settings',
  async (page) => {
    await page.evaluate(() => window.ui.intro());
    await page.waitForSelector('.intro:visible');
    assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    assert.match(await page.textContent('.intro__count'), /1 of 4/);
    await page.evaluate(() => window.ui.render({ ...window.view, ply: 2 }));
    assert.match(await page.textContent('.intro__count'), /2 of 4/, 'a move leads on');
    await page.click('.intro__next');
    await page.click('.icon-btn[aria-label="Openings"]');
    await page.waitForSelector('.intro', { state: 'hidden' });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.intro__count:text("4 of 4")');
    await page.click('.intro__next');
    assert.equal(await page.locator('.intro').isVisible(), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('arcline-intro')), 'seen');
    await page.click('.icon-btn[aria-label="Settings"]');
    await page.click('.about__row:has-text("Introduction")');
    assert.equal(await focused(page), 'Next');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.intro').isVisible(), false);
  },
  { known: false },
);

await on('Hints: at once with the mouse, after a long press with a finger', async (page) => {
  const tip = page.locator('.tip');
  await page.hover('.icon-btn[aria-label="Openings"]');
  await tip.waitFor({ state: 'visible' });
  assert.match(await tip.textContent(), /Openings/);
  await page.mouse.move(5, 400);
  await tip.waitFor({ state: 'hidden' });
  const press = (time) =>
    page.evaluate(async (time) => {
      const node = document.querySelector('.icon-btn[aria-label^="Turn"]');
      const finger = { pointerType: 'touch', bubbles: true };
      node.dispatchEvent(new PointerEvent('pointerdown', finger));
      await new Promise((done) => setTimeout(done, time));
      node.dispatchEvent(new PointerEvent('pointerup', finger));
      node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    }, time);
  await press(500);
  assert.equal(await tip.textContent(), 'Turn the board around');
  assert.equal(await last(page), undefined, 'a long press only asks');
  await press(20);
  assert.deepEqual(await last(page), ['flip']);
});

await on('Waiting is shown without moving anything', async (page) => {
  const height = () => page.evaluate(() => document.querySelector('#card').offsetHeight);
  const before = await height();
  await page.evaluate(() =>
    window.ui.rate({ ...window.view, ratings: [], engineState: 'loading', foe: 2, thinking: true }),
  );
  assert.equal(await page.textContent('.verdict__wait'), 'Loading Stockfish');
  assert.equal(await height(), before);
  assert.equal(
    await page.getAttribute('.icon-btn >> nth=6', 'aria-label'),
    'Opponent: level 2 of 3, plays Black',
  );
});

for (const [width, height] of [
  [320, 640],
  [390, 844],
]) {
  await on(
    `Phone ${width} \u00d7 ${height}: nothing sideways, the first five symbols in reach`,
    async (page) => {
      const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.equal(await wide(), 0);
      const first = await page.locator('.tools .icon-btn').evaluateAll((all) =>
        all.slice(0, 5).map((node) => {
          const box = node.getBoundingClientRect();
          return box.bottom <= innerHeight && box.width >= 44 && box.height >= 44;
        }),
      );
      assert.deepEqual(first, [true, true, true, true, true]);
      for (const opener of ['.icon-btn[aria-label="Openings"]', '.title__by']) {
        await page.tap(opener);
        assert.equal(await wide(), 0);
        await page.locator('.sheet__close:visible').tap();
      }
    },
    { width, height, phone: true },
  );
}

await on('A failed start says one sentence and offers one way on', async (page) => {
  await page.evaluate(() => window.startProblem('data'));
  assert.equal(await focused(page), 'Try again');
  assert.match(await page.innerText('.start-problem'), /check your connection/);
  assert.equal(await page.locator('#app').isVisible(), false);
});

await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
