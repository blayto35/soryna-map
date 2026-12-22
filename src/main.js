const electron = require('electron');

const { app, BrowserWindow, ipcMain, clipboard, shell, dialog } = electron;
const fs = require('fs');
const path = require('path');

const store = require('./store');
const SM = require('./shared/model');

const PRELOAD = path.join(__dirname, 'preload.js');
const DEFAULTS = { portraits: true, vision: true, labels: true, speed: 900, sidebar: true, mapStyle: 'official' };
const FILE_FILTER = [{ name: 'Scénario Soryna Map', extensions: ['json'] }];
let mainWin = null;

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 700,
    backgroundColor: '#0b0b10',
    title: 'Soryna Map',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false },
  });
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWin.on('leave-full-screen', () => mainWin.webContents.send('fullscreen', false));
  mainWin.on('closed', () => (mainWin = null));
}

const settings = () => ({ ...DEFAULTS, ...store.getSettings() });
const stamp = () => new Date().toISOString().slice(0, 10);
const safeName = (s) => String(s || 'scenario').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'scenario';

/** Capture d'une zone de la fenêtre (le tableau), en PNG. */
async function capture(rect) {
  const r = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) };
  return mainWin.webContents.capturePage(r);
}

/** Image dans le presse-papiers (API asynchrone d'Electron 45, ancienne API en repli). */
async function copyImage(img) {
  if (typeof clipboard.writeImage === 'function') return clipboard.writeImage(img);
  const item = new electron.ClipboardItem({ 'image/png': new Blob([img.toPNG()], { type: 'image/png' }) });
  return clipboard.write([item]);
}

function readScenarioFile(file) {
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (json.app !== 'soryna-map') throw new Error("ce fichier n'est pas un scénario Soryna Map");
  const list = Array.isArray(json.scenarios) ? json.scenarios : json.scenario ? [json.scenario] : [];
  return list.map(SM.normalizeScenario).filter(Boolean).map((sc) => {
    delete sc.template;
    return sc;
  });
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({ version: require('../package.json').version, dataFile: store.dataFile(), platform: process.platform }));
  ipcMain.handle('settings:get', () => settings());
  ipcMain.handle('settings:set', (_e, patch) => {
    store.setSettings(patch || {});
    return settings();
  });

  ipcMain.handle('scenarios:list', () => store.listScenarios());
  ipcMain.handle('scenarios:save', (_e, sc) => {
    const clean = SM.normalizeScenario(sc);
    if (!clean) return null;
    delete clean.template;
    clean.updatedAt = Date.now();
    return store.saveScenario(clean);
  });
  ipcMain.handle('scenarios:delete', (_e, id) => {
    store.deleteScenario(id);
    return true;
  });

  // Fichiers de scénarios, pour les partager entre coachs
  ipcMain.handle('scenarios:export', async (_e, list) => {
    const many = list.length > 1;
    const { canceled, filePath } = await dialog.showSaveDialog(mainWin, {
      title: many ? 'Exporter tous les scénarios' : 'Exporter le scénario',
      defaultPath: many ? `soryna-map-${stamp()}.json` : `${safeName(list[0].name)}.json`,
      filters: FILE_FILTER,
    });
    if (canceled || !filePath) return { ok: false };
    const body = { app: 'soryna-map', version: 1, exportedAt: Date.now(), scenarios: list.map(SM.normalizeScenario) };
    fs.writeFileSync(filePath, JSON.stringify(body, null, 2), 'utf8');
    return { ok: true, filePath };
  });
  ipcMain.handle('scenarios:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWin, { title: 'Importer des scénarios', properties: ['openFile', 'multiSelections'], filters: FILE_FILTER });
    if (canceled || !filePaths.length) return { ok: false };
    const out = [];
    try {
      for (const f of filePaths) out.push(...readScenarioFile(f));
    } catch (err) {
      return { ok: false, error: `Fichier illisible : ${err.message}.` };
    }
    // Un scénario déjà présent est importé en copie, pour ne rien écraser
    const have = new Set(store.listScenarios().map((s) => s.id));
    const added = out.map((sc) => (have.has(sc.id) ? SM.duplicate(sc, `${sc.name} (importé)`) : sc));
    store.importScenarios(added);
    return { ok: true, scenarios: added };
  });

  // Images du tableau
  ipcMain.handle('image:copy', async (_e, rect) => {
    try {
      await copyImage(await capture(rect));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: `Copie impossible (${err.message}).` };
    }
  });
  ipcMain.handle('image:save', async (_e, { rect, name }) => {
    const img = await capture(rect);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWin, { title: "Enregistrer l'image", defaultPath: `${safeName(name)}.png`, filters: [{ name: 'Image PNG', extensions: ['png'] }] });
    if (canceled || !filePath) return { ok: false };
    fs.writeFileSync(filePath, img.toPNG());
    return { ok: true, filePath };
  });
  ipcMain.handle('image:pick-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWin, { title: 'Dossier où enregistrer les étapes', properties: ['openDirectory', 'createDirectory'] });
    return canceled || !filePaths.length ? null : filePaths[0];
  });
  ipcMain.handle('image:save-to', async (_e, { rect, dir, name }) => {
    const img = await capture(rect);
    const file = path.join(dir, `${safeName(name)}.png`);
    fs.writeFileSync(file, img.toPNG());
    return { ok: true, file };
  });
  ipcMain.handle('folder:open', (_e, p) => shell.openPath(p));

  ipcMain.handle('window:fullscreen', (_e, on) => {
    if (mainWin) mainWin.setFullScreen(!!on);
    return true;
  });
  ipcMain.handle('data:open-folder', () => shell.showItemInFolder(store.dataFile()));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWin) return;
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.focus();
  });
  app.whenReady().then(() => {
    app.setAppUserModelId('com.blayto.soryna-map');
    registerIpc();
    createMainWindow();
  });
  app.on('before-quit', () => store.flush());
  app.on('window-all-closed', () => app.quit());
}
