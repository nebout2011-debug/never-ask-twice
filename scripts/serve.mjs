// Tiny static server for the offline demo. Serves only /, /web/*, /src/*, /data/tickets.json. Local only (127.0.0.1).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url))); // resolve() strips the trailing separator
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'" };

export function createServer() {
  return http.createServer(async (req, res) => {
    const send = (code, body, type = 'text/plain; charset=utf-8') => { res.writeHead(code, { ...HEADERS, 'Content-Type': type }); res.end(body); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'method not allowed');
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(400, 'bad request'); }
    if (path === '/favicon.ico') { res.writeHead(204, HEADERS); return res.end(); }
    if (path === '/') path = '/web/index.html';
    const file = resolve(ROOT, '.' + path);
    const rel = relative(ROOT, file).split(sep).join('/'); // allow-list the RESOLVED path, so ..%2f tricks cannot escape it
    const allowed = rel.startsWith('web/') || rel.startsWith('src/') || rel === 'data/tickets.json';
    if (!allowed || path.includes('\0') || !TYPES[extname(file)]) return send(404, 'not found');
    try { send(200, await readFile(file), TYPES[extname(file)]); } catch { send(404, 'not found'); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4173;
  createServer().listen(port, '127.0.0.1', () => console.log(`Never Ask Twice demo: http://127.0.0.1:${port}/  (offline, Ctrl+C to stop)`));
}
