function assertConfigured(settings) {
  if (!settings.apiKey || !settings.apiKey.trim()) {
    throw new Error('Aucune cle API renseignee. Ouvrez Parametres.');
  }
}

async function testAuth(settings) {
  try {
    assertConfigured(settings);
    const model = settings.generateModel || 'gemini-3-pro-image-preview';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}`, {
      headers: { 'x-goog-api-key': settings.apiKey.trim() },
    });
    if (!res.ok) {
      const text = await res.text();
      let msg = `Erreur HTTP ${res.status}`;
      try { msg = JSON.parse(text).error.message; } catch { /* ignore */ }
      throw new Error(msg);
    }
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

async function callGenerateContent(settings, model, body) {
  assertConfigured(settings);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': settings.apiKey.trim(),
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

  if (!data || !Array.isArray(data.candidates)) {
    throw new Error("Reponse inattendue de l'API (pas de champ 'candidates').");
  }

  const images = [];
  for (const candidate of data.candidates) {
    const parts = candidate && candidate.content && candidate.content.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (part && part.inlineData && part.inlineData.data) {
        images.push(`data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`);
      }
    }
  }
  return images;
}

async function generateImages(settings, params) {
  assertConfigured(settings);
  const { prompt, sampleCount = 1, aspectRatio = '1:1' } = params;
  if (!prompt || !prompt.trim()) {
    throw new Error('Le prompt de generation est vide.');
  }

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio },
      candidateCount: Math.min(Math.max(sampleCount, 1), 4),
    },
  };

  return callGenerateContent(settings, settings.generateModel, body);
}

async function editImage(settings, params) {
  assertConfigured(settings);
  const {
    prompt,
    imageBase64,
    editMode = 'inpainting-insert',
    sampleCount = 1,
  } = params;

  if (!imageBase64) throw new Error("Aucune image de base fournie pour l'edition.");

  const instruction = editMode === 'inpainting-remove'
    ? `Supprime l'element suivant de l'image et remplis la zone de maniere naturelle et coherente avec le reste de l'image : ${prompt || 'l\'element indique'}. Garde le reste de l'image identique.`
    : `Modifie cette image en respectant cette instruction, en gardant le reste de l'image identique : ${prompt}`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: instruction },
          { inlineData: { mimeType: 'image/png', data: stripDataUrl(imageBase64) } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      candidateCount: Math.min(Math.max(sampleCount, 1), 4),
    },
  };

  return callGenerateContent(settings, settings.editModel, body);
}

module.exports = { generateImages, editImage, testAuth };
