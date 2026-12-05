// test/serve.mjs — a tiny static web server for local play and for the test suites.
//
// Usage:   node test/serve.mjs                    → http://127.0.0.1:8765/
//          PORT=9000 node test/serve.mjs          → another port
//          BASE_PATH=/piecework-jigsaw/ node test/serve.mjs
//                                                  → serves the site under a sub-path, the way GitHub
//                                                    Pages serves a project site (user.github.io/repo/),
//                                                    which proves every URL in the page is relative.
//
// Why not just open index.html from disk? Browsers block fetch() on file:// pages. The game still
// works there (it falls back to <img> loading), but colour sorting cannot read the pixels of a
// picture loaded that way. Served over http, everything works exactly as it does on GitHub Pages.
//
// No dependencies: only Node's built-in modules.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// The repository root (this file lives in test/), which is what GitHub Pages publishes.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8765);
// Normalise BASE_PATH to "/something/" (or just "/").
const BASE = ('/' + (process.env.BASE_PATH || '/').replace(/^\/+|\/+$/g, '') + '/').replace(/\/+/g, '/');

// Content types for every kind of file the game, the tests and the docs use.
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.woff2': 'font/woff2',
};

// The suites write screenshots and logs to test/out; make sure it exists before any of them run.
fs.mkdirSync(path.join(ROOT, 'test', 'out'), { recursive: true });

const server = http.createServer((req, res) => {
  /** Finish the response with a status code and a short plain-text body. */
  const fail = (code, msg) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'GET only');
  // Strip the query string and decode %-escapes; a malformed escape is a bad request, not a crash.
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return fail(400, 'bad URL'); }
  // Anything outside the base path does not exist on this "site".
  if (!rel.startsWith(BASE)) return fail(404, 'not found');
  rel = rel.slice(BASE.length) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  // Resolve against the root and refuse anything that escapes it ("../" tricks) or contains a NUL byte.
  const file = path.resolve(ROOT, rel);
  if (rel.includes('\0') || (file !== ROOT && !file.startsWith(ROOT + path.sep))) return fail(403, 'outside the site');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return fail(404, 'not found');
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      // Never cache: after a rebuild the next test run must see the new index.html.
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

// Listen on the loopback interface only: this server is for your own machine, not the network.
server.listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} at http://127.0.0.1:${PORT}${BASE}`));
