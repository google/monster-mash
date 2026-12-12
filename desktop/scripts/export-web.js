'use strict';
// Builds a standalone offline web folder: desktop/web-dist (copy of app/web
// plus a zero-dependency server). Needs only Node.js to run, no npm install.
const fs = require('fs');
const path = require('path');
const { paths } = require('./lib');

const out = path.join(paths.desktopDir || path.join(__dirname, '..'), 'web-dist');
if (!fs.existsSync(path.join(paths.webDir, 'monstermash.html'))) {
  console.error('Run  npm run build  first (app/web is missing).');
  process.exit(1);
}
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(paths.webDir, path.join(out, 'site'), { recursive: true });
fs.mkdirSync(path.join(out, 'electron'), { recursive: true });
fs.copyFileSync(path.join(__dirname, '..', 'electron', 'serve.js'), path.join(out, 'electron', 'serve.js'));
fs.mkdirSync(path.join(out, 'scripts'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'serve-web.js'), path.join(out, 'scripts', 'serve-web.js'));
fs.writeFileSync(path.join(out, 'start.bat'), '@echo off\r\ncd /d "%~dp0"\r\nstart "" http://127.0.0.1:8080/\r\nnode scripts\\serve-web.js site 8080\r\n');
fs.writeFileSync(path.join(out, 'start.sh'), '#!/bin/sh\ncd "$(dirname "$0")"\n(command -v xdg-open >/dev/null && xdg-open http://127.0.0.1:8080/ || command -v open >/dev/null && open http://127.0.0.1:8080/) >/dev/null 2>&1 &\nnode scripts/serve-web.js site 8080\n', { mode: 0o755 });
console.log('Offline web folder ready: ' + out + '\nRun start.bat (Windows) or start.sh (macOS/Linux), or: node scripts/serve-web.js site');
