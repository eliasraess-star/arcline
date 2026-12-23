/** The Opening Stories: content/stories/*.js and their photos in public/stories/ */
import assert from 'node:assert';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { allNames, finish, moves, play, ROOT, test } from './chess-helpers.js';

const MAX_SIDE = 1400; // px
const MAX_BYTES = 180 * 1024;
const WORDS = [600, 900];
const LICENCES = /^(Public domain|CC0|CC BY(-SA)? \d\.\d)/;

const folder = path.join(ROOT, 'content/stories');
const files = readdirSync(folder).filter((name) => name.endsWith('.js'));
const stories = await Promise.all(
  files.map(async (name) => ({ name, story: (await import(path.join(folder, name))).default })),
);

/** One check for every story; the title says which story failed */
const eachStory = (title, check) =>
  test(title, () => {
    for (const { name, story } of stories) {
      try {
        check(story, name);
      } catch (error) {
        error.message = `${name}: ${error.message}`;
        throw error;
      }
    }
    return `${stories.length} stories`;
  });

const isText = (value) => typeof value === 'string' && value.trim() === value && value.length > 0;
const isYear = (value) => Number.isInteger(value) && value > 1400 && value < 2100;
const isWebAddress = (value) => isText(value) && new URL(value).protocol === 'https:';
const isUnique = (list) => new Set(list).size === list.length;

/** Everything a visitor reads as running text */
const passages = (story) => [
  story.lead,
  ...story.sections.flatMap(({ body }) => body),
  ...story.people.map(({ text }) => text),
  ...story.variations.map(({ text }) => text),
  ...story.games.flatMap(({ text, moments }) => [text, ...moments.map((moment) => moment.text)]),
];
const headings = (story) => [
  story.tagline,
  ...story.sections.map(({ title }) => title),
  ...story.games.map(({ title }) => title),
  ...story.photos.flatMap(({ alt, caption }) => [alt, caption]),
  ...(story.notes || []),
];
const marks = (text) => [...text.matchAll(/\[([^\]]+)\]/g)].flatMap(([, ids]) => ids.split(/,\s*/));
const countWords = (list) =>
  list
    .join(' ')
    .replace(/\[[^\]]+\]/g, '')
    .split(/\s+/)
    .filter((word) => /[\p{L}\d]/u.test(word)).length;

/** Width and height of a JPEG or PNG, read from its header */
function imageSize(bytes) {
  if (bytes.readUInt32BE(0) === 0x89504e47) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  assert.strictEqual(bytes.readUInt16BE(0), 0xffd8, 'neither JPEG nor PNG');
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes[at + 1];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error('JPEG without a frame');
}

await test('there are stories, each in a file of its own name', () => {
  assert(stories.length > 0);
  for (const { name, story } of stories) assert.strictEqual(`${story.slug}.js`, name);
});

await eachStory('nothing is missing', (story) => {
  for (const key of ['slug', 'name', 'eco', 'moves', 'tagline', 'lead']) {
    assert(isText(story[key]), key);
  }
  assert(isText(story.year) || isYear(story.year), 'year');
  assert.match(story.eco, /^[A-E]\d\d(–[A-E]\d\d)?$/);
  assert(['white', 'black'].includes(story.side), 'side');
  assert(Array.isArray(story.also) && story.also.every(isText), 'also');
  assert.deepStrictEqual(
    story.sections.map(({ id }) => id),
    ['origin', 'name', 'idea'],
  );
  for (const { title, body } of story.sections) {
    assert(isText(title) && body.length > 0 && body.every(isText), title);
  }
  assert(story.people.length >= 2 && story.people.length <= 4, 'two to four people');
  for (const { name, years, text } of story.people) {
    assert(isText(name) && isText(years) && isText(text), name);
  }
  assert(story.variations.length >= 3 && story.variations.length <= 5, 'three to five variations');
  for (const { name, text } of story.variations) assert(isText(name) && isText(text), name);
  assert(story.games.length >= 1 && story.games.length <= 2, 'one or two games');
  for (const { title, white, black, place, year, text } of story.games) {
    assert([title, white, black, place, text].every(isText) && isYear(year), title);
  }
  assert(story.notes === null || (story.notes.length > 0 && story.notes.every(isText)), 'notes');
  assert(story.photos.length <= 3, 'at most three photos');
});

