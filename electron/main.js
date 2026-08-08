const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { loadSettings } = require('./settingsStore');
const { generateImages, editImage, rewritePromptAsGameArtist } = require('./vertexClient');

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

// ---------- Vertex AI ----------

ipcMain.handle('vertex:rewritePrompt', async (_evt, { prompt }) => {
  const settings = loadSettings();
  try {
    const rewritten = await rewritePromptAsGameArtist(settings, prompt);
    return { ok: true, prompt: rewritten };
  } catch (err) {
    return { ok: false, prompt, error: err.message || String(err) };
  }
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
