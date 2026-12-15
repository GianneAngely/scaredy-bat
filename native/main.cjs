// Scaredy Bat desktop shell: loads the staged web game (www/) from disk. No menu bar, links open in the real browser.
// Smoke test: SB_SMOKE=1 runs hidden and muted, waits for window.SB.game past Boot, prints OK + active scene, then quits.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const INDEX = path.join(__dirname, 'www', 'index.html');
const smoke = process.env.SB_SMOKE === '1';
if (smoke) app.commandLine.appendSwitch('mute-audio');

function menu() {
  if (process.platform !== 'darwin') { Menu.setApplicationMenu(null); return; }
  // macOS always shows the system menu bar; keep only the app menu so Cmd+Q / fullscreen work
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'hide' }, { role: 'quit' }] },
  ]));
}

function runSmoke(win) {
  const t0 = Date.now();
  const tick = async () => {
    let scene = null;
    try {
      scene = await win.webContents.executeJavaScript(
        '(window.SB && window.SB.game && window.SB.game.scene) ? (window.SB.game.scene.getScenes(true).map(s => s.scene.key).join(",") || "(booting)") : null');
    } catch (e) { /* page still loading */ }
    // pass once the game is past Boot (art decoded, first real scene up)
    if (scene && scene !== '(booting)' && scene !== 'Boot') { console.log(`OK scene=${scene}`); app.exit(0); return; }
    if (Date.now() - t0 > 30000) { console.log(`FAIL no SB.game after 30s (last=${scene})`); app.exit(1); return; }
    setTimeout(tick, 250);
  };
  tick();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, minWidth: 640, minHeight: 360, resizable: true,
    show: false, backgroundColor: '#1c1f3a', title: 'Scaredy Bat', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, devTools: !app.isPackaged, backgroundThrottling: !smoke },
  });
  win.removeMenu();
  win.on('page-title-updated', (e) => e.preventDefault());
  if (!smoke) win.once('ready-to-show', () => win.show());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) void shell.openExternal(url); } });
  void win.loadURL(pathToFileURL(INDEX).toString() + (smoke ? '?mute' : ''));
  if (smoke) runSmoke(win);
  return win;
}

app.whenReady().then(() => {
  menu();
  if (smoke) app.dock?.hide();
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => app.quit());
