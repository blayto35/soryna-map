# Identité Blayto · Soryna

Charte commune à tous les sites et applis (voir aussi `lolbuilder/brand/README.md`).

- **Blayto** : signature de l'auteur, monogramme `B` en Volt `#C8FF2E` (`blayto-mark.svg`).
- **Soryna** : gamme d'applications, monogramme `S` avec un accent par appli.

| Appli | Accent |
| --- | --- |
| Soryna Draft | Violet `#8B7CFF` |
| Soryna Review | Cyan `#22D3EE` |
| Soryna Suivi | Magenta `#FF4FA3` |
| Soryna Analyse | Orange `#FF8A1F` |
| **Soryna Map** | **Jade `#2EE6A6`** |

Fond Encre `#0B0B10`, surfaces Graphite `#16161F`, texte Os `#F3F2EE`.
Titres en **Chakra Petch** 600/700, texte en **Inter**.

Le jade a été choisi pour ne gêner aucune couleur du tableau : bleu `#4F9DFF` et rouge `#FF5A6A`
pour les équipes, jaune `#FACC15`, rose `#F472B6` et bleu clair `#60A5FA` pour les wards.

## La carte

Par défaut, le fond est la minimap officielle de Riot (Data Dragon, chargée à l'exécution, jamais copiée dans le dépôt),
assombrie d'un voile Encre pour que les pions restent lisibles. Bâtiments et camps sont à leurs coordonnées de jeu.
Hors ligne, ou au choix, le fond est le schéma tactique dessiné pour l'appli (`../src/shared/rift.js`) :
murs en Encre, chemins en Graphite, voies plus claires, rivière bleu nuit, brushs vert sombre.
Grille de 1000 × 1000, bleu en bas à gauche ; le côté rouge est le symétrique du bleu par rapport au centre.

## Fichiers

- `soryna-mark.svg` : S seul, accent Soryna Map.
- `soryna-map-icon.svg` : icône d'appli (source de `../build/icon.png` et de `../site/favicon.svg`).
  `npx electron scripts/render.js brand/soryna-map-icon.svg build/icon.png 512` la régénère.
