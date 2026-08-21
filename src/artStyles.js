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
      id: 'game-concept',
      label: 'Concept jeu video',
      suffix: ' Style concept art de jeu video, peinture numerique exploratoire, composition et ambiance lisibles, rendu expressif type illustration de pre-production.',
      default: true,
    },
    {
      id: '3d-concept',
      label: 'Concept 3D / modelisation',
      suffix: ' Style concept pense pour la modelisation 3D : formes et volumes clarifies, silhouette lisible, eclairage studio neutre, plusieurs vues ou angles suggeres, references precises de materiaux et de proportions pour un modeleur.',
    },
  ],
};
