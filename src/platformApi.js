// Pont window.api pour Android (Capacitor) : ne s'active que si l'app tourne
// hors Electron (le preload.js Electron a deja defini window.api dans ce cas).
// Implemente exactement le meme contrat que preload.js pour que app.js et
// paintCanvas.js n'aient besoin d'aucune modification.
(function () {
  if (window.api) return;

  const SETTINGS_KEY = 'artforge-settings';
  // Un fichier local non commite (src/shared/localDefaults.js, voir son
  // .example.js) peut fournir une cle API par defaut embarquee au build,
  // pour eviter de la retaper a la main apres l'installation sur Android.
  const DEFAULTS = {
    apiKey: '',
    generateModel: 'gemini-3-pro-image-preview',
    editModel: 'gemini-3-pro-image-preview',
    // Derniers prompts et choix d'options (Style, Palette, Format, Mode d'edition),
    // restaures au demarrage pour reprendre l'app la ou on l'a laissee.
    genPrompt: '',
    genStyle: '',
    genPalette: '',
    genAspect: '',
    conceptPrompt: '',
    conceptStyle: '',
    conceptPalette: '',
    editPrompt: '',
    editMode: '',
    ...(window.LOCAL_DEFAULTS || {}),
  };

  const IMAGE_SLOTS = new Set(['generate', 'concept', 'concept-ref']);

  function getPlugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || {};
  }

  function stripDataUrl(dataUrl) {
    return String(dataUrl).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  }

  // Des reglages illisibles levent une erreur plutot que de retomber sur les
  // defauts : sinon la sauvegarde suivante les ecraserait, cle API comprise.
  async function getSettings() {
    const { Preferences } = getPlugins();
    if (!Preferences) return { ...DEFAULTS };
    const { value } = await Preferences.get({ key: SETTINGS_KEY });
    if (!value) return { ...DEFAULTS };
    let raw;
    try {
      raw = JSON.parse(value);
    } catch (err) {
      throw new Error(`Reglages enregistres illisibles (${err.message}).`);
    }
    return { ...DEFAULTS, ...raw };
  }

  // Les sauvegardes sont enchainees : chacune relit puis reecrit l'ensemble
  // des reglages de facon asynchrone, et deux sauvegardes simultanees (ex:
  // prompt et menu modifies coup sur coup) perdraient sinon l'une des deux.
  let saveQueue = Promise.resolve();

  function persistSettings(settings) {
    const run = saveQueue.then(async () => {
      const { Preferences } = getPlugins();
      const merged = { ...(await getSettings()), ...settings };
      await Preferences.set({ key: SETTINGS_KEY, value: JSON.stringify(merged) });
    });
    saveQueue = run.catch(() => {});
    return run;
  }

  window.api = {
    vertex: {
      async rewritePrompt(prompt) {
        try {
          const settings = await getSettings();
          const result = await window.GeminiClient.rewritePromptAsGameArtist(settings, prompt);
          return { ok: true, prompt: result.prompt, cost: result.cost };
        } catch (err) {
          return { ok: false, prompt, error: err.message || String(err) };
        }
      },
      async rewriteConceptPrompt(prompt) {
        try {
          const settings = await getSettings();
          const result = await window.GeminiClient.rewritePromptAsConceptArtist(settings, prompt);
          return { ok: true, prompt: result.prompt, aspectRatio: result.aspectRatio, cost: result.cost };
        } catch (err) {
          return { ok: false, prompt, error: err.message || String(err) };
        }
      },
      async rewriteEditPrompt(prompt) {
        try {
          const settings = await getSettings();
          const result = await window.GeminiClient.rewritePromptForEdit(settings, prompt);
          return { ok: true, prompt: result.prompt, cost: result.cost };
        } catch (err) {
          return { ok: false, prompt, error: err.message || String(err) };
        }
      },
      async generate(params) {
        try {
          const settings = await getSettings();
          const result = await window.GeminiClient.generateImages(settings, params);
          return { ok: true, images: result.images, cost: result.cost };
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      },
      async edit(params) {
        try {
          const settings = await getSettings();
          const result = await window.GeminiClient.editImage(settings, params);
          return { ok: true, images: result.images, cost: result.cost };
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      },
    },

    file: {
      async exportPng({ dataUrl, suggestedName }) {
        const { Downloads } = getPlugins();
        try {
          const written = await Downloads.saveToDownloads({
            data: stripDataUrl(dataUrl),
            fileName: suggestedName || 'artwork.png',
          });
          return { ok: true, path: written.uri };
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      },
    },

    image: {
      // Un fichier distinct par onglet (generate / concept) : chacun garde sa
      // propre derniere image plutot que de partager un seul slot. Liste
      // blanche stricte pour eviter qu'un slot du type "../autre-fichier"
      // ecrive/lise un fichier hors des slots prevus.
      async saveLast(slot, dataUrl) {
        if (!IMAGE_SLOTS.has(slot)) return { ok: false, error: `Slot d'image invalide : ${slot}` };
        const { Filesystem } = getPlugins();
        try {
          await Filesystem.writeFile({
            path: `last-image-${slot}.png`,
            data: stripDataUrl(dataUrl),
            directory: 'DATA',
          });
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      },
      async loadLast(slot) {
        if (!IMAGE_SLOTS.has(slot)) return { ok: true, dataUrl: null };
        const { Filesystem } = getPlugins();
        try {
          const { data } = await Filesystem.readFile({ path: `last-image-${slot}.png`, directory: 'DATA' });
          return { ok: true, dataUrl: `data:image/png;base64,${data}` };
        } catch {
          return { ok: true, dataUrl: null };
        }
      },
    },

    settings: {
      async get() {
        try {
          return { ok: true, settings: await getSettings() };
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      },
      async save(settings) {
        try {
          await persistSettings(settings);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err.message || String(err) };
        }
      },
    },
  };
})();
