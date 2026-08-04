# ArtForge AI

Application de bureau Windows (Electron) pour peindre numeriquement a la main, et
generer / editer des images avec les modeles d'image de Google (Gemini 3 Pro Image,
alias "Nano Banana Pro") via l'API Gemini.

## Fonctionnalites

- Editeur de peinture par calques : pinceau rond (durete reglable), pinceau texture (grain),
  outil d'estompage/melange des couleurs, gomme, pipette, zoom, annuler/retablir.
- Calques multiples : ajout, suppression, reordonnancement, opacite par calque, fusion,
  visibilite.
- Canevas en resolution libre (presets 768/1024/1536 ou taille personnalisee).
- Generation d'image par prompt texte : chaque resultat choisi est ajoute comme nouveau
  calque, ajuste au canevas.
- Edition IA par masque peint a bords doux (inpainting) : peindre une zone avec les reglages
  de pinceau habituels et decrire le changement souhaite (ajouter/remplacer ou supprimer un
  element) ; le resultat est fusionne avec un fondu doux dans le calque actif, uniquement dans
  la zone peinte.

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
- Dessinez avec les outils et reglages de pinceau de la colonne de gauche ; organisez votre
  travail avec le panneau **Calques**.
- Onglet **Generer** : decrivez l'image souhaitee, choisissez le format et le nombre de
  variantes, puis **Generer**. Cliquez sur une vignette pour l'ajouter comme nouveau calque.
- Onglet **Editer (IA)** : selectionnez l'outil **Masque IA**, peignez la zone a modifier sur le
  canevas, decrivez le changement, puis **Appliquer l'edition**. Cliquez sur une des variantes
  proposees pour la fusionner dans le calque actif, uniquement dans la zone masquee.
- **Exporter PNG** enregistre le rendu final (tous calques visibles fusionnes).
- **Enregistrer / Ouvrir** sauvegarde un projet complet (tous les calques) au format JSON.

## Construire un installeur Windows (optionnel)

```bash
npm run dist
```

Genere un installeur NSIS dans `dist/` via `electron-builder`.

## Confidentialite

La cle API est enregistree en clair dans le fichier de configuration local de l'application
(dossier de configuration utilisateur). Ne la partagez jamais, elle donne acces a votre
compte Google AI.
