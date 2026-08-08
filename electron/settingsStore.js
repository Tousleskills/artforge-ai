const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const DEFAULTS = {
  apiKey: '',
  generateModel: 'gemini-3-pro-image-preview',
  editModel: 'gemini-3-pro-image-preview',
};

// Le fichier vit a cote du logiciel (dossier du projet en dev, dossier de
// l'executable une fois installe) plutot que dans le profil utilisateur,
// pour rester portable quel que soit l'endroit ou l'app est installee.
function getSettingsPath() {
  const baseDir = app.isPackaged
    ? path.dirname(app.getPath('exe'))
    : path.join(__dirname, '..');
  return path.join(baseDir, 'settings.json');
}

function loadSettings() {
  const settingsPath = getSettingsPath();
  if (!fs.existsSync(settingsPath)) return { ...DEFAULTS };
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    return { ...DEFAULTS, ...raw };
  } catch {
    return { ...DEFAULTS };
  }
}

module.exports = { loadSettings, DEFAULTS };
