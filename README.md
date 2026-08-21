# Elorn Generator

Application de bureau Windows (Electron) pour generer et editer des images avec les
modeles d'image de Google (Gemini 3 Pro Image, alias "Nano Banana Pro") via l'API Gemini,
avec un choix de style (pixel art / peinture a la main) et de palette de couleurs.

## Fonctionnalites

- Choix de style : **Pixel Art** (rendu blocky post-traite) ou **Peinture a la main**
  (rendu lisse, coups de pinceau visibles).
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

> ⚠️ Chaque generation ou edition d'image declenche deux appels payants : une reecriture de
> prompt (texte) puis la generation d'image. Consultez la tarification des modeles Gemini
> avant une utilisation intensive.

### Configurer la cle API

L'application n'a pas d'ecran de parametres : la configuration se fait en editant directement
le fichier `settings.json` **a la racine du projet** (a cote de `package.json`). Ce fichier
voyage avec le logiciel : il fonctionne quel que soit l'endroit ou le dossier est installe/copie,
et n'est jamais commite (present dans `.gitignore`).

Creez ce fichier avec ce contenu, en remplacant la cle par la votre :

```json
{
  "apiKey": "VOTRE_CLE_API",
  "generateModel": "gemini-3-pro-image-preview",
  "editModel": "gemini-3-pro-image-preview"
}
```

Redemarrez l'application apres toute modification de ce fichier. Une fois l'application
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

- Les onglets **Generer** / **Editer** (en haut) basculent le mode de travail ; le panneau de
  gauche change en consequence.
- Dans la colonne de gauche, choisissez un **Style** (Pixel Art / Peinture a la main) et
  optionnellement une **Palette** de couleurs a respecter.
- Onglet **Generer** : decrivez l'image souhaitee, choisissez le format et le nombre de
  variantes, puis **Generer**. Le prompt est reecrit par un modele avec un role de game
  artist avant generation ; le resultat s'affiche directement dans le canevas.
- Onglet **Editer** : dans le panneau de gauche, cliquez sur **Peindre le masque**, peignez la
  zone a modifier sur le canevas, decrivez le changement a droite, puis **Appliquer**. Cliquez
  sur une des variantes proposees pour l'appliquer, uniquement dans la zone masquee.

## Construire un installeur Windows (optionnel)

```bash
npm run dist
```

Genere un installeur NSIS dans `dist/` via `electron-builder`.

## Confidentialite

La cle API est enregistree en clair dans `settings.json`, a cote du logiciel. Ce fichier est
exclu du depot git (`.gitignore`). Ne le partagez jamais, il donne acces a votre compte
Google AI.
