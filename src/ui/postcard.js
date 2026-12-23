/** The postcard: 1200 × 1500. The board on top, below it paper with name, moves and postmark. */
import { copyPicture } from './sharing.js';
import { drawStamp } from './stamp.js';

const WIDTH = 1200;
const HEIGHT = 1500;
const BOARD = 1000; // height of the picture
const MARGIN = 76;
const NAME_SIZE = { min: 46, twoLines: 88, oneLine: 104 };
const PAPER = '#f4ecdc';
const INK = '#1c1512';
const SOFT = '#6b5a4c';
const ROUTE = '#ff5b35';
const NIGHT = '#120d09';
const SERIF = 'Newsreader, Georgia, "Times New Roman", serif';
const SANS = '"Instrument Sans", system-ui, sans-serif';
const nameFont = (size) => `italic 400 ${size}px ${SERIF}`;
const sansFont = (size) => `400 ${size}px ${SANS}`;
const STAMP = { x: 1022, y: 1342, radius: 98, turn: -0.21, font: `600 54px ${SANS}` };

/** Waits for the fonts, but not for ever. */
function loadFonts(name, moves, eco) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const load = (font, text) => document.fonts.load(font, text || 'a').catch(() => {});
  return Promise.race([
    Promise.all([
      load(nameFont(80), `${name}Arcline…`),
      load(sansFont(28), `${moves}by Elias Raess…`),
      load(STAMP.font, eco),
    ]),
    new Promise((done) => setTimeout(done, 1500)),
  ]);
}

/* --- Setting the text --- */
const widthOf = (g, text) => g.measureText(text).width;

/** Shortens from the right until the text fits together with «…». */
function shorten(g, text, max) {
  if (widthOf(g, text) <= max) return text;
  const cut = (length) => `${text.slice(0, length).replace(/[\s,:;.-]+$/, '')}…`;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (widthOf(g, cut(middle)) <= max) low = middle;
    else high = middle - 1;
  }
  return cut(low);
}

/** How good a line break after this word is. */
function breakQuality(word) {
  if (word.endsWith(':')) return 1.35;
  if (word.endsWith(',')) return 1.2;
  return /^(with|and|of|the|in|\.\.)$/i.test(word) ? 0.8 : 1;
}

/** The name on one or two lines, as large as possible. */
function setName(g, name, max) {
  const words = name.trim().split(/\s+/);
  const largest = (lines, from) => {
    for (let size = from; size >= NAME_SIZE.min; size -= 2) {
      g.font = nameFont(size);
      if (lines.every((line) => widthOf(g, line) <= max)) return size;
    }
    return 0;
  };
  const single = largest([name], NAME_SIZE.oneLine);
  if (single >= 80 || (words.length < 2 && single)) return { size: single, lines: [name] };

  let best = null;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const size = largest(lines, NAME_SIZE.twoLines);
    if (!size) continue;
    const [first, second] = lines.map((line) => widthOf(g, line));
    const uneven = Math.abs(first - second) / Math.max(first, second);
    const score = size * (1 - 0.15 * uneven) * breakQuality(words[i - 1]);
    if (!best || score > best.score) best = { score, size, lines };
  }
  if (best) return best;

  // Too long even when small: fill the first line and shorten the rest
  g.font = nameFont(NAME_SIZE.min);
  let count = 1;
  while (count < words.length && widthOf(g, words.slice(0, count + 1).join(' ')) <= max) count++;
  const lines = [words.slice(0, count).join(' '), words.slice(count).join(' ')].filter(Boolean);
  return { size: NAME_SIZE.min, lines: lines.map((line) => shorten(g, line, max)) };
}

/** Whole moves («12. Nf3 Nc6») stay together. If two lines are not enough, the first ones go. */
function setMoves(g, moves, max) {
  const units = [];
  for (const word of moves.trim().split(/ +/)) {
    if (!word) continue;
    if (/^\d+\./.test(word) || !units.length) units.push(word);
    else units[units.length - 1] += `\u00a0${word}`;
  }
  const wrap = (list) => {
    const lines = [];
    for (const unit of list) {
      const longer = lines.length ? `${lines[lines.length - 1]}  ${unit}` : unit;
      if (lines.length && widthOf(g, longer) <= max) lines[lines.length - 1] = longer;
      else lines.push(unit);
    }
    return lines;
  };
  let lines = wrap(units);
  for (let i = 1; lines.length > 2 && i < units.length; i++) {
    lines = wrap([`…\u00a0${units[i]}`, ...units.slice(i + 1)]);
  }
  return lines;
}

/**
 * @param {{board: HTMLCanvasElement, name?: string, moves?: string, eco?: string}} content
 * @returns {Promise<HTMLCanvasElement>}
 */
async function draw({ board, name = '', moves = '', eco = '' }) {
  await loadFonts(name, moves, eco);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = NIGHT;
  g.fillRect(0, 0, WIDTH, BOARD);
  if (board && board.width) g.drawImage(board, 0, 0, WIDTH, BOARD);
  g.fillStyle = PAPER;
  g.fillRect(0, BOARD, WIDTH, HEIGHT - BOARD);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';

  // The baseline of the first line follows the size of the name
  const title = setName(g, name, WIDTH - 2 * MARGIN);
  const lineHeight = title.size * 1.06;
  let y = BOARD + 40 + title.size * 0.86;
  g.font = nameFont(title.size);
  g.fillStyle = INK;
  title.lines.forEach((line, i) =>
    g.fillText(line, MARGIN - title.size * 0.02, y + i * lineHeight),
  );
  y += (title.lines.length - 1) * lineHeight;

  const right = eco ? STAMP.x - STAMP.radius - 40 : WIDTH - MARGIN;
  if (moves) {
    g.font = sansFont(28);
    g.fillStyle = SOFT;
    const top = y + Math.max(62, 34 + title.size * 0.42);
    setMoves(g, moves, right - MARGIN).forEach((line, i) => g.fillText(line, MARGIN, top + i * 42));
  }

  g.fillStyle = ROUTE;
  g.fillRect(MARGIN, HEIGHT - 92, right - MARGIN, 2);
  g.font = nameFont(27);
  g.fillStyle = INK;
  g.fillText('Arcline', MARGIN, HEIGHT - 48);
  const after = MARGIN + widthOf(g, 'Arcline') + 14;
  g.font = sansFont(19);
  g.fillStyle = SOFT;
  g.fillText('by Elias Raess', after, HEIGHT - 48);

  if (eco) {
    const stamp = drawStamp(eco, { radius: STAMP.radius, ink: INK, font: STAMP.font });
    g.save();
    g.translate(STAMP.x, STAMP.y);
    g.rotate(STAMP.turn);
    g.globalAlpha = 0.74;
    g.globalCompositeOperation = 'multiply';
    g.drawImage(stamp.canvas, -stamp.size / 2, -stamp.size / 2, stamp.size, stamp.size);
    g.restore();
  }
  return canvas;
}

export const Postcard = { draw, copy: copyPicture };
