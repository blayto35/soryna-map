# Soryna Map

*par Blayto* — application de la gamme Soryna (charte commune dans [brand/](brand/), accent jade `#2EE6A6`).

Tableau tactique League of Legends pour Windows. On place sur la Faille des pions, des vagues, des wards, des flèches, des zones et du texte, puis on déroule le plan étape par étape : les pions glissent d'une position à l'autre. Pour illustrer un concept en séance, en live ou sur Discord.

La carte est la minimap officielle de la Faille (Data Dragon, chargée au lancement, jamais incluse dans le dépôt), avec les tours, inhibiteurs, camps et fosses à leurs vraies coordonnées de jeu. Sans connexion, ou si on le choisit dans les Réglages (*Fond de carte*), l'appli affiche son schéma tactique.

Sept scénarios sont fournis, à jour de la saison 2026 (sbires à 0:30, buffs à 0:55, larves à 8:00, Héraut à 15:00, Nashor à 20:00) : setup de drake, larves du Néant, setup de Nashor, split push 1-3-1, invade niveau 1, crash de vague et roam mid, gank top par le tri-brush.

## Télécharger

Site : https://blayto35.github.io/soryna-map/. Les fichiers sont aussi directement dans les [Releases](https://github.com/blayto35/soryna-map/releases/latest) :
- `SorynaMap-Setup.exe` : l'installeur
- `SorynaMap-Portable.exe` : la version portable, sans installation

## Publier une nouvelle version

Les `.exe` sont compilés automatiquement sur Windows par GitHub Actions ([.github/workflows/release.yml](.github/workflows/release.yml)) :

```bash
npm version patch        # 1.0.0 → 1.0.1, crée le tag v1.0.1
git push --follow-tags   # lance la compilation et crée la Release
```

Le site (`site/`) est republié sur GitHub Pages à chaque push qui le modifie. Ses boutons pointent toujours vers la dernière Release. Sa démo jouable utilise les modules de `src/shared/` : après les avoir modifiés, `npm run site` les recopie dans `site/js/`.

Pour lancer l'appli en local sans compiler : `npm install` puis `npm start`.

## Utilisation

### Le tableau
- **Pièces** (panneau de droite) : les 5 rôles de chaque équipe, les vagues bleue et rouge, les wards jaune, pink et bleue. On les glisse sur la carte, ou on clique puis on clique sur la carte. *Placer les 10* pose les pions manquants à leur position de lane.
- **Outils** (barre de gauche) : sélection `V`, flèche `F`, zone `Z`, texte `T`, crayon `D`, gomme `E`.
- **Flèches** : trois styles. *Déplacement* (trait plein), *Pression* (tirets épais), *Trajet* (pointillés). Une flèche tracée depuis un pion ou une vague s'y accroche et le suit. Le point du milieu courbe la flèche.
- **Bâtiments** : un clic sur une tour, un inhibiteur ou le nexus le marque détruit.
- **Pion** : équipe, rôle, champion (portrait chargé depuis Data Dragon), étiquette, mort (`K`).
- **Vue** : molette pour zoomer, glisser le fond pour se déplacer, `⇅` pour voir la carte du côté rouge, `◎` pour la vision des wards.

### Les étapes
Chaque étape est une photo complète du tableau, avec un titre et une explication.
- **＋ Étape** (`Ctrl+Entrée`) copie l'étape courante. Chaque élément accroché à une flèche *Déplacement* va au bout de sa flèche ; les flèches et les dessins disparaissent, le reste est conservé.
- **Lecture** (`Espace`) anime le passage d'une étape à l'autre : les pions suivent leur flèche, même courbe ; ce qui apparaît ou disparaît le fait en fondu.
- **Cadrer sur la vue actuelle** : l'étape s'affichera avec ce zoom en lecture et en présentation.
- Les étapes se réordonnent par glisser-déposer ; clic droit pour dupliquer, déplacer ou supprimer.
- `Ctrl+C` / `Ctrl+V` copie des éléments vers une autre étape. Un pion collé dans une étape où il n'existe pas garde son identité : il reste animé d'une étape à l'autre.

### Modèles
Les sept scénarios fournis ne changent jamais : la première modification en crée une copie dans *Mes scénarios*.

### Présenter et partager
- **▶ Présenter** (`F5`) : plein écran, la carte et l'explication de l'étape. `←` `→` ou `Espace` pour avancer, `Échap` pour sortir.
- **Image** : copier l'étape dans le presse-papiers (pour Discord), l'enregistrer en PNG, ou enregistrer toutes les étapes dans un dossier. L'image comprend le titre et l'explication de l'étape.
- **Exporter** : un fichier `.json` à envoyer à un autre coach, qui l'ouvre avec *Données › Importer*. Un scénario déjà présent est importé en copie, rien n'est écrasé.

### Données
Les scénarios sont enregistrés automatiquement dans `%APPDATA%\Soryna Map\soryna-map-data.json`.

## Développement
- `src/shared/rift.js` : la carte : grille de 1000 × 1000, bleu en bas à gauche ; bâtiments et camps placés depuis les coordonnées de jeu (`x / 14870 × 1000`), fond officiel Data Dragon ou schéma tactique original
- `src/shared/model.js` : éléments, étapes, passage à l'étape suivante, interpolation pour l'animation, validation des fichiers importés
- `src/shared/render.js` : rendu SVG des éléments (attributs en ligne : le même rendu sert à l'appli, au site et aux images)
- `src/shared/templates.js` : les scénarios fournis, écrits étape par étape avec un petit constructeur
- `npm test` : tests du modèle et vérification des scénarios fournis (positions, flèches qui mènent bien à l'étape suivante, bâtiments)
- `npx electron scripts/render.js brand/soryna-map-icon.svg build/icon.png 512` : régénère l'icône

Soryna Map n'est ni approuvé ni soutenu par Riot Games. League of Legends est une marque de Riot Games, Inc.
