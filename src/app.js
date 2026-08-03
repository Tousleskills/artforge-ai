(function () {
  const canvas = new PaintCanvas({
    viewCanvasEl: document.getElementById('view-canvas'),
    checkerCanvasEl: document.getElementById('checker-canvas'),
    maskCanvasEl: document.getElementById('mask-canvas'),
    cursorCanvasEl: document.getElementById('cursor-canvas'),
  });

  const recentColors = [];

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

  function hexToRgba(hex, alpha = 255) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return [r, g, b, alpha];
  }

  function rgbaToHex([r, g, b]) {
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function updateSizeLabel() {
    document.getElementById('canvas-size-label').textContent = `${canvas.width} x ${canvas.height} px`;
  }

  function updateZoomLabel() {
    document.getElementById('zoom-label').textContent = `${Math.round(canvas.zoom * 100)}%`;
  }

  function addRecentColor(rgba) {
    const hex = rgbaToHex(rgba);
    const existing = recentColors.indexOf(hex);
    if (existing !== -1) recentColors.splice(existing, 1);
    recentColors.unshift(hex);
    if (recentColors.length > 16) recentColors.pop();
    renderRecentColors();
  }

  function renderRecentColors() {
    const container = document.getElementById('recent-colors');
    container.innerHTML = '';
    for (const hex of recentColors) {
      const sw = document.createElement('div');
      sw.className = 'swatch';
      sw.style.background = hex;
      sw.title = hex;
      sw.addEventListener('click', () => selectColor(hex));
      container.appendChild(sw);
    }
  }

  function selectColor(hex) {
    document.getElementById('color-picker').value = hex;
    canvas.brush.color = hexToRgba(hex, 255);
  }

  // ---------- Outils ----------

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      canvas.tool = btn.dataset.tool;
      if (canvas.tool === 'mask') {
        document.querySelector('.tab-btn[data-tab="edit"]').click();
      }
    });
  });

  // ---------- Reglages pinceau ----------

  document.getElementById('brush-type').addEventListener('change', (e) => {
    canvas.brush.type = e.target.value;
  });

  const sizeInput = document.getElementById('brush-size');
  sizeInput.addEventListener('input', (e) => {
    canvas.brush.size = parseInt(e.target.value, 10);
    document.getElementById('brush-size-val').textContent = e.target.value;
  });

  const opacityInput = document.getElementById('brush-opacity');
  opacityInput.addEventListener('input', (e) => {
    canvas.brush.opacity = parseInt(e.target.value, 10) / 100;
    document.getElementById('brush-opacity-val').textContent = e.target.value;
  });

  const hardnessInput = document.getElementById('brush-hardness');
  hardnessInput.addEventListener('input', (e) => {
    canvas.brush.hardness = parseInt(e.target.value, 10) / 100;
    document.getElementById('brush-hardness-val').textContent = e.target.value;
  });

  document.getElementById('color-picker').addEventListener('input', (e) => {
    canvas.brush.color = hexToRgba(e.target.value, 255);
  });
  document.getElementById('color-picker').addEventListener('change', (e) => {
    addRecentColor(hexToRgba(e.target.value, 255));
  });

  canvas.onPixelPicked = (rgba) => {
    selectColor(rgbaToHex(rgba));
    addRecentColor(rgba);
  };

  canvas.onMaskChange = () => {};

  // ---------- Calques ----------

  function renderLayers() {
    const container = document.getElementById('layers-list');
    container.innerHTML = '';
    const ordered = canvas.layers.slice().reverse();
    for (const layer of ordered) {
      const row = document.createElement('div');
      row.className = 'layer-row' + (layer.id === canvas.activeLayerId ? ' active' : '');

      const visChk = document.createElement('input');
      visChk.type = 'checkbox';
      visChk.checked = layer.visible;
      visChk.title = 'Visible';
      visChk.addEventListener('click', (e) => e.stopPropagation());
      visChk.addEventListener('change', () => canvas.toggleLayerVisibility(layer.id));

      const name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layer.name;

      const opacity = document.createElement('input');
      opacity.type = 'range';
      opacity.min = '0';
      opacity.max = '100';
      opacity.value = String(Math.round(layer.opacity * 100));
      opacity.title = 'Opacite du calque';
      opacity.addEventListener('click', (e) => e.stopPropagation());
      opacity.addEventListener('input', (e) => canvas.setLayerOpacity(layer.id, parseInt(e.target.value, 10) / 100));

      const upBtn = document.createElement('button');
      upBtn.textContent = '▲';
      upBtn.title = 'Monter';
      upBtn.addEventListener('click', (e) => { e.stopPropagation(); canvas.moveLayer(layer.id, 1); });

      const downBtn = document.createElement('button');
      downBtn.textContent = '▼';
      downBtn.title = 'Descendre';
      downBtn.addEventListener('click', (e) => { e.stopPropagation(); canvas.moveLayer(layer.id, -1); });

      const delBtn = document.createElement('button');
      delBtn.textContent = '✕';
      delBtn.title = 'Supprimer';
      delBtn.addEventListener('click', (e) => { e.stopPropagation(); canvas.removeLayer(layer.id); });

      row.addEventListener('click', () => canvas.setActiveLayer(layer.id));

      row.append(visChk, name, opacity, upBtn, downBtn, delBtn);
      container.appendChild(row);
    }
  }

  canvas.onLayersChanged = renderLayers;

  document.getElementById('btn-add-layer').addEventListener('click', () => canvas.addLayer());
  document.getElementById('btn-merge-layer').addEventListener('click', () => canvas.mergeDown(canvas.activeLayerId));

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
    document.getElementById('set-project-id').value = s.projectId || '';
    document.getElementById('set-location').value = s.location || 'us-central1';
    document.getElementById('set-key-file').value = s.keyFilePath || '';
    document.getElementById('set-model-generate').value = s.generateModel || 'imagen-4.0-generate-001';
    document.getElementById('set-model-edit').value = s.editModel || 'imagegeneration@006';
    setStatus(document.getElementById('settings-test-status'), '');
    modalSettings.classList.remove('hidden');
  }

  function readSettingsForm() {
    return {
      projectId: document.getElementById('set-project-id').value.trim(),
      location: document.getElementById('set-location').value.trim() || 'us-central1',
      keyFilePath: document.getElementById('set-key-file').value.trim(),
      generateModel: document.getElementById('set-model-generate').value.trim() || 'imagen-4.0-generate-001',
      editModel: document.getElementById('set-model-edit').value.trim() || 'imagegeneration@006',
    };
  }

  document.getElementById('btn-settings').addEventListener('click', openSettings);
  document.getElementById('settings-cancel').addEventListener('click', () => modalSettings.classList.add('hidden'));

  document.getElementById('btn-pick-key').addEventListener('click', async () => {
    const filePath = await window.api.settings.pickKeyFile();
    if (filePath) document.getElementById('set-key-file').value = filePath;
  });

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
    const result = await window.api.file.importImage();
    if (!result.ok) return;
    try {
      const img = await ImageUtils.loadImageFromDataUrl(result.dataUrl);
      canvas.addLayerFromImage(img, 'Image importee');
      toast('Image importee comme nouveau calque.');
    } catch (err) {
      toast(`Echec de l'import : ${err.message || err}`, true);
    }
  });

  document.getElementById('btn-save-project').addEventListener('click', async () => {
    const payload = {
      width: canvas.width,
      height: canvas.height,
      layers: canvas.layers.map((l) => ({
        name: l.name,
        opacity: l.opacity,
        visible: l.visible,
        dataUrl: l.canvas.toDataURL('image/png'),
      })),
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
    setStatus(statusEl, 'Generation en cours (appel Vertex AI)...', null);
    document.getElementById('btn-generate').disabled = true;

    try {
      const result = await window.api.vertex.generate({ prompt, sampleCount, aspectRatio });
      if (!result.ok) { setStatus(statusEl, result.error, 'error'); return; }
      if (result.images.length === 0) { setStatus(statusEl, 'Aucune image renvoyee.', 'error'); return; }

      setStatus(statusEl, `${result.images.length} image(s) generee(s). Cliquez pour ajouter comme calque.`, 'success');

      result.images.forEach((dataUrl) => {
        const thumb = document.createElement('div');
        thumb.className = 'result-thumb';
        const img = document.createElement('img');
        img.src = dataUrl;
        thumb.appendChild(img);
        thumb.addEventListener('click', async () => {
          try {
            const loaded = await ImageUtils.loadImageFromDataUrl(dataUrl);
            canvas.addLayerFromImage(loaded, 'Genere IA');
            toast('Image ajoutee comme nouveau calque.');
          } catch (err) {
            toast(`Echec du chargement : ${err.message || err}`, true);
          }
        });
        resultsEl.appendChild(thumb);
      });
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

    if (!canvas.hasMask()) { setStatus(statusEl, "Peignez d'abord une zone avec l'outil Masque IA.", 'error'); return; }
    if (editMode === 'inpainting-insert' && !prompt) { setStatus(statusEl, 'Veuillez decrire ce qui doit apparaitre.', 'error'); return; }

    resultsEl.innerHTML = '';
    setStatus(statusEl, 'Edition en cours (appel Vertex AI)...', null);
    document.getElementById('btn-apply-edit').disabled = true;

    try {
      const { dataUrl: baseImage, apiWidth, apiHeight } = canvas.exportForApi(1024);
      const maskImage = canvas.exportMaskForApi(apiWidth, apiHeight);

      const result = await window.api.vertex.edit({
        prompt,
        imageBase64: baseImage,
        maskBase64: maskImage,
        editMode,
        sampleCount: 2,
      });
      if (!result.ok) { setStatus(statusEl, result.error, 'error'); return; }
      if (result.images.length === 0) { setStatus(statusEl, 'Aucune image renvoyee.', 'error'); return; }

      setStatus(statusEl, `${result.images.length} variante(s). Cliquez pour appliquer sur la zone masquee.`, 'success');

      result.images.forEach((dataUrl) => {
        const thumb = document.createElement('div');
        thumb.className = 'result-thumb';
        const img = document.createElement('img');
        img.src = dataUrl;
        thumb.appendChild(img);
        thumb.addEventListener('click', async () => {
          try {
            const loaded = await ImageUtils.loadImageFromDataUrl(dataUrl);
            canvas.mergeApiResultIntoActiveLayer(loaded);
            toast('Edition appliquee a la zone masquee.');
          } catch (err) {
            toast(`Echec de l'application : ${err.message || err}`, true);
          }
        });
        resultsEl.appendChild(thumb);
      });
    } catch (err) {
      setStatus(statusEl, err.message || String(err), 'error');
    } finally {
      document.getElementById('btn-apply-edit').disabled = false;
    }
  });

  // ---------- Initialisation ----------

  updateSizeLabel();
  updateZoomLabel();
  renderLayers();
})();
