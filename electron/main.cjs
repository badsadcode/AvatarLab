/** Desktop shell. The page has no Node access; everything goes through the small, typed bridge in preload.cjs. */
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, net, shell } = require('electron');
const fs = require('fs/promises'), path = require('path'), { pathToFileURL } = require('url');
const DEV = process.env.AVATARLAB_DEV, DIST = path.join(__dirname, '../dist'), smoke = process.argv.includes('--smoke');
let win = null, closing = false, dirty = false;
const projectArg = argv => argv.slice(1).find(a => a.endsWith('.avatarlab'));
let pending = projectArg(process.argv);
app.on('open-file', (e, p) => { e.preventDefault(); if (win) void openPath(p); else pending = p; });
app.on('second-instance', (_e, argv) => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); const p = projectArg(argv); if (p) void openPath(p); });
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!smoke && !app.requestSingleInstanceLock()) app.quit();

const userFile = key => path.join(app.getPath('userData'), key.replace(/[^\w-]/g, '') + '.json');
/** write next to the target, then swap, so a crash never leaves half a project behind */
const queue = new Map();
function atomic(file, data) { const next = (queue.get(file) ?? Promise.resolve()).catch(() => {}).then(() => swap(file, data)); queue.set(file, next); return next; }
async function swap(file, data) { const tmp = file + '.tmp'; await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(tmp, data); await fs.rename(tmp, file); }
const load = async p => ({ path: p, name: path.basename(p), bytes: new Uint8Array(await fs.readFile(p)) });

const openPath = async p => { const f = await load(p).catch(() => null); if (f) win.webContents.send('file', f); };

const handlers = {
  startFile: async () => { const p = pending; pending = undefined; return p ? load(p).catch(() => null) : null; },
  open: async (_e, filters, multi) => { const r = await dialog.showOpenDialog(win, { filters, properties: multi ? ['openFile', 'multiSelections'] : ['openFile'] }); return r.canceled ? [] : Promise.all(r.filePaths.map(load)); },
  save: async (_e, file, suggested, bytes, filters) => { let p = file; if (!p) { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), path.basename(suggested)), filters }); if (r.canceled) return null; p = r.filePath; } await atomic(p, Buffer.from(bytes)); return p; },
  folder: async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for the export', properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; },
  write: async (_e, folder, files) => { const root = path.resolve(folder); for (const f of files) { const p = path.resolve(root, f.path); if (!p.startsWith(root + path.sep)) throw new Error('Bad file name'); await atomic(p, Buffer.from(f.bytes)); } return files.length === 1 ? path.resolve(root, files[0].path) : root; },
  get: async (_e, key) => fs.readFile(userFile(key), 'utf8').catch(() => null),
  set: (_e, key, value) => atomic(userFile(key), value),
};
for (const [k, f] of Object.entries(handlers)) ipcMain.handle(k, f);
ipcMain.on('reveal', async (_e, p) => { const s = await fs.stat(p).catch(() => null); if (!s) return; if (s.isDirectory()) shell.openPath(p); else shell.showItemInFolder(p); });
ipcMain.on('title', (_e, t, d) => { dirty = d; win?.setTitle(`${dirty ? '• ' : ''}${t} – AvatarLab`); win?.setDocumentEdited?.(dirty); });
ipcMain.on('close', () => { closing = true; setImmediate(() => { win?.destroy(); app.quit(); }); });

function menu() {
  const c = (label, cmd, accelerator) => ({ label, accelerator, registerAccelerator: false, click: () => win?.webContents.send('menu', cmd) }), mac = process.platform === 'darwin';
  return Menu.buildFromTemplate([...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [c('New project', 'new', 'CmdOrCtrl+N'), c('Open…', 'open', 'CmdOrCtrl+O'), { type: 'separator' }, c('Save', 'save', 'CmdOrCtrl+S'), c('Save as…', 'saveAs', 'CmdOrCtrl+Shift+S'), { type: 'separator' }, c('Import clothing or gear…', 'import'), c('Export…', 'export', 'CmdOrCtrl+E'), c('Make a crowd…', 'crowd'), { type: 'separator' }, { role: mac ? 'close' : 'quit' }] },
    { label: 'Edit', submenu: [c('Undo', 'undo', 'CmdOrCtrl+Z'), c('Redo', 'redo', 'CmdOrCtrl+Shift+Z'), { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }] },
    { label: 'View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
    { label: 'Help', submenu: [c('Shortcuts', 'keys')] }]);
}
app.whenReady().then(async () => {
  protocol.handle('app', async req => { const p = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname))); if (!p.startsWith(DIST)) return new Response('', { status: 403 }); return net.fetch(pathToFileURL(p.endsWith(path.sep) ? path.join(p, 'index.html') : p).toString()).catch(() => new Response('', { status: 404 })); });
  Menu.setApplicationMenu(menu());
  win = new BrowserWindow({ width: 1500, height: 940, minWidth: 1080, minHeight: 680, show: false, backgroundColor: '#17181a', title: 'AvatarLab', icon: path.join(__dirname, '../build/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.once('ready-to-show', () => win.show()); win.on('page-title-updated', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
  // the page always gets a chance to flush its autosave; if it never loaded there is nothing to keep
  win.on('close', async e => { if (closing || win.webContents.isLoading() || win.webContents.isCrashed()) return; e.preventDefault(); let save = false;
    if (dirty && !smoke) { const { response } = await dialog.showMessageBox(win, { type: 'question', message: 'Save this project before closing?', detail: 'If you close without saving, AvatarLab still opens the autosaved copy next time.', buttons: ['Save', 'Close without saving', 'Cancel'], defaultId: 0, cancelId: 2 }); if (response === 2) return; save = response === 0; } win.webContents.send('closing', save); });
  win.on('closed', () => { win = null; });
  win.webContents.on('render-process-gone', () => { closing = true; dialog.showErrorBox('AvatarLab stopped', 'The 3D view crashed. Your work was autosaved and returns when you start the app again.'); app.quit(); });
  await win.loadURL(DEV || 'app://avatarlab/');
});
app.on('window-all-closed', () => app.quit());
