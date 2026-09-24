const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const DEFAULTS = {
  apiKey: '',
  generateModel: 'gemini-3-pro-image-preview',
  editModel: 'gemini-3-pro-image-preview',
  // Derniers prompts et choix d'options (Style, Palette, Format, Mode d'edition),
  // restaures au demarrage pour reprendre l'app la ou on l'a laissee.
  genPrompt: '',
  genStyle: '',
  genPalette: '',
  genAspect: '',
  conceptPrompt: '',
  conceptStyle: '',
  conceptPalette: '',
  editPrompt: '',
  editMode: '',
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

// Un fichier absent donne les valeurs par defaut, mais un fichier illisible
// (ex: virgule en trop apres une edition a la main) leve une erreur : le
// remplacer silencieusement par les defauts ferait croire a une cle absente,
// et la sauvegarde suivante ecraserait le fichier et la cle qu'il contient.
function loadSettings() {
  const settingsPath = getSettingsPath();
  if (!fs.existsSync(settingsPath)) return { ...DEFAULTS };
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
  } catch (err) {
    throw new Error(`Le fichier settings.json est invalide (${err.message}). Corrigez-le puis redemarrez l'application.`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error("Le fichier settings.json est invalide (un objet JSON est attendu). Corrigez-le puis redemarrez l'application.");
  }
  return { ...DEFAULTS, ...raw };
}

// Les valeurs viennent du renderer via IPC : seules les cles connues, de type
// texte, sont retenues. Ecriture dans un fichier temporaire puis renommage,
// pour qu'une coupure pendant l'ecriture ne laisse jamais un fichier tronque.
function saveSettings(settings) {
  const patch = {};
  for (const key of Object.keys(DEFAULTS)) {
    if (settings && typeof settings[key] === 'string') patch[key] = settings[key];
  }
  const merged = { ...loadSettings(), ...patch };
  const settingsPath = getSettingsPath();
  const tmpPath = `${settingsPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(merged, null, 2));
  fs.renameSync(tmpPath, settingsPath);
}

// La derniere image generee vit a cote de settings.json, pour la meme
// raison de portabilite, et etre restauree dans le canvas au demarrage.
// Un fichier distinct par onglet (generate / concept) : chacun garde sa
// propre derniere image plutot que de partager un seul slot.
// Liste blanche stricte : "slot" vient du processus renderer via IPC, donc
// non fiable a priori (l'IPC Electron ne doit jamais faire confiance aux
// valeurs du renderer) - sans elle, un slot comme "../../../autre-fichier"
// permettrait d'ecrire/lire un fichier arbitraire hors du dossier prevu.
const LAST_IMAGE_SLOTS = new Set(['generate', 'concept', 'concept-ref']);

function getLastImagePath(slot) {
  if (!LAST_IMAGE_SLOTS.has(slot)) {
    throw new Error(`Slot d'image invalide : ${slot}`);
  }
  const baseDir = app.isPackaged
    ? path.dirname(app.getPath('exe'))
    : path.join(__dirname, '..');
  return path.join(baseDir, `last-image-${slot}.png`);
}

function saveLastImage(slot, dataUrl) {
  const base64 = String(dataUrl).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  fs.writeFileSync(getLastImagePath(slot), Buffer.from(base64, 'base64'));
}

function loadLastImage(slot) {
  const imagePath = getLastImagePath(slot);
  if (!fs.existsSync(imagePath)) return null;
  try {
    const buffer = fs.readFileSync(imagePath);
    return `data:image/png;base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

module.exports = { loadSettings, saveSettings, DEFAULTS, saveLastImage, loadLastImage };
