// Modèle des scénarios de Soryna Map : éléments, étapes, passage d'une étape à l'autre, interpolation pour l'animation.
// Un scénario est une suite d'étapes ; chaque étape est une photo complète du tableau.
// Un même pion garde son id d'une étape à l'autre : c'est ce qui permet de l'animer.
(function (root) {
  const SIZE = 1000;

  // Thèmes : les mêmes que Soryna Review, Suivi et Analyse.
  const THEMES = [
    { id: 'wave', label: 'Wave', color: '#38bdf8' },
    { id: 'vision', label: 'Vision', color: '#a78bfa' },
    { id: 'trade', label: 'Trade', color: '#f87171' },
    { id: 'macro', label: 'Macro', color: '#34d399' },
    { id: 'teamfight', label: 'Teamfight', color: '#fb923c' },
    { id: 'placement', label: 'Placement', color: '#f472b6' },
    { id: 'objectifs', label: 'Objectifs', color: '#facc15' },
    { id: 'mental', label: 'Mental/Comms', color: '#94a3b8' },
  ];

  const ROLES = [
    { id: 'top', label: 'Top', letter: 'T' },
    { id: 'jungle', label: 'Jungle', letter: 'J' },
    { id: 'mid', label: 'Mid', letter: 'M' },
    { id: 'adc', label: 'ADC', letter: 'A' },
    { id: 'support', label: 'Support', letter: 'S' },
  ];

  const TEAMS = { blue: { label: 'Bleu', color: '#4f9dff' }, red: { label: 'Rouge', color: '#ff5a6a' } };

  const WARDS = [
    { id: 'yellow', label: 'Ward jaune', color: '#facc15', radius: 60 },
    { id: 'pink', label: 'Pink', color: '#f472b6', radius: 60 },
    { id: 'blue', label: 'Ward bleue', color: '#60a5fa', radius: 34 },
  ];

  const WAVE_SIZES = [
    { id: 1, label: 'Vague normale' },
    { id: 2, label: 'Grosse vague' },
    { id: 3, label: 'Énorme vague' },
  ];

  // Couleurs libres pour flèches, zones, textes et dessins
  const INKS = [
    { id: 'white', label: 'Blanc', color: '#f3f2ee' },
    { id: 'jade', label: 'Jade', color: '#2ee6a6' },
    { id: 'blue', label: 'Bleu', color: '#4f9dff' },
    { id: 'red', label: 'Rouge', color: '#ff5a6a' },
    { id: 'yellow', label: 'Jaune', color: '#facc15' },
    { id: 'pink', label: 'Rose', color: '#f472b6' },
  ];

  const ARROW_STYLES = [
    { id: 'move', label: 'Déplacement', hint: 'trait plein : le pion ira au bout à l’étape suivante' },
    { id: 'pressure', label: 'Pression', hint: 'tirets épais : menace, engage, zone contrôlée' },
    { id: 'path', label: 'Trajet', hint: 'pointillés : chemin, rotation, ward à poser' },
  ];

  const MOVABLE = new Set(['champ', 'wave', 'ward', 'zone', 'text', 'objective']);

  // ── Identifiants ──
  let counter = 0;
  function uid(prefix = 'i') {
    counter = (counter + 1) % 1e6;
    return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = (v) => Math.round(v * 10) / 10;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const inkColor = (id) => (INKS.find((c) => c.id === id) || INKS[0]).color;
  const roleOf = (id) => ROLES.find((r) => r.id === id) || ROLES[0];
  const wardOf = (id) => WARDS.find((w) => w.id === id) || WARDS[0];
  const themeOf = (id) => THEMES.find((t) => t.id === id) || THEMES[3];

  // ── Fabriques ──
  function champ(team, role, x, y, extra = {}) {
    return { id: uid('c'), type: 'champ', team, role, x, y, champ: '', label: '', dead: false, ...extra };
  }
  const wave = (team, x, y, size = 1, extra = {}) => ({ id: uid('w'), type: 'wave', team, x, y, size, ...extra });
  const ward = (kind, team, x, y, extra = {}) => ({ id: uid('v'), type: 'ward', kind, team, x, y, ...extra });
  const zone = (x, y, r, color = 'jade', label = '', extra = {}) => ({ id: uid('z'), type: 'zone', x, y, r, color, label, ...extra });
  const text = (x, y, value, color = 'white', extra = {}) => ({ id: uid('t'), type: 'text', x, y, text: value, color, ...extra });
  function arrow(x1, y1, x2, y2, style = 'move', color = 'white', extra = {}) {
    return { id: uid('a'), type: 'arrow', x1, y1, x2, y2, cx: null, cy: null, style, color, from: null, ...extra };
  }
  const ink = (points, color = 'jade', w = 4) => ({ id: uid('d'), type: 'ink', points, color, w });

  function step(title = '', items = [], extra = {}) {
    return { id: uid('s'), title, note: '', items, down: [], camera: null, ...extra };
  }

  function scenario(name = 'Nouveau scénario', extra = {}) {
    const now = Date.now();
    return { id: uid('sc'), name, theme: 'macro', description: '', createdAt: now, updatedAt: now, steps: [step('Étape 1')], ...extra };
  }

  // ── Géométrie ──
  /** Point de départ réel d'une flèche (suit le pion auquel elle est accrochée). */
  function arrowStart(a, items) {
    if (a.from) {
      const it = items.find((i) => i.id === a.from);
      if (it) return [it.x, it.y];
    }
    return [a.x1, a.y1];
  }
  /** Point de contrôle de la courbe (milieu si la flèche est droite). */
  function arrowControl(a, start) {
    const [x1, y1] = start;
    return a.cx == null ? [(x1 + a.x2) / 2, (y1 + a.y2) / 2] : [a.cx, a.cy];
  }
  function bezier(p0, c, p1, t) {
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
  }

  /**
   * Étape suivante : copie de l'étape, où chaque élément accroché à une flèche « Déplacement »
   * va au bout de sa flèche. Toutes les flèches et les dessins disparaissent ; le reste est conservé.
   */
  function nextStep(s, index) {
    const out = clone(s);
    out.id = uid('s');
    out.title = `Étape ${index != null ? index + 1 : ''}`.trim();
    out.note = '';
    const moves = new Map();
    for (const a of s.items) {
      if (a.type === 'arrow' && a.style === 'move' && a.from) moves.set(a.from, [a.x2, a.y2]);
    }
    out.items = out.items
      .filter((i) => i.type !== 'arrow' && i.type !== 'ink')
      .map((i) => (moves.has(i.id) ? { ...i, x: moves.get(i.id)[0], y: moves.get(i.id)[1] } : i));
    return out;
  }

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  /**
   * Interpolation entre deux étapes, t de 0 à 1. Renvoie { items, down, camera }.
   * Les éléments communs glissent (le long de leur flèche de déplacement s'il y en a une),
   * ceux qui n'existent que d'un côté apparaissent ou disparaissent en fondu (propriété _alpha).
   */
  function interpolate(a, b, t) {
    const k = ease(clamp(t, 0, 1));
    const inB = new Map(b.items.map((i) => [i.id, i]));
    const inA = new Map(a.items.map((i) => [i.id, i]));
    const moveArrow = new Map();
    for (const it of a.items) if (it.type === 'arrow' && it.style === 'move' && it.from) moveArrow.set(it.from, it);
    const items = [];
    // Éléments de A qui disparaissent (dont les flèches) : fondu sur la première moitié
    for (const it of a.items) {
      if (inB.has(it.id)) continue;
      const alpha = clamp(1 - k * 2, 0, 1);
      if (alpha > 0) items.push({ ...it, _alpha: alpha, _fromA: true });
    }
    for (const it of b.items) {
      const prev = inA.get(it.id);
      if (!prev || !MOVABLE.has(it.type) || prev.type !== it.type) {
        if (prev && prev.type === it.type) items.push(k < 0.5 ? prev : it);
        else items.push({ ...it, _alpha: clamp(k * 2 - 1, 0, 1) });
        continue;
      }
      const m = { ...(k < 0.5 ? prev : it) };
      const ar = moveArrow.get(it.id);
      if (ar && Math.hypot(ar.x2 - it.x, ar.y2 - it.y) < 1) {
        const p0 = [prev.x, prev.y];
        const p = bezier(p0, arrowControl(ar, p0), [ar.x2, ar.y2], k);
        m.x = p[0];
        m.y = p[1];
      } else {
        m.x = lerp(prev.x, it.x, k);
        m.y = lerp(prev.y, it.y, k);
      }
      if (it.type === 'zone') m.r = lerp(prev.r, it.r, k);
      items.push(m);
    }
    const down = k < 0.5 ? a.down || [] : b.down || [];
    // Les bâtiments qui tombent pendant la transition : on les montre détruits à mi-parcours
    const ca = a.camera || { x: 0, y: 0, w: SIZE };
    const cb = b.camera || { x: 0, y: 0, w: SIZE };
    const camera = a.camera || b.camera ? { x: lerp(ca.x, cb.x, k), y: lerp(ca.y, cb.y, k), w: lerp(ca.w, cb.w, k) } : null;
    return { items, down, camera };
  }

  // ── Validation (import de fichiers, données anciennes) ──
  const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
  const str = (v, max = 400) => (typeof v === 'string' ? v.slice(0, max) : '');
  const pos = (v) => round(clamp(num(v, SIZE / 2), -100, SIZE + 100));
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);
  const TEAM_IDS = ['blue', 'red'];
  const INK_IDS = INKS.map((c) => c.id);

  function normalizeItem(i) {
    if (!i || typeof i !== 'object') return null;
    const id = str(i.id, 80) || uid('i');
    switch (i.type) {
      case 'champ':
        return { id, type: 'champ', team: oneOf(i.team, TEAM_IDS, 'blue'), role: oneOf(i.role, ROLES.map((r) => r.id), 'mid'), x: pos(i.x), y: pos(i.y), champ: str(i.champ, 40), label: str(i.label, 40), dead: !!i.dead };
      case 'wave':
        return { id, type: 'wave', team: oneOf(i.team, TEAM_IDS, 'blue'), x: pos(i.x), y: pos(i.y), size: clamp(Math.round(num(i.size, 1)), 1, 3) };
      case 'ward':
        return { id, type: 'ward', kind: oneOf(i.kind, WARDS.map((w) => w.id), 'yellow'), team: oneOf(i.team, TEAM_IDS, 'blue'), x: pos(i.x), y: pos(i.y) };
      case 'zone':
        return { id, type: 'zone', x: pos(i.x), y: pos(i.y), r: round(clamp(num(i.r, 60), 8, 600)), color: oneOf(i.color, INK_IDS, 'jade'), label: str(i.label, 60) };
      case 'text':
        return { id, type: 'text', x: pos(i.x), y: pos(i.y), text: str(i.text, 120) || 'Texte', color: oneOf(i.color, INK_IDS, 'white') };
      case 'arrow':
        return {
          id, type: 'arrow', x1: pos(i.x1), y1: pos(i.y1), x2: pos(i.x2), y2: pos(i.y2),
          cx: i.cx == null ? null : pos(i.cx), cy: i.cy == null ? null : pos(i.cy),
          style: oneOf(i.style, ARROW_STYLES.map((s) => s.id), 'move'), color: oneOf(i.color, INK_IDS, 'white'), from: i.from ? str(i.from, 80) : null,
        };
      case 'ink': {
        const points = Array.isArray(i.points) ? i.points.filter((p) => Array.isArray(p) && p.length === 2).slice(0, 2000).map(([x, y]) => [pos(x), pos(y)]) : [];
        return points.length > 1 ? { id, type: 'ink', points, color: oneOf(i.color, INK_IDS, 'jade'), w: clamp(num(i.w, 4), 1, 16) } : null;
      }
      default:
        return null;
    }
  }

  function normalizeStep(s, n) {
    const items = (Array.isArray(s && s.items) ? s.items : []).map(normalizeItem).filter(Boolean);
    const ids = new Set(items.map((i) => i.id));
    for (const it of items) if (it.type === 'arrow' && it.from && !ids.has(it.from)) it.from = null;
    let camera = null;
    if (s && s.camera && typeof s.camera === 'object') {
      const w = clamp(num(s.camera.w, SIZE), 120, SIZE);
      camera = { x: round(clamp(num(s.camera.x), 0, SIZE - w)), y: round(clamp(num(s.camera.y), 0, SIZE - w)), w: round(w) };
    }
    return {
      id: str(s && s.id, 80) || uid('s'),
      title: str(s && s.title, 120) || `Étape ${n + 1}`,
      note: str(s && s.note, 4000),
      items,
      down: Array.isArray(s && s.down) ? s.down.filter((d) => typeof d === 'string').slice(0, 60) : [],
      camera,
    };
  }

  function normalizeScenario(sc) {
    if (!sc || typeof sc !== 'object') return null;
    const steps = (Array.isArray(sc.steps) ? sc.steps : []).slice(0, 80).map(normalizeStep);
    const now = Date.now();
    return {
      id: str(sc.id, 80) || uid('sc'),
      name: str(sc.name, 120) || 'Scénario sans nom',
      theme: oneOf(sc.theme, THEMES.map((t) => t.id), 'macro'),
      description: str(sc.description, 1000),
      createdAt: num(sc.createdAt, now),
      updatedAt: num(sc.updatedAt, now),
      steps: steps.length ? steps : [step('Étape 1')],
      ...(sc.template ? { template: true } : {}),
    };
  }

  /** Copie modifiable d'un scénario (nouveaux ids de scénario et d'étapes, pions inchangés). */
  function duplicate(sc, name) {
    const c = clone(sc);
    const now = Date.now();
    c.id = uid('sc');
    c.name = name || `${sc.name} (copie)`;
    c.createdAt = now;
    c.updatedAt = now;
    delete c.template;
    c.steps.forEach((s) => (s.id = uid('s')));
    return c;
  }

  const SM = {
    SIZE, THEMES, ROLES, TEAMS, WARDS, WAVE_SIZES, INKS, ARROW_STYLES, MOVABLE,
    uid, clamp, round, clone, inkColor, roleOf, wardOf, themeOf,
    champ, wave, ward, zone, text, arrow, ink, step, scenario,
    arrowStart, arrowControl, bezier, nextStep, interpolate, ease,
    normalizeItem, normalizeStep, normalizeScenario, duplicate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SM;
  else root.SM = SM;
})(this);
