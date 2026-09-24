// Chargement d'images et post-traitement de style (utilise par la generation/edition IA).

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

// Convertit une image "normale" renvoyee par l'IA en rendu pixel art blocky :
// sous-echantillonnage vers une petite grille (avec lissage, pour moyenner les
// couleurs) puis reagrandissement en plus proche voisin pour des blocs nets.
async function pixelateForStyle(dataUrl, gridSize = 64) {
  const img = await loadImageFromDataUrl(dataUrl);
  const scale = Math.min(gridSize / img.width, gridSize / img.height, 1);
  const gw = Math.max(8, Math.round(img.width * scale));
  const gh = Math.max(8, Math.round(img.height * scale));

  const small = document.createElement('canvas');
  small.width = gw;
  small.height = gh;
  const sctx = small.getContext('2d');
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(img, 0, 0, gw, gh);

  const big = document.createElement('canvas');
  big.width = img.width;
  big.height = img.height;
  const bctx = big.getContext('2d');
  bctx.imageSmoothingEnabled = false;
  bctx.drawImage(small, 0, 0, img.width, img.height);

  return big.toDataURL('image/png');
}

// Reduit une image avant de l'envoyer a l'API : une photo de reference en
// pleine resolution serait facturee en tokens d'entree sans rien apporter,
// le style d'un rendu se lisant tres bien a cette taille.
// Le resultat est toujours re-encode en PNG, meme sans reduction : la
// persistance (fichier .png) et l'API attendent ce format, un JPEG ou un
// WebP garde tel quel serait corrompu a l'enregistrement.
async function downscaleToDataUrl(dataUrl, maxDim = 1024) {
  const img = await loadImageFromDataUrl(dataUrl);
  const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);

  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

// Lit un fichier choisi par l'utilisateur en data URL.
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Re-encode une image en PNG sans la reduire.
function toPngDataUrl(dataUrl) {
  return downscaleToDataUrl(dataUrl, Infinity);
}

window.ImageUtils = { loadImageFromDataUrl, pixelateForStyle, downscaleToDataUrl, toPngDataUrl, readFileAsDataUrl };
