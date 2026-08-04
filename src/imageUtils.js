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

window.ImageUtils = { loadImageFromDataUrl, pixelateForStyle };
