/**
 * Words in the search: other names for the same thing, abbreviations, typing errors.
 */

/** Small letters without accents and apostrophes */
export const simplify = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'\u2018\u2019\u02bc`\u00b4]/g, '')
    .replace(/\u00f8/g, 'o')
    .replace(/\u0142/g, 'l')
    .replace(/\u00df/g, 'ss');

export const splitWords = (text) =>
  simplify(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Other spellings of a word on the map, with the stems of the German names */
export const SYNONYMS = new Map(
  `ruy:spanish,spanisch petrovs:petroff,russian,russisch benko:volga,wolga
  polish:orangutan,sokolsky caro:karo pirc:ufimtsev sicilian:sizilian french:franzos
  italian:italien english:englisch dutch:holland scandinavian:skandinav scotch:schott vienna:wien
  slav:slaw catalan:katalan indian:indisch alekhine:aljechin,alechin
  nimzowitsch:nimzovich,nimzovitch chigorin:tschigorin,tchigorin sveshnikov:sweschnikow
  dragon:drachen grunfeld:gruenfeld samisch:saemisch defense:defence,verteidigung
  opening:eroffnung variation:variante attack:angriff game:partie,spiel center:centre
  accepted:angenommen declined:abgelehnt exchange:abtausch advance:vorstoss closed:geschlossen
  open:offen poisoned:vergiftet knights:springer two:2,zwei three:3,drei four:4,vier`
    .split(/\s+/)
    .map((entry) => {
      const [word, others] = entry.split(':');
      return [word, others.split(',')];
    }),
);

const PHRASES = [
  ['qg', 'queens gambit'],
  ['qgd', 'queens gambit declined'],
  ['qga', 'queens gambit accepted'],
  ['kg', 'kings gambit'],
  ['kga', 'kings gambit accepted'],
  ['kgd', 'kings gambit declined'],
  ['kid', 'kings indian defense'],
  ['kia', 'kings indian attack'],
  ['qid', 'queens indian defense'],
  ['nid', 'nimzo indian defense'],
  ['bdg', 'blackmar diemer gambit'],
  ['qpg', 'queens pawn game'],
  ['damengambit', 'queens gambit'],
  ['konigsgambit', 'kings gambit'],
  ['konigsindisch', 'kings indian'],
  ['damenindisch', 'queens indian'],
  ['nimzoindisch', 'nimzo indian'],
  ['vierspringer', 'four knights'],
  ['zweispringer', 'two knights'],
  ['damenbauer', 'queens pawn'],
  ['konigsbauer', 'kings pawn'],
  ['lauferspiel', 'bishops opening'],
];

/** 'qgd' → ['queens', 'gambit', 'declined'], any other word → [word] */
export function expand(word) {
  const isMeant = ([short]) =>
    word === short ||
    (short.length > 5 && word.length > 5 && (short.startsWith(word) || word.startsWith(short)));
  const phrase = PHRASES.find(isMeant);
  return phrase ? phrase[1].split(' ') : [word];
}

/** Words that people mix up, and what a wrong one costs: 'London Opening' means the London System */
export const VAGUE = new Map([
  ['defense', 1.5],
  ['opening', 1.5],
  ['system', 1.5],
  ['game', 1.5],
  ['variation', 3],
  ['attack', 3],
  ['main', 3],
  ['line', 3],
  ['the', 0],
  ['and', 0],
  ['chess', 0],
]);

/** At most one slip: a letter too many, one missing, a wrong one, or two swapped */
function isOneSlipAway(a, b) {
  const longer = a.length - b.length;
  if (longer > 1 || longer < -1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (longer > 0) return a.slice(i + 1) === b.slice(i);
  if (longer < 0) return a.slice(i) === b.slice(i + 1);
  const isSwapped = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return a.slice(i + 1) === b.slice(i + 1) || isSwapped;
}

export const NO_MATCH = 99;
export const SLIP = 40;

/** How much the search forgives: nothing, one slip in words of four letters and more, or of three */
export const STRICT = Infinity;
export const FORGIVING = 4;
export const VERY_FORGIVING = 3;

/**
 * How well does the typed word fit a word of the map? 0 = exactly, NO_MATCH = not at all.
 * @param {number} shortest slips are forgiven in words of this length and more
 */
export function distance(typed, word, shortest) {
  if (typed === word || `${typed}s` === word || typed === `${word}s`) return 0;
  if (word.startsWith(typed)) return 4.5;
  if (typed.length > 3 && word.includes(typed)) return 6;
  if (typed.length < shortest) return NO_MATCH;
  if (isOneSlipAway(typed, word)) return SLIP;
  const steps = typed.length > 4 ? [-1, 0, 1] : typed.length === 3 ? [0] : [];
  for (const step of steps) {
    // the beginning of a longer word
    const length = typed.length + step;
    if (word.length > length && isOneSlipAway(typed, word.slice(0, length))) return SLIP + 3;
  }
  return NO_MATCH;
}
