/**
 * Offline use and new versions, seen from the page. The other half is the service worker, sw.js.
 */
const SOON = 5_000; // ms until an installed app asks for Stockfish
const LATER = 60_000; // ms until a page in the browser does

const { serviceWorker } = navigator;
const script = () => document.querySelector('script[type=module][src]').src;

/** Registers the service worker and tells it what this page is made of. Call once per page, early. */
export function goOffline() {
  if (!serviceWorker) return;
  // Before it throws away files of an old version, the worker asks every window what it still needs
  serviceWorker.addEventListener('message', ({ ports }) => ports[0]?.postMessage(madeOf()));
  serviceWorker.startMessages();
  serviceWorker.addEventListener('controllerchange', report);
  // Storing files must not slow down the first picture
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}

async function start() {
  report();
  fetchEngineLater();
  try {
    const registration = await serviceWorker.register(new URL('../sw.js', import.meta.url));
    // The browser looks for a new version by itself, but only after a while
    if (serviceWorker.controller) await registration.update();
  } catch {} // no network, or not wanted here (private windows)
}

const madeOf = () =>
  [...document.querySelectorAll('[src*="assets/"], link[href*="assets/"]')].map(
    (element) => element.src || element.href,
  );

function report() {
  const loaded = performance.getEntriesByType('resource').map(({ name }) => name);
  serviceWorker.controller?.postMessage({ uses: [location.href, ...loaded] });
}

/**
 * Stockfish is by far the largest part. It is stored when somebody first needs it. An installed app
 * should work on a plane as well, and who stays for a minute comes back: they get it in advance,
 * unless the connection is slow or data is to be saved.
 */
function fetchEngineLater() {
  const { saveData, effectiveType = '4g' } = navigator.connection || {};
  if (saveData || effectiveType !== '4g') return;
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  setTimeout(
    () => serviceWorker.ready.then(({ active }) => active.postMessage({ wants: 'engine' })),
    installed ? SOON : LATER,
  );
}

/**
 * Loads a part of the page that is fetched later on, for example the board. If the part is gone
 * from the server, a new version has come out since the page was opened. Then the page loads itself
 * again. Nothing is lost, the position is in the address and in the local storage.
 * @template T
 * @param {() => Promise<T>} load
 * @returns {Promise<T>}
 */
export async function loadPart(load) {
  try {
    return await load();
  } catch (error) {
    if (!(await isReplaced())) throw error;
    location.reload();
    return new Promise(() => {});
  }
}

/** Has the server a page with another main script? So a missing file never leads to loading in circles. */
async function isReplaced() {
  const response = await fetch(location.href, { cache: 'no-store' }).catch(() => null);
  const page = response?.ok ? await response.text() : '';
  return page.includes('<!-- Arcline') && !page.includes(script().split('/').pop());
}
