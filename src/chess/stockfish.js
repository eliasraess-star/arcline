/**
 * The life of the Stockfish worker: started when it is needed for the first time, put to sleep
 * after some minutes without work, started again after a failure, and given up after the second one.
 */
const SLEEP_AFTER = 180000; // ms without work until the worker is stopped, it holds some 60 MB
const PATIENCE = 90000; // ms the first start may take on a slow connection
const ATTEMPTS = 2;

/**
 * @param {object} options
 * @param {() => Promise<Worker>} options.start creates the worker
 * @param {() => void} options.onReady the engine waits for its first task
 * @param {(line: string) => void} options.onLine a line of output
 * @param {() => void} options.onLost the worker has failed; whatever it was doing is gone
 * @param {(status: Status) => void} [options.onStatus]
 * @param {number} [options.sleepAfter]
 *
 * @typedef {'off'|'loading'|'busy'|'ready'|'failed'} Status
 *   off = not running, will start by itself when needed; failed = could not be started
 */
export function createStockfish({
  start,
  onReady,
  onLine,
  onLost,
  onStatus = () => {},
  sleepAfter = SLEEP_AFTER,
}) {
  let current = null; // a token while the worker is being created, then {worker}
  let ready = false;
  let busy = false;
  let failures = 0;
  let status = 'off';
  let sleepTimer = 0;
  let startTimer = 0;

  function report() {
    const now =
      failures >= ATTEMPTS
        ? 'failed'
        : !current
          ? 'off'
          : !ready
            ? 'loading'
            : busy
              ? 'busy'
              : 'ready';
    clearTimeout(sleepTimer);
    if (now === 'ready') sleepTimer = setTimeout(stop, sleepAfter);
    if (now === status) return;
    status = now;
    onStatus(status);
  }

  function stop() {
    clearTimeout(startTimer);
    if (current && current.worker) current.worker.terminate();
    current = null;
    ready = busy = false;
    report();
  }

  function fail() {
    failures++;
    stop();
    onLost();
  }

  const send = (...lines) => lines.forEach((line) => current.worker.postMessage(line));

  function hear(line) {
    if (line === 'uciok') send('setoption name Hash value 32', 'isready');
    else if (line === 'readyok') {
      clearTimeout(startTimer);
      ready = true;
      report();
      onReady();
    } else onLine(line);
  }

  /** Starts the engine unless it is running, being started or given up */
  function wake() {
    if (current || failures >= ATTEMPTS) return;
    const mine = (current = { worker: null }); // after a failure only the new worker counts
    const isCurrent = () => current === mine;
    startTimer = setTimeout(() => isCurrent() && fail(), PATIENCE);
    report();
    start()
      .then((worker) => {
        if (!isCurrent()) return void worker.terminate();
        mine.worker = worker;
        worker.onmessage = ({ data }) => {
          if (typeof data !== 'string') return;
          if (data === 'failed' && isCurrent()) return fail();
          for (const line of data.split('\n')) if (isCurrent()) hear(line.trim());
        };
        worker.onerror = (event) => {
          event.preventDefault();
          if (isCurrent()) fail();
        };
        send('uci');
      })
      .catch(() => {
        if (isCurrent()) fail();
      });
  }

  return {
    wake,
    send,
    fail,
    stop,
    isReady: () => ready,
    status: () => status,
    /** Tells whether a search is running; without one the worker may fall asleep */
    setBusy(value) {
      if (value && !busy) busy = true;
      else if (!value) busy = false;
      report();
    },
    /** It works, so earlier failures no longer matter */
    forgive() {
      failures = 0;
    },
  };
}
