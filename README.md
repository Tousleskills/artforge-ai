# ArtForge AI

Application de bureau Windows (Electron) pour generer et editer des images avec les
modeles d'image de Google (Gemini 3 Pro Image, alias "Nano Banana Pro") via l'API Gemini,
avec un choix de style (pixel art / peinture a la main) et de palette de couleurs.

## Fonctionnalites

- Choix de style : **Pixel Art** (rendu blocky post-traite) ou **Peinture a la main**
  (rendu lisse, coups de pinceau visibles).
- Choix d'une palette de couleurs nommee, injectee dans le prompt pour guider les
  couleurs generees.
- Canevas en resolution libre (presets 768/1024/1536 ou taille personnalisee).
- Generation d'image par prompt texte : chaque resultat choisi remplace le contenu du
  canevas.
- Edition IA par masque peint a bords doux (inpainting) : peindre une zone du canevas et
  decrire le changement souhaite (ajouter/remplacer ou supprimer un element) ; le resultat
  est fusionne avec un fondu doux, uniquement dans la zone peinte.

## Prerequis

- [Node.js](https://nodejs.org/) 18 ou plus recent.
- Une cle API Google AI.

### Obtenir une cle API

1. Allez sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Copiez une cle existante ou cliquez sur **Create API key**.
3. Dans l'app, ouvrez **Parametres** et collez la cle dans le champ **Cle API**.

> ⚠️ Chaque generation ou edition d'image est un appel a une API payante. Consultez la
> tarification des modeles Gemini Image avant une utilisation intensive.

## Installation

```bash
npm install
```

## Lancement

```bash
npm start
```

Au premier lancement, ouvrez **Parametres** (en haut a droite) et collez votre cle API (des
noms de modeles par defaut sont deja proposes : `gemini-3-pro-image-preview`).

Cliquez sur **Tester la connexion** pour verifier que l'authentification fonctionne, puis
**Enregistrer**.

## Utilisation

- **Nouveau** cree un canevas (choix d'un format ou taille personnalisee).
- Dans la colonne de gauche, choisissez un **Style** (Pixel Art / Peinture a la main) et
  optionnellement une **Palette** de couleurs a respecter.
- Onglet **Generer** : decrivez l'image souhaitee, choisissez le format et le nombre de
  variantes, puis **Generer**. Cliquez sur une vignette pour la charger dans le canevas
  (remplace le contenu existant).
- Onglet **Editer** : cliquez sur **Peindre le masque**, peignez la zone a modifier sur le
  canevas, decrivez le changement, puis **Appliquer**. Cliquez sur une des variantes
  proposees pour l'appliquer, uniquement dans la zone masquee.
- **Exporter PNG** enregistre l'image du canevas.
- **Enregistrer / Ouvrir** sauvegarde un projet (image + dimensions) au format JSON.

## Construire un installeur Windows (optionnel)

```bash
npm run dist
```

Genere un installeur NSIS dans `dist/` via `electron-builder`.

## Confidentialite

La cle API est enregistree en clair dans le fichier de configuration local de l'application
(dossier de configuration utilisateur). Ne la partagez jamais, elle donne acces a votre
compte Google AI.
