/** Everything the interface says about moves, ratings and positions. No page needed, so it is easy to test. */

const NO_BREAK = '\u00a0';
const MINUS = '\u2212';

/** Move number and move, the way they are read aloud: «12. Nf3», «12... Nc6». */
export const moveAloud = (line, index) =>
  `${Math.floor(index / 2) + 1}${index % 2 ? '...' : '.'} ${line[index]}`;

/* --- Ratings --- */
const GRADES = {
  best: { word: 'Best move', sign: '' },
  good: { word: 'Good move', sign: '' },
  inaccuracy: { word: 'Inaccuracy', sign: '?!' },
  mistake: { word: 'Mistake', sign: '?' },
  blunder: { word: 'Blunder', sign: '??' },
};
export const gradeWord = (grade) => (GRADES[grade] ? GRADES[grade].word : '');
export const gradeSign = (grade) => (GRADES[grade] ? GRADES[grade].sign : '');

/** From White's side: +0.3, −1.2, M3, −M3. Nothing when the mate is already on the board. */
export function scoreText({ cp, mate }) {
  if (mate != null) return mate ? `${mate < 0 ? MINUS : ''}M${Math.abs(mate)}` : '';
  const pawns = (Math.abs(cp) / 100).toFixed(1);
  return (Number(pawns) ? (cp < 0 ? MINUS : '+') : '') + pawns;
}

/* --- Paths --- */
/** Share of the games as written in the card: «43 %», «<1 %». Empty without data. */
export function shareText(share) {
  if (share == null) return '';
  return share < 0.01 ? `<1${NO_BREAK}%` : `${Math.round(share * 100)}${NO_BREAK}%`;
}
const shareAloud = (share) =>
  share == null ? '' : share < 0.01 ? 'under 1 percent' : `${Math.round(share * 100)} percent`;

/** The first path is the most played one, unless there are no games to count. */
export const isMostPlayed = (route) =>
  route.index === 0 && route.share !== null && route.kind !== 'theory';

/** One path for screen readers: «Play d6, Modern Variations, most played, 43 percent, Stockfish's choice». */
export function routeAloud(route) {
  return [
    `Play ${route.san}`,
    route.name || route.label,
    isMostPlayed(route) ? 'most played' : route.kind === 'theory' && 'hardly played',
    shareAloud(route.share),
    route.engine && "Stockfish's choice",
  ]
    .filter(Boolean)
    .join(', ');
}

/* --- Position --- */
const PIECES = [
  ['k', 'king', 'king'],
  ['q', 'queen', 'queens'],
  ['r', 'rook', 'rooks'],
  ['b', 'bishop', 'bishops'],
  ['n', 'knight', 'knights'],
  ['p', 'pawn', 'pawns'],
];
export const PIECE_NAMES = Object.fromEntries(PIECES.map(([letter, name]) => [letter, name]));

/**
 * The board in words, from the first two FEN fields.
 * @returns {{white: string, black: string, turn: string}}
 */
export function positionAloud(fen) {
  const [placement, turn] = fen.split(' ');
  const squares = {};
  placement.split('/').forEach((row, fromTop) => {
    let file = 0;
    for (const sign of row) {
      if (/\d/.test(sign)) file += Number(sign);
      else (squares[sign] ||= []).push('abcdefgh'[file++] + (8 - fromTop));
    }
  });
  const side = (letterOf) =>
    PIECES.map(([letter, one, many]) => {
      const places = (squares[letterOf(letter)] || []).sort();
      return places.length && `${places.length > 1 ? many : one} ${places.join(' ')}`;
    })
      .filter(Boolean)
      .join(', ');
  return {
    white: side((letter) => letter.toUpperCase()),
    black: side((letter) => letter),
    turn: turn === 'b' ? 'Black to move' : 'White to move',
  };
}

/* --- Search field --- */
// How a game begins: PGN header, link, move number or a move («e4», «Nf3», «e2e4»). In capitals «E4» is half an ECO code
const GAME = /^\s*(?:\[|#|https?:|\d+\s*\.|(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?!\d)|O-O|0-0))/;
// Or a first move further on, after a line of prose
const FIRST_MOVE = /(?:^|\s)1\s*\.\s*(?:[KQRBNO]|[a-h][1-8x])/;
export const looksLikeGame = (text) => GAME.test(text) || FIRST_MOVE.test(text);

/** For comparing: no accents, no apostrophes, no capitals. */
export const plain = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'\u2019]/g, '')
    .toLowerCase();

/**
 * Which letters of a name were searched for: at the start of words, otherwise the first place.
 * @returns {boolean[]} one entry per character
 */
export function searchedLetters(name, words) {
  let key = '';
  const position = [];
  const found = [];
  [...name].forEach((character, i) => {
    for (const letter of plain(character)) {
      key += letter;
      position.push(i);
    }
    found.push(false);
  });
  // Together with an apostrophe in between: «queens» finds «Queen's»
  const mark = (at, word) => {
    for (let i = position[at]; i <= position[at + word.length - 1]; i++) found[i] = true;
  };
  for (const word of words) {
    let any = false;
    for (let at = key.indexOf(word); at >= 0; at = key.indexOf(word, at + 1)) {
      if (at && !/[^a-z0-9]/.test(key[at - 1])) continue;
      any = true;
      mark(at, word);
    }
    const inside = any ? -1 : key.indexOf(word);
    if (inside >= 0 && word.length > 1) mark(inside, word);
  }
  return found;
}

/* --- Stories and dates --- */
/** The story that belongs to an opening: the one with the longest matching name. */
export function storyFor(stories, openingName) {
  let best = null;
  let length = 0;
  for (const story of stories) {
    for (const name of [story.name, ...(story.names || [])]) {
      const fits =
        openingName === name ||
        (openingName.startsWith(name) && /[:,]/.test(openingName[name.length]));
      if (fits && name.length > length) {
        best = story;
        length = name.length;
      }
    }
  }
  return best;
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** «2026-12-23» or a full timestamp as «23 Dec 2026». Empty when it is no date. */
export function dateText(date) {
  const parts = /^(\d{4})-(\d\d)-(\d\d)/.exec(date || '');
  return parts && MONTHS[parts[2] - 1]
    ? [Number(parts[3]), MONTHS[parts[2] - 1], parts[1]].join(NO_BREAK)
    : '';
}
