function assertConfigured(settings) {
  if (!settings.apiKey || !settings.apiKey.trim()) {
    throw new Error("Aucune cle API renseignee. Ajoutez 'apiKey' dans le fichier settings.json de l'application.");
  }
}

// Transforme une data URL (ou du base64 brut, suppose PNG) en partie inlineData
// de l'API, en conservant le vrai type MIME : declarer "image/png" pour un JPEG
// ou un WebP ferait decoder l'image avec le mauvais format.
function toInlineData(base64OrDataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/s.exec(base64OrDataUrl);
  return match
    ? { mimeType: match[1], data: match[2] }
    : { mimeType: 'image/png', data: base64OrDataUrl };
}

const REQUEST_TIMEOUT_MS = 90000;

// Tarifs Gemini 3 Pro Image ("Nano Banana Pro", modele par defaut de l'app),
// verifies sur https://ai.google.dev/gemini-api/docs/pricing (aout 2026).
// Le cout affiche dans l'app est donc une ESTIMATION basee sur ce modele et
// cette grille : si generateModel/editModel est change pour un autre modele,
// ou si Google modifie ses tarifs, l'estimation ne sera plus exacte.
const PRICING = {
  inputPerMillionTokens: 2.0,
  outputTextPerMillionTokens: 12.0,
  // L'app ne demande pas de taille d'image explicite (pas de imageConfig.imageSize),
  // on suppose donc le palier 1K/2K plutot que 4K.
  outputImage: 0.134,
};

// Tokens de reflexion ("thinking") : factures au tarif de sortie texte mais
// absents de candidatesTokenCount, donc a compter a part.
function estimateInputAndThoughtsCost(usageMetadata) {
  if (!usageMetadata) return 0;
  const inputCost = ((usageMetadata.promptTokenCount || 0) / 1e6) * PRICING.inputPerMillionTokens;
  const thoughtsCost = ((usageMetadata.thoughtsTokenCount || 0) / 1e6) * PRICING.outputTextPerMillionTokens;
  return inputCost + thoughtsCost;
}

// Cout d'un appel de reecriture de prompt : entree + reflexion + sortie texte.
// Le modele d'image peut aussi y renvoyer une image non demandee (ses
// modalites par defaut incluent l'image) : elle est facturee, donc comptee.
function estimateTextCallCost(usageMetadata, imageCount = 0) {
  if (!usageMetadata) return imageCount * PRICING.outputImage;
  const outputCost = ((usageMetadata.candidatesTokenCount || 0) / 1e6) * PRICING.outputTextPerMillionTokens;
  return estimateInputAndThoughtsCost(usageMetadata) + outputCost + imageCount * PRICING.outputImage;
}

// Cout d'un appel de generation/edition d'image : entree texte + reflexion +
// N images en sortie au tarif forfaitaire par image (pas de double-comptage
// avec le token count de sortie, qui melange texte et image de facon peu
// fiable a interpreter).
function estimateImageCallCost(usageMetadata, imageCount) {
  return estimateInputAndThoughtsCost(usageMetadata) + imageCount * PRICING.outputImage;
}

async function postGenerateContent(settings, model, body) {
  assertConfigured(settings);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  // La lecture du corps reste sous le timeout : une reponse image fait
  // plusieurs Mo et son telechargement peut lui aussi rester bloque.
  let res;
  let text;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': settings.apiKey.trim(),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    text = await res.text();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error("Le serveur n'a pas repondu a temps (timeout). Reessayez.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }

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

  return data;
}

async function callGenerateContent(settings, model, body) {
  const data = await postGenerateContent(settings, model, body);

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
  return { images, cost: estimateImageCallCost(data.usageMetadata, images.length) };
}

