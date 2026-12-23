// Lokaler Server zum Ausprobieren:  node tools/serve.js [Port]
const http = require('http');
const fs = require('fs');
const path = require('path');
const R = path.resolve(__dirname, '..');
const port = +process.argv[2] || 8080;
const TYPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};
http
  .createServer((q, r) => {
    let f;
    try {
      f = path.join(R, decodeURIComponent(q.url.split(/[?#]/)[0]));
    } catch (e) {
      f = R;
    }
    if (f === R || f === R + path.sep) f = path.join(R, 'index.html');
    if (!f.startsWith(R + path.sep)) {
      r.writeHead(403);
      return r.end();
    }
    fs.readFile(f, (e, b) => {
      if (e) {
        r.writeHead(404);
        return r.end();
      }
      r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' });
      r.end(b);
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
