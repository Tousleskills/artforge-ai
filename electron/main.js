const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { loadSettings, saveSettings, saveLastImage, loadLastImage } = require('./settingsStore');
const { generateImages, editImage, rewritePromptAsGameArtist, rewritePromptAsConceptArtist } = require('../src/shared/geminiClient');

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
      sandbox: true,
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

// ---------- Vertex AI ----------

ipcMain.handle('vertex:rewritePrompt', async (_evt, { prompt }) => {
  const settings = loadSettings();
  try {
    const result = await rewritePromptAsGameArtist(settings, prompt);
    return { ok: true, prompt: result.prompt, cost: result.cost };
  } catch (err) {
    return { ok: false, prompt, error: err.message || String(err) };
  }
});

ipcMain.handle('vertex:rewriteConceptPrompt', async (_evt, { prompt }) => {
  const settings = loadSettings();
  try {
    const result = await rewritePromptAsConceptArtist(settings, prompt);
    return { ok: true, prompt: result.prompt, aspectRatio: result.aspectRatio, cost: result.cost };
  } catch (err) {
    return { ok: false, prompt, error: err.message || String(err) };
  }
});

ipcMain.handle('vertex:generate', async (_evt, params) => {
  const settings = loadSettings();
  try {
    const result = await generateImages(settings, params);
    return { ok: true, images: result.images, cost: result.cost };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('vertex:edit', async (_evt, params) => {
  const settings = loadSettings();
  try {
    const result = await editImage(settings, params);
    return { ok: true, images: result.images, cost: result.cost };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

// ---------- Fichiers ----------

ipcMain.handle('file:exportPng', async (_evt, { dataUrl, suggestedName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Telecharger l\'image',
    defaultPath: suggestedName || 'artwork.png',
    filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (result.canceled || !result.filePath) return { ok: false };
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  fs.writeFileSync(result.filePath, Buffer.from(base64, 'base64'));
  return { ok: true, path: result.filePath };
});

// ---------- Derniere image (restauree au demarrage) ----------

ipcMain.handle('image:saveLast', (_evt, { slot, dataUrl }) => {
  try {
    saveLastImage(slot, dataUrl);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('image:loadLast', (_evt, { slot }) => {
  try {
    return { ok: true, dataUrl: loadLastImage(slot) };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

// ---------- Parametres ----------

ipcMain.handle('settings:load', () => {
  return { ok: true, settings: loadSettings() };
});

ipcMain.handle('settings:save', (_evt, settings) => {
  try {
    saveSettings(settings);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
