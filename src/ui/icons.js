/**
 * The symbols. Grid 24, stroke 1.5, round ends, everything drawn between 3 and 21.
 * Colours and stroke come from CSS.
 */
const pawn = (x) =>
  `<g transform="translate(${x} 0)"><circle cx="0" cy="6.6" r="2.35"/><path d="M-1.350 9.300c0 2.300-.7 3.900-2.450 5a.7.7 0 0 0 .37 1.300h6.860a.7.7 0 0 0 .37-1.300c-1.750-1.100-2.450-2.700-2.450-5z"/></g>`;

const SHAPES = {
  back: '<path d="M8.5 4.5 4 9l4.5 4.5"/><path d="M4 9h10.75a5.25 5.25 0 0 1 0 10.5H9.5"/>',
  forward: '<path d="M15.5 4.5 20 9l-4.5 4.5"/><path d="M20 9H9.25a5.25 5.25 0 0 0 0 10.5h5.25"/>',
  openings:
    '<path d="M12 6.75C10 5.25 7 4.75 3.25 4.75v13c3.75 0 6.75.5 8.75 2 2-1.5 5-2 8.75-2v-13C17 4.75 14 5.25 12 6.75z"/><path d="M12 6.75v13"/>',
  random:
    '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path stroke-width="2.4" d="M8.6 8.6h0M15.4 8.6h0M12 12h0M8.6 15.4h0M15.4 15.4h0"/>',
  reset: '<path d="M4.2 4v5h5"/><path d="M4.6 9a8.25 8.25 0 1 1-.6 5"/>',
  flip: '<path d="M11.75 3.75 19 8l-7.25 4.25L4.5 8z"/><path d="M3.25 12.5c0 3.7 3.6 6.5 8.5 6.5 4.6 0 8-2.5 8.4-6"/><path d="M17 14.5l3.1-2.6 1.15 3.6"/>',
  // You and the opponent. The opponent is filled while playing, the dots below show the level
  opponent: `<g class="you">${pawn(7.25)}</g><g class="foe">${pawn(16.75)}</g><path class="dot" d="M7.5 20h0"/><path class="dot" d="M12 20h0"/><path class="dot" d="M16.5 20h0"/>`,
  evaluate:
    '<path d="M4.4 17.75a8.75 8.75 0 1 1 15.2 0"/><path d="M12 13.4l3.6-4.6"/><path stroke-width="2.4" d="M12 13.4h0"/>',
  evaluateOff:
    '<path d="M4.4 17.75A8.75 8.75 0 0 1 5.6 7.4M8.7 5.3a8.75 8.75 0 0 1 11.8 9.9M14 10.9l1.6-2.1"/><path d="M4.5 4.5l15 15"/>',
  share:
    '<path d="M12 14.75V3.75M8 7.5l4-4 4 4"/><path d="M8.25 10.75H7a2 2 0 0 0-2 2v5.75a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.75a2 2 0 0 0-2-2h-1.25"/>',
  settings:
    '<path d="M4 8.25h8.5M18 8.25h2M4 15.75h2M11.5 15.75H20"/><circle cx="15.25" cy="8.25" r="2.75"/><circle cx="8.75" cy="15.75" r="2.75"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
  done: '<path d="M4.5 12.75 9.75 18 19.5 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  save: '<path d="M12 4v11.25M7.5 10.75l4.5 4.5 4.5-4.5"/><path d="M4.25 15.75v2.5a2 2 0 0 0 2 2h11.5a2 2 0 0 0 2-2v-2.5"/>',
  link: '<path d="M10 13.4a4.1 4.1 0 0 0 6.2.45l2.9-2.9a4.1 4.1 0 0 0-5.8-5.8L11.7 6.7"/><path d="M14 10.6a4.1 4.1 0 0 0-6.2-.45l-2.9 2.9a4.1 4.1 0 0 0 5.8 5.8l1.6-1.55"/>',
  pgn: '<path d="M13.75 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.75z"/><path d="M13.75 3.5v5.25H19M8.5 12.75h7M8.5 16.25h4.5"/>',
  // Leads to another site, and to another page of this one
  outside: '<path d="M7 17 17 7M8.75 7H17v8.25"/>',
  onward: '<path d="M4.5 12h15M14 6.500 19.500 12 14 17.500"/>',
  star: '<path d="M12 3.200l2.590 5.900 6.410.620-4.830 4.260 1.410 6.280L12 16.980l-5.580 3.280 1.410-6.280L3 9.720l6.410-.620z"/>',
  // Pieces to choose from when a pawn reaches the last rank
  q: '<path d="M4.500 8.500 7 16.500h10l2.500-8-4.200 3.400L12 5.750l-3.300 6.150z"/><path d="M7 19.500h10"/><circle cx="4.500" cy="7" r="1.100"/><circle cx="12" cy="4.250" r="1.100"/><circle cx="19.500" cy="7" r="1.100"/>',
  r: '<path d="M6.500 4.500h2.700v2h1.550v-2h2.500v2h1.550v-2h2.700v4l-2 1.750v5l1.500 1.750H7l1.500-1.750v-5L6.500 8.500z"/><path d="M6 19.500h12"/>',
  b: '<path d="M12 6.250c-3 2.200-4.500 4.400-4.500 6.650 0 1.600.85 2.850 2.250 3.600h4.500c1.400-.75 2.250-2 2.250-3.600 0-2.250-1.500-4.450-4.500-6.650z"/><path class="cut" d="M12.400 12.250l2-2.900"/><path d="M6.750 19.500h10.500"/><circle cx="12" cy="4.500" r="1.250"/>',
  n: '<path d="M7.750 16.500c.2-2.200 2.600-3.200 3.500-5.400-1.300.75-2.400 1-3.600 1.900l-1.500 1.100L4.250 12.500l1.500-2.250L7.500 7.500 10 5.750 10.750 3.750 12.750 5.250c3.400.6 5 3.200 5 7 0 1.600-.15 3-.4 4.250z"/><path class="cut" stroke-width="1.900" d="M10 8.500h0"/><path d="M6.500 19.500h11.750"/>',
};

/** The SVG for a symbol. */
export const icon = (name, className) =>
  `<svg${className ? ` class="${className}"` : ''} viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SHAPES[name]}</svg>`;
