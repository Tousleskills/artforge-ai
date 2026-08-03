const { GoogleAuth } = require('google-auth-library');

const SCOPES = ['https://www.googleapis.com/auth/cloud-platform'];

function assertConfigured(settings) {
  if (!settings.projectId) {
    throw new Error("Aucun ID de projet Google Cloud renseigne. Ouvrez Parametres.");
  }
  if (!settings.keyFilePath) {
    throw new Error("Aucun fichier de cle de compte de service renseigne. Ouvrez Parametres.");
  }
}

let cachedAuth = null;
let cachedKeyFilePath = null;

function getAuthClient(settings) {
  if (!cachedAuth || cachedKeyFilePath !== settings.keyFilePath) {
    cachedAuth = new GoogleAuth({ keyFile: settings.keyFilePath, scopes: SCOPES });
    cachedKeyFilePath = settings.keyFilePath;
  }
  return cachedAuth;
}

async function getAccessToken(settings) {
  assertConfigured(settings);
  const auth = getAuthClient(settings);
  const client = await auth.getClient();
  const tokenResponse = await client.getAccessToken();
  if (!tokenResponse || !tokenResponse.token) {
    throw new Error("Impossible d'obtenir un jeton d'acces Google Cloud.");
  }
  return tokenResponse.token;
}

async function testAuth(settings) {
  try {
    assertConfigured(settings);
    await getAccessToken(settings);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

function stripDataUrl(base64OrDataUrl) {
  if (!base64OrDataUrl) return base64OrDataUrl;
  const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.*)$/.exec(base64OrDataUrl);
  return match ? match[1] : base64OrDataUrl;
}

function endpointFor(settings, model) {
  const { projectId, location } = settings;
  return `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${model}:predict`;
}

async function callPredict(settings, model, body) {
  const token = await getAccessToken(settings);
  const url = endpointFor(settings, model);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = data && data.error && data.error.message
      ? data.error.message
      : `Erreur HTTP ${res.status} ${res.statusText}`;
    throw new Error(message);
  }

  if (!data || !Array.isArray(data.predictions)) {
    throw new Error("Reponse inattendue de l'API Vertex AI (pas de champ 'predictions').");
  }

  return data.predictions
    .filter((p) => p && p.bytesBase64Encoded)
    .map((p) => `data:${p.mimeType || 'image/png'};base64,${p.bytesBase64Encoded}`);
}

async function generateImages(settings, params) {
  assertConfigured(settings);
  const { prompt, sampleCount = 1, aspectRatio = '1:1' } = params;
  if (!prompt || !prompt.trim()) {
    throw new Error('Le prompt de generation est vide.');
  }

  const body = {
    instances: [{ prompt }],
    parameters: {
      sampleCount: Math.min(Math.max(sampleCount, 1), 4),
      aspectRatio,
      addWatermark: false,
    },
  };

  return callPredict(settings, settings.generateModel, body);
}

async function editImage(settings, params) {
  assertConfigured(settings);
  const {
    prompt,
    imageBase64,
    maskBase64,
    editMode = 'inpainting-insert',
    sampleCount = 1,
    guidanceScale = 60,
  } = params;

  if (!imageBase64) throw new Error("Aucune image de base fournie pour l'edition.");
  if (!maskBase64) throw new Error("Aucun masque fourni pour l'edition.");

  const body = {
    instances: [
      {
        prompt: prompt || '',
        image: { bytesBase64Encoded: stripDataUrl(imageBase64) },
        mask: { image: { bytesBase64Encoded: stripDataUrl(maskBase64) } },
        editMode,
      },
    ],
    parameters: {
      sampleCount: Math.min(Math.max(sampleCount, 1), 4),
      guidanceScale,
    },
  };

  return callPredict(settings, settings.editModel, body);
}

module.exports = { generateImages, editImage, testAuth, getAccessToken };
