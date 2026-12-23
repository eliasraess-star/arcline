/**
 * Reads rated games from the open database of Lichess (https://database.lichess.org, CC0) without
 * keeping the file, which has some 30 GB a month.
 *
 * The file consists of independent pieces of about 5 MB, written by pzstd: a header with a magic
 * number and the size, then a zstd frame. So it is possible to begin anywhere, and to take samples
 * from the whole month instead of its first days only. Needs `curl` and Node 22.15 or newer.
 */
import { execFileSync, spawn } from 'node:child_process';
import { zstdDecompressSync } from 'node:zlib';

const HEADER = Buffer.from('502a4d1804000000', 'hex'); // followed by the size in four bytes
const HEADER_SIZE = 12;
const urlOf = (month) =>
  `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`;

/** Size of a monthly file in bytes */
export function sizeOfMonth(month) {
  const head = execFileSync('curl', ['-sSfI', urlOf(month)], { encoding: 'latin1' });
  const sizes = [...head.matchAll(/^content-length: (\d+)/gim)];
  if (!sizes.length) throw new Error(`No size for ${urlOf(month)}`);
  return Number(sizes.pop()[1]);
}

/** The text of the file, piece by piece, from the first piece behind `offset` on */
async function* piecesFrom(month, offset) {
  const curl = spawn('curl', ['-sSf', '-r', `${offset}-`, urlOf(month)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const ended = new Promise((resolve) => curl.on('close', resolve));
  try {
    let waiting = []; // chunks of the piece that is not complete yet
    let missing = 0;
    let isFound = false;
    for await (const chunk of curl.stdout) {
      waiting.push(chunk);
      missing -= chunk.length;
      if (isFound && missing > 0) continue;
      let data = Buffer.concat(waiting);
      if (!isFound) {
        const at = data.indexOf(HEADER);
        isFound = at >= 0;
        data = data.subarray(Math.max(at, 0));
      }
      while (isFound && data.length >= HEADER_SIZE) {
        const end = HEADER_SIZE + data.readUInt32LE(HEADER_SIZE - 4);
        if (data.length < end) break;
        yield zstdDecompressSync(data.subarray(HEADER_SIZE, end)).toString('latin1');
        data = data.subarray(end);
      }
      waiting = [data];
      if (isFound && data.length >= HEADER_SIZE) {
        missing = HEADER_SIZE + data.readUInt32LE(HEADER_SIZE - 4) - data.length;
      } else missing = 0;
    }
    const code = await ended;
    if (code) throw new Error(`curl has stopped with ${code}`);
  } finally {
    curl.kill();
  }
}

const tag = (head, name) => {
  const at = head.indexOf(`[${name} "`);
  const from = at + name.length + 3;
  return at < 0 ? '' : head.slice(from, head.indexOf('"', from));
};

/** The first half-moves of a game, without comments and numbers */
function firstMoves(text, most) {
  const moves = [];
  const token = /\{[^}]*\}|([a-hKQRBNO][^\s?!]*)/g;
  for (let match; moves.length < most && (match = token.exec(text));) {
    if (match[1]) moves.push(match[1]);
  }
  return moves;
}

/**
 * Games from one place of the month on.
 * @param {string} month '2026-11'
 * @param {number} offset place in the compressed file
 * @param {(tag: (name: string) => string, head: string) => boolean} accept which games to take
 * @param {number} most half-moves per game
 * @returns {AsyncGenerator<string[]>} the moves of each accepted game as they stand in the PGN
 */
export async function* gamesFrom(month, offset, accept, most) {
  let rest = '';
  let isWhole = offset === 0; // elsewhere the text begins in the middle of a game
  for await (const text of piecesFrom(month, offset)) {
    const parts = (rest + text).split('\n\n[Event ');
    rest = parts.pop();
    for (const part of parts) {
      const cut = part.indexOf('\n\n');
      const head = part.slice(0, cut);
      if (isWhole && cut > 0 && accept((name) => tag(head, name), head)) {
        yield firstMoves(part.slice(cut), most);
      }
      isWhole = true;
    }
  }
}