// Brief de direction artistique du projet en cours (extrait du GDD). A adapter/remplacer
// si l'outil sert a un autre projet.
// Note : la technique de rendu (pixel art / peinture) est deliberement absente d'ici,
// elle est geree par le choix de Style de l'application.
const PROJECT_CONTEXT = "Contexte du projet : \"Elorn\", jeu video Unity d'action-defense a la 3e personne / horde-survival avec meta-progression roguelite, habille d'un theme arthurien complet (le royaume legendaire de Logres). Le joueur incarne Perceval, chevalier unique dont l'une des sept armes portees (epee et bouclier, hache a deux mains, lance de chasse, epee benie, marteau et pieges, arc et cor de chasse, baton et sorts) definit la facon de jouer, pour defendre des avant-postes assieges a travers quatre regions aux menaces distinctes : les Cotes Saxonnes (envahisseurs saxons, vagues nombreuses et organisees), les Terres du Nord (gobelins et dragon-kin, verticalite et feu), la Foret de Broceliande (creatures fae, menace sournoise et charme) et la Lande des Morts (morts-vivants, nombre inlassable). Positionnement artistique tranche : \"stylise lisible, ton grave\" - un rendu hybride stylise-PBR (materiaux et eclairage 3D riches, contour lumineux doux type rim-light plutot qu'un cerne noir plein façon cel-shading) avec des formes simplifiees et des silhouettes franches pour une lecture immediate en pleine horde, mais des proportions sobres (anatomie juste, aucune tete ni main grossie, aucun contour epais de dessin anime) et une lumiere rare et precieuse plutot qu'un eclairage uniformement gai. La gamme de valeurs est compressee a trois paliers (ombre / ton moyen / lumiere) et la saturation est un budget reserve aux accents regionaux et aux zones de danger : tout ce qui n'est pas une information reste desature. Reperes de style : Vermintide pour le rendu stylise-realiste lisible en pleine melee, Hades pour une stylisation forte qui ne bascule jamais dans le comique, Darkest Dungeon pour le ton ; Fortnite, Overwatch et l'esthetique LEGO ne sont plus des references. Les allies partagent une base chromatique commune (gris-acier tempere, lisere or de la Table Ronde) par-dessus laquelle se superpose l'accent individuel de chaque personnage, la couleur la plus saturee se concentrant sur l'arme ou les mains pour diriger l'oeil.";

const GAME_ARTIST_INSTRUCTION = `Tu es un game artist professionnel specialise en creation de sprites de jeu video pour le moteur Unity.\n\n${PROJECT_CONTEXT}\n\nOn va te donner une description d'un sprite a generer pour ce jeu. Reecris-la en un prompt de generation d'image detaille et precis (sujet, pose, materiaux, eclairage), en respectant strictement le contexte et le style du projet decrits ci-dessus. Rappelle explicitement dans le prompt reecrit que le sujet doit etre seul et isole, sur un fond transparent ou uni sans aucun decor autour, pret a etre integre comme sprite Unity. Conserve l'intention originale de la description. Reponds uniquement avec le prompt reecrit, en une seule fois, sans introduction, explication ni guillemets.`;

// Envoie une consigne de reecriture + le prompt utilisateur, et renvoie le
// texte produit par le modele avec le cout estime de l'appel.
async function rewriteWithInstruction(settings, instruction, userPrompt) {
  const data = await postGenerateContent(settings, settings.generateModel, {
    contents: [{ role: 'user', parts: [{ text: `${instruction}\n\nDescription a reecrire : "${userPrompt}"` }] }],
  });

  const parts = data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  const textPart = Array.isArray(parts) ? parts.find((p) => typeof p.text === 'string' && p.text.trim()) : null;
  if (!textPart) {
    throw new Error("Le modele n'a pas renvoye de texte pour la reecriture du prompt.");
  }
  const imageCount = parts.filter((p) => p && p.inlineData && p.inlineData.data).length;
  return { text: textPart.text, cost: estimateTextCallCost(data.usageMetadata, imageCount) };
}

async function rewritePromptAsGameArtist(settings, userPrompt) {
  const { text, cost } = await rewriteWithInstruction(settings, GAME_ARTIST_INSTRUCTION, userPrompt);
  return { prompt: text.trim(), cost };
}

// Consigne dediee a l'edition par masque : celle du game artist demande un
// sujet isole sur fond uni, ce qui pousse le modele a vider le decor dans la
// zone masquee au lieu d'y integrer l'element.
const EDIT_ARTIST_INSTRUCTION = `Tu es un game artist professionnel qui retouche une image existante pour un jeu video Unity.\n\n${PROJECT_CONTEXT}\n\nOn va te donner la description d'un element a ajouter ou a remplacer dans une zone precise d'une image existante. Reecris-la en une consigne d'edition detaillee et precise qui decrit uniquement cet element (forme, materiaux, couleurs, eclairage), en respectant le contexte et le style du projet decrits ci-dessus. Precise que l'element doit s'integrer naturellement a l'image existante : meme perspective, meme eclairage, meme technique de rendu. Ne decris ni le reste de l'image, ni un fond, ni un decor, et ne demande pas d'isoler l'element : il s'insere dans l'image telle qu'elle est. Conserve l'intention originale de la description. Reponds uniquement avec la consigne reecrite, en une seule fois, sans introduction, explication ni guillemets.`;

