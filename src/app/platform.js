/**
 * Where things come from. The web build keeps large parts in files of their own and
 * fetches them when needed. The single-file build (`arcline.html`) carries everything
 * inside the page, so it also runs from a double click, without a server.
 *
 * `__WEB__` and `__ASSETS__` are filled in by tools/build.js.
 */
/* global __WEB__, __ASSETS__ */
import { loadPart } from './offline.js';

export const WEB = __WEB__;

const asset = (name) => new URL(__ASSETS__[name], import.meta.url);
const embedded = (id) => document.getElementById(id).textContent;

/** Requests that a line in the head of the page has sent already, see tools/build.js */
const { arclineData: underway = {} } = window;

/** Data files: 'atlas' (positions and names), 'evals' (precomputed ratings), 'popularity' and 'stories'. */
export async function loadData(name) {
  if (!WEB) return JSON.parse(embedded(`${name}-data`));
  return loadPart(async () => {
    const response = await (underway[name] || fetch(asset(name)));
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    return response.json();
  });
}

/** Elias' rating. The publishing workflow asks Chess.com for it, so visitors never do. */
export async function loadJourney() {
  if (!WEB) return JSON.parse(embedded('journey-data'));
  const response = await fetch(new URL('../journey.json', import.meta.url));
  if (!response.ok) throw new Error(`journey: ${response.status}`);
  return response.json();
}

/** The Stockfish worker. Called only once something really has to be computed. */
export async function startEngine() {
  if (WEB) return new Worker(asset('engine'));
  if (document.readyState === 'loading') {
    await new Promise((done) =>
      document.addEventListener('DOMContentLoaded', done, { once: true }),
    );
  }
  // The script fetches its wasm. The preamble hands it the embedded bytes instead, which also works on file://
  const head = `{const s=atob("${embedded('engine-wasm').trim()}"),b=new Uint8Array(s.length);for(let i=0;i<b.length;i++)b[i]=s.charCodeAt(i);self.fetch=()=>Promise.resolve(new Response(b,{headers:{"content-type":"application/wasm"}}));${QUIET}}\n`;
  const url = URL.createObjectURL(
    new Blob([head, embedded('engine-js')], { type: 'text/javascript' }),
  );
  const worker = new Worker(url);
  worker.addEventListener('message', () => URL.revokeObjectURL(url), { once: true });
  return worker;
}

// Inside the worker: keep the console quiet and report a failed start
const QUIET =
  'console.log=console.warn=console.error=()=>{};addEventListener("unhandledrejection",e=>{e.preventDefault();postMessage("failed")})';
