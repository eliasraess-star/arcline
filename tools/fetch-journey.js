/**
 * Refreshes public/journey.json, the rating shown under «Road to 1300 Elo»:  node tools/fetch-journey.js
 *
 * The publishing workflow runs it before the build, twice a day. So visitors never contact
 * Chess.com, and the build itself needs no network. If Chess.com does not answer, the last known
 * rating stays: the one on the live site, or the one in the repository. It never fails.
 *
 * On GitHub it also reports whether the live site already shows this rating (output `changed`).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = path.resolve(import.meta.dirname, '../public/journey.json');
const PLAYER = 'elias-raess';
const PROFILE = `https://www.chess.com/member/${PLAYER}`;
const STATS = `https://api.chess.com/pub/player/${PLAYER}/stats`;
const LIVE = 'https://eliasraess-star.github.io/arcline/journey.json';
const GOAL = 1300;

const isRating = (value) => Number.isInteger(value) && value >= 100 && value < 4000;

/**
 * Picks what the site shows out of the answer of Chess.com.
 * @param {object} stats
 * @returns {{rating: number, best: number, goal: number, date: string, profile: string}} date: day of the last rated game
 */
export function toJourney(stats) {
  const { last, best } = stats.chess_rapid;
  if (!isRating(last.rating) || !(last.date > 0)) throw new Error('no rapid rating');
  return {
    rating: last.rating,
    best: isRating(best?.rating) ? Math.max(best.rating, last.rating) : last.rating,
    goal: GOAL,
    date: new Date(last.date * 1000).toISOString().slice(0, 10),
    profile: PROFILE,
  };
}

async function getJson(url) {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`);
  return response.json();
}

/**
 * The best known rating. Every source may be missing.
 * @param {{stats: () => Promise<object>, live: () => Promise<object>, committed: object}} sources
 */
export async function newestJourney({ stats, live, committed }) {
  const shown = await live().catch(() => null);
  const valid = shown && isRating(shown.rating) && /^\d{4}-\d\d-\d\d$/.test(shown.date);
  let journey;
  let note = 'from Chess.com';
  try {
    journey = toJourney(await stats());
  } catch (error) {
    note = `last known, because Chess.com gave no answer: ${error.message}`;
    journey = valid && shown.date >= committed.date ? shown : committed;
  }
  const changed = !valid || Object.keys(journey).some((key) => journey[key] !== shown[key]);
  return { journey, note, changed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { journey, note, changed } = await newestJourney({
    stats: () => getJson(STATS),
    live: () => getJson(LIVE),
    committed: JSON.parse(readFileSync(FILE, 'utf8')),
  });
  writeFileSync(FILE, `${JSON.stringify(journey, null, 2)}\n`);
  console.log(`${journey.rating} on ${journey.date}, best ${journey.best} (${note})`);
  console.log(changed ? 'The live site does not show this yet.' : 'The live site is up to date.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}
