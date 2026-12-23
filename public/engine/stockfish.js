// Starts Stockfish in a worker. It looks for its wasm next to this file, under the same name.
// Source and licence: THIRD-PARTY.md
console.log = console.warn = console.error = () => {};
addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  postMessage('failed');
});
importScripts('stockfish-19-lite-single.js');
