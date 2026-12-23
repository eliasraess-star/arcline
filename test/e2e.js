/**
 * Uses the built site like a person would:  npm run build && node test/e2e.js [part]
 * Parts: [start|clicks|phone|flat|castling|promotion|mate|keys|hurry|settings|ceiling|menu|picks|search|game|links|problems|rating|opponent|single]
 */
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import { open } from './browser.js';
import * as games from './parts/games.js';
import * as play from './parts/play.js';
import * as thinking from './parts/thinking.js';

const PARTS = {
  ...play,
  ...games,
  ...thinking,
  single: thinking.rating, // the same in the single file, opened like by a double click
};
const OPTIONS = {
  phone: { width: 390, height: 844, mobile: true },
  flat: { three: false, width: 1200, height: 800 },
  clicks: { width: 1200, height: 800 },
  single: { file: true },
};

for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(PARTS)) {
  const site = await open(OPTIONS[name]);
  const done = (what, detail) =>
    console.log(`ok  ${name}: ${what}${detail ? `  [${detail}]` : ''}`);
  try {
    const app = createApp(site.page);
    await app.ready();
    await PARTS[name](app, done, site);
    assert.deepEqual([...new Set(site.errors)].slice(0, 3), []);
  } finally {
    await site.close();
  }
}