async function rewritePromptForEdit(settings, userPrompt) {
  const { text, cost } = await rewriteWithInstruction(settings, EDIT_ARTIST_INSTRUCTION, userPrompt);
  return { prompt: text.trim(), cost };
}

const CONCEPT_ART_INSTRUCTION = `Tu es un concept artist professionnel specialise en direction artistique pour des jeux video Unity.\n\n${PROJECT_CONTEXT}\n\nOn va te donner une idee a explorer pour ce jeu. Reecris-la en un prompt de generation d'image detaille et precis, oriente concept art d'exploration (ambiance, composition, materiaux, eclairage), en respectant strictement le contexte et le style du projet decrits ci-dessus. Quel que soit le sujet (personnage, creature, objet, batiment, environnement...), precise explicitement dans le prompt qu'il doit etre represente isole sur un fond neutre ou uni, sans scene, decor ni arriere-plan illustre autour, et qu'aucun autre sujet n'apparait. Si le sujet est un personnage ou une creature, precise que l'image doit montrer exactement DEUX vues du meme sujet cote a cote sur ce meme fond : a gauche la vue de FACE, a droite la vue de DOS, a la meme echelle et alignees sur la meme ligne de sol, comme une planche de reference (turnaround) pour la modelisation 3D. Les deux vues doivent etre en pied (de la tete aux pieds, entierement visibles dans le cadre) et en T-pose : debout, jambes droites et legerement ecartees, bras tendus a l'horizontale de chaque cote a hauteur d'epaules, paumes vers le bas, posture neutre et symetrique, sans pose dynamique ni mise en scene. Precise egalement que l'image ne doit contenir aucune annotation, texte, fleche, legende, interface, logo/watermark ni palette de couleurs (aucun nuancier ni vignette de teintes affiche a cote) : uniquement l'illustration du sujet lui-meme. Conserve l'intention originale de la description. Reponds avec le prompt reecrit, en une seule fois, sans introduction, explication ni guillemets, puis termine par une derniere ligne isolee au format exact "FORMAT: X:Y" indiquant le rapport d'image le plus adapte au sujet, choisi uniquement parmi : 1:1, 3:2, 2:3, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9. Choisis-le d'apres la forme du sujet : une planche de personnage face + dos cote a cote appelle un format proche du carre (1:1 ou 4:3), un sujet haut et etroit (tour, arbre, statue) un format portrait (3:4 ou 2:3), un decor large ou un batiment etendu un format paysage (16:9 ou 3:2), un objet compact 1:1. Cette ligne FORMAT ne fait pas partie du prompt lui-meme.`;

