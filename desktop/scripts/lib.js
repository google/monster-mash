'use strict';
// Shared helpers of the build scripts.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');

const paths = {
  desktopDir,
  repoRoot,
  src: path.join(repoRoot, 'src'),
  ui: path.join(repoRoot, 'src', 'ui'),
  triangleDir: path.join(repoRoot, 'third_party', 'triangle'),
  emscriptenUi: path.join(repoRoot, 'third_party', 'emscripten-ui'),
  fileSaver: path.join(repoRoot, 'third_party', 'FileSaver'),
  buildDir: path.join(repoRoot, 'build', 'wasm'),
  webDir: path.join(desktopDir, 'app', 'web'),
  nodeModules: path.join(desktopDir, 'node_modules'),
};

const isWindows = process.platform === 'win32';

// true if the command can be found on the PATH
function hasCommand(cmd) {
  const probe = isWindows ? 'where' : 'which';
  return spawnSync(probe, [cmd], { stdio: 'ignore', shell: isWindows }).status === 0;
}

// runs a command with the output shown; exits the process when it fails
function run(cmd, args, options) {
  console.log('\n> ' + [cmd].concat(args).join(' '));
  const result = spawnSync(cmd, args, Object.assign({
    stdio: 'inherit',
    shell: isWindows, // emcmake & co. are .bat files on Windows
  }, options));
  if (result.error) {
    console.error('Could not start "' + cmd + '": ' + result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error('\n"' + cmd + '" failed with exit code ' + result.status + '.');
    process.exit(result.status || 1);
  }
}

function hasTriangle() {
  return fs.existsSync(path.join(paths.triangleDir, 'triangle.c')) &&
         fs.existsSync(path.join(paths.triangleDir, 'triangle.h'));
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

module.exports = { paths, isWindows, hasCommand, run, hasTriangle, copyFile };
