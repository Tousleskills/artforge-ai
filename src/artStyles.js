// Styles d'art disponibles par onglet de generation. Chaque style porte le texte
// ajoute au prompt (suffix) : le modifier ici suffit, aucun texte n'est en dur dans app.js.
window.ART_STYLES = {
  generate: [
    {
      id: 'pixel-art',
      label: 'Pixel Art',
      suffix: ' Style pixel art retro, formes simples, contours nets, sans degrades lisses.',
    },
    {
      id: 'hand-painting',
      label: 'Peinture a la main',
      suffix: ' Style peinture numerique a la main, coups de pinceau visibles, rendu artistique et texture.',
      default: true,
    },
  ],
  concept: [
    {
      id: 'anime',
      label: 'Anime',
      suffix: " Style anime/manga, lignes nettes, ombrage cel-shading, couleurs vives et expressives, cadrage dynamique typique de l'illustration japonaise.",
    },
    {
      id: 'digital-painting',
      label: 'Digital Painting',
      suffix: ' Style digital painting, peinture numerique detaillee, coups de pinceau visibles, rendu lumineux et texture riche, illustration de concept art professionnelle.',
    },
    {
      id: 'low-poly',
      label: 'Low Poly',
      suffix: ' Style low poly, formes geometriques simplifiees et facettees, aplats de couleur nets, esthetique stylisee typique du rendu 3D low poly.',
    },
    {
      id: '3d-cartoon',
      label: '3D Dessin Anime',
      suffix: " Style 3D stylise type dessin anime/cartoon (rendu proche d'une production d'animation 3D), formes rondes et exagerees, couleurs saturees, eclairage doux et chaleureux.",
      default: true,
    },
  ],
};
