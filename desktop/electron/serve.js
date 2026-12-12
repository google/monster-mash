'use strict';
// Pure helpers of the app:// protocol handler (kept separate from Electron so
// they can be unit tested with plain node).

const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm', // required for WebAssembly.instantiateStreaming
  '.data': 'application/octet-stream',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mov': 'video/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

// Maps a request URL to a file inside rootDir. Returns null when the path
// would leave rootDir (path traversal) or is malformed.
function resolveRequestPath(rootDir, requestUrl, entry) {
  let rel;
  try {
    rel = decodeURIComponent(new URL(requestUrl).pathname);
  } catch (err) {
    return null;
  }
  if (rel.indexOf('\0') !== -1) return null;
  if (rel === '' || rel === '/') rel = '/' + entry;
  const root = path.resolve(rootDir);
  const file = path.resolve(root, '.' + rel);
  if (file !== root && file.indexOf(root + path.sep) !== 0) return null;
  return file;
}

// Everything is local: no remote scripts, styles or connections are needed.
// 'unsafe-inline' is needed by the Emscripten shell page, the eval/wasm
// entries by the Emscripten runtime.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' data: blob:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

module.exports = { mimeFor, resolveRequestPath, CSP };
