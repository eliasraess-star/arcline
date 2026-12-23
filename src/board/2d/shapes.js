/**
 * The pieces of the flat board, drawn for Arcline after its own turned pieces. One square is a box
 * of 100 by 100 with the origin in the middle of its upper edge, y grows downwards.
 */

/* Right half of a contour from the foot up to the axis. Each row: end point, or curve and end point. */
const FOOT = [
  [25.5, 87],
  [27.5, 87, 27.5, 85],
  [27.5, 82.5],
  [27.5, 77.5, 22.5, 76.5, 19.5, 73.5],
];

const HALVES = {
  p: [
    ...FOOT,
    [12.5, 66, 9.5, 60, 8.8, 52.5],
    [14, 52.5],
    [16.4, 50.2, 14, 47.6],
    [8.6, 47.2],
    [12.6, 44.4, 15, 40, 15, 35.4],
    [15, 26.8, 8.4, 20.4, 0, 20.4],
  ],
  r: [
    ...FOOT,
    [16, 69, 14, 60, 13.4, 47],
    [14.8, 42.6, 21, 42, 21, 37.6],
    [21, 21.6],
    [13, 21.6],
    [13, 28],
    [5.2, 28],
    [5.2, 21.6],
    [0, 21.6],
  ],
  b: [
    ...FOOT,
    [12.8, 67, 9.8, 63, 9, 56.8],
    [15, 56.8],
    [17.4, 54.4, 15, 51.8],
    [9.4, 51.4],
    [13.4, 47.4, 14.8, 43, 14.2, 38.4],
    [13.2, 31, 7.6, 25.4, 3, 20.6],
    [5.2, 18.6, 5, 12.6, 0, 12.6],
  ],
  q: [
    ...FOOT,
    [13.4, 66, 10.6, 60, 10, 51.4],
    [16.4, 51.4],
    [18.8, 49, 16.4, 46.4],
    [11, 46],
    [12.4, 38, 17.6, 30.6, 24.4, 25],
    [21, 21, 25, 18.4, 27, 21],
    [27.6, 22.4, 27, 23.8, 26, 24.6],
    [24.4, 25],
    [18.6, 27.4, 14.4, 28.2, 13.4, 19.4],
    [10.8, 27.4, 6.4, 27.2, 3.4, 17],
    [6.4, 13.4, 3.4, 9.6, 0, 9.6],
  ],
  k: [
    ...FOOT,
    [13.8, 66, 11, 60, 10.4, 50.4],
    [17, 50.4],
    [19.4, 48, 17, 45.4],
    [11.4, 45],
    [12.6, 37.6, 15.8, 33, 21, 28.4],
    [21.6, 24.6, 12, 21.6, 3.4, 20.4],
    [2.4, 16],
    [8, 17.4],
    [8, 9.4],
    [2.4, 10.8],
    [3.8, 5.4],
    [0, 5.4],
  ],
};

/** Closed contour from its right half. */
function mirrored(rows) {
  const points = [[0, 87], ...rows];
  const say = (command, ...numbers) => command + numbers.map((n) => +n.toFixed(2)).join(' ');
  let path = say('M', 0, 87);
  for (const row of rows) path += say(row.length > 4 ? 'C' : row.length > 2 ? 'Q' : 'L', ...row);
  // Down again on the left: every curve the other way round
  for (let i = points.length - 1; i > 0; i--) {
    const row = points[i];
    const end = points[i - 1].slice(-2);
    const controls = [];
    for (let k = row.length - 4; k >= 0; k -= 2) controls.push(-row[k], row[k + 1]);
    path += say(row.length > 4 ? 'C' : row.length > 2 ? 'Q' : 'L', ...controls, -end[0], end[1]);
  }
  return `${path}Z`;
}

/** The horse looks to the left. */
const KNIGHT =
  'M0 87L25.5 87Q27.5 87 27.5 85L27.5 82.5C27.5 78 24.4 76.6 22.4 74' +
  'C27.6 53.4 24.4 31 5.4 21.8L4.4 12.4Q3.8 11 2.6 12.2L-3.6 20.6' +
  'C-11.4 23 -15.6 28.4 -17.4 34.8L-27.6 48.8C-30 52.4 -29.4 57 -26 59.2' +
  'C-22.6 61.6 -19 60.4 -16.4 57.4C-12.4 57.2 -8 56 -4.4 53.2C-5.6 60.6 -18.2 63.4 -20.6 74' +
  'C-23.4 76.6 -27.5 78 -27.5 82.5L-27.5 85Q-27.5 87 -25.5 87Z';

const RIM = 'M-20.4 77.2Q0 80.6 20.4 77.2'; // edge of the foot
/** Lines inside the contour. */
const DETAILS = {
  p: RIM,
  r: `${RIM}M-14.6 44.6Q0 47.4 14.6 44.6M-19.8 36.4Q0 39 19.8 36.4`,
  b: `${RIM}M3.4 28.6L9.6 39.6M-9 54.2H9`,
  q: `${RIM}M-11.4 43.6Q0 46.4 11.4 43.6`,
  k: `${RIM}M-12 42.4Q0 45.2 12 42.4M-17.6 28.8Q0 33.4 17.6 28.8`,
  n: `${RIM}M4.6 28.4C15.6 36.6 18.4 52 15 68M-23.4 55.2L-18.8 53.4`,
};
/** Eyes: [x, y, radius]. */
const DOTS = { n: [[-8.6, 34.2, 2]] };

/** @type {Record<string, {outline: string, details: string, dots: number[][]}>} */
export const SHAPES = Object.fromEntries(
  [...'prnbqk'].map((type) => [
    type,
    {
      outline: type === 'n' ? KNIGHT : mirrored(HALVES[type]),
      details: DETAILS[type],
      dots: DOTS[type] || [],
    },
  ]),
);
