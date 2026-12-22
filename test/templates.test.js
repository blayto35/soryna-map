// Vérifie les scénarios fournis : node test/templates.test.js
const assert = require('assert');
const SM = require('../src/shared/model');
const RIFT = require('../src/shared/rift');
const TEMPLATES = require('../src/shared/templates');

const structures = new Set(RIFT.STRUCTURES.map((s) => s.id));
const themes = new Set(SM.THEMES.map((t) => t.id));
const ids = new Set();
for (const t of TEMPLATES) {
  assert.ok(!ids.has(t.id), `id en double : ${t.id}`);
  ids.add(t.id);
  assert.ok(themes.has(t.theme), `${t.id} : thème inconnu`);
  assert.ok(t.steps.length >= 3, `${t.id} : au moins 3 étapes`);
  // Un modèle doit survivre tel quel à la validation des fichiers
  assert.deepStrictEqual(SM.normalizeScenario(t), { ...t, steps: t.steps.map((s) => ({ ...s })) }, `${t.id} : modifié par la validation`);
  t.steps.forEach((s, n) => {
    const where = `${t.id} étape ${n + 1}`;
    assert.ok(s.title && s.note, `${where} : titre et explication`);
    const seen = new Set();
    for (const it of s.items) {
      assert.ok(!seen.has(it.id), `${where} : id ${it.id} en double`);
      seen.add(it.id);
      for (const k of ['x', 'y', 'x2', 'y2']) if (k in it) assert.ok(it[k] >= 0 && it[k] <= 1000, `${where} : ${it.id} hors carte (${k}=${it[k]})`);
      if (it.type === 'arrow' && it.from) assert.ok(s.items.some((i) => i.id === it.from), `${where} : flèche accrochée à ${it.from} absent`);
    }
    for (const d of s.down) assert.ok(structures.has(d), `${where} : bâtiment ${d} inconnu`);
    // Les flèches de déplacement mènent bien à la position de l'étape suivante
    const next = t.steps[n + 1];
    if (next) {
      for (const a of s.items) {
        if (a.type !== 'arrow' || a.style !== 'move' || !a.from) continue;
        const p = next.items.find((i) => i.id === a.from);
        if (p) assert.ok(Math.hypot(p.x - a.x2, p.y - a.y2) < 1, `${where} : ${a.from} n'arrive pas au bout de sa flèche`);
      }
    }
  });
  console.log(`✓ ${t.name} (${t.steps.length} étapes)`);
}
console.log('Tous les modèles sont valides.');
