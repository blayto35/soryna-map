// Stockage local des scénarios (JSON dans le dossier de données de l'application).
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let file = null;
let data = null;

function load() {
  if (data) return data;
  file = path.join(app.getPath('userData'), 'soryna-map-data.json');
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT' && fs.existsSync(file)) {
      // Fichier corrompu : on le garde de côté plutôt que de l'écraser.
      fs.copyFileSync(file, `${file}.corrompu-${Date.now()}`);
    }
    data = {};
  }
  data.version = 1;
  data.scenarios = Array.isArray(data.scenarios) ? data.scenarios : [];
  data.settings = data.settings || {};
  return data;
}

let timer = null;
function persistNow() {
  clearTimeout(timer);
  timer = null;
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
  fs.renameSync(tmp, file);
}
// Les modifications arrivent en rafale pendant l'édition : on regroupe les écritures.
function persist() {
  if (!timer) timer = setTimeout(persistNow, 300);
}
function flush() {
  if (timer) persistNow();
}

const dataFile = () => (load(), file);
const listScenarios = () => [...load().scenarios];
const getScenario = (id) => load().scenarios.find((s) => s.id === id) || null;

function saveScenario(sc) {
  const d = load();
  const i = d.scenarios.findIndex((s) => s.id === sc.id);
  if (i >= 0) d.scenarios[i] = sc;
  else d.scenarios.push(sc);
  persist();
  return sc;
}

function deleteScenario(id) {
  const d = load();
  d.scenarios = d.scenarios.filter((s) => s.id !== id);
  persist();
}

/** Ajoute ou remplace des scénarios (import de fichiers). */
function importScenarios(list) {
  const d = load();
  for (const sc of list) {
    const i = d.scenarios.findIndex((x) => x.id === sc.id);
    if (i >= 0) d.scenarios[i] = sc;
    else d.scenarios.push(sc);
  }
  persist();
  return d.scenarios.length;
}

const getSettings = () => ({ ...load().settings });
function setSettings(patch) {
  const d = load();
  d.settings = { ...d.settings, ...patch };
  persist();
  return d.settings;
}

module.exports = { dataFile, listScenarios, getScenario, saveScenario, deleteScenario, importScenarios, getSettings, setSettings, flush };
