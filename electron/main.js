const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const {
  loadSettings,
  saveSettings,
} = require('./settingsStore');
const { generateImages, editImage, testAuth } = require('./vertexClient');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#1e1f22',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ---------- Settings ----------

ipcMain.handle('settings:load', () => loadSettings());

ipcMain.handle('settings:save', (_evt, settings) => {
  saveSettings(settings);
  return { ok: true };
});

ipcMain.handle('settings:pickKeyFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Selectionner le fichier de cle de compte de service (JSON)',
    filters: [{ name: 'Cle JSON', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// ---------- Vertex AI ----------

ipcMain.handle('vertex:testAuth', async () => {
  const settings = loadSettings();
  return testAuth(settings);
});

ipcMain.handle('vertex:generate', async (_evt, params) => {
  const settings = loadSettings();
  try {
    const images = await generateImages(settings, params);
    return { ok: true, images };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('vertex:edit', async (_evt, params) => {
  const settings = loadSettings();
  try {
    const images = await editImage(settings, params);
    return { ok: true, images };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

// ---------- Fichiers ----------

ipcMain.handle('file:exportPng', async (_evt, { dataUrl, suggestedName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Exporter en PNG',
    defaultPath: suggestedName || 'pixel-art.png',
    filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (result.canceled || !result.filePath) return { ok: false };
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync(result.filePath, Buffer.from(base64, 'base64'));
  return { ok: true, path: result.filePath };
});

ipcMain.handle('file:importImage', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Importer une image',
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return { ok: false };
  const filePath = result.filePaths[0];
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const mime = ext === 'jpg' ? 'jpeg' : ext;
  return { ok: true, dataUrl: `data:image/${mime};base64,${buf.toString('base64')}` };
});

ipcMain.handle('project:save', async (_evt, { json, suggestedName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Enregistrer le projet',
    defaultPath: suggestedName || 'projet.pxai.json',
    filters: [{ name: 'Projet PixelForge', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) return { ok: false };
  fs.writeFileSync(result.filePath, json, 'utf-8');
  return { ok: true, path: result.filePath };
});

ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Ouvrir un projet',
    filters: [{ name: 'Projet PixelForge', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return { ok: false };
  const json = fs.readFileSync(result.filePaths[0], 'utf-8');
  return { ok: true, json };
});
