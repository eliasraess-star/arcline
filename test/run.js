/**
 * Runs the checks, several at a time:
 *
 *   npm test                        everything
 *   npm run test:unit               what needs no browser: rules, search, engine, data
 *   npm run test:e2e                the built site in a browser
 *   node test/run.js e2e start pwa  only these
 *   node test/run.js e2e --shard=2/6    the second of six equal shares, for several machines
 *
 * JOBS sets how many run at once. Without a graphics card every browser needs more than a core.
 */
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const LIMIT = 5 * 60_000; // ms. A check that takes longer than this hangs
const JOBS = Number(process.env.JOBS) || 3;

const here = import.meta.dirname;
const read = (name) => readFileSync(path.join(here, name), 'utf8');

/** All checks as {name, args, browser}. A file that opens a browser needs one. */
function allChecks() {
  const files = readdirSync(here)
    .filter((name) => name.endsWith('.test.js') || name === 'smoke.js')
    .map((name) => ({
      name: name.replace(/(\.test)?\.js$/, ''),
      args: [name],
      browser: /from '(\./browser\.js|playwright)'/.test(read(name)),
    }));
  // e2e.js names its parts in its first comment: [start|search|…]
  const parts = /\[([\w|-]+\|[\w|-]+)\]/.exec(read('e2e.js'))[1].split('|');
  return [
    ...parts.map((part) => ({ name: part, args: ['e2e.js', part], browser: true })),
    ...files,
  ];
}

/** Which checks the command line asks for. */
function choose(words) {
  const shard = /^--shard=(\d+)\/(\d+)$/.exec(words.find((word) => word.startsWith('--')) || '');
  const [kind, ...names] = words.filter((word) => !word.startsWith('--'));
  const all = allChecks();
  for (const name of names) {
    if (!all.some((check) => check.name === name)) throw new Error(`There is no check «${name}»`);
  }
  return all
    .filter(({ browser }) => !kind || browser === (kind === 'e2e'))
    .filter(({ name }) => !names.length || names.includes(name))
    .filter((_, i) => !shard || i % shard[2] === shard[1] - 1);
}

function run({ args }) {
  return new Promise((done) => {
    const began = Date.now();
    // A group of its own, so that the browser goes as well if time is up
    const child = spawn(process.execPath, args, { cwd: here, detached: true });
    const timer = setTimeout(() => {
      output += `\nStopped after ${LIMIT / 60_000} minutes`;
      process.kill(-child.pid, 'SIGKILL');
    }, LIMIT);
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (output += data));
    child.on('close', (code) => {
      clearTimeout(timer);
      const seconds = `${Math.round((Date.now() - began) / 1000)} s`;
      const failed = code !== 0;
      console.log(`${failed ? 'FAILED' : 'ok    '}  ${args.join(' ')}  ${seconds}`);
      if (failed) console.log(output.trim().replace(/^/gm, '    '));
      done(failed);
    });
  });
}

const queue = choose(process.argv.slice(2));
if (!queue.length) throw new Error('Nothing to check');
let failed = 0;
async function lane() {
  while (queue.length) if (await run(queue.shift())) failed++;
}
await Promise.all(Array.from({ length: JOBS }, lane));
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