await eachStory('the names belong to the map', ({ names, moves: opening }) => {
  assert(names.length > 0);
  for (const name of names) {
    assert(
      allNames.some((full) => full === name || full.startsWith(`${name}:`)),
      name,
    );
  }
  play(opening);
});

await eachStory('variations are legal and begin with the opening', (story) => {
  for (const { name, moves: line } of story.variations) {
    play(line);
    if (name !== story.name) assert(moves(line).length >= moves(story.moves).length, name);
  }
});

await eachStory('games are legal, and their moments lie inside', ({ games }) => {
  for (const { title, moves: line, moments, result } of games) {
    const game = play(line);
    const length = game.history().length;
    assert.deepStrictEqual(moves(line), game.history(), `${title}: not written as usual`);
    assert(['1-0', '0-1', '1/2-1/2'].includes(result), title);
    if (game.in_checkmate()) assert.strictEqual(result, length % 2 ? '1-0' : '0-1', title);
    assert(moments.length >= 3 && moments.length <= 6, `${title}: three to six moments`);
    const plies = moments.map(({ ply }) => ply);
    assert.deepStrictEqual(
      plies,
      [...new Set(plies)].sort((a, b) => a - b),
      `${title}: moments in order`,
    );
    assert(plies[0] >= 1 && plies.at(-1) <= length, `${title}: ${length} half-moves`);
    assert(moments.every(({ text }) => isText(text)));
  }
});

await eachStory('every source mark has a source, and every source is used', (story) => {
  const ids = story.sources.map(({ id }) => id);
  assert(ids.length >= 3, 'at least three sources');
  assert(isUnique(ids), 'an id appears twice');
  for (const { id, title, publisher, year, url } of story.sources) {
    assert.match(id, /^[a-z\d-]+$/);
    assert(isText(title) && isText(publisher) && isWebAddress(url), id);
    assert(year === undefined || isYear(year), id);
  }
  const used = new Set(passages(story).flatMap(marks));
  for (const { title, sources } of story.games) {
    assert(new Set(sources).size >= 2, `${title}: two sources`);
    for (const id of sources) used.add(id);
  }
  for (const id of used) assert(ids.includes(id), `[${id}] is not in the list`);
  for (const id of ids) assert(used.has(id), `[${id}] is never used`);
  for (const text of headings(story)) assert.deepStrictEqual(marks(text), [], text);
});

await eachStory('photos exist, are small, and say where they come from', ({ photos, people }) => {
  assert(isUnique(photos.map(({ id }) => id)));
  for (const photo of photos) {
    const file = path.join(ROOT, 'public/stories', photo.file);
    assert(existsSync(file), photo.file);
    const bytes = readFileSync(file);
    const { width, height } = photo;
    assert.deepStrictEqual(imageSize(bytes), { width, height }, photo.file);
    assert(Math.max(width, height) <= MAX_SIDE, `${photo.file}: ${width} × ${height}`);
    assert(bytes.length < MAX_BYTES, `${photo.file}: ${bytes.length} bytes`);
    for (const key of ['id', 'alt', 'caption', 'credit']) assert(isText(photo[key]), key);
    assert.match(photo.licence, LICENCES);
    assert(isWebAddress(photo.licenceUrl) && isWebAddress(photo.source), photo.file);
  }
  for (const { name, photo } of people) {
    assert(!photo || photos.some(({ id }) => id === photo), `${name}: no photo «${photo}»`);
  }
});

await test('photos have different file names in all stories', () => {
  const names = stories.flatMap(({ story }) => story.photos.map(({ file }) => path.basename(file)));
  assert(isUnique(names));
  return `${names.length} photos`;
});

await eachStory('the text has the right length and tone', (story) => {
  const words = countWords([...passages(story), ...(story.notes || [])]);
  assert(words >= WORDS[0] && words <= WORDS[1], `${words} words`);
  for (const text of [...passages(story), ...headings(story)]) {
    assert.doesNotMatch(text, /[!—]|\s{2}|\s-\s|["']/u, text);
  }
});

finish();
