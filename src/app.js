(function () {
  const canvas = new PaintCanvas({
    viewCanvasEl: document.getElementById('view-canvas'),
    checkerCanvasEl: document.getElementById('checker-canvas'),
    maskCanvasEl: document.getElementById('mask-canvas'),
    cursorCanvasEl: document.getElementById('cursor-canvas'),
  });

  // ---------- Utilitaires UI ----------

  function debounce(fn, delay) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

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

  // Etat de l'UI qui depend de la presence d'une image sur le canevas :
  // bouton de telechargement, et curseur "loupe" indiquant qu'un clic ouvre
  // l'image en plein ecran.
  function updateContentDependentUi() {
    const hasContent = canvas.hasContent();
    document.getElementById('btn-export-png').disabled = !hasContent;
    document.getElementById('view-canvas').classList.toggle('has-content', hasContent);
  }

  // Rafraichit d'un bloc tout l'affichage derive de l'etat du canevas. Charger
  // une image recalcule aussi le zoom d'ajustement : passer par ce point unique
  // evite qu'un libelle reste desynchronise apres une operation qui l'a change.
  function syncCanvasUi() {
    updateSizeLabel();
    updateZoomLabel();
    updateContentDependentUi();
  }

  // Slot ('generate' ou 'concept') dont provient l'image actuellement sur le
  // canevas : determine ou elle est persistee/restauree, pour que chaque
  // onglet garde sa propre derniere image plutot que de partager un seul slot.
  // Correspond a l'onglet actif par defaut au chargement de la page.
  let activeImageSlot = 'concept';

  // Persiste le rendu courant pour le restaurer au prochain demarrage.
  // Non bloquant : un echec d'ecriture ne doit pas casser le flux de creation.
  function persistLastImage() {
    window.api.image.saveLast(activeImageSlot, canvas.exportFlattenedPNG()).catch(() => {});
  }

  // Resultat arrive pour un onglet qui n'etait plus affiche (l'utilisateur a
  // change d'onglet pendant la generation) : garde en memoire jusqu'au retour
  // sur cet onglet, le temps que son enregistrement sur disque se termine.
  const pendingSlotImages = {};

  // Selectionne une valeur restauree seulement si l'option existe encore (un
  // style renomme ou retire laisserait sinon le menu vide, sans aucun style).
  function setSelectIfExists(select, value) {
    if (!value || !Array.from(select.options).some((o) => o.value === value)) return false;
    select.value = value;
    return true;
  }

  // ---------- Style et palette ----------

  const PALETTE_COLS = 6;

  function makePaletteSwatch(color) {
    const sw = document.createElement('div');
    sw.className = 'palette-swatch';
    sw.style.background = color.hex;
    sw.title = `${color.name} (${color.hex}) - cliquer pour copier`;
    sw.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(color.hex);
        toast(`${color.name} (${color.hex}) copie.`);
      } catch (err) {
        toast('Impossible de copier la couleur.', true);
      }
    });
    return sw;
  }

  // Cree un panneau Style + Palette independant (un par onglet de generation : Generer, Concept).
  // styles vient de window.ART_STYLES (voir artStyles.js) : {id, label, suffix, default}.
  function createStylePanel({ styleSelectId, paletteSelectId, palettePreviewId, styles }) {
    const styleSelect = document.getElementById(styleSelectId);
    const paletteSelect = document.getElementById(paletteSelectId);
    const previewEl = document.getElementById(palettePreviewId);
    let paletteExpanded = false;

    const styleTexts = {};
    for (const style of styles) {
      const opt = document.createElement('option');
      opt.value = style.id;
      opt.textContent = style.label;
      if (style.default) opt.selected = true;
      styleSelect.appendChild(opt);
      styleTexts[style.id] = style.suffix;
    }

    for (const id of Object.keys(window.PALETTES)) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = window.PALETTES[id].label;
      paletteSelect.appendChild(opt);
    }

    function getSelectedPalette() {
      const id = paletteSelect.value;
      return id === 'none' ? null : window.PALETTES[id];
    }

    function renderPreview() {
      previewEl.innerHTML = '';
      const palette = getSelectedPalette();
      if (!palette) return;

      const fitsOnTwoRows = palette.colors.length <= PALETTE_COLS * 2;
      const showAll = paletteExpanded || fitsOnTwoRows;

      if (showAll) {
        const grid = document.createElement('div');
        grid.className = 'palette-grid';
        palette.colors.forEach((c) => grid.appendChild(makePaletteSwatch(c)));
        previewEl.appendChild(grid);
      } else {
        const row1 = document.createElement('div');
        row1.className = 'palette-grid';
        palette.colors.slice(0, PALETTE_COLS).forEach((c) => row1.appendChild(makePaletteSwatch(c)));
        previewEl.appendChild(row1);

        const row2 = document.createElement('div');
        row2.className = 'palette-grid palette-grid-fade';
        palette.colors.slice(PALETTE_COLS, PALETTE_COLS * 2).forEach((c) => row2.appendChild(makePaletteSwatch(c)));
        previewEl.appendChild(row2);
      }

      if (!fitsOnTwoRows) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'palette-toggle-btn';
        btn.textContent = paletteExpanded ? 'Reduire' : '+ Voir toute la palette';
        btn.addEventListener('click', () => {
          paletteExpanded = !paletteExpanded;
          renderPreview();
        });
        previewEl.appendChild(btn);
      }
    }

    paletteSelect.addEventListener('change', () => {
      paletteExpanded = false;
      renderPreview();
    });

    function getSelectedStyle() {
      return styleSelect.value;
    }

    // skipStyle : une image de reference decrit deja le rendu, envoyer en plus
    // le texte du Style enverrait deux consignes de rendu concurrentes.
    function buildStyleAndPaletteSuffix({ skipStyle = false } = {}) {
      const styleText = skipStyle ? '' : (styleTexts[getSelectedStyle()] || '');
      const palette = getSelectedPalette();
      const paletteText = palette
        ? ` Utilise uniquement cette palette de couleurs : ${palette.colors.map((c) => `${c.name} (${c.hex})`).join(', ')}.`
        : '';
      return styleText + paletteText;
    }

    return {
      getSelectedStyle,
      getSelectedPalette,
      buildStyleAndPaletteSuffix,
      renderPreview,
      setPaletteValue: (v) => setSelectIfExists(paletteSelect, v),
    };
  }

  const genStylePanel = createStylePanel({
    styleSelectId: 'gen-style',
    paletteSelectId: 'palette-select',
    palettePreviewId: 'palette-preview',
    styles: window.ART_STYLES.generate,
  });

  const conceptStylePanel = createStylePanel({
    styleSelectId: 'concept-style',
    paletteSelectId: 'concept-palette-select',
    palettePreviewId: 'concept-palette-preview',
    styles: window.ART_STYLES.concept,
  });

  async function applyStylePostProcessing(dataUrl, stylePanel) {
    if (stylePanel.getSelectedStyle() !== 'pixel-art') return dataUrl;
    return ImageUtils.pixelateForStyle(dataUrl, 64);
  }

  // Formate un cout estime en dollars (ex: 0.0157 -> "~$0,0157").
  function formatCost(usd) {
    return `~$${usd.toFixed(4).replace('.', ',')}`;
  }

  // Reecrit le prompt utilisateur avec un role de game artist avant generation.
  // En cas d'echec, on continue avec le prompt original plutot que de bloquer.
  async function rewriteWithGameArtist(prompt) {
    if (!prompt) return { prompt, cost: 0 };
    const result = await window.api.vertex.rewritePrompt(prompt);
    return result.ok ? { prompt: result.prompt, cost: result.cost || 0 } : { prompt, cost: 0 };
  }

  // Reecrit une consigne d'edition (ajout/remplacement dans la zone masquee)
  // en conservant le decor existant, contrairement a la reecriture de sprite.
  async function rewriteForEdit(prompt) {
    if (!prompt) return { prompt, cost: 0 };
    const result = await window.api.vertex.rewriteEditPrompt(prompt);
    return result.ok ? { prompt: result.prompt, cost: result.cost || 0 } : { prompt, cost: 0 };
  }

  // Reecrit le prompt utilisateur avec un role de concept artist avant generation.
  // Le modele choisit aussi le format le mieux adapte au sujet (aspectRatio).
  async function rewriteWithConceptArtist(prompt) {
    if (!prompt) return { prompt, cost: 0 };
    const result = await window.api.vertex.rewriteConceptPrompt(prompt);
    return result.ok
      ? { prompt: result.prompt, aspectRatio: result.aspectRatio, cost: result.cost || 0 }
      : { prompt, cost: 0 };
  }

  // ---------- Format / aspect ratio ----------

  const ASPECT_PRESETS = {
    isometric: {
      apiRatio: '1:1',
      promptSuffix: ' Vue isometrique (angle de camera a 2:1) pour asset de jeu video Unity, fond simple ou transparent, eclairage neutre.',
    },
  };

  function getAspectConfig(selectId) {
    const value = document.getElementById(selectId).value;
    return ASPECT_PRESETS[value] || { apiRatio: value, promptSuffix: '' };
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

  // ---------- Undo / redo (raccourcis clavier uniquement) ----------

  // Dans un champ de saisie, Ctrl+Z / Ctrl+Y doivent annuler la frappe (comportement
  // natif du champ), pas l'image du canevas.
  function isTextField(el) {
    return el instanceof HTMLTextAreaElement
      || (el instanceof HTMLInputElement && el.type !== 'range')
      || (el instanceof HTMLElement && el.isContentEditable);
  }

  window.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || isTextField(e.target)) return;
    const key = e.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    e.preventDefault();
    const isRedo = key === 'y' || e.shiftKey;
    const changed = isRedo ? canvas.redo() : canvas.undo();
    if (!changed) return;
    syncCanvasUi();
    // Sinon, au prochain demarrage, l'image restauree serait celle d'avant l'annulation.
    persistLastImage();
  });

  // ---------- Onglets IA ----------

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab !== 'edit') deactivateMaskTool();
      if (btn.dataset.tab === 'generate' || btn.dataset.tab === 'concept') switchToImageSlot(btn.dataset.tab);
    });
  });

  // Chaque onglet de generation garde sa propre derniere image : en changeant
  // d'onglet, on recharge celle du nouvel onglet plutot que de laisser le
  // canevas partage afficher le resultat de l'autre onglet.
  // L'historique undo/redo est vide a chaque changement d'onglet : il ne
  // decrit que l'image de l'onglet courant, sans quoi Ctrl+Z ferait
  // reapparaitre l'image de l'autre onglet (puis l'enregistrerait ici).
  async function switchToImageSlot(slot) {
    if (slot === activeImageSlot) return;
    activeImageSlot = slot;
    try {
      let dataUrl = pendingSlotImages[slot];
      delete pendingSlotImages[slot];
      if (!dataUrl) {
        const result = await window.api.image.loadLast(slot);
        dataUrl = result.ok ? result.dataUrl : null;
      }
      const loaded = dataUrl ? await ImageUtils.loadImageFromDataUrl(dataUrl) : null;
      // Clics rapides sur les onglets : un chargement plus lent ne doit pas
      // afficher l'image d'un onglet qui n'est deja plus actif.
      if (activeImageSlot !== slot) return;
      if (loaded) canvas.loadSingleImage(loaded);
      else canvas.newCanvas(1024, 1024, 'transparent');
      canvas.clearHistory();
      syncCanvasUi();
    } catch {
      // Pas grave si le chargement echoue : le canevas garde son etat actuel.
    }
  }

  // ---------- Image de reference (onglet Concept) ----------

  // Data URL deja reduite, prete a partir a l'API. Son rendu remplace le choix
  // de Style : les deux decrivent la meme chose, les envoyer ensemble donnerait
  // deux consignes concurrentes.
  let conceptReferenceImage = null;

  const conceptRefInput = document.getElementById('concept-ref-input');
  const conceptRefPreview = document.getElementById('concept-ref-preview');
  const conceptRefThumb = document.getElementById('concept-ref-thumb');

  function updateConceptReferenceUi() {
    const hasRef = !!conceptReferenceImage;
    conceptRefPreview.classList.toggle('hidden', !hasRef);
    document.getElementById('concept-style').disabled = hasRef;
    if (hasRef) conceptRefThumb.src = conceptReferenceImage;
    else conceptRefThumb.removeAttribute('src');
  }

  // Non bloquant : un echec d'ecriture ne doit pas casser l'UI.
  function persistConceptReference() {
    window.api.image.saveLast('concept-ref', conceptReferenceImage || '').catch(() => {});
  }

  document.getElementById('btn-concept-ref').addEventListener('click', () => conceptRefInput.click());

  conceptRefInput.addEventListener('change', async () => {
    const file = conceptRefInput.files && conceptRefInput.files[0];
    // Reinitialise pour que re-choisir le meme fichier declenche bien "change".
    conceptRefInput.value = '';
    if (!file) return;
    try {
      const raw = await ImageUtils.readFileAsDataUrl(file);
      conceptReferenceImage = await ImageUtils.downscaleToDataUrl(raw, 1024);
      updateConceptReferenceUi();
      persistConceptReference();
    } catch {
      toast('Impossible de lire cette image.', true);
    }
  });

  document.getElementById('btn-concept-ref-clear').addEventListener('click', () => {
    conceptReferenceImage = null;
    updateConceptReferenceUi();
    persistConceptReference();
  });

  // ---------- Generation IA ----------

  // Cablage generique d'un bouton de generation (Generer, Concept) : reecriture du prompt,
  // appel de generation d'image, puis chargement du resultat sur le canvas.
  function setupGenerateHandler({ buttonId, promptId, getAspectConfig: getAspect, statusId, stylePanel, rewritePrompt, rewriteLabel, successLabel, imageSlot, getReferenceImage }) {
    const btn = document.getElementById(buttonId);
    btn.addEventListener('click', async () => {
      const statusEl = document.getElementById(statusId);
      const prompt = document.getElementById(promptId).value.trim();
      const aspectConfig = getAspect();
      const referenceImage = getReferenceImage ? getReferenceImage() : null;

      if (!prompt) { setStatus(statusEl, 'Veuillez saisir un prompt.', 'error'); return; }

      setStatus(statusEl, rewriteLabel, null);
      btn.disabled = true;

      try {
        const rewrite = await rewritePrompt(prompt);
        setStatus(statusEl, 'Generation en cours...', null);
        const styleSuffix = stylePanel.buildStyleAndPaletteSuffix({ skipStyle: !!referenceImage });
        const fullPrompt = rewrite.prompt + aspectConfig.promptSuffix + styleSuffix;
        // Un format choisi par le modele (onglet Concept) prime sur le format
        // par defaut / le selecteur de l'onglet.
        const apiRatio = rewrite.aspectRatio || aspectConfig.apiRatio;
        const result = await window.api.vertex.generate({
          prompt: fullPrompt,
          aspectRatio: apiRatio,
          referenceImageBase64: referenceImage || undefined,
        });
        if (!result.ok) { setStatus(statusEl, result.error, 'error'); return; }
        if (result.images.length === 0) { setStatus(statusEl, 'Aucune image renvoyee.', 'error'); return; }

        const dataUrl = await applyStylePostProcessing(result.images[0], stylePanel);
        // L'onglet d'origine est fige au clic : si l'utilisateur est passe sur
        // l'autre onglet de generation entre-temps, le resultat ne doit ni
        // remplacer son image ni etre enregistre dans son slot.
        if (activeImageSlot === imageSlot) {
          const loaded = await ImageUtils.loadImageFromDataUrl(dataUrl);
          canvas.loadSingleImage(loaded);
          syncCanvasUi();
          persistLastImage();
        } else {
          pendingSlotImages[imageSlot] = dataUrl;
          await window.api.image.saveLast(imageSlot, await ImageUtils.toPngDataUrl(dataUrl));
        }
        const totalCost = rewrite.cost + (result.cost || 0);
        const chosenFormat = rewrite.aspectRatio ? `format ${rewrite.aspectRatio}, ` : '';
        setStatus(statusEl, `${successLabel} (${chosenFormat}${formatCost(totalCost)} estime)`, 'success');
      } catch (err) {
        setStatus(statusEl, err.message || String(err), 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  setupGenerateHandler({
    buttonId: 'btn-generate',
    promptId: 'gen-prompt',
    getAspectConfig: () => getAspectConfig('gen-aspect'),
    statusId: 'gen-status',
    stylePanel: genStylePanel,
    rewritePrompt: rewriteWithGameArtist,
    rewriteLabel: 'Reecriture du prompt (game artist)...',
    successLabel: 'Image generee.',
    imageSlot: 'generate',
  });

  // Pas de selecteur de format pour les concepts : c'est le modele qui choisit
  // le format adapte au sujet lors de la reecriture du prompt. Le 4:3 ci-dessous
  // ne sert que de repli si le modele n'a rien propose de valide.
  setupGenerateHandler({
    buttonId: 'btn-generate-concept',
    promptId: 'concept-prompt',
    getAspectConfig: () => ({ apiRatio: '4:3', promptSuffix: '' }),
    statusId: 'concept-status',
    stylePanel: conceptStylePanel,
    rewritePrompt: rewriteWithConceptArtist,
    rewriteLabel: 'Reecriture du prompt (concept artist)...',
    successLabel: 'Concept genere.',
    imageSlot: 'concept',
    getReferenceImage: () => conceptReferenceImage,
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

    // Style et palette de l'onglet dont vient l'image editee. Avec une image de
    // reference (Concept), le menu Style est desactive : pas de texte de style.
    const isConcept = activeImageSlot === 'concept';
    const stylePanel = isConcept ? conceptStylePanel : genStylePanel;
    const skipStyle = isConcept && !!conceptReferenceImage;

    resultsEl.innerHTML = '';
    document.getElementById('btn-apply-edit').disabled = true;

    try {
      // En mode suppression, le prompt nomme juste l'element a retirer : le
      // reecrire en description detaillee rendrait la consigne incoherente.
      let rewrite = { prompt, cost: 0 };
      if (editMode === 'inpainting-insert') {
        setStatus(statusEl, 'Reecriture du prompt (game artist)...', null);
        rewrite = await rewriteForEdit(prompt);
      }
      setStatus(statusEl, 'Edition en cours...', null);
      const { dataUrl: baseImage, apiWidth, apiHeight } = canvas.exportForApi(1024);
      const maskImage = canvas.exportMaskForApi(apiWidth, apiHeight);
      const fullPrompt = rewrite.prompt + stylePanel.buildStyleAndPaletteSuffix({ skipStyle });

      const result = await window.api.vertex.edit({
        prompt: fullPrompt,
        imageBase64: baseImage,
        maskBase64: maskImage,
        imageWidth: apiWidth,
        imageHeight: apiHeight,
        editMode,
      });
      if (!result.ok) { setStatus(statusEl, result.error, 'error'); return; }
      if (result.images.length === 0) { setStatus(statusEl, 'Aucune image renvoyee.', 'error'); return; }

      const totalCost = rewrite.cost + (result.cost || 0);
      setStatus(statusEl, `${result.images.length} resultat(s) (${formatCost(totalCost)} estime). Cliquez pour appliquer sur la zone masquee.`, 'success');

      for (const rawDataUrl of result.images) {
        const dataUrl = await applyStylePostProcessing(rawDataUrl, stylePanel);
        const thumb = document.createElement('div');
        thumb.className = 'result-thumb';
        const img = document.createElement('img');
        img.src = dataUrl;
        thumb.appendChild(img);
        thumb.addEventListener('click', async () => {
          // Le masque est efface apres chaque application (ou changement
          // d'image) : fusionner sans masque ne changerait rien.
          if (!canvas.hasMask()) {
            toast('Le masque a ete efface : repeignez la zone puis relancez l\'edition.', true);
            return;
          }
          try {
            const loaded = await ImageUtils.loadImageFromDataUrl(dataUrl);
            canvas.mergeMaskedResult(loaded);
            deactivateMaskTool();
            syncCanvasUi();
            persistLastImage();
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

  // ---------- Parametres ----------

  const settingsModal = document.getElementById('settings-modal');

  async function openSettingsModal() {
    const result = await window.api.settings.get();
    if (!result || !result.ok) {
      toast((result && result.error) || 'Impossible de lire les parametres.', true);
      return;
    }
    const settings = result.settings || {};
    document.getElementById('set-api-key').value = settings.apiKey || '';
    document.getElementById('set-generate-model').value = settings.generateModel || '';
    document.getElementById('set-edit-model').value = settings.editModel || '';
    settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    settingsModal.classList.add('hidden');
  }

  document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-settings-cancel').addEventListener('click', closeSettingsModal);

  document.getElementById('btn-settings-save').addEventListener('click', async () => {
    const settings = {
      apiKey: document.getElementById('set-api-key').value.trim(),
      generateModel: document.getElementById('set-generate-model').value.trim(),
      editModel: document.getElementById('set-edit-model').value.trim(),
    };
    const result = await window.api.settings.save(settings);
    if (result.ok) {
      closeSettingsModal();
      toast('Parametres enregistres.');
    } else {
      toast(result.error || "Echec de l'enregistrement.", true);
    }
  });

  // ---------- Plein ecran ----------

  const fullscreenViewer = document.getElementById('fullscreen-viewer');
  const fullscreenImage = document.getElementById('fullscreen-image');

  function isFullscreenOpen() {
    return !fullscreenViewer.classList.contains('hidden');
  }

  // URL de l'image affichee, a revoquer a la fermeture : sans cela le blob
  // pleine resolution resterait en memoire jusqu'au rechargement de la page.
  let fullscreenObjectUrl = null;

  function releaseFullscreenImage() {
    fullscreenImage.removeAttribute('src');
    if (fullscreenObjectUrl) {
      URL.revokeObjectURL(fullscreenObjectUrl);
      fullscreenObjectUrl = null;
    }
  }

  function closeFullscreenImage() {
    fullscreenViewer.classList.add('hidden');
    releaseFullscreenImage();
  }

  // En mode masque, un clic sert a peindre : on n'ouvre le plein ecran que
  // hors de ce mode, et seulement s'il y a une image a montrer.
  document.getElementById('view-canvas').addEventListener('click', async () => {
    if (maskActive || !canvas.hasContent()) return;
    const blob = await canvas.exportFlattenedBlob();
    if (!blob) return;
    releaseFullscreenImage();
    fullscreenObjectUrl = URL.createObjectURL(blob);
    fullscreenImage.src = fullscreenObjectUrl;
    fullscreenViewer.classList.remove('hidden');
  });

  fullscreenViewer.addEventListener('click', closeFullscreenImage);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isFullscreenOpen()) closeFullscreenImage();
  });

  // ---------- Telechargement ----------

  // { ok: false } sans "error" signifie que l'utilisateur a annule.
  document.getElementById('btn-export-png').addEventListener('click', async () => {
    try {
      const dataUrl = canvas.exportFlattenedPNG();
      const result = await window.api.file.exportPng({ dataUrl, suggestedName: 'artwork.png' });
      if (result.ok) toast(`Image telechargee : ${result.path}`);
      else if (result.error) toast(`Echec du telechargement : ${result.error}`, true);
    } catch (err) {
      toast(`Echec du telechargement : ${err.message || err}`, true);
    }
  });

  // ---------- Recentrage ----------

  // Debounce : un redimensionnement de fenetre declenche "resize" en rafale
  // (parfois plusieurs dizaines de fois par seconde pendant un drag), chacun
  // redessinant tout le canevas - inutilement couteux en CPU/batterie.
  window.addEventListener('resize', debounce(() => { canvas.fitToWindow(); updateZoomLabel(); }, 150));

  // ---------- Initialisation ----------

  async function restoreLastImage() {
    const slot = activeImageSlot;
    try {
      const result = await window.api.image.loadLast(slot);
      if (!result.ok || !result.dataUrl) return;
      const loaded = await ImageUtils.loadImageFromDataUrl(result.dataUrl);
      // L'utilisateur a pu changer d'onglet pendant le chargement.
      if (activeImageSlot !== slot) return;
      canvas.loadSingleImage(loaded);
      canvas.clearHistory();
      syncCanvasUi();
    } catch {
      // Pas grave si la restauration echoue : on demarre juste avec un canvas vide.
    }
  }

  // ---------- Persistance des prompts et choix d'options ----------

  // Non bloquant : un echec d'ecriture ne doit pas casser l'UI.
  function saveUiSetting(patch) {
    window.api.settings.save(patch).catch(() => {});
  }
  const saveUiSettingDebounced = debounce(saveUiSetting, 500);

  function bindPersistedInput(id, key, initialValue) {
    const el = document.getElementById(id);
    el.value = initialValue || '';
    el.addEventListener('input', () => saveUiSettingDebounced({ [key]: el.value }));
  }

  function bindPersistedSelect(id, key) {
    document.getElementById(id).addEventListener('change', (e) => saveUiSetting({ [key]: e.target.value }));
  }

  // Restaure les derniers prompts et choix d'options (Style, Palette, Format,
  // Mode d'edition), puis persiste chaque changement ulterieur.
  async function restoreUiSettings() {
    const result = await window.api.settings.get();
    if (result && !result.ok) toast(result.error || 'Impossible de lire les parametres.', true);
    const s = (result && result.ok && result.settings) || {};

    bindPersistedInput('gen-prompt', 'genPrompt', s.genPrompt);
    bindPersistedInput('concept-prompt', 'conceptPrompt', s.conceptPrompt);
    bindPersistedInput('edit-prompt', 'editPrompt', s.editPrompt);

    setSelectIfExists(document.getElementById('gen-style'), s.genStyle);
    setSelectIfExists(document.getElementById('gen-aspect'), s.genAspect);
    setSelectIfExists(document.getElementById('concept-style'), s.conceptStyle);
    setSelectIfExists(document.getElementById('edit-mode'), s.editMode);

    if (!genStylePanel.setPaletteValue(s.genPalette)) genStylePanel.setPaletteValue('automne');
    genStylePanel.renderPreview();
    if (!conceptStylePanel.setPaletteValue(s.conceptPalette)) conceptStylePanel.setPaletteValue('automne');
    conceptStylePanel.renderPreview();

    bindPersistedSelect('gen-style', 'genStyle');
    bindPersistedSelect('gen-aspect', 'genAspect');
    bindPersistedSelect('concept-style', 'conceptStyle');
    bindPersistedSelect('edit-mode', 'editMode');
    bindPersistedSelect('palette-select', 'genPalette');
    bindPersistedSelect('concept-palette-select', 'conceptPalette');
  }

  // Une image de reference effacee est persistee comme fichier vide : on ne
  // restaure que si le fichier contient vraiment des donnees.
  // Le decodage verifie aussi le fichier : une reference enregistree par une
  // ancienne version (JPEG mal converti) ne doit pas partir corrompue a l'API.
  async function restoreConceptReference() {
    try {
      const result = await window.api.image.loadLast('concept-ref');
      const dataUrl = result.ok ? result.dataUrl : null;
      if (dataUrl && dataUrl.length > 'data:image/png;base64,'.length) {
        await ImageUtils.loadImageFromDataUrl(dataUrl);
        conceptReferenceImage = dataUrl;
      }
    } catch {
      // Pas grave : on demarre simplement sans image de reference.
    }
    updateConceptReferenceUi();
  }

  syncCanvasUi();
  restoreConceptReference();
  restoreUiSettings();
  restoreLastImage();
})();
