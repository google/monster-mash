'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { mimeFor, resolveRequestPath, CSP } = require('../electron/serve');

const ROOT = path.resolve('/srv/web');
const url = function(p) { return 'app://monstermash' + p; };

test('maps the root and plain paths into the web root', function() {
  assert.strictEqual(resolveRequestPath(ROOT, url('/'), 'monstermash.html'), path.join(ROOT, 'monstermash.html'));
  assert.strictEqual(resolveRequestPath(ROOT, url('/monstermash.wasm'), 'x.html'), path.join(ROOT, 'monstermash.wasm'));
  assert.strictEqual(resolveRequestPath(ROOT, url('/includes/vendor/popper.min.js'), 'x.html'),
    path.join(ROOT, 'includes', 'vendor', 'popper.min.js'));
});

test('ignores query strings and fragments', function() {
  assert.strictEqual(resolveRequestPath(ROOT, url('/monstermash.js?v=3#a'), 'x.html'), path.join(ROOT, 'monstermash.js'));
});

test('rejects path traversal, also when encoded', function() {
  // The URL parser itself collapses "..", "%2e%2e" and "/./" segments, so those
  // end up inside the root; the dangerous input is an encoded slash (%2f),
  // which only becomes "/" after decoding.
  assert.strictEqual(resolveRequestPath(ROOT, url('/../secret.txt'), 'x.html'), path.join(ROOT, 'secret.txt'));
  assert.strictEqual(resolveRequestPath(ROOT, url('/%2e%2e/secret.txt'), 'x.html'), path.join(ROOT, 'secret.txt'));
  assert.strictEqual(resolveRequestPath(ROOT, url('/%2e%2e%2fsecret.txt'), 'x.html'), null);
  assert.strictEqual(resolveRequestPath(ROOT, url('/includes%2f..%2f..%2fsecret.txt'), 'x.html'), null);
  assert.strictEqual(resolveRequestPath(ROOT, url('/..%5c..%5csecret.txt'), 'x.html') === null ||
    path.sep === '/', true); // backslash is only a separator on Windows
  assert.strictEqual(resolveRequestPath(ROOT, url('/a%00b'), 'x.html'), null);
});

test('never resolves outside the root for any path', function() {
  ['/..', '/../..', '/./../x', '/%2e%2e', '/a/../../x', '//etc/passwd'].forEach(function(p) {
    const r = resolveRequestPath(ROOT, url(p), 'x.html');
    assert.ok(r === null || r === ROOT || r.indexOf(ROOT + path.sep) === 0, p + ' -> ' + r);
  });
});

test('serves wasm with the mime type needed for streaming compilation', function() {
  assert.strictEqual(mimeFor('a/b/monstermash.wasm'), 'application/wasm');
  assert.strictEqual(mimeFor('MONSTERMASH.JS'), 'text/javascript; charset=utf-8');
  assert.strictEqual(mimeFor('x.unknown'), 'application/octet-stream');
});

test('CSP allows no remote origins', function() {
  assert.ok(!/https?:/.test(CSP));
  assert.ok(CSP.includes("object-src 'none'"));
});
