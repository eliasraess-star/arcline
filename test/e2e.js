/**
 * Uses the built site like a person would:  npm run build && node test/e2e.js [part]
 * Parts: [start|clicks|phone|flat|labels|castling|promotion|mate|keys|hurry|settings|lost|ceiling|menu|picks|search|game|links|problems|rating|opponent|meanwhile|onlooker|picture|address|blocked|newcomer|single]
 */
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import { open } from './browser.js';
import * as address from './parts/address.js';
import * as games from './parts/games.js';
import * as meanwhile from './parts/meanwhile.js';
import * as play from './parts/play.js';
import * as thinking from './parts/thinking.js';

const PARTS = {
  ...play,
  ...games,
  ...meanwhile,
  ...address,
  ...thinking,
  single: thinking.rating, // the same in the single file, opened like by a double click
};
const OPTIONS = {
  phone: { width: 390, height: 844, mobile: true },
  flat: { three: false, width: 1200, height: 800 },
  clicks: { width: 1200, height: 800 },
  labels: { three: false },
  newcomer: { three: false, intro: true },
  single: { file: true },
};

// three.js tidies up what a lost graphics card has forgotten already
const HARMLESS = { lost: /object does not belong to this context/ };

for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(PARTS)) {
  const site = await open(OPTIONS[name]);
  const done = (what, detail) =>
    console.log(`ok  ${name}: ${what}${detail ? `  [${detail}]` : ''}`);
  try {
    const app = createApp(site.page);
    await app.ready();
    await PARTS[name](app, done, site);
    const unexpected = site.errors.filter((text) => !HARMLESS[name]?.test(text));
    assert.deepEqual([...new Set(unexpected)].slice(0, 3), []);
  } finally {
    await site.close();
  }
}
