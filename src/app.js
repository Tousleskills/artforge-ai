(function () {
  const canvas = new PaintCanvas({
    viewCanvasEl: document.getElementById('view-canvas'),
    checkerCanvasEl: document.getElementById('checker-canvas'),
    maskCanvasEl: document.getElementById('mask-canvas'),
    cursorCanvasEl: document.getElementById('cursor-canvas'),
  });

  // ---------- Utilitaires UI ----------

  function toast(message, isError = false) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.remove('hidden', 'error');
    if (isError) el.classList.add('error');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 4000);
  }

  function setStatus(el, message, kind) {
    el.textContent = message || '';
    el.classList.remove('error', 'success');
    if (kind) el.classList.add(kind);
  }

  function updateSizeLabel() {
    document.getElementById('canvas-size-label').textContent = `${canvas.width} x ${canvas.height} px`;
  }

  function updateZoomLabel() {
    document.getElementById('zoom-label').textContent = `${Math.round(canvas.zoom * 100)}%`;
  }

  async function confirmReplaceIfNeeded() {
    if (!canvas.hasContent()) return true;
    return confirm('Remplacer le contenu actuel du canevas ?');
  }

  // ---------- Style et palette ----------

  const paletteSelect = document.getElementById('palette-select');
  for (const id of Object.keys(window.PALETTES)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = window.PALETTES[id].label;
    paletteSelect.appendChild(opt);
  }

  function renderPalettePreview() {
    const container = document.getElementById('palette-preview');
    container.innerHTML = '';
    const palette = getSelectedPalette();
    if (!palette) return;
    for (const color of palette.colors) {
      const sw = document.createElement('div');
      sw.className = 'palette-swatch';
      sw.style.background = color.hex;
      sw.title = `${color.name} (${color.hex})`;
      container.appendChild(sw);
    }
  }
  paletteSelect.addEventListener('change', renderPalettePreview);

  function getSelectedStyle() {
    return document.querySelector('input[name="art-style"]:checked').value;
  }

  function getSelectedPalette() {
    const id = paletteSelect.value;
    return id === 'none' ? null : window.PALETTES[id];
  }

  function buildStyleAndPaletteSuffix() {
    const style = getSelectedStyle();
    const styleText = style === 'pixel-art'
      ? ' Style pixel art retro, formes simples, contours nets, sans degrades lisses.'
      : ' Style peinture numerique a la main, coups de pinceau visibles, rendu artistique et texture.';
    const palette = getSelectedPalette();
    const paletteText = palette
      ? ` Utilise uniquement cette palette de couleurs : ${palette.colors.map((c) => `${c.name} (${c.hex})`).join(', ')}.`
      : '';
    return styleText + paletteText;
  }

  async function applyStylePostProcessing(dataUrl) {
    if (getSelectedStyle() !== 'pixel-art') return dataUrl;
    return ImageUtils.pixelateForStyle(dataUrl, 64);
  }

  // ---------- Masque IA ----------

  let maskActive = false;
  const maskToggleBtn = document.getElementById('btn-mask-tool');

  maskToggleBtn.addEventListener('click', () => {
    maskActive = !maskActive;
    maskToggleBtn.classList.toggle('active', maskActive);
    canvas.setMaskMode(maskActive);
  });

  function deactivateMaskTool() {
    maskActive = false;
    maskToggleBtn.classList.remove('active');
    canvas.setMaskMode(false);
  }

  const maskSizeInput = document.getElementById('mask-size');
  maskSizeInput.addEventListener('input', (e) => {
    canvas.setMaskBrushSize(parseInt(e.target.value, 10));
    document.getElementById('mask-size-val').textContent = e.target.value;
  });

  canvas.onMaskChange = () => {};

  // ---------- Zoom ----------

  document.getElementById('btn-zoom-in').addEventListener('click', () => { canvas.setZoom(canvas.zoom * 1.25); updateZoomLabel(); });
  document.getElementById('btn-zoom-out').addEventListener('click', () => { canvas.setZoom(canvas.zoom / 1.25); updateZoomLabel(); });
  document.getElementById('btn-zoom-fit').addEventListener('click', () => { canvas.fitToWindow(); updateZoomLabel(); });

  // ---------- Undo / redo ----------

  document.getElementById('btn-undo').addEventListener('click', () => { canvas.undo(); updateSizeLabel(); });
  document.getElementById('btn-redo').addEventListener('click', () => { canvas.redo(); updateSizeLabel(); });
  window.addEventListener('keydown', (e) => {
    if (!e.ctrlKey) return;
    if (e.key === 'z') { canvas.undo(); updateSizeLabel(); e.preventDefault(); }
    if (e.key === 'y') { canvas.redo(); updateSizeLabel(); e.preventDefault(); }
  });

  // ---------- Nouveau canevas ----------

  const modalNew = document.getElementById('modal-new');
  const newPreset = document.getElementById('new-preset');
  const newCustomFields = document.getElementById('new-custom-fields');

  newPreset.addEventListener('change', () => {
    newCustomFields.classList.toggle('hidden', newPreset.value !== 'custom');
  });

  document.getElementById('btn-new').addEventListener('click', () => modalNew.classList.remove('hidden'));
  document.getElementById('new-cancel').addEventListener('click', () => modalNew.classList.add('hidden'));
  document.getElementById('new-confirm').addEventListener('click', () => {
    let w, h;
    if (newPreset.value === 'custom') {
      w = Math.max(64, Math.min(4096, parseInt(document.getElementById('new-width').value, 10) || 1024));
      h = Math.max(64, Math.min(4096, parseInt(document.getElementById('new-height').value, 10) || 1024));
    } else {
      [w, h] = newPreset.value.split('x').map(Number);
    }
    const background = document.getElementById('new-white-bg').checked ? 'white' : 'transparent';
    canvas.newCanvas(w, h, background);
    updateSizeLabel();
    updateZoomLabel();
    modalNew.classList.add('hidden');
  });

  // ---------- Parametres ----------

  const modalSettings = document.getElementById('modal-settings');

  async function openSettings() {
    const s = await window.api.settings.load();
    document.getElementById('set-api-key').value = s.apiKey || '';
    document.getElementById('set-model-generate').value = s.generateModel || 'gemini-3-pro-image-preview';
    document.getElementById('set-model-edit').value = s.editModel || 'gemini-3-pro-image-preview';
    setStatus(document.getElementById('settings-test-status'), '');
    modalSettings.classList.remove('hidden');
  }

  function readSettingsForm() {
    return {
      apiKey: document.getElementById('set-api-key').value.trim(),
      generateModel: document.getElementById('set-model-generate').value.trim() || 'gemini-3-pro-image-preview',
      editModel: document.getElementById('set-model-edit').value.trim() || 'gemini-3-pro-image-preview',
    };
  }

  document.getElementById('btn-settings').addEventListener('click', openSettings);
  document.getElementById('settings-cancel').addEventListener('click', () => modalSettings.classList.add('hidden'));

  document.getElementById('btn-test-auth').addEventListener('click', async () => {
    const statusEl = document.getElementById('settings-test-status');
    setStatus(statusEl, 'Verification...', null);
    await window.api.settings.save(readSettingsForm());
    const result = await window.api.vertex.testAuth();
    if (result.ok) setStatus(statusEl, 'Connexion reussie.', 'success');
    else setStatus(statusEl, result.error, 'error');
  });

  document.getElementById('settings-save').addEventListener('click', async () => {
    await window.api.settings.save(readSettingsForm());
    toast('Parametres enregistres.');
    modalSettings.classList.add('hidden');
  });

  // ---------- Fichiers / projet ----------

  document.getElementById('btn-export-png').addEventListener('click', async () => {
    const dataUrl = canvas.exportFlattenedPNG();
    const result = await window.api.file.exportPng({ dataUrl, suggestedName: 'artwork.png' });
    if (result.ok) toast(`Exporte : ${result.path}`);
  });

  document.getElementById('btn-import-image').addEventListener('click', async () => {
    if (!(await confirmReplaceIfNeeded())) return;
    const result = await window.api.file.importImage();
    if (!result.ok) return;
    try {
      const img = await ImageUtils.loadImageFromDataUrl(result.dataUrl);
      canvas.loadSingleImage(img);
      toast('Image importee.');
    } catch (err) {
      toast(`Echec de l'import : ${err.message || err}`, true);
    }
  });

  document.getElementById('btn-save-project').addEventListener('click', async () => {
    const payload = {
      width: canvas.width,
      height: canvas.height,
      dataUrl: canvas.exportFlattenedPNG(),
    };
    const result = await window.api.project.save({ json: JSON.stringify(payload), suggestedName: 'projet.artforge.json' });
    if (result.ok) toast(`Projet enregistre : ${result.path}`);
  });

  document.getElementById('btn-open-project').addEventListener('click', async () => {
    const result = await window.api.project.open();
    if (!result.ok) return;
    try {
      const payload = JSON.parse(result.json);
      await canvas.loadProject(payload);
      updateSizeLabel();
      updateZoomLabel();
      toast('Projet charge.');
    } catch (err) {
      toast(`Fichier de projet invalide : ${err.message || err}`, true);
    }
  });

  // ---------- Onglets IA ----------

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab !== 'edit') deactivateMaskTool();
    });
  });

  // ---------- Generation IA ----------

  document.getElementById('btn-generate').addEventListener('click', async () => {
    const statusEl = document.getElementById('gen-status');
    const resultsEl = document.getElementById('gen-results');
    const prompt = document.getElementById('gen-prompt').value.trim();
    const aspectRatio = document.getElementById('gen-aspect').value;
    const sampleCount = parseInt(document.getElementById('gen-count').value, 10) || 1;

    if (!prompt) { setStatus(statusEl, 'Veuillez saisir un prompt.', 'error'); return; }

    resultsEl.innerHTML = '';
    setStatus(statusEl, 'Generation en cours...', null);
    document.getElementById('btn-generate').disabled = true;

    try {
      const fullPrompt = prompt + buildStyleAndPaletteSuffix();
      const result = await window.api.vertex.generate({ prompt: fullPrompt, sampleCount, aspectRatio });
      if (!result.ok) { setStatus(statusEl, result.error, 'error'); return; }
      if (result.images.length === 0) { setStatus(statusEl, 'Aucune image renvoyee.', 'error'); return; }

      setStatus(statusEl, `${result.images.length} image(s) generee(s). Cliquez pour charger dans le canevas.`, 'success');

      for (const rawDataUrl of result.images) {
        const dataUrl = await applyStylePostProcessing(rawDataUrl);
        const thumb = document.createElement('div');
        thumb.className = 'result-thumb';
        const img = document.createElement('img');
        img.src = dataUrl;
        thumb.appendChild(img);
        thumb.addEventListener('click', async () => {
          if (!(await confirmReplaceIfNeeded())) return;
          try {
            const loaded = await ImageUtils.loadImageFromDataUrl(dataUrl);
            canvas.loadSingleImage(loaded);
            updateSizeLabel();
            toast('Image chargee dans le canevas.');
          } catch (err) {
            toast(`Echec du chargement : ${err.message || err}`, true);
          }
        });
        resultsEl.appendChild(thumb);
      }
    } catch (err) {
      setStatus(statusEl, err.message || String(err), 'error');
    } finally {
      document.getElementById('btn-generate').disabled = false;
    }
  });

  // ---------- Edition IA (inpainting) ----------

  document.getElementById('btn-clear-mask').addEventListener('click', () => canvas.clearMask());

  document.getElementById('btn-apply-edit').addEventListener('click', async () => {
    const statusEl = document.getElementById('edit-status');
    const resultsEl = document.getElementById('edit-results');
    const prompt = document.getElementById('edit-prompt').value.trim();
    const editMode = document.getElementById('edit-mode').value;

    if (!canvas.hasMask()) { setStatus(statusEl, "Peignez d'abord une zone avec le bouton Peindre le masque.", 'error'); return; }
    if (editMode === 'inpainting-insert' && !prompt) { setStatus(statusEl, 'Veuillez decrire ce qui doit apparaitre.', 'error'); return; }

    resultsEl.innerHTML = '';
    setStatus(statusEl, 'Edition en cours...', null);
    document.getElementById('btn-apply-edit').disabled = true;

    try {
      const { dataUrl: baseImage, apiWidth, apiHeight } = canvas.exportForApi(1024);
      const maskImage = canvas.exportMaskForApi(apiWidth, apiHeight);
      const fullPrompt = prompt + buildStyleAndPaletteSuffix();

      const result = await window.api.vertex.edit({
        prompt: fullPrompt,
        imageBase64: baseImage,
        maskBase64: maskImage,
        editMode,
        sampleCount: 2,
      });
      if (!result.ok) { setStatus(statusEl, result.error, 'error'); return; }
      if (result.images.length === 0) { setStatus(statusEl, 'Aucune image renvoyee.', 'error'); return; }

      setStatus(statusEl, `${result.images.length} variante(s). Cliquez pour appliquer sur la zone masquee.`, 'success');

      for (const rawDataUrl of result.images) {
        const dataUrl = await applyStylePostProcessing(rawDataUrl);
        const thumb = document.createElement('div');
        thumb.className = 'result-thumb';
        const img = document.createElement('img');
        img.src = dataUrl;
        thumb.appendChild(img);
        thumb.addEventListener('click', async () => {
          try {
            const loaded = await ImageUtils.loadImageFromDataUrl(dataUrl);
            canvas.mergeMaskedResult(loaded);
            deactivateMaskTool();
            toast('Edition appliquee a la zone masquee.');
          } catch (err) {
            toast(`Echec de l'application : ${err.message || err}`, true);
          }
        });
        resultsEl.appendChild(thumb);
      }
    } catch (err) {
      setStatus(statusEl, err.message || String(err), 'error');
    } finally {
      document.getElementById('btn-apply-edit').disabled = false;
    }
  });

  // ---------- Initialisation ----------

  updateSizeLabel();
  updateZoomLabel();
  paletteSelect.value = 'none';
  renderPalettePreview();
})();
