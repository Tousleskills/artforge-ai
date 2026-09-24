// Moteur de canevas mono-image : affichage, masque IA a bords doux, undo/redo.
// Toute la peinture manuelle a ete retiree : ce canevas sert de support de
// visualisation et d'edition assistee par IA (generation + inpainting par masque).

function cloneCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

// Budget memoire approximatif pour l'historique undo/redo (octets de pixels
// RGBA cumules). Le canevas suit maintenant le format natif de chaque image
// generee, potentiellement bien plus grand qu'un 1024x1024 fixe : une
// profondeur fixe ne bornait plus la memoire de facon fiable, donc on evince
// plutot les plus anciens snapshots au-dela de ce budget.
const UNDO_MEMORY_BUDGET_BYTES = 120 * 1024 * 1024; // ~120 Mo

function trimSnapshotStack(stack) {
  let total = stack.reduce((sum, s) => sum + s.width * s.height * 4, 0);
  while (total > UNDO_MEMORY_BUDGET_BYTES && stack.length > 1) {
    const removed = stack.shift();
    total -= removed.width * removed.height * 4;
  }
}

class PaintCanvas {
  constructor({ viewCanvasEl, checkerCanvasEl, maskCanvasEl, cursorCanvasEl }) {
    this.viewCanvasEl = viewCanvasEl;
    this.checkerCanvasEl = checkerCanvasEl;
    this.maskCanvasEl = maskCanvasEl;
    this.cursorCanvasEl = cursorCanvasEl;

    this.viewCtx = viewCanvasEl.getContext('2d');
    this.checkerCtx = checkerCanvasEl.getContext('2d');
    this.maskCtx = maskCanvasEl.getContext('2d');
    this.cursorCtx = cursorCanvasEl.getContext('2d');

    this.zoom = 1;
    this.maskMode = false;
    this.brush = { size: 40, hardness: 0.75, opacity: 1 };

    this.undoStack = [];
    this.redoStack = [];
    this.drawing = false;
    this._lastPoint = null;

    this.onMaskChange = null;

    this._bindPointerEvents();
    this.newCanvas(1024, 1024, 'transparent');
  }

  // ---------- Cycle de vie du canevas ----------

  // Alloue les canevas hors-ecran (image + masque) a la taille donnee et
  // reinitialise l'etat du masque. Facteur commun entre newCanvas() (canevas
  // vide) et loadSingleImage() (canevas rempli par une image chargee).
  _allocateBuffers(width, height) {
    this.imageCanvas = document.createElement('canvas');
    this.imageCanvas.width = width;
    this.imageCanvas.height = height;
    this.imageCtx = this.imageCanvas.getContext('2d');

    this.maskCanvasNative = document.createElement('canvas');
    this.maskCanvasNative.width = width;
    this.maskCanvasNative.height = height;
    this.maskCtxNative = this.maskCanvasNative.getContext('2d');
    this._maskHasContent = false;
  }

  newCanvas(width, height, background = 'transparent') {
    this.width = width;
    this.height = height;

    this._allocateBuffers(width, height);
    if (background === 'white') {
      this.imageCtx.fillStyle = '#ffffff';
      this.imageCtx.fillRect(0, 0, width, height);
    }

    this.brush.size = Math.max(16, Math.round(Math.min(width, height) * 0.06));

    this.undoStack = [];
    this.redoStack = [];

    this._fitZoom();
    this._resizeCanvases();
    this.render();
    this.renderMaskOverlay();
  }

  _fitZoom() {
    const container = this.viewCanvasEl.closest('#canvas-scroll') || this.viewCanvasEl.parentElement;
    const availW = (container ? container.clientWidth : 900) - 60;
    const availH = (container ? container.clientHeight : 700) - 60;
    const scale = Math.min(availW / this.width, availH / this.height, 1);
    this.zoom = Math.max(0.05, Math.round(scale * 100) / 100);
  }

