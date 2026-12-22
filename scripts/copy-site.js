// Copie les modules partagés (carte, modèle, rendu, scénarios) dans le site, pour la démo interactive.
// À lancer après toute modification de src/shared : npm run site
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'site', 'js');
fs.mkdirSync(out, { recursive: true });
for (const f of ['model.js', 'rift.js', 'render.js', 'templates.js']) {
  fs.copyFileSync(path.join(root, 'src', 'shared', f), path.join(out, f));
  console.log(`site/js/${f}`);
}
