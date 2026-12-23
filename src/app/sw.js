/* global __FILES__, __CORE__, __PATIENCE__ */
/**
 * Service worker: offline use, without ever holding on to an old version.
 *
 * tools/build-worker.js fills in the list of all files of this version, each with its fingerprint
 * (SHA-256). A file only gets into the store if its bytes match, so half a download, the sign-in
 * page of a Wi-Fi or a file of another version never do. The fingerprint is also part of the key:
 * files of two versions can lie side by side.
 *
 *   Pages            from the network, and from the store if the network is slow or gone.
 *   Files            from the store, otherwise from the network.
 *   At once          the start page and everything it is made of (the core).
 *   When first used  Stockfish, the stories, their photographs, the icons.
 *   Rating           journey.json changes without a new version: network first, last answer kept.
 *
 * Files of older versions stay until no window shows an older version any more, see tidy().
 */
const SCOPE = self.registration.scope;
const CACHE = `arcline 2 ${SCOPE}`; // other projects share the origin, so the folder is part of the name
const PATIENCE = __PATIENCE__; // ms to wait for the network when there is a stored page
const SILENCE = 5000; // ms after which a window that does not answer counts as old
const FILES = new Map(Object.entries(__FILES__));
const CORE = __CORE__;
const ENGINE = [...FILES.keys()].filter((name) => name.startsWith('assets/engine-'));
const RATING = `${SCOPE}journey.json`;

/* --- The store --- */

const keyOf = (name) => `${SCOPE}${name}?${FILES.get(name)}`;

/** The file behind an address, as in 'stories/' → 'stories/index.html'. Undefined if this version has none. */
function fileOf(address) {
  const name = address.split(/[?#]/)[0].slice(SCOPE.length);
  return [name, `${name}index.html`, `${name}.html`].find((each) => FILES.has(each));
}

/** Something from the store. A store that cannot be opened (private windows) counts as empty. */
const find = (key, options) =>
  caches
    .open(CACHE)
    .then((cache) => cache.match(key, options))
    .catch(() => undefined);

/** Stores a copy. With a full disk the page simply goes on without one. */
const store = (key, response) =>
  caches
    .open(CACHE)
    .then((cache) => cache.put(key, response))
    .catch(() => {});

/** A file of exactly this version from the network. Everything else is an error. */
const download = (name) =>
  fetch(SCOPE + name, {
    integrity: FILES.get(name),
    redirect: 'error',
    cache: name.startsWith('assets/') ? 'default' : 'no-cache', // names with a hash never go stale
  });

/** Makes sure that these files are stored. Fails if one of them cannot be. */
async function keep(names) {
  const cache = await caches.open(CACHE);
  await Promise.all(
    names.map(async (name) => {
      if (!(await cache.match(keyOf(name)))) await cache.put(keyOf(name), await download(name));
    }),
  );
}

/** Stories somebody has read in the previous version: fetches their new pages while the old ones are still there. */
async function renew() {
  const cache = await caches.open(CACHE);
  const known = new Set((await cache.keys()).map(({ url }) => fileOf(url)).filter(Boolean));
  await Promise.allSettled([...known].map((name) => keep([name])));
}

/**
 * Throws away the files of older versions, unless a window still shows one of them. Such a page
 * may ask for one of its files at any time, and the server no longer has them.
 */
async function tidy() {
  if (self.registration.installing) return; // the next version is just storing its files
  const cache = await caches.open(CACHE);
  const ours = new Set([RATING, ...[...FILES.keys()].map(keyOf)]);
  const old = (await cache.keys()).filter(({ url }) => !ours.has(url));
  if (!old.length) return;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const answers = await Promise.all(
    windows.filter(({ url }) => url.startsWith(SCOPE)).map(isCurrent),
  );
  if (answers.every(Boolean)) await Promise.all(old.map((request) => cache.delete(request)));
}

/** Asks a window which files its page is made of (answered in offline.js). */
function isCurrent(client) {
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => done(data.every(fileOf));
    setTimeout(done, SILENCE, false);
    client.postMessage('which files?', [port2]);
  });
}

/* --- Life --- */

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(keep(CORE).then(renew));
});

self.addEventListener('activate', (event) => {
  // Version 1 kept the whole program as one page in a store of its own
  const ours = (name) => name.startsWith('arcline ') && name.endsWith(` ${SCOPE}`);
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => ours(n) && n !== CACHE).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const { uses, wants } = event.data;
  if (wants === 'engine') event.waitUntil(keep(ENGINE).catch(() => {}));
  // A page has started. Files it loaded before this worker was there are stored now, gaps are filled
  if (uses) {
    const files = new Set([...CORE, ...uses.map(fileOf).filter(Boolean)]);
    event.waitUntil(
      keep([...files])
        .then(tidy)
        .catch(() => {}),
    );
  }
});

/* --- Answers --- */

self.addEventListener('fetch', (event) => {
  const { url, method, mode } = event.request;
  if (method !== 'GET' || !url.startsWith(SCOPE)) return;
  const name = fileOf(url);
  if (mode === 'navigate') event.respondWith(page(url, name));
  else if (url === RATING) event.respondWith(rating());
  else if (name || url.startsWith(`${SCOPE}assets/`)) event.respondWith(file(event, name));
});

/** The network's answer if it is there in time and whole, otherwise the stored one. */
function newest(answer, old) {
  const whole = answer.then(async (response) => {
    if (response.status >= 500) return old;
    await response.clone().arrayBuffer();
    return response;
  });
  const late = new Promise((done) => setTimeout(done, PATIENCE, old));
  return Promise.race([whole, late]).catch(() => old);
}

async function page(url, name) {
  const old = name && (await find(keyOf(name)));
  // Past the browser's own cache: that one may hold a page whose files are gone.
  // Redirects are passed on, the browser follows them
  const answer = fetch(url, { cache: 'no-cache', redirect: 'manual' });
  return old ? newest(answer, old) : answer.catch(notHere);
}

async function notHere() {
  const { body, headers } = (await find(keyOf('404.html'))) || Response.error();
  return body ? new Response(body, { status: 503, headers }) : Response.error();
}

async function file(event, name) {
  const { request } = event;
  // A name this version does not know may belong to an older one that is still open in another window
  const old = await (name ? find(keyOf(name)) : find(request.url, { ignoreSearch: true }));
  if (old) return old;
  if (!name) return fetch(request);
  try {
    const response = await download(name);
    event.waitUntil(store(keyOf(name), response.clone()));
    return response;
  } catch {
    return fetch(request);
  }
}

async function rating() {
  const old = await find(RATING);
  const answer = fetch(RATING, { cache: 'no-cache' }).then(async (response) => {
    await response.clone().json(); // anything else is not the rating
    if (response.ok) await store(RATING, response.clone());
    return response;
  });
  return old ? newest(answer, old) : answer;
}
