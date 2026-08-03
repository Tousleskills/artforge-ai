// Moteur de peinture numerique : calques, pinceaux (rond / texture / estompage),
// gomme, pipette, masque IA a bords doux, undo/redo.

function cloneCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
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
    this.tool = 'brush';
    this.brush = { type: 'round', size: 36, opacity: 1, hardness: 0.85, color: [30, 30, 30, 255] };

    this.layers = [];
    this.activeLayerId = null;
    this._nextId = 1;

    this.undoStack = [];
    this.redoStack = [];

    this.onLayersChanged = null;
    this.onPixelPicked = null;
    this.onMaskChange = null;

    this._maskHasContent = false;
    this.drawing = false;
    this._lastPoint = null;

    this._bindPointerEvents();
    this.newCanvas(1024, 1024, 'transparent');
  }

  // ---------- Cycle de vie du canevas ----------

  newCanvas(width, height, background = 'transparent') {
    this.width = width;
    this.height = height;
    this.layers = [];
    this._nextId = 1;
    this.maskCanvasNative = document.createElement('canvas');
    this.maskCanvasNative.width = width;
    this.maskCanvasNative.height = height;
    this.maskCtxNative = this.maskCanvasNative.getContext('2d');
    this._maskHasContent = false;

    const base = this._createLayer('Fond');
    if (background === 'white') {
      base.ctx.fillStyle = '#ffffff';
      base.ctx.fillRect(0, 0, width, height);
    }
    this.layers.push(base);
    this.activeLayerId = base.id;

    this.undoStack = [];
    this.redoStack = [];

    this._fitZoom();
    this._resizeCanvases();
    this.render();
    this._notifyLayers();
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

  async loadProject({ width, height, layers }) {
    this.width = width;
    this.height = height;
    this.maskCanvasNative = document.createElement('canvas');
    this.maskCanvasNative.width = width;
    this.maskCanvasNative.height = height;
    this.maskCtxNative = this.maskCanvasNative.getContext('2d');
    this._maskHasContent = false;

    this.layers = [];
    for (const ld of layers) {
      const layer = this._createLayer(ld.name);
      layer.opacity = ld.opacity;
      layer.visible = ld.visible;
      const img = await window.ImageUtils.loadImageFromDataUrl(ld.dataUrl);
      layer.ctx.drawImage(img, 0, 0, width, height);
      this.layers.push(layer);
    }
    if (this.layers.length === 0) this.layers.push(this._createLayer('Fond'));
    this.activeLayerId = this.layers[this.layers.length - 1].id;

    this.undoStack = [];
    this.redoStack = [];
    this.fitToWindow();
    this._notifyLayers();
  }

  _resizeCanvases() {
    const w = Math.round(this.width * this.zoom);
    const h = Math.round(this.height * this.zoom);
    for (const el of [this.viewCanvasEl, this.checkerCanvasEl, this.maskCanvasEl, this.cursorCanvasEl]) {
      el.width = w;
      el.height = h;
    }
    this.renderChecker();
  }

  _createLayer(name) {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    return { id: this._nextId++, name, canvas, ctx: canvas.getContext('2d'), opacity: 1, visible: true };
  }

  _notifyLayers() {
    if (this.onLayersChanged) this.onLayersChanged();
  }

  // ---------- Calques ----------

  getActiveLayer() {
    return this.layers.find((l) => l.id === this.activeLayerId) || this.layers[this.layers.length - 1];
  }

  addLayer(name) {
    this.pushUndoSnapshot();
    const layer = this._createLayer(name || `Calque ${this.layers.length + 1}`);
    this.layers.push(layer);
    this.activeLayerId = layer.id;
    this.render();
    this._notifyLayers();
    return layer;
  }

  addLayerFromImage(img, name) {
    this.pushUndoSnapshot();
    const layer = this._createLayer(name || `IA ${this.layers.length + 1}`);
    const scale = Math.min(this.width / img.width, this.height / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (this.width - dw) / 2;
    const dy = (this.height - dh) / 2;
    layer.ctx.drawImage(img, dx, dy, dw, dh);
    this.layers.push(layer);
    this.activeLayerId = layer.id;
    this.render();
    this._notifyLayers();
    return layer;
  }

  removeLayer(id) {
    if (this.layers.length <= 1) return;
    this.pushUndoSnapshot();
    this.layers = this.layers.filter((l) => l.id !== id);
    if (this.activeLayerId === id) this.activeLayerId = this.layers[this.layers.length - 1].id;
    this.render();
    this._notifyLayers();
  }

  moveLayer(id, dir) {
    const idx = this.layers.findIndex((l) => l.id === id);
    const newIdx = idx + dir;
    if (idx === -1 || newIdx < 0 || newIdx >= this.layers.length) return;
    this.pushUndoSnapshot();
    const [layer] = this.layers.splice(idx, 1);
    this.layers.splice(newIdx, 0, layer);
    this.render();
    this._notifyLayers();
  }

  setLayerOpacity(id, opacity) {
    const layer = this.layers.find((l) => l.id === id);
    if (!layer) return;
    layer.opacity = opacity;
    this.render();
  }

  toggleLayerVisibility(id) {
    const layer = this.layers.find((l) => l.id === id);
    if (!layer) return;
    this.pushUndoSnapshot();
    layer.visible = !layer.visible;
    this.render();
    this._notifyLayers();
  }

  renameLayer(id, name) {
    const layer = this.layers.find((l) => l.id === id);
    if (layer) { layer.name = name; this._notifyLayers(); }
  }

  setActiveLayer(id) {
    this.activeLayerId = id;
    this._notifyLayers();
  }

  mergeDown(id) {
    const idx = this.layers.findIndex((l) => l.id === id);
    if (idx <= 0) return;
    this.pushUndoSnapshot();
    const top = this.layers[idx];
    const below = this.layers[idx - 1];
    below.ctx.save();
    below.ctx.globalAlpha = top.opacity;
    below.ctx.drawImage(top.canvas, 0, 0);
    below.ctx.restore();
    this.layers.splice(idx, 1);
    this.activeLayerId = below.id;
    this.render();
    this._notifyLayers();
  }

  // ---------- Rendu ----------

  render() {
    const ctx = this.viewCtx;
    ctx.clearRect(0, 0, this.viewCanvasEl.width, this.viewCanvasEl.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (const layer of this.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(layer.canvas, 0, 0, this.viewCanvasEl.width, this.viewCanvasEl.height);
    }
    ctx.globalAlpha = 1;
  }

  renderChecker() {
    const ctx = this.checkerCtx;
    const size = 12;
    ctx.clearRect(0, 0, this.checkerCanvasEl.width, this.checkerCanvasEl.height);
    for (let y = 0; y < this.checkerCanvasEl.height; y += size) {
      for (let x = 0; x < this.checkerCanvasEl.width; x += size) {
        const even = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0;
        ctx.fillStyle = even ? '#2a2b2e' : '#232427';
        ctx.fillRect(x, y, size, size);
      }
    }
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
    if (x == null) return;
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
    return {
      width: this.width,
      height: this.height,
      activeLayerId: this.activeLayerId,
      layers: this.layers.map((l) => ({ id: l.id, name: l.name, opacity: l.opacity, visible: l.visible, canvas: cloneCanvas(l.canvas) })),
    };
  }

  _restore(snapshot) {
    this.width = snapshot.width;
    this.height = snapshot.height;
    this.activeLayerId = snapshot.activeLayerId;
    this.layers = snapshot.layers.map((l) => ({ ...l, canvas: cloneCanvas(l.canvas), ctx: null }));
    for (const l of this.layers) l.ctx = l.canvas.getContext('2d');
    this.maskCanvasNative = document.createElement('canvas');
    this.maskCanvasNative.width = this.width;
    this.maskCanvasNative.height = this.height;
    this.maskCtxNative = this.maskCanvasNative.getContext('2d');
    this._maskHasContent = false;
    this._resizeCanvases();
    this.render();
    this.renderMaskOverlay();
    this._notifyLayers();
  }

  pushUndoSnapshot() {
    this.undoStack.push(this._snapshot());
    if (this.undoStack.length > 25) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(this._snapshot());
    this._restore(this.undoStack.pop());
  }

  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(this._snapshot());
    this._restore(this.redoStack.pop());
  }

  // ---------- Masque IA ----------

  clearMask() {
    this.maskCtxNative.clearRect(0, 0, this.width, this.height);
    this._maskHasContent = false;
    this.renderMaskOverlay();
    if (this.onMaskChange) this.onMaskChange();
  }

  hasMask() {
    return this._maskHasContent;
  }

  // ---------- Pinceaux ----------

  _drawRoundDab(ctx, cx, cy, radius, hardness, color, opacity, compositeOp) {
    ctx.save();
    ctx.globalCompositeOperation = compositeOp;
    if (hardness >= 0.98) {
      ctx.globalAlpha = opacity;
      ctx.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(cx, cy, Math.max(0, radius * hardness), cx, cy, radius);
      grad.addColorStop(0, `rgba(${color[0]},${color[1]},${color[2]},${opacity})`);
      grad.addColorStop(1, `rgba(${color[0]},${color[1]},${color[2]},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawEraserDab(ctx, cx, cy, radius, hardness, opacity) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    if (hardness >= 0.98) {
      ctx.fillStyle = `rgba(0,0,0,${opacity})`;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(cx, cy, Math.max(0, radius * hardness), cx, cy, radius);
      grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawTextureDab(ctx, cx, cy, radius, color, opacity, compositeOp) {
    ctx.save();
    ctx.globalCompositeOperation = compositeOp;
    ctx.globalAlpha = opacity;
    ctx.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
    const count = Math.max(6, Math.floor(radius * 0.9));
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius;
      const dotR = Math.random() * radius * 0.14 + radius * 0.03;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _stampAt(x, y) {
    const { brush, tool } = this;
    const radius = brush.size / 2;

    if (tool === 'mask') {
      this._drawRoundDab(this.maskCtxNative, x, y, radius, brush.hardness, [255, 255, 255], brush.opacity, 'source-over');
      this._maskHasContent = true;
      this.renderMaskOverlay();
      if (this.onMaskChange) this.onMaskChange();
      return;
    }

    const layer = this.getActiveLayer();
    if (!layer) return;

    if (tool === 'eraser') {
      this._drawEraserDab(layer.ctx, x, y, radius, brush.hardness, brush.opacity);
    } else if (tool === 'brush' && brush.type === 'texture') {
      this._drawTextureDab(layer.ctx, x, y, radius, brush.color, brush.opacity, 'source-over');
    } else if (tool === 'brush') {
      this._drawRoundDab(layer.ctx, x, y, radius, brush.hardness, brush.color, brush.opacity, 'source-over');
    }
  }

  _smudgeStart(x, y) {
    const layer = this.getActiveLayer();
    const d = Math.max(2, Math.round(this.brush.size));
    const r = d / 2;
    this._smudgeBuf = document.createElement('canvas');
    this._smudgeBuf.width = d;
    this._smudgeBuf.height = d;
    this._smudgeBuf.getContext('2d').drawImage(layer.canvas, x - r, y - r, d, d, 0, 0, d, d);
  }

  _smudgeStep(x, y) {
    const layer = this.getActiveLayer();
    if (!layer || !this._smudgeBuf) return;
    const d = this._smudgeBuf.width;
    const r = d / 2;

    layer.ctx.save();
    layer.ctx.beginPath();
    layer.ctx.arc(x, y, r, 0, Math.PI * 2);
    layer.ctx.clip();
    layer.ctx.globalAlpha = this.brush.opacity;
    layer.ctx.drawImage(this._smudgeBuf, x - r, y - r, d, d);
    layer.ctx.restore();

    const pickupRate = 0.35;
    const next = document.createElement('canvas');
    next.width = d;
    next.height = d;
    const nctx = next.getContext('2d');
    nctx.drawImage(layer.canvas, x - r, y - r, d, d, 0, 0, d, d);
    nctx.globalAlpha = 1 - pickupRate;
    nctx.drawImage(this._smudgeBuf, 0, 0);
    this._smudgeBuf = next;
  }

  // ---------- Interaction souris ----------

  _bindPointerEvents() {
    const el = this.viewCanvasEl;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.drawing = true;
      if (this.tool === 'brush' || this.tool === 'eraser') this.pushUndoSnapshot();
      const [x, y] = this._toNative(e);
      this._lastPoint = [x, y];
      if (this.tool === 'brush' && this.brush.type === 'smudge') this._smudgeStart(x, y);
      this._applyAt(x, y);
    });
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      this.renderCursor(e.clientX - rect.left, e.clientY - rect.top);
      if (!this.drawing) return;
      const [x, y] = this._toNative(e);
      this._strokeTo(x, y);
    });
    el.addEventListener('pointerleave', () => this.renderCursor(null, null));
    window.addEventListener('pointerup', () => {
      if (this.drawing) {
        this.drawing = false;
        this._lastPoint = null;
        this._smudgeBuf = null;
        this.render();
      }
    });
  }

  _toNative(e) {
    const rect = this.viewCanvasEl.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * this.width;
    const y = ((e.clientY - rect.top) / rect.height) * this.height;
    return [x, y];
  }

  _applyAt(x, y) {
    if (this.tool === 'eyedropper') {
      const px = Math.floor((x / this.width) * this.viewCanvasEl.width);
      const py = Math.floor((y / this.height) * this.viewCanvasEl.height);
      const data = this.viewCtx.getImageData(Math.max(0, px), Math.max(0, py), 1, 1).data;
      if (data[3] > 0 && this.onPixelPicked) this.onPixelPicked([data[0], data[1], data[2], data[3]]);
      return;
    }
    if (this.tool === 'brush' && this.brush.type === 'smudge') {
      this._smudgeStep(x, y);
      this.render();
      return;
    }
    this._stampAt(x, y);
    if (this.tool !== 'mask') this.render();
  }

  _strokeTo(x, y) {
    if (this.tool === 'eyedropper') { this._applyAt(x, y); return; }
    const [lx, ly] = this._lastPoint || [x, y];
    const dist = Math.hypot(x - lx, y - ly);
    const spacing = Math.max(1, this.brush.size * 0.22);
    const steps = Math.max(1, Math.floor(dist / spacing));
    for (let i = 1; i <= steps; i++) {
      const ix = lx + ((x - lx) * i) / steps;
      const iy = ly + ((y - ly) * i) / steps;
      if (this.tool === 'brush' && this.brush.type === 'smudge') this._smudgeStep(ix, iy);
      else this._stampAt(ix, iy);
    }
    this._lastPoint = [x, y];
    if (this.tool !== 'mask') this.render();
  }

  // ---------- Export ----------

  _flattenToCanvas() {
    const c = document.createElement('canvas');
    c.width = this.width;
    c.height = this.height;
    const ctx = c.getContext('2d');
    for (const layer of this.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(layer.canvas, 0, 0);
    }
    return c;
  }

  exportFlattenedPNG() {
    return this._flattenToCanvas().toDataURL('image/png');
  }

  exportForApi(maxDim = 1024) {
    let apiWidth = this.width;
    let apiHeight = this.height;
    if (Math.max(apiWidth, apiHeight) > maxDim) {
      const scale = maxDim / Math.max(apiWidth, apiHeight);
      apiWidth = Math.round(apiWidth * scale);
      apiHeight = Math.round(apiHeight * scale);
    }
    const flat = this._flattenToCanvas();
    const c = document.createElement('canvas');
    c.width = apiWidth;
    c.height = apiHeight;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(flat, 0, 0, apiWidth, apiHeight);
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

  mergeApiResultIntoActiveLayer(img) {
    const layer = this.getActiveLayer();
    if (!layer) return;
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

    layer.ctx.drawImage(temp, 0, 0);
    this.clearMask();
    this.render();
  }
}

window.PaintCanvas = PaintCanvas;
