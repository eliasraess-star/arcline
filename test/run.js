/**
 * Runs the checks, several at a time:
 *   npm test                 everything
 *   npm run test:unit        rules, search, engine (no browser)
 *   npm run test:e2e         the built site in Chromium
 *   node test/run.js e2e start suche      single parts
 *
 * JOBS sets how many run at once. Without a graphics card every browser needs a whole core.
 */
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const [kind, ...only] = process.argv.slice(2);
const parts = readFileSync(path.join(here, 'e2e.js'), 'utf8')
  .match(/\[([a-z|]+)\]/)[1]
  .split('|');
const unit = readdirSync(here)
  .filter((name) => name.endsWith('.test.js'))
  .map((name) => [name]);
const jobs = [
  ...(kind === 'e2e' ? [] : unit),
  ...(kind === 'unit'
    ? []
    : parts.filter((p) => !only.length || only.includes(p)).map((p) => ['e2e.js', p])),
];
const limit = Number(process.env.JOBS) || 3;
let failed = 0;

function run([file, ...args]) {
  return new Promise((done) => {
    const began = Date.now();
    const child = spawn(process.execPath, [path.join(here, file), ...args]);
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (output += data));
    child.on('close', (code) => {
      if (code) failed++;
      const time = `${((Date.now() - began) / 1000).toFixed(0)} s`;
      console.log(
        `${code ? 'FAILED' : 'ok    '}  ${[file, ...args].join(' ')}  ${time}${code ? `\n${output}` : ''}`,
      );
      done();
    });
  });
}
async function lane() {
  while (jobs.length) await run(jobs.shift());
}
await Promise.all(Array.from({ length: limit }, lane));
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
