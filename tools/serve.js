/**
 * A small web server that behaves like GitHub Pages: folders, ETag, ten minutes of browser cache,
 * gzip, and 404.html for everything that is not there.
 *
 *   npm start               shows dist/ on http://localhost:8080/arcline/
 *   npm start -- 3000       on another port
 *
 * The tests use the same server through serve().
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const DIST = path.resolve(import.meta.dirname, '../dist');

const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const TEXT = /text|json|svg/;

/**
 * Starts a server for a folder.
 * @param {string} root folder to show
 * @param {object} [options]
 * @param {string} [options.base] path under which the folder appears, with slashes on both ends
 * @param {number} [options.port] 0 picks a free one
 * @param {(request, response, name: string) => unknown} [options.before] runs first; a true result means it has answered
 * @returns {Promise<http.Server & {root: string, url: string}>} `root` may be changed while it runs
 */
export function serve(root, { base = '/', port = 0, before } = {}) {
  const server = http.createServer(async (request, response) => {
    try {
      const address = decodeURIComponent(request.url.split(/[?#]/)[0]);
      if (!address.startsWith(base)) {
        response.writeHead(302, { location: base });
        return response.end();
      }
      const name = address.slice(base.length);
      if (await before?.(request, response, name)) return;
      await answer(server.root, name, request, response);
    } catch (error) {
      response.writeHead(error instanceof URIError ? 400 : 500);
      response.end();
    }
  });
  server.root = root;
  return new Promise((done) => {
    server.listen(port, '127.0.0.1', () => {
      server.url = `http://127.0.0.1:${server.address().port}${base}`;
      done(server);
    });
  });
}

async function answer(root, name, request, response) {
  let file = path.join(root, name);
  if (file !== root && !file.startsWith(root + path.sep)) file = root; // nothing outside the folder
  if (name === '' || name.endsWith('/')) file = path.join(file, 'index.html');
  let body = await readFile(file).catch(() => null);
  let status = 200;
  if (!body && existsSync(path.join(file, 'index.html'))) {
    response.writeHead(301, { location: `${request.url.split(/[?#]/)[0]}/` });
    return response.end();
  }
  if (!body) {
    status = 404;
    file = path.join(root, '404.html');
    body = await readFile(file).catch(() => Buffer.from('Not found'));
  }
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const etag = `W/"${createHash('sha256').update(body).digest('hex').slice(0, 16)}"`;
  const headers = { 'content-type': type, etag, 'cache-control': 'max-age=600' };
  if (status === 200 && request.headers['if-none-match'] === etag) {
    response.writeHead(304, headers);
    return response.end();
  }
  if (TEXT.test(type) && /gzip/.test(request.headers['accept-encoding'] || '')) {
    body = gzipSync(body, { level: 1 });
    headers['content-encoding'] = 'gzip';
    headers.vary = 'Accept-Encoding';
  }
  response.writeHead(status, { ...headers, 'content-length': body.length });
  response.end(body);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(DIST)) {
    console.error('Nothing to show yet. Run npm run build first.');
    process.exit(1);
  }
  const server = await serve(DIST, { base: '/arcline/', port: Number(process.argv[2]) || 8080 });
  console.log(server.url.replace('127.0.0.1', 'localhost'));
}
