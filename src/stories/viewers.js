/** All boards of a page: makes them playable and lets the living board follow the reader. */
import { createStage } from './stage.js';
import { createViewer } from './viewer.js';

const CLOSE = '300px 0px'; // how near a plate has to be before it gets the board
const IN_SIGHT = 0.4; // share of a plate from which the arrow keys move its pieces
const CLEARLY = 0.2; // how much more of another plate has to be in sight before the board moves on

/** How much of a plate is on the screen, 0 to 1. */
function shown(plate) {
  const { top, bottom, height } = plate.getBoundingClientRect();
  return (Math.min(bottom, innerHeight) - Math.max(top, 0)) / height;
}

export function startViewers(elements) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const thrifty = navigator.connection?.saveData; // then only on a click
  const stage = createStage({ reduced });
  const viewers = new Map(
    elements.map((element) => {
      const viewer = createViewer(element, stage, { reduced });
      return [viewer.plate, viewer];
    }),
  );

  const sight = new Map(); // plate → share that can be seen
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, intersectionRatio, isIntersecting } of entries) {
        sight.set(target, isIntersecting ? intersectionRatio + 0.01 : 0);
        if (!isIntersecting) viewers.get(target).pause();
      }
      const [plate, most] = [...sight].sort((a, b) => b[1] - a[1])[0];
      stage.rest(!most);
      const owner = stage.owner();
      const held = owner ? sight.get(owner.plate) : 0;
      if (most && !thrifty && (!held || most > held + CLEARLY)) stage.claim(viewers.get(plate));
    },
    { rootMargin: CLOSE, threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  for (const plate of viewers.keys()) watch.observe(plate);

  /** The arrow keys belong to the board on the screen, wherever the focus is. */
  document.addEventListener('keydown', (event) => {
    const way = { ArrowLeft: 'back', ArrowRight: 'forward' }[event.key];
    if (!way || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const [plate, share] = [...viewers.keys()]
      .map((each) => [each, shown(each)])
      .sort((a, b) => b[1] - a[1])[0];
    if (share < IN_SIGHT) return;
    event.preventDefault();
    viewers.get(plate).go(way);
  });
  return { stage, viewers: [...viewers.values()] };
}