  setZoom(zoom) {
    this.zoom = Math.max(0.05, Math.min(8, zoom));
    this._resizeCanvases();
    this.render();
  }

  fitToWindow() {
    this._fitZoom();
    this._resizeCanvases();
    this.render();
  }

  _resizeCanvases() {
    const w = Math.round(this.width * this.zoom);
    const h = Math.round(this.height * this.zoom);
    for (const el of [this.viewCanvasEl, this.checkerCanvasEl, this.maskCanvasEl, this.cursorCanvasEl]) {
      el.width = w;
      el.height = h;
    }
    // Les canvas empiles sont en position absolute, donc ne dimensionnent pas
    // leur conteneur : on doit le forcer explicitement pour que le flex
    // centrage du parent porte sur la vraie taille affichee.
    const stack = this.viewCanvasEl.closest('#canvas-stack');
    if (stack) {
      stack.style.width = `${w}px`;
      stack.style.height = `${h}px`;
    }
    this.renderChecker();
    this.recenter();
  }

  // Centre le canevas dans sa zone de defilement, y compris quand il depasse
  // la zone visible (le defilement demarre alors au milieu plutot qu'en haut a gauche).
  recenter() {
    const container = this.viewCanvasEl.closest('#canvas-scroll');
    if (!container) return;
    container.scrollLeft = Math.max(0, (container.scrollWidth - container.clientWidth) / 2);
    container.scrollTop = Math.max(0, (container.scrollHeight - container.clientHeight) / 2);
  }

  // ---------- Rendu ----------

  render() {
    const ctx = this.viewCtx;
    ctx.clearRect(0, 0, this.viewCanvasEl.width, this.viewCanvasEl.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.imageCanvas, 0, 0, this.viewCanvasEl.width, this.viewCanvasEl.height);
  }

  // Dessine le damier via un motif repetable (une seule passe) plutot que
  // des milliers de fillRect individuels, ce qui devient tres couteux a
  // fort zoom (ex: 8192px / 12px de cote ~= 466 000 rectangles).
  _getCheckerPattern() {
    if (!this._checkerPatternCanvas) {
      const size = 12;
      const tile = document.createElement('canvas');
      tile.width = size * 2;
      tile.height = size * 2;
      const tctx = tile.getContext('2d');
      tctx.fillStyle = '#2a2b2e';
      tctx.fillRect(0, 0, size * 2, size * 2);
      tctx.fillStyle = '#232427';
      tctx.fillRect(size, 0, size, size);
      tctx.fillRect(0, size, size, size);
      this._checkerPatternCanvas = tile;
    }
    return this.checkerCtx.createPattern(this._checkerPatternCanvas, 'repeat');
  }

  renderChecker() {
    const ctx = this.checkerCtx;
    ctx.clearRect(0, 0, this.checkerCanvasEl.width, this.checkerCanvasEl.height);
    ctx.fillStyle = this._getCheckerPattern();
    ctx.fillRect(0, 0, this.checkerCanvasEl.width, this.checkerCanvasEl.height);
  }

  renderMaskOverlay() {
    const ctx = this.maskCtx;
    ctx.clearRect(0, 0, this.maskCanvasEl.width, this.maskCanvasEl.height);
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ff0033';
    ctx.drawImage(this.maskCanvasNative, 0, 0, this.maskCanvasEl.width, this.maskCanvasEl.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillRect(0, 0, this.maskCanvasEl.width, this.maskCanvasEl.height);
    ctx.restore();
  }

  renderCursor(x, y) {
    const ctx = this.cursorCtx;
    ctx.clearRect(0, 0, this.cursorCanvasEl.width, this.cursorCanvasEl.height);
    if (x == null || !this.maskMode) return;
    const r = (this.brush.size / 2) * this.zoom;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, r), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, r) + 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ---------- Undo / redo ----------

  _snapshot() {
    return { width: this.width, height: this.height, canvas: cloneCanvas(this.imageCanvas) };
  }

