/**
 * Start script of the story pages. The text needs no script at all; this one waits until
 * a board comes near the screen and only then fetches the code behind it.
 */
const NEAR = '900px 0px';

const viewers = [...document.querySelectorAll('[data-viewer]')];
const start = () => import('./viewers.js').then(({ startViewers }) => startViewers(viewers));

if (viewers.length) {
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      near.disconnect();
      window.Arcline = { stories: start().catch((error) => console.error(error)) };
    },
    { rootMargin: NEAR },
  );
  viewers.forEach((viewer) => near.observe(viewer));
}
