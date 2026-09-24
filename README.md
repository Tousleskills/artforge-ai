# Elorn Generator

Application de bureau Windows (Electron) pour generer et editer des images avec les
modeles d'image de Google (Gemini 3 Pro Image, alias "Nano Banana Pro") via l'API Gemini,
avec un choix de style (pixel art / peinture a la main) et de palette de couleurs.

## Fonctionnalites

- Onglet **Concept** : concept art d'exploration (personnage/creature en planche face + dos),
  dont le format est choisi par le modele selon le sujet, avec une image de reference
  optionnelle dont seul le rendu est repris.
- Choix de style : **Pixel Art** (rendu blocky post-traite) ou **Peinture a la main**
  (rendu lisse, coups de pinceau visibles) pour l'onglet Generer ; Anime, Digital Painting,
  Low Poly ou 3D Painterly pour l'onglet Concept.
- Choix d'une palette de couleurs nommee, injectee dans le prompt pour guider les
  couleurs generees.
- Generation d'image par prompt texte : le prompt est d'abord reecrit par le modele avec un
  role de game artist (composition, eclairage, materiaux...) avant d'etre envoye a la
  generation d'image ; le resultat remplace le contenu du canevas.
- Edition IA par masque peint a bords doux (inpainting) : peindre une zone du canevas et
  decrire le changement souhaite (ajouter/remplacer ou supprimer un element) ; le resultat
  est fusionne avec un fondu doux, uniquement dans la zone peinte.

## Prerequis

- [Node.js](https://nodejs.org/) 18 ou plus recent.
- Une cle API Google AI.

### Obtenir une cle API

1. Allez sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Copiez une cle existante ou cliquez sur **Create API key**.

> ⚠️ Chaque generation d'image (et chaque edition en mode ajout/remplacement) declenche deux
> appels payants : une reecriture de prompt (texte) puis la generation d'image. Consultez la tarification des modeles Gemini
> avant une utilisation intensive.

### Configurer la cle API

Le plus simple : bouton **Parametres** (roue crantee en haut a droite), puis collez la cle et
**Enregistrer**.

Les parametres sont stockes dans le fichier `settings.json` **a la racine du projet** (a cote
de `package.json`). Ce fichier voyage avec le logiciel : il fonctionne quel que soit l'endroit
ou le dossier est installe/copie, et n'est jamais commite (present dans `.gitignore`).
L'application y enregistre aussi vos derniers prompts et choix d'options.

Vous pouvez aussi creer ce fichier a la main, en remplacant la cle par la votre :

```json
{
  "apiKey": "VOTRE_CLE_API",
  "generateModel": "gemini-3-pro-image-preview",
  "editModel": "gemini-3-pro-image-preview"
}
```

Redemarrez l'application apres toute modification manuelle de ce fichier. S'il contient une
erreur de syntaxe JSON, l'application l'affiche au demarrage et ne le reecrit pas tant qu'il
n'est pas corrige. Une fois l'application
installee (via l'installeur NSIS, voir plus bas), ce fichier se place a cote de l'executable.

## Installation

```bash
npm install
```

## Lancement

Configurez d'abord `settings.json` comme decrit ci-dessus, puis :

```bash
npm start
```

## Utilisation

- Les onglets **Concept** / **Generer** / **Editer** (en haut) basculent le mode de travail ;
  le panneau de gauche change en consequence. Concept et Generer gardent chacun leur derniere
  image.
- Dans la colonne de gauche, choisissez un **Style** et optionnellement une **Palette** de
  couleurs a respecter.
- Onglet **Concept** : decrivez l'idee, choisissez eventuellement une image de reference, puis
  **Generer un concept**.
- Onglet **Generer** : decrivez l'image souhaitee, choisissez le format, puis **Generer**. Le prompt est reecrit par un modele avec un role de game
  artist avant generation ; le resultat s'affiche directement dans le canevas.
- Onglet **Editer** : cliquez sur **Peindre le masque**, peignez la zone a modifier sur le
  canevas, decrivez le changement, puis **Appliquer**. Cliquez sur le resultat propose pour
  l'appliquer, uniquement dans la zone masquee. Le style et la palette utilises sont ceux de
  l'onglet (Concept ou Generer) dont vient l'image.
- **Ctrl+Z** / **Ctrl+Y** annulent / retablissent la derniere image (hors des champs de texte).

## Construire un installeur Windows (optionnel)

```bash
npm run dist
```

Genere un installeur NSIS dans `dist/` via `electron-builder`.

## Confidentialite

La cle API est enregistree en clair dans `settings.json`, a cote du logiciel. Ce fichier est
exclu du depot git (`.gitignore`). Ne le partagez jamais, il donne acces a votre compte
Google AI.

Sur Android, une cle placee dans `src/shared/localDefaults.js` est embarquee en clair dans
l'APK : ne partagez pas un APK construit avec ce fichier. Il est en revanche exclu de
l'installeur Windows.