  _restore(snapshot) {
    this.width = snapshot.width;
    this.height = snapshot.height;
    this.imageCanvas = cloneCanvas(snapshot.canvas);
    this.imageCtx = this.imageCanvas.getContext('2d');
    this.maskCanvasNative = document.createElement('canvas');
    this.maskCanvasNative.width = this.width;
    this.maskCanvasNative.height = this.height;
    this.maskCtxNative = this.maskCanvasNative.getContext('2d');
    this._maskHasContent = false;
    this._resizeCanvases();
    this.render();
    this.renderMaskOverlay();
  }

  pushUndoSnapshot() {
    this.undoStack.push(this._snapshot());
    trimSnapshotStack(this.undoStack);
    this.redoStack = [];
  }

  // Renvoient true si l'image a change (false si l'historique etait vide).
  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this._snapshot());
    trimSnapshotStack(this.redoStack);
    this._restore(this.undoStack.pop());
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this._snapshot());
    trimSnapshotStack(this.undoStack);
    this._restore(this.redoStack.pop());
    return true;
  }

  clearHistory() {
    this.undoStack = [];
    this.redoStack = [];
  }

  // ---------- Masque IA ----------

  setMaskMode(active) {
    this.maskMode = active;
    this.viewCanvasEl.classList.toggle('mask-mode', active);
    if (!active) this.renderCursor(null, null);
  }

  setMaskBrushSize(size) {
    this.brush.size = size;
  }

  clearMask() {
    this.maskCtxNative.clearRect(0, 0, this.width, this.height);
    this._maskHasContent = false;
    this.renderMaskOverlay();
    if (this.onMaskChange) this.onMaskChange();
  }

  hasMask() {
    return this._maskHasContent;
  }

  _drawMaskDab(x, y) {
    const ctx = this.maskCtxNative;
    const radius = this.brush.size / 2;
    const hardness = this.brush.hardness;
    ctx.save();
    if (hardness >= 0.98) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(x, y, Math.max(0, radius * hardness), x, y, radius);
      grad.addColorStop(0, `rgba(255,255,255,${this.brush.opacity})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    this._maskHasContent = true;
  }

  // ---------- Interaction souris (peinture du masque uniquement) ----------

  _bindPointerEvents() {
    const el = this.viewCanvasEl;
    el.addEventListener('pointerdown', (e) => {
      if (!this.maskMode) return;
      el.setPointerCapture(e.pointerId);
      this.drawing = true;
      const [x, y] = this._toNative(e);
      this._lastPoint = [x, y];
      this._drawMaskDab(x, y);
      this.renderMaskOverlay();
      if (this.onMaskChange) this.onMaskChange();
    });
    el.addEventListener('pointermove', (e) => {
      // Hors mode masque, le canevas est une simple visionneuse : sortir tout
      // de suite evite, a chaque mouvement de souris sur l'image, un reflow
      // (getBoundingClientRect) et l'effacement complet du canevas de curseur.
      if (!this.maskMode) return;

      const rect = el.getBoundingClientRect();
      this.renderCursor(e.clientX - rect.left, e.clientY - rect.top);
      if (!this.drawing) return;

      // Le rect vient d'etre mesure : le reutiliser evite un second reflow.
      const [x, y] = this._toNative(e, rect);
      const [lx, ly] = this._lastPoint || [x, y];
      const dist = Math.hypot(x - lx, y - ly);
      const spacing = Math.max(1, this.brush.size * 0.22);
      const steps = Math.max(1, Math.floor(dist / spacing));
      for (let i = 1; i <= steps; i++) {
        this._drawMaskDab(lx + ((x - lx) * i) / steps, ly + ((y - ly) * i) / steps);
      }
      this._lastPoint = [x, y];
      this.renderMaskOverlay();
    });
    el.addEventListener('pointerleave', () => { if (this.maskMode) this.renderCursor(null, null); });
    window.addEventListener('pointerup', () => {
      this.drawing = false;
      this._lastPoint = null;
    });
  }

  _toNative(e, rect = this.viewCanvasEl.getBoundingClientRect()) {
    const x = ((e.clientX - rect.left) / rect.width) * this.width;
    const y = ((e.clientY - rect.top) / rect.height) * this.height;
    return [x, y];
  }

  // ---------- Chargement d'images ----------

  // Le canevas adopte les dimensions natives de l'image chargee (au lieu de la
  // faire tenir avec des bandes vides dans un canevas de taille fixe), pour que
  // son format suive celui de chaque image generee.
  loadSingleImage(img) {
    this.pushUndoSnapshot();

    this.width = img.width;
    this.height = img.height;
    this._allocateBuffers(this.width, this.height);
    this.imageCtx.drawImage(img, 0, 0, this.width, this.height);

    this._fitZoom();
    this._resizeCanvases();
    this.render();
    this.renderMaskOverlay();
  }

  // Sous-echantillonne avant de scruter les pixels plutot que de lire toute la
  // texture (potentiellement plusieurs megapixels) a chaque generation/edition.
  // Fiable ici car le contenu vient toujours d'une image generee en plein
  // cadre ou d'une fusion de masque de taille raisonnable, jamais d'un pixel
  // isole (la peinture manuelle a ete retiree de ce canevas).
  hasContent() {
    const probeSize = 64;
    const scale = Math.min(probeSize / this.width, probeSize / this.height, 1);
    const pw = Math.max(1, Math.round(this.width * scale));
    const ph = Math.max(1, Math.round(this.height * scale));

    if (!this._probeCanvas) this._probeCanvas = document.createElement('canvas');
    this._probeCanvas.width = pw;
    this._probeCanvas.height = ph;
    const pctx = this._probeCanvas.getContext('2d', { willReadFrequently: true });
    pctx.clearRect(0, 0, pw, ph);
    pctx.drawImage(this.imageCanvas, 0, 0, pw, ph);

    const data = pctx.getImageData(0, 0, pw, ph).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) return true;
    }
    return false;
  }

  // ---------- Export ----------

  exportFlattenedPNG() {
    return this.imageCanvas.toDataURL('image/png');
  }

  // Variante pour l'affichage en page : l'encodage PNG se fait hors du thread
  // principal et sans passer par une chaine base64 (~33% plus lourde que les
  // octets bruts), contrairement a toDataURL qui bloque pendant l'encodage.
  exportFlattenedBlob() {
    return new Promise((resolve) => this.imageCanvas.toBlob(resolve, 'image/png'));
  }

  exportForApi(maxDim = 1024) {
    let apiWidth = this.width;
    let apiHeight = this.height;
    if (Math.max(apiWidth, apiHeight) > maxDim) {
      const scale = maxDim / Math.max(apiWidth, apiHeight);
      apiWidth = Math.round(apiWidth * scale);
      apiHeight = Math.round(apiHeight * scale);
    }
    const c = document.createElement('canvas');
    c.width = apiWidth;
    c.height = apiHeight;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.imageCanvas, 0, 0, apiWidth, apiHeight);
    return { dataUrl: c.toDataURL('image/png'), apiWidth, apiHeight };
  }

  exportMaskForApi(apiWidth, apiHeight) {
    const c = document.createElement('canvas');
    c.width = apiWidth;
    c.height = apiHeight;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, apiWidth, apiHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.maskCanvasNative, 0, 0, apiWidth, apiHeight);
    return c.toDataURL('image/png');
  }

  mergeMaskedResult(img) {
    this.pushUndoSnapshot();
    const temp = document.createElement('canvas');
    temp.width = this.width;
    temp.height = this.height;
    const tctx = temp.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(img, 0, 0, this.width, this.height);
    tctx.globalCompositeOperation = 'destination-in';
    tctx.drawImage(this.maskCanvasNative, 0, 0);

    this.imageCtx.drawImage(temp, 0, 0);
    this.clearMask();
    this.render();
  }
}

window.PaintCanvas = PaintCanvas;
