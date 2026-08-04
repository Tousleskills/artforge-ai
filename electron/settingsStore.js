const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const DEFAULTS = {
  apiKey: '',
  generateModel: 'gemini-3-pro-image-preview',
  editModel: 'gemini-3-pro-image-preview',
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

module.exports = { loadSettings, DEFAULTS };
