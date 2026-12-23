/** Checks a story from content/stories/ and works out everything the pages need to know about it. */
import { webLink } from './html.js';
import { placement, readLine, replay, shared, shot } from './line.js';
import { plain } from './prose.js';

const FEWEST = 4; // pictures of the first moves

const need = (story, fields) => {
  for (const field of fields) {
    if (!story[field]) throw new Error(`${story.slug || 'story'}: ${field} is missing`);
  }
};
const position = (line, ply) => replay(line, ply).fen().split(' ').slice(0, 3).join(' ');

/** First ply at which a game reaches the position of the opening, whatever the order of the moves. */
function entry(line, opening) {
  const goal = position(opening, opening.length);
  for (let ply = 0; ply <= Math.min(line.length, 24); ply++) {
    if (position(line, ply) === goal) return { start: ply, arrives: true };
  }
  return { start: Math.min(line.length, opening.length), arrives: false };
}

function readGame(story, game, index) {
  const line = readLine(game.moves);
  const moments = [...(game.moments || [])].sort((a, b) => a.ply - b.ply);
  for (const { ply } of moments) {
    if (!(ply >= 1 && ply <= line.length)) {
      throw new Error(`${story.slug}: ${game.title} has no move ${ply}`);
    }
  }
  const { start, arrives } = entry(line, story.line);
  return {
    ...game,
    id: `game-${index + 1}`,
    line,
    start,
    arrives,
    placement: placement(line, start),
    result: game.result.replace(/-/g, '–').replace(/1\/2/g, '½'),
    moments: moments.map((moment) => ({ ...moment, ...shot(line, moment.ply) })),
  };
}

function readVariation(story, variation, index) {
  const line = readLine(variation.moves);
  const from = shared(line, story.line);
  return { ...variation, id: `line-${index + 1}`, line, from, shot: shot(line, line.length) };
}

/** The first moves, one picture each. A very short opening goes on with one of its variations. */
function firstMoves({ line, variations }) {
  const longer = variations.find((each) => each.from === line.length && each.line.length >= FEWEST);
  const shown = line.length < FEWEST && longer ? longer.line.slice(0, FEWEST) : line;
  return shown.map((_, i) => ({ ...shot(shown, i + 1), so: shown.slice(0, i + 1) }));
}

/** Raw content → story with lines, positions, photos by id and a sortable year. */
export function readStory(data) {
  need(data, ['slug', 'name', 'eco', 'moves', 'tagline', 'lead', 'sections', 'sources']);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.slug)) throw new Error(`Odd slug: ${data.slug}`);
  const story = { ...data, line: readLine(data.moves), photos: data.photos || [] };
  story.sources.forEach(({ url }) => url && webLink(url));
  story.photos.forEach(({ source, licenceUrl }) =>
    [source, licenceUrl].forEach((u) => u && webLink(u)),
  );
  story.placement = placement(story.line, story.line.length);
  story.variations = (data.variations || []).map((v, i) => readVariation(story, v, i));
  story.steps = firstMoves(story);
  story.games = (data.games || []).map((g, i) => readGame(story, g, i));
  story.people = data.people || [];
  // The large photograph: one that does not stand beside a person further down, if there is one
  const faces = new Set(story.people.map(({ photo }) => photo));
  story.cover = story.photos.find(({ id }) => !faces.has(id)) || story.photos[0] || null;
  story.notes = data.notes && data.notes.length ? data.notes : null;
  story.order = Number(/\d{3,4}/.exec(data.year)?.[0]) || 9999;
  return story;
}

/** All stories in the order of their history. */
export const readStories = (list) =>
  list.map(readStory).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

/** What the main page needs to link to a story: assets/stories-….json */
export const storyList = (stories) =>
  stories.map(({ slug, name, eco, line, names }) => ({
    slug,
    name: plain(name),
    eco,
    moves: line.join(' '),
    names: names || [name],
    url: `stories/${slug}/`,
  }));
