// Modele pour src/shared/localDefaults.js (gitignore, jamais commite).
// Copiez ce fichier en "localDefaults.js" et renseignez votre cle avant de
// lancer `npx cap sync android` : sa valeur sera embarquee dans l'app
// Android comme cle API par defaut (evite d'avoir a la retaper dans la
// modale Parametres apres l'installation). Sans ce fichier, l'app demarre
// simplement avec une cle vide, a saisir manuellement.
window.LOCAL_DEFAULTS = {
  apiKey: '',
  generateModel: 'gemini-3-pro-image-preview',
  editModel: 'gemini-3-pro-image-preview',
};
