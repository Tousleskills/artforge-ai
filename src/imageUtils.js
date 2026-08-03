// Chargement d'images (utilise par la generation/edition IA et l'import de fichiers).

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

window.ImageUtils = { loadImageFromDataUrl };
