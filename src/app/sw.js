/* global __CORE__, __ENGINE__ */
/**
 * Offline use, without ever holding on to an old version.
 *
 * Pages come from the network first; a slow or missing network falls back to the stored copy.
 * Files under assets/ carry a hash in their name and never change, so the stored copy is always right.
 * Stockfish is large: it is stored the first time somebody needs it, or when the page asks for it.
 */
const SCOPE = self.registration.scope;
const PREFIX = `arcline ${SCOPE} `;
const CACHE = `${PREFIX}v2`;
const PATIENCE = 2000; // ms to wait for the network when there is a stored page
const core = __CORE__.map((name) => SCOPE + name);
const engine = __ENGINE__.map((name) => SCOPE + name);
const known = new Set([...core, ...engine]);

const open = () => caches.open(CACHE);
const usable = (response) => response.status === 200 && !response.redirected;
const store = async (key, response) => {
  if (usable(response)) await (await open()).put(key, response.clone()).catch(() => {});
  return response;
};
const keep = async (urls) => {
  const cache = await open();
  await Promise.all(
    urls.map(async (url) => {
      if (!(await cache.match(url))) await store(url, await fetch(url));
    }),
  );
};

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(keep([SCOPE, `${SCOPE}manifest.webmanifest`, ...core]));
});

self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
      }
      const cache = await open();
      for (const { url } of await cache.keys()) {
        if (url.startsWith(`${SCOPE}assets/`) && !known.has(url)) await cache.delete(url);
      }
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener('message', (event) => {
  if (event.data === 'keep engine') event.waitUntil(keep(engine).catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = request.url.split(/[?#]/)[0];
  if (request.method !== 'GET' || !url.startsWith(SCOPE)) return;
  if (request.mode === 'navigate') event.respondWith(page(event, url.replace(/index\.html$/, '')));
  else if (url.startsWith(`${SCOPE}assets/`)) event.respondWith(asset(url));
});

async function asset(url) {
  return (await (await open()).match(url)) || store(url, await fetch(url));
}

async function page(event, key) {
  const old = await (await open()).match(key);
  const fresh = fetch(event.request).then((response) => {
    if (usable(response)) event.waitUntil(store(key, response.clone()));
    return response;
  });
  if (!old) return fresh;
  const late = new Promise((done) => setTimeout(done, PATIENCE, old));
  return Promise.race([fresh.then((r) => (r.status < 500 ? r : old)), late]).catch(() => old);
}
