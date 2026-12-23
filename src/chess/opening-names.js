/**
 * Texts around opening names.
 * 'Sicilian Defense: Najdorf Variation, English Attack' has three parts, the first is the family.
 */
const parts = (name) => name.split(/\s*[:,]\s*/);

export const familyOf = (name) => parts(name)[0];

/**
 * What a sign on the board says: only what is new compared to the current name.
 * @param {string} name full name after the move
 * @param {string} current full name before the move, '' in the starting position
 * @param {number} siblings how many moves here lead into the same family
 */
export function shortName(name, current, siblings) {
  const last = parts(name).pop();
  if (name === current) return parts(name).length > 1 ? last : 'Main line';
  if (familyOf(name) !== familyOf(current) && siblings === 1) return familyOf(name);
  return last;
}

/** '1. e4 c5 2. Nf3', a number never parts from its move */
export const moveText = (sans) =>
  sans.map((san, i) => (i % 2 ? san : `${i / 2 + 1}.\u00a0${san}`)).join(' ');
