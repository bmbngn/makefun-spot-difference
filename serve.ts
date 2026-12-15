// ONE SEASON LATER local server: a deliberately tiny static file server
// (Node standard library only) so the game plays with `node serve.ts`
// at http://localhost:8080. It serves only game/, refuses path
// traversal, and sends the handful of MIME types a canvas game needs.
// PORT env overrides the port (the screenshot script uses a free one).
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const port = Number(process.env.PORT) || 8080;
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname: string;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { response.writeHead(400).end('bad request'); return; }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(root, normalize(pathname)));
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end('forbidden'); return;
  }
  let size: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch { response.writeHead(404).end('not found'); return; }
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`ONE SEASON LATER at http://localhost:${port} (serving game/)`);
});

// The game itself makes no network requests: index.html plus five ES
// modules (data, engine, art, audio, main) and procedural canvas art.
// This server exists purely so ES modules load over http instead of
// file://, where browsers block module CORS. Screenshot states are
// plain query strings (?shot=cover|blitz|map|festival) rendered by the
// same code path as play, frozen so nothing drifts before the shutter.