// Formats acceptes par l'API image (doc Gemini). Sert de garde-fou : un format
// invente par le modele est ignore plutot qu'envoye tel quel a l'API.
const SUPPORTED_ASPECT_RATIOS = new Set(['1:1', '3:2', '2:3', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']);

// Detache la ligne "FORMAT: X:Y" finale du prompt reecrit. La ligne est retiree
// dans tous les cas (elle n'a rien a faire dans le prompt image) ; le format
// n'est retenu que s'il fait partie des valeurs supportees, sinon l'appelant
// garde son format par defaut.
function splitAspectRatio(text) {
  const match = /\n?[ \t]*FORMAT[ \t]*:[ \t]*(\d{1,2}[ \t]*:[ \t]*\d{1,2})[ \t]*$/i.exec(text.trimEnd());
  if (!match) return { prompt: text.trim(), aspectRatio: null };
  const ratio = match[1].replace(/[ \t]/g, '');
  return {
    prompt: text.trimEnd().slice(0, match.index).trim(),
    aspectRatio: SUPPORTED_ASPECT_RATIOS.has(ratio) ? ratio : null,
  };
}

async function rewritePromptAsConceptArtist(settings, userPrompt) {
  const { text, cost } = await rewriteWithInstruction(settings, CONCEPT_ART_INSTRUCTION, userPrompt);
  const { prompt, aspectRatio } = splitAspectRatio(text);
  return { prompt, aspectRatio, cost };
}

// Format supporte le plus proche des proportions d'une image (comparaison en
// echelle logarithmique, pour que 2:1 et 1:2 soient aussi eloignes de 1:1).
function closestAspectRatio(width, height) {
  const target = Math.log(width / height);
  let best = '1:1';
  let bestDiff = Infinity;
  for (const ratio of SUPPORTED_ASPECT_RATIOS) {
    const [w, h] = ratio.split(':').map(Number);
    const diff = Math.abs(Math.log(w / h) - target);
    if (diff < bestDiff) {
      best = ratio;
      bestDiff = diff;
    }
  }
  return best;
}

// Consigne accompagnant une image de reference : sans elle, le modele reprend
// aussi le sujet de la reference alors qu'on ne veut en garder que le rendu.
const STYLE_REFERENCE_INSTRUCTION = "L'image jointe est une REFERENCE DE STYLE uniquement. Reproduis fidelement sa facture : technique de rendu, traitement des matieres et des textures, qualite et direction de l'eclairage, traitement des couleurs et des contrastes, niveau de detail et de stylisation. N'en reprends AUCUN element de contenu : ni son sujet, ni ses personnages, ni ses objets, ni son decor, ni sa composition. Le sujet a representer est exclusivement celui decrit ci-dessous.";

async function generateImages(settings, params) {
  assertConfigured(settings);
  const { prompt, aspectRatio = '1:1', referenceImageBase64 } = params;
  if (!prompt || !prompt.trim()) {
    throw new Error('Le prompt de generation est vide.');
  }

  const parts = referenceImageBase64
    ? [
        { text: STYLE_REFERENCE_INSTRUCTION },
        { inlineData: toInlineData(referenceImageBase64) },
        { text: `Sujet a generer : ${prompt}` },
      ]
    : [{ text: prompt }];

  const body = {
    contents: [{ role: 'user', parts }],
    // Pas de candidateCount : voir la note dans editImage().
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio },
    },
  };

  return callGenerateContent(settings, settings.generateModel, body);
}

async function editImage(settings, params) {
  assertConfigured(settings);
  const {
    prompt,
    imageBase64,
    maskBase64,
    editMode = 'inpainting-insert',
    imageWidth,
    imageHeight,
  } = params;

  if (!imageBase64) throw new Error("Aucune image de base fournie pour l'edition.");

  // Le modele n'accepte pas de masque binaire comme les anciens modeles Imagen :
  // on lui envoie le masque comme 2e image et on le decrit dans l'instruction,
  // seule facon de cibler une zone precise avec l'API Gemini actuelle.
  const maskExplanation = maskBase64
    ? " Une deuxieme image est fournie : c'est un masque noir et blanc de la meme taille que l'image a editer. Les zones BLANCHES du masque indiquent exactement la region a modifier ; tout ce qui est NOIR doit rester strictement identique, pixel pour pixel."
    : '';

  const instruction = editMode === 'inpainting-remove'
    ? `Supprime l'element suivant de l'image et remplis la zone de maniere naturelle et coherente avec le reste de l'image : ${prompt || 'l\'element indique'}. Garde le reste de l'image identique.${maskExplanation}`
    : `Modifie cette image en respectant cette instruction, en gardant le reste de l'image identique : ${prompt}${maskExplanation}`;

  const parts = [
    { text: instruction },
    { inlineData: toInlineData(imageBase64) },
  ];
  if (maskBase64) {
    parts.push({ inlineData: toInlineData(maskBase64) });
  }

  const body = {
    contents: [{ role: 'user', parts }],
    // Pas de candidateCount : les modeles Gemini Image refusent toute valeur > 1
    // ("multiple candidates is not enabled for this model") et la valeur par
    // defaut (1 candidat) est la seule acceptee.
    // Sans format explicite, le modele peut renvoyer d'autres proportions que
    // l'image source, et le resultat serait deforme lors de la fusion.
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      ...(imageWidth && imageHeight
        ? { imageConfig: { aspectRatio: closestAspectRatio(imageWidth, imageHeight) } }
        : {}),
    },
  };

  return callGenerateContent(settings, settings.editModel, body);
}

const GeminiClient = { generateImages, editImage, rewritePromptAsGameArtist, rewritePromptAsConceptArtist, rewritePromptForEdit };
if (typeof module !== 'undefined' && module.exports) {
  module.exports = GeminiClient;
} else {
  window.GeminiClient = GeminiClient;
}
