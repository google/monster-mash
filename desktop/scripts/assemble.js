'use strict';
// Collects everything the desktop app serves into desktop/app/web:
//   - the Emscripten build (html, js, wasm, data)
//   - the UI scripts/styles of src/ui and the helper libraries in third_party
//   - Bootstrap, jQuery and Popper from node_modules (so the app works offline)

const fs = require('fs');
const path = require('path');
const { paths, copyFile } = require('./lib');

function fail(message) {
  console.error('\n' + message + '\n');
  process.exit(1);
}

const html = path.join(paths.buildDir, 'monstermash.html');
if (!fs.existsSync(html)) {
  fail('The WebAssembly build was not found (' + html + ').\nRun:  npm run build:wasm');
}

fs.rmSync(paths.webDir, { recursive: true, force: true });
fs.mkdirSync(paths.webDir, { recursive: true });

// 1) emscripten output: monstermash.html / .js / .wasm / .data
fs.readdirSync(paths.buildDir)
  .filter(function(f) { return /^monstermash\.(html|js|wasm|data)$/.test(f); })
  .forEach(function(f) { copyFile(path.join(paths.buildDir, f), path.join(paths.webDir, f)); });

// 2) the files the page loads from "includes/"
const inc = path.join(paths.webDir, 'includes');
['main.css', 'main.js', 'symmetry.js', 'front.js', 'svgimport.js'].forEach(function(f) {
  copyFile(path.join(paths.ui, f), path.join(inc, f));
});
copyFile(path.join(paths.emscriptenUi, 'module.js'), path.join(inc, 'module.js'));
copyFile(path.join(paths.fileSaver, 'FileSaver.js'), path.join(inc, 'FileSaver.js'));

// 2b) icons (src/ui/imgs). The original demo images (examples, tutorial videos)
// are hosted on the demo site and are not part of the source repository.
const imgsSrc = path.join(paths.ui, 'imgs');
if (fs.existsSync(imgsSrc)) {
  fs.readdirSync(imgsSrc).forEach(function(f) {
    copyFile(path.join(imgsSrc, f), path.join(paths.webDir, 'imgs', f));
  });
}

// 3) vendor libraries
const vendor = [
  ['bootstrap/dist/css/bootstrap.min.css', 'bootstrap.min.css'],
  ['bootstrap/dist/js/bootstrap.bundle.min.js', 'bootstrap.bundle.min.js'],
  ['jquery/dist/jquery.slim.min.js', 'jquery.slim.min.js'],
  ['popper.js/dist/umd/popper.min.js', 'popper.min.js'],
];
vendor.forEach(function(pair) {
  const from = path.join(paths.nodeModules, pair[0]);
  if (!fs.existsSync(from)) fail('Missing ' + from + '.\nRun:  npm install');
  copyFile(from, path.join(inc, 'vendor', pair[1]));
});

console.log('Desktop app assets are ready in ' + paths.webDir);
