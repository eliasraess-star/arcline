// What paths mean and where their labels sit: node test/board-signs.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { BRASS, VERMILION } from '../src/board/colours.js';
import { inWords, labelled, lookOf } from '../src/board/meaning.js';
import { HOPELESS, SEATS, boxAt, chooseSeat, overlap, placeIn } from '../src/board/seats.js';

const routes = [
  { index: 0, san: 'd6', label: 'Main line', share: 0.44, kind: 'played', engine: false },
  { index: 1, san: 'Nc6', label: 'Old Sicilian', share: 0.31, kind: 'played', engine: true },
  { index: 2, san: 'g6', label: 'Dragon', share: 0.02, kind: 'played', engine: false },
  { index: 3, san: 'b6', label: 'Katalimov', share: 0.001, kind: 'theory', engine: false },
];

test('vermilion is for the most played move alone', () => {
  const colours = routes.map((r) => lookOf(r, routes).colour);
  assert.deepEqual(colours, [VERMILION, BRASS, BRASS, BRASS]);
});

test('without counted games nothing is the most played move', () => {
  const unknown = [{ index: 0, san: 'e4', share: null, kind: 'theory', engine: true }];
  assert.equal(lookOf(unknown[0], unknown).colour, BRASS);
  assert.doesNotMatch(inWords(unknown[0], unknown), /most played|%/);
});

test('the more a move is played, the stronger its path', () => {
  const looks = routes.slice(0, 3).map((r) => lookOf(r, routes));
  assert.ok(looks[0].radius > looks[1].radius && looks[1].radius > looks[2].radius);
  assert.ok(looks[1].opacity > looks[2].opacity);
  // The colour alone does not make a path stronger: 31 % looks almost like 44 %
  assert.ok(looks[1].radius / looks[0].radius > 0.8);
});

test('named but hardly ever played: dotted', () => {
  assert.deepEqual(
    routes.map((r) => lookOf(r, routes).dotted),
    [false, false, false, true],
  );
});

test('in words', () => {
  const words = routes.map((r) => inWords(r, routes));
  assert.equal(words[0], 'Play d6, Main line, most played, 44 % of games');
  assert.equal(words[1], "Play Nc6, Old Sicilian, 31 % of games, Stockfish's first choice");
  assert.equal(words[3], 'Play b6, Katalimov, hardly ever played');
});

test("Stockfish's choice always gets a label", () => {
  const last = routes.map((r) => ({ ...r, engine: r.san === 'b6' }));
  assert.deepEqual(
    labelled(last, 2).map((r) => r.san),
    ['d6', 'Nc6', 'b6'],
  );
  assert.deepEqual(labelled(last, 0), []);
});

/* Labels: an arc straight up from (200, 300), `length` pixels long */
const w = 34;
const h = 20;
const view = { w: 390, h: 520, pad: 12 };
const nothing = { targets: [], heads: [], labels: [], blocked: [], free: [], view };
const upwards = (length) => (t) => ({ x: 200, y: 300 - t * length });
function sit(length, more = {}) {
  const at = upwards(length);
  const path = Array.from({ length: 11 }, (_, i) => at(0.2 + i * 0.08));
  const best = chooseSeat({ at, w, h, path, ...nothing, ...more });
  return { ...best, box: boxAt(placeIn(best.seat, at, w, h), w, h), path };
}
const hidden = ({ box, path }) =>
  path.filter(({ x, y }) => overlap(box, [x, y, x, y])).length / path.length;

test('a long arc carries its label on top', () => {
  const { seat } = sit(180);
  assert.deepEqual(seat, { t: 0.5, side: [0, 0] });
});

test('a short arc on a phone stays visible, its label moves beside it', () => {
  const place = sit(38);
  assert.notDeepEqual(place.seat.side, [0, 0]);
  assert.equal(hidden(place), 0);
});

test('labels keep off heads, other labels and the ends of other arcs', () => {
  const heads = [{ x: 200, y: 210, r: 10 }];
  assert.equal(overlap(sit(180, { heads }).box, [190, 200, 210, 220]), false);
  const right = [207, 200, 260, 330];
  assert.ok(sit(38, { labels: [right] }).box[2] < 200);
  assert.ok(sit(38, { targets: [{ x: 230, y: 275 }] }).box[2] < 200);
});

test('nowhere to go: better no label', () => {
  assert.ok(sit(60, { blocked: [[0, 0, 390, 520]] }).cost > HOPELESS);
  assert.ok(sit(60, { free: SEATS.map((s) => placeIn(s, upwards(60), w, h)) }).cost > HOPELESS);
});

test('a small change does not make a label jump', () => {
  const current = sit(38).seat;
  assert.equal(sit(44, { current }).seat, current);
});
