'use strict';
// Compiles the C++ core of Monster Mash to WebAssembly with Emscripten.
//
// Requirements (see DESKTOP.md):
//   - the Emscripten SDK, activated in this terminal (so that "emcmake" works)
//   - CMake and a build tool (Ninja is recommended, "make" also works)
//   - Triangle in third_party/triangle (npm run setup:triangle)

const fs = require('fs');
const path = require('path');
const { paths, isWindows, hasCommand, run, hasTriangle } = require('./lib');

function fail(message) {
  console.error('\n' + message + '\n');
  process.exit(1);
}

if (!hasTriangle()) {
  fail('Triangle was not found in third_party/triangle.\nRun:  npm run setup:triangle');
}
if (!hasCommand('emcmake')) {
  fail([
    'emcmake was not found. Install and activate the Emscripten SDK first:',
    '  git clone https://github.com/emscripten-core/emsdk.git',
    '  cd emsdk && ./emsdk install latest && ./emsdk activate latest',
    '  ' + (isWindows ? 'emsdk_env.bat' : 'source ./emsdk_env.sh') + '   (in the terminal you build from)',
  ].join('\n'));
}
if (!hasCommand('cmake')) {
  fail('CMake was not found. Install it from https://cmake.org/download/');
}

const generatorArgs = hasCommand('ninja') ? ['-G', 'Ninja'] : [];
if (isWindows && generatorArgs.length === 0 && !hasCommand('mingw32-make')) {
  fail('No build tool found. On Windows install Ninja ("winget install Ninja-build.Ninja") and open a new terminal.');
}

fs.mkdirSync(paths.buildDir, { recursive: true });
run('emcmake', ['cmake', '-S', paths.src, '-B', paths.buildDir, '-DCMAKE_BUILD_TYPE=Release'].concat(generatorArgs));
run('cmake', ['--build', paths.buildDir, '--config', 'Release', '--parallel']);

const html = path.join(paths.buildDir, 'monstermash.html');
if (!fs.existsSync(html)) {
  fail('The build finished but ' + html + ' does not exist.');
}
console.log('\nWebAssembly build ready in ' + paths.buildDir);
