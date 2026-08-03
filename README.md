# ArtForge AI

Application de bureau Windows (Electron) pour peindre numeriquement a la main, et
generer / editer des images avec l'API **Vertex AI (Imagen)** de Google Cloud.

## Fonctionnalites

- Editeur de peinture par calques : pinceau rond (durete reglable), pinceau texture (grain),
  outil d'estompage/melange des couleurs, gomme, pipette, zoom, annuler/retablir.
- Calques multiples : ajout, suppression, reordonnancement, opacite par calque, fusion,
  visibilite.
- Canevas en resolution libre (presets 768/1024/1536 ou taille personnalisee).
- Generation d'image par prompt texte via Imagen : chaque resultat choisi est ajoute comme
  nouveau calque, ajuste au canevas.
- Edition IA par masque peint a bords doux (inpainting) : peindre une zone avec les reglages
  de pinceau habituels et decrire le changement souhaite (ajouter/remplacer ou supprimer un
  element) ; le resultat est fusionne avec un fondu doux dans le calque actif, uniquement dans
  la zone peinte.

## Prerequis

- [Node.js](https://nodejs.org/) 18 ou plus recent.
- Un projet Google Cloud avec facturation active et l'API **Vertex AI** activee.
- Un compte de service avec le role **Vertex AI User** (`roles/aiplatform.user`), et sa cle
  telechargee au format JSON.

### Configuration Google Cloud (une seule fois)

1. Dans [Google Cloud Console](https://console.cloud.google.com/), creez ou selectionnez un projet.
2. Activez l'API : `APIs & Services > Enable APIs > Vertex AI API`.
3. Creez un compte de service : `IAM & Admin > Service Accounts > Create Service Account`,
   attribuez-lui le role `Vertex AI User`.
4. Generez une cle JSON pour ce compte de service (`Keys > Add Key > JSON`) et enregistrez le
   fichier en lieu sur sur votre machine.
5. Notez l'ID du projet (visible en haut de la console) et la region a utiliser (ex: `us-central1`).

> ⚠️ Chaque generation ou edition d'image via Imagen est un appel a une API payante. Consultez
> la tarification de Vertex AI Imagen avant une utilisation intensive.

## Installation

```bash
npm install
```

## Lancement

```bash
npm start
```

Au premier lancement, ouvrez **Parametres** (en haut a droite) et renseignez :

- l'ID du projet Google Cloud,
- la region (par defaut `us-central1`),
- le fichier de cle JSON du compte de service,
- eventuellement les identifiants de modeles Imagen a utiliser (des valeurs par defaut sont
  proposees).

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

Le fichier de cle de compte de service n'est jamais copie par l'application : seul son chemin
est enregistre localement (dossier de configuration de l'application). Ne partagez jamais ce
fichier JSON, il donne acces a votre projet Google Cloud.
