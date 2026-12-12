'use strict';
// Serves the web build on http://127.0.0.1:PORT (offline, local only).
// Usage: node scripts/serve-web.js [dir] [port]     (default: app/web, 8080)
// A page that loads WebAssembly cannot run from file://, so a tiny local
// server is needed; it never listens on the network, only on 127.0.0.1.

const fs = require('fs');
const http = require('http');
const path = require('path');
const { mimeFor, resolveRequestPath, CSP } = require('../electron/serve');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..', 'app', 'web'));
const port = parseInt(process.argv[3] || process.env.PORT || '8080', 10);
const entry = fs.existsSync(path.join(root, 'index.html')) ? 'index.html' : 'monstermash.html';

if (!fs.existsSync(path.join(root, entry))) {
  console.error('Web build not found in ' + root + '\nRun:  npm run build   (or npm run assemble after a WASM build)');
  process.exit(1);
}

const server = http.createServer(function(req, res) {
  const file = resolveRequestPath(root, 'http://localhost' + req.url, entry);
  if (!file) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, function(err, st) {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const headers = { 'Content-Type': mimeFor(file), 'Content-Length': st.size, 'Cache-Control': 'no-cache' };
    if (/\.html$/.test(file)) headers['Content-Security-Policy'] = CSP;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(port, '127.0.0.1', function() {
  console.log('Monster Mash is running at  http://127.0.0.1:' + port + '/   (Ctrl+C to stop)');
});
