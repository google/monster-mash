'use strict';
// Electron main process: serves the WebAssembly build through a private app://
// scheme (a file:// page cannot stream-compile .wasm files) and shows it in a
// window. All the application logic lives in the web page.

const { app, BrowserWindow, Menu, protocol, net, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { mimeFor, resolveRequestPath, CSP } = require('./serve');

const ENTRY = 'monstermash.html';
// when packaged, the web files are unpacked from the asar archive (they are big)
const WEB_ROOT = path.join(__dirname, '..', 'app', 'web')
  .replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);

protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
}]);

// helps WebGL on blocklisted (older) GPUs
app.commandLine.appendSwitch('ignore-gpu-blocklist');

function registerAppProtocol() {
  protocol.handle('app', async function(request) {
    const file = resolveRequestPath(WEB_ROOT, request.url, ENTRY);
    if (!file) return new Response('Forbidden', { status: 403 });
    let stat;
    try { stat = fs.statSync(file); } catch (err) { stat = null; }
    if (!stat || !stat.isFile()) return new Response('Not found', { status: 404 });

    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers({ 'content-type': mimeFor(file) });
    if (path.extname(file).toLowerCase() === '.html') headers.set('content-security-policy', CSP);
    return new Response(res.body, { status: 200, headers: headers });
  });
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit' }] },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ]));
}

function openExternally(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1120,
    height: 940,
    minWidth: 1060,
    minHeight: 880,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    title: 'Monster Mash',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', function() { win.show(); });

  // links in the help dialog open in the system browser, never in the app
  win.webContents.setWindowOpenHandler(function(details) {
    openExternally(details.url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', function(event, url) {
    if (!url.startsWith('app://')) {
      event.preventDefault();
      openExternally(url);
    }
  });

  win.loadURL('app://monstermash/' + ENTRY);
}

app.whenReady().then(function() {
  if (!fs.existsSync(path.join(WEB_ROOT, ENTRY))) {
    dialog.showErrorBox('Monster Mash',
      'The web build was not found in:\n' + WEB_ROOT + '\n\nRun "npm run build" first (see DESKTOP.md).');
    app.quit();
    return;
  }
  registerAppProtocol();
  buildMenu();
  createWindow();

  app.on('activate', function() {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function() {
  if (process.platform !== 'darwin') app.quit();
});
