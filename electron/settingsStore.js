const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const DEFAULTS = {
  projectId: '',
  location: 'us-central1',
  keyFilePath: '',
  generateModel: 'imagen-4.0-generate-001',
  editModel: 'imagegeneration@006',
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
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

function saveSettings(settings) {
  const merged = { ...loadSettings(), ...settings };
  fs.writeFileSync(getSettingsPath(), JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

module.exports = { loadSettings, saveSettings, DEFAULTS };
