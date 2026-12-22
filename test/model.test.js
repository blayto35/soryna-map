// Tests du modèle : node test/model.test.js
const assert = require('assert');
const SM = require('../src/shared/model');
const SR = require('../src/shared/render');

// 1. Étape suivante : le pion va au bout de sa flèche de déplacement, les flèches et dessins disparaissent
{
  const mid = SM.champ('blue', 'mid', 440, 560);
  const sup = SM.champ('blue', 'support', 650, 903);
  const ward = SM.ward('pink', 'blue', 600, 612);
  const move = SM.arrow(440, 560, 600, 520, 'move', 'blue', { from: mid.id });
  const pressure = SM.arrow(650, 903, 700, 800, 'pressure', 'blue', { from: sup.id });
  const free = SM.arrow(100, 100, 200, 200, 'move', 'white');
  const s = SM.step('Avant', [mid, sup, ward, move, pressure, free, SM.ink([[0, 0], [10, 10]])]);
  s.down = ['r-mid-1'];
  s.camera = { x: 100, y: 100, w: 500 };
  const n = SM.nextStep(s, 1);
  assert.notStrictEqual(n.id, s.id);
  assert.strictEqual(n.items.length, 3, 'flèches et dessins retirés');
  const m2 = n.items.find((i) => i.id === mid.id);
  assert.deepStrictEqual([m2.x, m2.y], [600, 520], 'le mid avance au bout de sa flèche');
  const s2 = n.items.find((i) => i.id === sup.id);
  assert.deepStrictEqual([s2.x, s2.y], [650, 903], 'une flèche de pression ne déplace pas');
  assert.deepStrictEqual(n.down, ['r-mid-1'], 'bâtiments détruits conservés');
  assert.strictEqual(mid.x, 440, "l'étape d'origine n'est pas modifiée");
  console.log('✓ étape suivante');
}

// 2. Interpolation : début, milieu (le long de la courbe), fin, fondus
{
  const mid = SM.champ('blue', 'mid', 0, 0);
  const gone = SM.ward('yellow', 'blue', 50, 50);
  const a = SM.step('A', [mid, gone, SM.arrow(0, 0, 100, 0, 'move', 'blue', { from: mid.id, cx: 50, cy: 100 })]);
  const b = SM.nextStep(a, 1);
  b.items = b.items.filter((i) => i.id !== gone.id);
  const fresh = SM.text(10, 10, 'Nouveau');
  b.items.push(fresh);
  b.camera = { x: 0, y: 0, w: 500 };

  const f0 = SM.interpolate(a, b, 0);
  assert.deepStrictEqual(pick(f0, mid.id), [0, 0]);
  const fm = SM.interpolate(a, b, 0.5);
  const pm = pick(fm, mid.id);
  assert.ok(Math.abs(pm[0] - 50) < 0.01 && Math.abs(pm[1] - 50) < 0.01, `suit la courbe (${pm})`);
  const f1 = SM.interpolate(a, b, 1);
  assert.deepStrictEqual(pick(f1, mid.id), [100, 0]);
  assert.ok(!f1.items.some((i) => i.id === gone.id), 'la ward retirée a disparu');
  assert.strictEqual(f1.items.find((i) => i.id === fresh.id)._alpha, 1, 'le texte est apparu');
  assert.strictEqual(f0.items.find((i) => i.id === fresh.id)._alpha, 0);
  assert.strictEqual(f1.camera.w, 500, 'la caméra suit le cadrage');
  assert.strictEqual(SM.interpolate(a, a, 0.3).camera, null, 'sans cadrage, pas de caméra');
  console.log('✓ interpolation');
}
function pick(frame, id) {
  const it = frame.items.find((i) => i.id === id);
  return [Math.round(it.x * 100) / 100, Math.round(it.y * 100) / 100];
}

// 3. Validation des fichiers importés
{
  const sc = SM.normalizeScenario({
    name: 'x'.repeat(500),
    theme: 'inconnu',
    steps: [
      {
        title: '',
        items: [
          { type: 'champ', team: 'violet', role: 'mid', x: 'a', y: 99999 },
          { type: 'arrow', x1: 0, y1: 0, x2: 10, y2: 10, from: 'absent' },
          { type: 'ink', points: [[1, 2]] },
          { type: 'virus' },
          null,
          { type: 'zone', x: 10, y: 10, r: 9999, color: 'jade' },
        ],
        camera: { x: 900, y: -50, w: 50 },
        down: ['b-top-1', 3],
      },
    ],
  });
  assert.strictEqual(sc.name.length, 120);
  assert.strictEqual(sc.theme, 'macro');
  const s = sc.steps[0];
  assert.strictEqual(s.title, 'Étape 1');
  assert.strictEqual(s.items.length, 3, 'éléments invalides retirés');
  const c = s.items[0];
  assert.strictEqual(c.team, 'blue');
  assert.strictEqual(c.x, 500);
  assert.strictEqual(c.y, 1100);
  assert.strictEqual(s.items[1].from, null, 'accroche vers un pion absent retirée');
  assert.strictEqual(s.items[2].r, 600);
  assert.deepStrictEqual(s.camera, { x: 880, y: 0, w: 120 });
  assert.deepStrictEqual(s.down, ['b-top-1']);
  assert.strictEqual(SM.normalizeScenario({}).steps.length, 1, 'un scénario a toujours une étape');
  assert.strictEqual(SM.normalizeScenario(null), null);
  console.log('✓ validation');
}

// 4. Copie : nouveaux ids de scénario et d'étapes, pions inchangés, plus de drapeau modèle
{
  const p = SM.champ('red', 'top', 1, 2);
  const sc = SM.scenario('Modèle', { template: true, steps: [SM.step('a', [p])] });
  const c = SM.duplicate(sc);
  assert.notStrictEqual(c.id, sc.id);
  assert.notStrictEqual(c.steps[0].id, sc.steps[0].id);
  assert.strictEqual(c.steps[0].items[0].id, p.id);
  assert.strictEqual(c.template, undefined);
  assert.strictEqual(c.name, 'Modèle (copie)');
  console.log('✓ copie');
}

// 5. Rendu : tout est échappé, les ids interactifs sont posés
{
  const t = SM.text(1, 1, '<script>alert(1)</script>');
  const c = SM.champ('blue', 'mid', 5, 5, { label: '"><img>' });
  const svg = SR.itemsSVG([t, c], { interactive: true, selected: new Set([c.id]) });
  assert.ok(!svg.includes('<script>') && !svg.includes('"><img>'), 'texte échappé');
  assert.ok(svg.includes(`data-id="${c.id}"`) && svg.includes('it-champ sel'));
  const out = SR.itemsSVG([{ ...t, _alpha: 0.5 }], {});
  assert.ok(out.includes('opacity="0.5"'));
  console.log('✓ rendu');
}
console.log('Tous les tests du modèle passent.');
