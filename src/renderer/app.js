/* Soryna Map — interface. Toutes les données passent par window.soryna (preload). */
(function () {
  const api = window.soryna;
  const { THEMES, ROLES, TEAMS, WARDS, INKS, ARROW_STYLES } = SM;
  const SIZE = SM.SIZE;
  const FULL = { x: 0, y: 0, w: SIZE };
  const DDRAGON = SR.DDRAGON;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = SR.esc;
  const CHAMP_NAMES = Object.fromEntries(CHAMPIONS.map(([id, name]) => [id, name]));
  const champName = (id) => CHAMP_NAMES[id] || id || '';
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const CHAMP_BY_NAME = new Map(CHAMPIONS.flatMap(([id, name]) => [[norm(name), id], [norm(id), id]]));
  const plural = (n, s, p) => `${n} ${n > 1 ? p || s + 's' : s}`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const TEMPLATES_RO = TEMPLATES.map((t) => SM.normalizeScenario(t)).map((t) => ({ ...t, template: true }));

  const state = {
    scenarios: [],
    currentId: null,
    stepIndex: 0,
    selected: new Set(),
    tool: 'select',
    place: null, // élément à poser (outil « place »)
    opts: { arrowStyle: 'move', arrowColor: 'auto', zoneColor: 'jade', textColor: 'white', inkColor: 'jade', inkW: 4 },
    view: { ...FULL },
    flip: false,
    search: '',
    settings: { portraits: true, vision: true, labels: true, speed: 900, sidebar: true, mapStyle: 'official' },
    mapOk: true, // la minimap officielle a pu être chargée
    anim: null,
    playing: false,
    present: false,
    undo: [],
    redo: [],
    clipboard: null,
  };

  // ───────── Accès ─────────
  const allScenarios = () => [...state.scenarios, ...TEMPLATES_RO];
  const cur = () => allScenarios().find((s) => s.id === state.currentId) || null;
  const step = () => {
    const sc = cur();
    return sc ? sc.steps[Math.min(state.stepIndex, sc.steps.length - 1)] : null;
  };
  const itemById = (id) => (step() ? step().items.find((i) => i.id === id) : null);
  const selectedItems = () => (step() ? step().items.filter((i) => state.selected.has(i.id)) : []);

  // ───────── Utilitaires d'affichage ─────────
  let toastTimer;
  function toast(msg, ms = 3400) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
  function ago(ms) {
    if (!ms) return '';
    const s = (Date.now() - ms) / 1000;
    if (s < 90) return "à l'instant";
    if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
    if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
    const d = Math.round(s / 86400);
    return d === 1 ? 'hier' : d < 31 ? `il y a ${d} j` : new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  const themeBadge = (id) => {
    const t = SM.themeOf(id);
    return `<span class="badge theme" style="--c:${t.color}">${esc(t.label)}</span>`;
  };

  // ───────── Enregistrement et historique ─────────
  let saveTimer = null;
  function scheduleSave() {
    const sc = cur();
    if (!sc || sc.template) return;
    sc.updatedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.saveScenario(sc), 250);
  }
  function flushSave() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    const sc = cur();
    if (sc && !sc.template) api.saveScenario(sc);
  }

  /** Un modèle n'est jamais modifié : la première modification en fait une copie dans « Mes scénarios ». */
  function ensureEditable() {
    const sc = cur();
    if (!sc || !sc.template) return sc;
    const copy = SM.duplicate(sc, sc.name);
    state.scenarios.unshift(copy);
    state.currentId = copy.id;
    api.saveScenario(copy);
    toast('Modèle copié dans « Mes scénarios » : tes modifications y sont enregistrées.', 4200);
    renderLibrary();
    renderHead();
    return copy;
  }
  function snapshot() {
    const sc = cur();
    return JSON.stringify({ steps: sc.steps, i: state.stepIndex });
  }
  function pushHistory() {
    const sc = ensureEditable();
    if (!sc) return;
    state.undo.push(snapshot());
    if (state.undo.length > 120) state.undo.shift();
    state.redo = [];
  }
  /** Modification : historique, puis fn(scénario, étape), puis enregistrement et rendu. */
  function mutate(fn, { history = true, render = 'all' } = {}) {
    if (!cur()) return;
    if (history) pushHistory();
    else ensureEditable();
    const sc = cur();
    fn(sc, sc.steps[state.stepIndex]);
    scheduleSave();
    if (render === 'all') renderAll();
    else if (render === 'board') {
      renderBoard();
      renderStepsBar();
    } else if (render === 'items') renderItems();
  }
  function restore(snap) {
    const sc = cur();
    const s = JSON.parse(snap);
    sc.steps = s.steps;
    state.stepIndex = Math.min(s.i, sc.steps.length - 1);
    state.selected = new Set([...state.selected].filter((id) => step().items.some((i) => i.id === id)));
    scheduleSave();
    renderAll();
  }
  function undo() {
    if (!state.undo.length || !cur() || cur().template) return;
    state.redo.push(snapshot());
    restore(state.undo.pop());
  }
  function redo() {
    if (!state.redo.length || !cur() || cur().template) return;
    state.undo.push(snapshot());
    restore(state.redo.pop());
  }

  // ───────── Ouverture d'un scénario ─────────
  function openScenario(id, stepIndex = 0) {
    flushSave();
    stopAnim();
    state.currentId = id;
    state.stepIndex = stepIndex;
    state.selected.clear();
    state.undo = [];
    state.redo = [];
    const s = step();
    state.view = s && s.camera ? { ...s.camera } : { ...FULL };
    renderAll();
  }

  // ───────── Rendu : bibliothèque ─────────
  function scItem(sc) {
    const t = SM.themeOf(sc.theme);
    const sub = sc.template ? `${plural(sc.steps.length, 'étape')} · modèle` : `${plural(sc.steps.length, 'étape')} · ${ago(sc.updatedAt)}`;
    return `<div class="sc-item${sc.id === state.currentId ? ' active' : ''}" data-sc="${esc(sc.id)}" role="button" tabindex="0" style="--c:${t.color}">
      <span class="bar"></span><div><b>${esc(sc.name)}</b><small>${esc(t.label)} · ${sub}</small></div>
      <button class="icon-btn" data-sc-menu="${esc(sc.id)}" title="Actions">⋯</button></div>`;
  }
  function renderLibrary() {
    const q = norm(state.search);
    const match = (sc) => !q || norm(`${sc.name} ${sc.description} ${SM.themeOf(sc.theme).label}`).includes(q);
    const mine = state.scenarios.filter(match).sort((a, b) => b.updatedAt - a.updatedAt);
    const tpls = TEMPLATES_RO.filter(match);
    const box = $('#library');
    let html = `<div class="lib-h">Mes scénarios <span>${state.scenarios.length || ''}</span></div>`;
    if (mine.length) html += mine.map(scItem).join('');
    else if (q) html += `<div class="lib-empty">Aucun de tes scénarios ne correspond.</div>`;
    else html += `<div class="lib-empty">Aucun pour l'instant. Crée-en un avec <b>＋ Nouveau scénario</b>, ou pars d'un modèle : il sera copié ici dès ta première modification.</div>`;
    html += `<div class="lib-h">Modèles Soryna <span>${TEMPLATES_RO.length}</span></div>`;
    html += tpls.map(scItem).join('') || `<div class="lib-empty">Aucun modèle ne correspond.</div>`;
    box.innerHTML = html;
  }

  // ───────── Rendu : en-tête de scène ─────────
  function renderHead() {
    const sc = cur();
    const box = $('#stage-head');
    if (!sc) {
      box.innerHTML = '';
      return;
    }
    const meta = [themeBadge(sc.theme)];
    if (sc.template) meta.push(`<span class="tpl-note" title="Les modèles ne changent jamais : ta première modification crée ta copie dans « Mes scénarios »">● Modèle</span>`);
    else if (sc.description) meta.push(`<span class="desc">${esc(sc.description)}</span>`);
    else meta.push(`<span class="desc">${plural(sc.steps.length, 'étape')}</span>`);
    if (sc.template && sc.description) meta.push(`<span class="desc">${esc(sc.description)}</span>`);
    box.innerHTML = `<div class="who"><h2 id="sc-title" title="Modifier le nom, le thème et la description">${esc(sc.name)}</h2><div class="meta">${meta.join('')}</div></div>
      <div class="head-actions">
        <button class="icon-btn" id="btn-undo" title="Annuler (Ctrl+Z)" ${state.undo.length && !sc.template ? '' : 'disabled'}>↶</button>
        <button class="icon-btn" id="btn-redo" title="Rétablir (Ctrl+Y)" ${state.redo.length && !sc.template ? '' : 'disabled'}>↷</button>
        <div class="menu-wrap">
          <button class="btn btn-ghost" id="btn-image">Image ▾</button>
          <div class="menu hidden" id="menu-image">
            <button data-img="copy">Copier l'étape <span class="muted small">(pour Discord)</span></button>
            <button data-img="save">Enregistrer l'étape en PNG…</button>
            <button data-img="all">Enregistrer toutes les étapes…</button>
          </div>
        </div>
        <button class="btn btn-ghost" id="btn-export">Exporter</button>
        <button class="btn btn-primary" id="btn-present" title="Présenter en plein écran (F5)">▶ Présenter</button>
      </div>`;
  }

  // ───────── Rendu : tableau ─────────
  const board = () => $('#board');
  let bgKey = '';
  function renderOpts() {
    return {
      flip: state.flip,
      portraits: state.settings.portraits,
      vision: state.settings.vision,
      labels: state.settings.labels,
      champName,
      interactive: true,
      selected: state.selected,
    };
  }
  function applyView() {
    const v = state.view;
    const x = state.flip ? SIZE - v.x - v.w : v.x;
    const y = state.flip ? SIZE - v.y - v.w : v.y;
    board().setAttribute('viewBox', `${x} ${y} ${v.w} ${v.w}`);
    $('#world').setAttribute('transform', state.flip ? `rotate(180 ${SIZE / 2} ${SIZE / 2})` : '');
    $$('#view-ctrl [data-v="flip"]').forEach((b) => b.classList.toggle('on', state.flip));
    $$('#view-ctrl [data-v="vision"]').forEach((b) => b.classList.toggle('on', state.settings.vision));
  }
  const official = () => state.settings.mapStyle !== 'schema' && state.mapOk;
  function renderBackground() {
    const key = `${state.flip}-${official()}`;
    if (key === bgKey) return;
    bgKey = key;
    $('#l-bg').innerHTML = RIFT.backgroundSVG({ flip: state.flip, official: official() });
    renderMiniBg();
  }
  function renderItems(frame) {
    const s = frame || step();
    if (!s) {
      $('#l-items').innerHTML = '';
      $('#l-struct').innerHTML = RIFT.structuresSVG([]);
      return;
    }
    $('#l-struct').innerHTML = RIFT.structuresSVG(s.down || [], { flip: state.flip });
    $('#l-items').innerHTML = SR.itemsSVG(s.items, frame ? { ...renderOpts(), interactive: false } : renderOpts());
    if (!frame) renderOverlay();
    else $('#l-over').innerHTML = '';
  }
  function renderBoard() {
    renderBackground();
    applyView();
    renderItems();
    renderCaption();
    board().className.baseVal = `t-${state.tool}`;
  }

  // Poignées de sélection et aperçus de tracé
  let preview = '';
  function renderOverlay() {
    const s = step();
    const out = [];
    const k = state.view.w / SIZE; // poignées de taille constante à l'écran
    const hr = 7 * Math.max(k, 0.35);
    const ring = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#2ee6a6" stroke-width="${2 * Math.max(k, 0.4)}" stroke-dasharray="${5 * k + 2} ${4 * k + 2}" pointer-events="none"/>`;
    const handle = (x, y, name, extra = '') => `<circle class="handle ${extra}" data-handle="${name}" cx="${x}" cy="${y}" r="${hr}" fill="#0b0b10" stroke="#2ee6a6" stroke-width="${2.5 * Math.max(k, 0.4)}"/>`;
    for (const it of selectedItems()) {
      if (it.type === 'champ') out.push(ring(it.x, it.y, 27));
      else if (it.type === 'wave') out.push(ring(it.x, it.y, 10 + it.size * 9));
      else if (it.type === 'ward') out.push(ring(it.x, it.y, 16));
      else if (it.type === 'text') out.push(ring(it.x, it.y, 10 + Math.min(80, it.text.length * 5)));
      else if (it.type === 'zone') {
        out.push(ring(it.x, it.y, it.r + 5));
        if (state.selected.size === 1) out.push(handle(it.x + it.r, it.y, 'r'));
      } else if (it.type === 'ink') {
        const xs = it.points.map((p) => p[0]);
        const ys = it.points.map((p) => p[1]);
        const x0 = Math.min(...xs) - 8;
        const y0 = Math.min(...ys) - 8;
        out.push(`<rect x="${x0}" y="${y0}" width="${Math.max(...xs) - x0 + 8}" height="${Math.max(...ys) - y0 + 8}" rx="6" fill="none" stroke="#2ee6a6" stroke-width="${1.5 * Math.max(k, 0.4)}" stroke-dasharray="5 4" pointer-events="none"/>`);
      } else if (it.type === 'arrow' && state.selected.size === 1) {
        const g = SR.arrowGeometry(it, s.items);
        const mid = SM.bezier(g.p0, g.c, g.p1, 0.5);
        if (!it.from) out.push(handle(g.p0[0], g.p0[1], 'p1'));
        out.push(handle(it.x2, it.y2, 'p2'));
        out.push(handle(mid[0], mid[1], 'c', 'ctrl'));
      }
    }
    $('#l-over').innerHTML = out.join('') + preview;
  }

  function renderCaption() {
    const sc = cur();
    const s = step();
    const box = $('#caption');
    if (!sc || !s) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<div class="n">${state.stepIndex + 1}<small>/${sc.steps.length}</small></div>
      <div><b>${esc(s.title || `Étape ${state.stepIndex + 1}`)}</b>${s.note ? `<p>${esc(s.note)}</p>` : ''}</div>
      <div class="mark"><svg viewBox="0 0 100 100"><path d="M84 8 H32 L18 22 V44 L30 56 H62 L66 60 V72 L62 76 H16 V92 H68 L82 78 V56 L68 42 H38 L34 38 V28 L38 24 H84 Z"/></svg>SORYNA <em>MAP</em></div>`;
    $('#present-count').textContent = `${state.stepIndex + 1} / ${sc.steps.length}`;
  }

  // Taille du tableau : carré le plus grand possible (légende comprise en présentation)
  function layoutBoard() {
    const wrap = $('#board-wrap');
    const frame = $('#board-frame');
    const W = wrap.clientWidth;
    const H = wrap.clientHeight;
    let size;
    if (state.present || state.capturing) {
      const capH = Math.min(150, Math.max(96, $('#caption').offsetHeight || 110)) + 10;
      size = Math.min(W - 60, H - capH - 40);
      frame.style.transform = `translateY(${-capH / 2}px)`;
    } else {
      size = Math.min(W - 150, H - 28);
      frame.style.transform = '';
    }
    size = Math.max(200, Math.floor(size));
    frame.style.width = `${size}px`;
    frame.style.height = `${size}px`;
  }

  // ───────── Rendu : outils ─────────
  const ICONS = {
    select: '<path d="M5 3l14 8-6 2-3 6z"/>',
    arrow: '<path d="M4 20C8 9 13 6 20 4"/><path d="M13 3.5l7 .5-2 6.5"/>',
    zone: '<circle cx="12" cy="12" r="8" stroke-dasharray="3.5 3"/>',
    text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    ink: '<path d="M4 20c3-1 4-4 6-7s5-8 8-9c1.5-.5 2.5 1 2 2-1 3-6 6-9 8s-5 3-7 6z"/>',
    eraser: '<path d="M8 20h12M4.5 15.5l9-9 6 6-7 7H9z"/>',
  };
  const TOOLS = [
    ['select', 'Sélection et déplacement', 'V'],
    ['arrow', 'Flèche : pars d’un pion pour l’accrocher', 'F'],
    ['zone', 'Zone : glisse pour le rayon', 'Z'],
    ['text', 'Texte', 'T'],
    ['ink', 'Crayon', 'D'],
    ['eraser', 'Gomme : clique ou glisse sur les éléments', 'E'],
  ];
  function renderTools() {
    $('#tools').innerHTML = TOOLS.map(([id, title, key], i) => `${i === 1 ? '<hr />' : ''}<button class="tool${state.tool === id ? ' active' : ''}" data-tool="${id}" title="${esc(title)} (${key})"><svg viewBox="0 0 24 24">${ICONS[id]}</svg><span class="k">${key}</span></button>`).join('');
    renderToolOpts();
  }
  const swatches = (key, value, withAuto) =>
    `<span class="swatches">${withAuto ? `<button class="sw auto${value === 'auto' ? ' active' : ''}" data-opt="${key}" data-val="auto" title="Couleur de l'équipe du pion"></button>` : ''}${INKS.map((c) => `<button class="sw${value === c.id ? ' active' : ''}" style="--c:${c.color}" data-opt="${key}" data-val="${c.id}" title="${c.label}"></button>`).join('')}</span>`;
  function renderToolOpts() {
    const box = $('#tool-opts');
    const o = state.opts;
    let html = '';
    if (state.tool === 'arrow') {
      html = `<span class="seg">${ARROW_STYLES.map((s) => `<button class="${o.arrowStyle === s.id ? 'active' : ''}" data-opt="arrowStyle" data-val="${s.id}" title="${esc(s.hint)}">${s.label}</button>`).join('')}</span>${swatches('arrowColor', o.arrowColor, true)}`;
    } else if (state.tool === 'zone') {
      html = `<span class="lbl">Zone</span>${swatches('zoneColor', o.zoneColor)}`;
    } else if (state.tool === 'text') {
      html = `<span class="lbl">Clique sur la carte pour écrire</span>${swatches('textColor', o.textColor)}`;
    } else if (state.tool === 'ink') {
      html = `<span class="seg">${[2, 4, 7].map((w) => `<button class="${o.inkW === w ? 'active' : ''}" data-opt="inkW" data-val="${w}">${w === 2 ? 'Fin' : w === 4 ? 'Moyen' : 'Épais'}</button>`).join('')}</span>${swatches('inkColor', o.inkColor)}`;
    } else if (state.tool === 'place' && state.place) {
      html = `<span class="lbl">Clique sur la carte pour poser l'élément</span><kbd>Échap</kbd>`;
    }
    box.innerHTML = html;
    box.classList.toggle('hidden', !html);
  }
  function setTool(t) {
    state.tool = t;
    if (t !== 'place') state.place = null;
    preview = '';
    renderTools();
    board().className.baseVal = `t-${t}`;
    renderOverlay();
    $$('.chip').forEach((c) => c.classList.toggle('armed', state.tool === 'place' && state.place && c.dataset.preset === state.place.key));
  }

  // ───────── Rendu : étapes ─────────
  function renderMiniBg() {
    $('#mini-bg').innerHTML = RIFT.backgroundSVG({ mini: true, labels: false, camps: false, official: official() });
  }
  function thumb(s) {
    const items = SR.itemsSVG(s.items.filter((i) => i.type !== 'text'), { flip: state.flip, portraits: false, vision: false, labels: false });
    const inner = `<use href="#mini-bg"/>${RIFT.structuresSVG(s.down || [])}${items}`;
    return `<svg viewBox="0 0 1000 1000" aria-hidden="true">${state.flip ? `<g transform="rotate(180 500 500)">${inner}</g>` : inner}</svg>`;
  }
  function renderStepsBar() {
    const sc = cur();
    const box = $('#steps-bar');
    if (!sc) {
      box.innerHTML = '';
      return;
    }
    const n = sc.steps.length;
    box.innerHTML = `<div class="steps-ctrl">
        <div class="row">
          <button class="icon-btn" data-st="prev" title="Étape précédente (←)">◀</button>
          <button class="icon-btn play" data-st="play" title="Lecture animée (Espace)">${state.playing ? '❚❚' : '▶'}</button>
          <button class="icon-btn" data-st="next" title="Étape suivante (→)">▶▶</button>
        </div>
        <div class="count">Étape ${state.stepIndex + 1} / ${n}</div>
      </div>
      <div class="steps-list" id="steps-list">${sc.steps
        .map((s, i) => `<button class="st-card${i === state.stepIndex ? ' active' : ''}" data-step="${i}" draggable="true" title="${esc(s.title)}">${thumb(s)}<span class="t"><i>${i + 1}${s.camera ? ' <span class="cam">· cadrée</span>' : ''}</i><span>${esc(s.title || `Étape ${i + 1}`)}</span></span></button>`)
        .join('')}
        <button class="st-add" data-st="add" title="Nouvelle étape (Ctrl+Entrée) : les pions avancent au bout de leurs flèches de déplacement"><b>＋</b>Étape</button>
      </div>`;
    const active = $('.st-card.active', box);
    if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ───────── Rendu : inspecteur ─────────
  const PRESETS = {};
  for (const team of ['blue', 'red']) {
    for (const r of ROLES) PRESETS[`${team}-${r.id}`] = { key: `${team}-${r.id}`, make: (x, y) => SM.champ(team, r.id, x, y), title: `${r.label} ${TEAMS[team].label.toLowerCase()}` };
    PRESETS[`wave-${team}`] = { key: `wave-${team}`, make: (x, y) => SM.wave(team, x, y, 1), title: `Vague ${team === 'blue' ? 'bleue' : 'rouge'}` };
  }
  for (const w of WARDS) for (const team of ['blue', 'red']) PRESETS[`ward-${w.id}-${team}`] = { key: `ward-${w.id}-${team}`, make: (x, y) => SM.ward(w.id, team, x, y), title: `${w.label} (${TEAMS[team].label.toLowerCase()})` };

  function presetSVG(key) {
    const it = PRESETS[key].make(0, 0);
    const vb = it.type === 'wave' ? '-22 -22 44 44' : it.type === 'ward' ? '-14 -14 28 28' : '-22 -22 44 44';
    return `<svg viewBox="${vb}">${SR.itemsSVG([it], { vision: false, labels: false })}</svg>`;
  }
  const chip = (key, cls = '') => `<button class="chip ${cls}${state.tool === 'place' && state.place && state.place.key === key ? ' armed' : ''}" data-preset="${key}" title="${esc(PRESETS[key].title)} : glisse sur la carte, ou clique puis clique sur la carte">${presetSVG(key)}</button>`;

  function renderInspector() {
    const box = $('#inspector');
    const sc = cur();
    if (!sc) {
      box.innerHTML = '';
      return;
    }
    const s = step();
    const parts = [];
    parts.push(`<div class="ins-sec"><h4>Pièces <small>glisse sur la carte</small></h4>
      <div class="pal-h">Équipe bleue</div><div class="palette">${ROLES.map((r) => chip(`blue-${r.id}`)).join('')}</div>
      <div class="pal-h">Équipe rouge</div><div class="palette">${ROLES.map((r) => chip(`red-${r.id}`)).join('')}</div>
      <div class="pal-h">Vagues</div><div class="palette p2">${chip('wave-blue', 'wide')}${chip('wave-red', 'wide')}</div>
      <div class="pal-h"><span>Wards</span><span class="seg" id="ward-team"><button data-wt="blue" class="${wardTeam === 'blue' ? 'active' : ''}">Bleu</button><button data-wt="red" class="${wardTeam === 'red' ? 'active' : ''}">Rouge</button></span></div>
      <div class="palette p3">${WARDS.map((w) => chip(`ward-${w.id}-${wardTeam}`)).join('')}</div>
      <div class="ins-actions"><button class="btn btn-sm" data-act="lanes" title="Ajoute les 10 pions à leur position de lane">Placer les 10</button><button class="btn btn-sm btn-danger" data-act="clear" title="Retire tous les éléments de cette étape">Vider l'étape</button></div>
    </div>`);
    const sel = selectedItems();
    if (sel.length === 1) parts.push(itemPanel(sel[0]));
    else if (sel.length > 1) {
      parts.push(`<div class="ins-sec"><h4>Sélection <small>${plural(sel.length, 'élément')}</small></h4>
        <p class="hint">Glisse l'un d'eux pour tous les déplacer. <kbd>Maj</kbd>+clic ajoute ou retire un élément.</p>
        <div class="ins-actions"><button class="btn btn-sm" data-act="dup">Dupliquer</button>${sel.some((i) => i.type === 'champ') ? '<button class="btn btn-sm" data-act="dead">Mort / vivant</button>' : ''}<button class="btn btn-sm btn-danger" data-act="del">Supprimer</button></div></div>`);
    }
    const downN = (s.down || []).length;
    parts.push(`<div class="ins-sec"><h4>Étape ${state.stepIndex + 1} <small>sur ${sc.steps.length}</small></h4>
      <label class="field"><span>Titre</span><input class="input" data-step-f="title" value="${esc(s.title)}" placeholder="Ex. 60 s avant : la prio des lanes" /></label>
      <label class="field"><span>Ce qu'il faut retenir</span><textarea data-step-f="note" placeholder="Explique l'étape : ce qui se passe, pourquoi, ce que chacun doit faire. Affiché en présentation et sur les images.">${esc(s.note)}</textarea></label>
      <div class="ins-actions">
        <button class="btn btn-sm" data-act="cam" title="En lecture et en présentation, l'étape s'affiche avec ce zoom">${s.camera ? 'Recadrer sur la vue' : 'Cadrer sur la vue actuelle'}</button>
        ${s.camera ? '<button class="btn btn-sm btn-ghost" data-act="uncam">Retirer le cadrage</button>' : ''}
      </div>
      <div class="ins-actions">
        <button class="btn btn-sm" data-act="step-dup">Dupliquer l'étape</button>
        <button class="btn btn-sm btn-danger" data-act="step-del" ${sc.steps.length < 2 ? 'disabled' : ''}>Supprimer</button>
        ${downN ? `<button class="btn btn-sm btn-ghost" data-act="rebuild" title="Remet debout les ${downN} bâtiments détruits">Reconstruire (${downN})</button>` : ''}
      </div>
      <p class="hint">Clique sur une tour, un inhibiteur ou le nexus pour le marquer détruit.</p>
    </div>`);
    if (!sel.length) {
      parts.push(`<div class="ins-sec"><h4>Raccourcis</h4><div class="kbd-list">
        <span><kbd>V</kbd> <kbd>F</kbd> <kbd>Z</kbd> <kbd>T</kbd> <kbd>D</kbd> <kbd>E</kbd></span><span>outils</span>
        <span><kbd>←</kbd> <kbd>→</kbd></span><span>étape précédente, suivante</span>
        <span><kbd>Ctrl</kbd>+<kbd>Entrée</kbd></span><span>nouvelle étape</span>
        <span><kbd>Espace</kbd></span><span>lecture animée</span>
        <span><kbd>K</kbd></span><span>pion mort ou vivant</span>
        <span><kbd>Ctrl</kbd>+<kbd>C</kbd> <kbd>V</kbd></span><span>copier vers une autre étape</span>
        <span><kbd>Molette</kbd></span><span>zoom ; glisser le fond pour se déplacer</span>
        <span><kbd>F5</kbd></span><span>présenter</span>
      </div></div>`);
    }
    box.innerHTML = parts.join('');
  }
  let wardTeam = 'blue';

  const seg = (field, options, value) => `<span class="seg">${options.map(([v, l]) => `<button class="${String(value) === String(v) ? 'active' : ''}" data-f="${field}" data-val="${v}">${l}</button>`).join('')}</span>`;
  function itemPanel(it) {
    const head = { champ: 'Pion', wave: 'Vague', ward: 'Ward', arrow: 'Flèche', zone: 'Zone', text: 'Texte', ink: 'Dessin' }[it.type];
    const f = [];
    const teamSeg = seg('team', [['blue', 'Bleu'], ['red', 'Rouge']], it.team);
    if (it.type === 'champ') {
      const c = TEAMS[it.team].color;
      f.push(`<div class="field"><span>Équipe</span>${teamSeg}</div>`);
      f.push(`<div class="field"><span>Rôle</span>${seg('role', ROLES.map((r) => [r.id, r.letter]), it.role)}</div>`);
      f.push(`<label class="field"><span>Champion <span class="muted">(facultatif)</span></span><div class="champ-row"><span class="champ-ic" style="--c:${c}">${it.champ && state.settings.portraits ? `<img src="${DDRAGON}${encodeURIComponent(it.champ)}.png" alt="" />` : esc(SM.roleOf(it.role).letter)}</span><input class="input" data-f="champ" list="champ-list" value="${esc(champName(it.champ))}" placeholder="Ex. Ahri" /></div></label>`);
      f.push(`<label class="field"><span>Étiquette <span class="muted">(pseudo, consigne courte)</span></span><input class="input" data-f="label" value="${esc(it.label)}" placeholder="Par défaut : le champion" maxlength="40" /></label>`);
      f.push(`<label class="check"><input type="checkbox" data-f="dead" ${it.dead ? 'checked' : ''} /> Mort <kbd>K</kbd></label>`);
    } else if (it.type === 'wave') {
      f.push(`<div class="field"><span>Équipe</span>${teamSeg}</div>`);
      f.push(`<div class="field"><span>Taille</span>${seg('size', SM.WAVE_SIZES.map((w) => [w.id, w.label.replace('Vague ', '').replace(' vague', '')]), it.size)}</div>`);
    } else if (it.type === 'ward') {
      f.push(`<div class="field"><span>Type</span>${seg('kind', WARDS.map((w) => [w.id, w.label.replace('Ward ', '')]), it.kind)}</div>`);
      f.push(`<div class="field"><span>Équipe</span>${teamSeg}</div>`);
    } else if (it.type === 'arrow') {
      f.push(`<div class="field"><span>Style</span>${seg('style', ARROW_STYLES.map((s) => [s.id, s.label]), it.style)}</div>`);
      f.push(`<div class="field"><span>Couleur</span>${swatchField(it.color)}</div>`);
      f.push(`<p class="hint">${it.from ? (it.style === 'move' ? "Accrochée à un pion : à l'étape suivante, il sera au bout de la flèche." : 'Accrochée à un pion : elle le suit quand il bouge.') : 'Glisse un bout de la flèche sur un pion pour l’y accrocher.'} Le point du milieu courbe la flèche.</p>`);
      f.push(`<div class="ins-actions">${it.cx != null ? '<button class="btn btn-sm" data-act="straight">Redresser</button>' : ''}${it.from ? '<button class="btn btn-sm btn-ghost" data-act="detach">Décrocher du pion</button>' : ''}</div>`);
    } else if (it.type === 'zone') {
      f.push(`<div class="field"><span>Couleur</span>${swatchField(it.color)}</div>`);
      f.push(`<label class="field"><span>Rayon</span><input type="range" min="15" max="320" step="1" data-f="r" value="${it.r}" /></label>`);
      f.push(`<label class="field"><span>Étiquette</span><input class="input" data-f="label" value="${esc(it.label)}" maxlength="60" placeholder="Ex. Zone contrôlée" /></label>`);
    } else if (it.type === 'text') {
      f.push(`<label class="field"><span>Texte</span><input class="input" data-f="text" value="${esc(it.text)}" maxlength="120" id="text-input" /></label>`);
      f.push(`<div class="field"><span>Couleur</span>${swatchField(it.color)}</div>`);
    } else if (it.type === 'ink') {
      f.push(`<div class="field"><span>Couleur</span>${swatchField(it.color)}</div>`);
      f.push(`<div class="field"><span>Épaisseur</span>${seg('w', [[2, 'Fin'], [4, 'Moyen'], [7, 'Épais']], it.w)}</div>`);
    }
    return `<div class="ins-sec"><h4>${head}</h4>${f.join('')}
      <div class="ins-actions"><button class="btn btn-sm" data-act="dup">Dupliquer</button><button class="btn btn-sm btn-danger" data-act="del">Supprimer</button></div></div>`;
  }
  const swatchField = (v) => `<span class="swatches">${INKS.map((c) => `<button class="sw${v === c.id ? ' active' : ''}" style="--c:${c.color}" data-f="color" data-val="${c.id}" title="${c.label}"></button>`).join('')}</span>`;

  function renderAll() {
    renderLibrary();
    renderHead();
    renderTools();
    renderBoard();
    renderStepsBar();
    renderInspector();
    layoutBoard();
  }

  // ───────── Coordonnées ─────────
  function toWorld(e) {
    const svg = board();
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform($('#world').getScreenCTM().inverse());
    return [SM.round(p.x), SM.round(p.y)];
  }
  const clampView = (v) => {
    const w = SM.clamp(v.w, 120, SIZE);
    return { w, x: SM.clamp(v.x, 0, SIZE - w), y: SM.clamp(v.y, 0, SIZE - w) };
  };
  function zoomAt(factor, wx, wy) {
    const v = state.view;
    const w = SM.clamp(v.w * factor, 120, SIZE);
    const k = w / v.w;
    state.view = clampView({ w, x: wx - (wx - v.x) * k, y: wy - (wy - v.y) * k });
    applyView();
    renderOverlay();
  }

  // ───────── Interactions sur le tableau ─────────
  let drag = null;

  function itemAt(e) {
    const g = e.target.closest && e.target.closest('[data-id]');
    return g ? itemById(g.dataset.id) : null;
  }
  function attachTarget(x, y, exceptId) {
    // Pion ou vague le plus proche sous le point (pour accrocher une flèche)
    let best = null;
    let bd = 30;
    for (const it of step().items) {
      if (it.id === exceptId || (it.type !== 'champ' && it.type !== 'wave')) continue;
      const d = Math.hypot(it.x - x, it.y - y);
      if (d < bd) {
        bd = d;
        best = it;
      }
    }
    return best;
  }

  function onPointerDown(e) {
    if (state.anim || !cur()) return;
    closeMenus();
    const p = toWorld(e);
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      startPan(e);
      return;
    }
    if (e.button !== 0) return;
    capture(e);
    const tool = state.tool;

    if (tool === 'place' && state.place) {
      const it = state.place.make(p[0], p[1]);
      mutate((sc, s) => s.items.push(it));
      state.selected = new Set([it.id]);
      if (!e.shiftKey) setTool('select');
      renderAll();
      return;
    }
    if (tool === 'select') {
      const h = e.target.closest('[data-handle]');
      if (h) {
        const it = selectedItems()[0];
        drag = { kind: 'handle', handle: h.dataset.handle, id: it.id, start: p, moved: false };
        return;
      }
      const it = itemAt(e);
      if (it) {
        if (e.shiftKey) {
          if (state.selected.has(it.id)) state.selected.delete(it.id);
          else state.selected.add(it.id);
          renderOverlay();
          renderItems();
          renderInspector();
          return;
        }
        if (!state.selected.has(it.id)) {
          state.selected = new Set([it.id]);
          renderItems();
          renderInspector();
        }
        drag = { kind: 'move', start: p, last: p, moved: false };
        return;
      }
      const st = e.target.closest('[data-struct]');
      if (st) {
        const id = st.dataset.struct;
        mutate((sc, s) => {
          const d = new Set(s.down || []);
          if (d.has(id)) d.delete(id);
          else d.add(id);
          s.down = [...d];
        }, { render: 'board' });
        renderInspector();
        return;
      }
      if (state.selected.size) {
        state.selected.clear();
        renderItems();
        renderInspector();
      }
      startPan(e);
      return;
    }
    if (tool === 'arrow') {
      const from = attachTarget(p[0], p[1]);
      drag = { kind: 'arrow', from: from ? from.id : null, start: from ? [from.x, from.y] : p, end: p, color: arrowColorFor(from) };
      return;
    }
    if (tool === 'zone') {
      drag = { kind: 'zone', start: p, r: 0 };
      return;
    }
    if (tool === 'text') {
      const it = SM.text(p[0], p[1], 'Texte', state.opts.textColor);
      mutate((sc, s) => s.items.push(it));
      state.selected = new Set([it.id]);
      setTool('select');
      renderInspector();
      const input = $('#text-input');
      if (input) {
        input.focus();
        input.select();
      }
      return;
    }
    if (tool === 'ink') {
      drag = { kind: 'ink', points: [p] };
      return;
    }
    if (tool === 'eraser') {
      drag = { kind: 'erase', erased: new Set() };
      eraseAt(e);
    }
  }
  function arrowColorFor(from) {
    const c = state.opts.arrowColor;
    if (c !== 'auto') return c;
    if (from && from.team) return from.team === 'red' ? 'red' : 'blue';
    return 'white';
  }
  function startPan(e) {
    if (state.view.w >= SIZE - 0.5) return;
    const r = board().getBoundingClientRect();
    drag = { kind: 'pan', cx: e.clientX, cy: e.clientY, view: { ...state.view }, scale: state.view.w / r.width };
    board().classList.add('panning');
    capture(e);
  }
  function capture(e) {
    try {
      board().setPointerCapture(e.pointerId);
    } catch {
      /* pointeur déjà relâché */
    }
  }
  function eraseAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const g = el && el.closest && el.closest('#l-items [data-id]');
    if (!g || drag.erased.has(g.dataset.id)) return;
    drag.erased.add(g.dataset.id);
    const id = g.dataset.id;
    mutate((sc, s) => removeItems(s, [id]), { history: drag.erased.size === 1, render: 'board' });
  }
  function removeItems(s, ids) {
    const set = new Set(ids);
    s.items = s.items.filter((i) => !set.has(i.id));
    // Une flèche accrochée à un pion supprimé reste, décrochée
    for (const a of s.items) if (a.type === 'arrow' && a.from && set.has(a.from)) a.from = null;
    ids.forEach((id) => state.selected.delete(id));
  }

  function onPointerMove(e) {
    if (!drag) return;
    if (drag.kind === 'pan') {
      const sign = state.flip ? -1 : 1;
      state.view = clampView({ w: drag.view.w, x: drag.view.x - sign * (e.clientX - drag.cx) * drag.scale, y: drag.view.y - sign * (e.clientY - drag.cy) * drag.scale });
      applyView();
      return;
    }
    const p = toWorld(e);
    if (drag.kind === 'move') {
      const dx = p[0] - drag.last[0];
      const dy = p[1] - drag.last[1];
      if (!drag.moved && Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) < 2) return;
      if (!drag.moved) {
        pushHistory();
        drag.moved = true;
        board().classList.add('dragging');
      }
      drag.last = p;
      const s = step();
      for (const it of s.items) {
        if (!state.selected.has(it.id)) continue;
        if (SM.MOVABLE.has(it.type)) {
          it.x = SM.round(it.x + dx);
          it.y = SM.round(it.y + dy);
        } else if (it.type === 'arrow') {
          if (!it.from) {
            it.x1 += dx;
            it.y1 += dy;
          }
          it.x2 += dx;
          it.y2 += dy;
          if (it.cx != null) {
            it.cx += dx;
            it.cy += dy;
          }
        } else if (it.type === 'ink') {
          it.points = it.points.map(([x, y]) => [x + dx, y + dy]);
        }
      }
      renderItems();
      return;
    }
    if (drag.kind === 'handle') {
      const it = itemById(drag.id);
      if (!it) return;
      if (!drag.moved) {
        pushHistory();
        drag.moved = true;
      }
      const s = step();
      if (drag.handle === 'r') it.r = SM.round(SM.clamp(Math.hypot(p[0] - it.x, p[1] - it.y), 12, 400));
      else if (drag.handle === 'p2') [it.x2, it.y2] = p;
      else if (drag.handle === 'p1') [it.x1, it.y1] = p;
      else if (drag.handle === 'c') {
        const p0 = SM.arrowStart(it, s.items);
        it.cx = SM.round(2 * p[0] - (p0[0] + it.x2) / 2);
        it.cy = SM.round(2 * p[1] - (p0[1] + it.y2) / 2);
      }
      renderItems();
      return;
    }
    if (drag.kind === 'arrow') {
      drag.end = p;
      const tmp = SM.arrow(drag.start[0], drag.start[1], p[0], p[1], state.opts.arrowStyle, drag.color);
      preview = `<g opacity=".8" pointer-events="none">${SR.itemsSVG([tmp], {})}</g>`;
      renderOverlay();
      return;
    }
    if (drag.kind === 'zone') {
      drag.r = Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]);
      const tmp = SM.zone(drag.start[0], drag.start[1], Math.max(drag.r, 4), state.opts.zoneColor);
      preview = `<g pointer-events="none">${SR.itemsSVG([tmp], {})}</g>`;
      renderOverlay();
      return;
    }
    if (drag.kind === 'ink') {
      const last = drag.points[drag.points.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 2.5 * (state.view.w / SIZE)) return;
      drag.points.push(p);
      preview = `<g pointer-events="none">${SR.itemsSVG([SM.ink(drag.points, state.opts.inkColor, state.opts.inkW)], {})}</g>`;
      renderOverlay();
      return;
    }
    if (drag.kind === 'erase' && e.buttons) eraseAt(e);
  }

  function onPointerUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    board().classList.remove('dragging', 'panning');
    preview = '';
    if (d.kind === 'move' || d.kind === 'handle') {
      if (d.moved) {
        if (d.kind === 'handle' && (d.handle === 'p1' || d.handle === 'p2')) {
          // Un bout de flèche lâché sur un pion s'y accroche (le départ seulement)
          const it = itemById(d.id);
          if (it && d.handle === 'p1') {
            const t = attachTarget(it.x1, it.y1);
            if (t) it.from = t.id;
          }
        }
        scheduleSave();
        renderAll();
      }
      return;
    }
    if (d.kind === 'arrow') {
      const [x2, y2] = d.end;
      if (Math.hypot(x2 - d.start[0], y2 - d.start[1]) > 18) {
        const it = SM.arrow(d.start[0], d.start[1], x2, y2, state.opts.arrowStyle, d.color, { from: d.from });
        mutate((sc, s) => s.items.push(it));
      } else renderOverlay();
      return;
    }
    if (d.kind === 'zone') {
      const r = d.r > 12 ? d.r : 60;
      const it = SM.zone(d.start[0], d.start[1], SM.round(r), state.opts.zoneColor);
      mutate((sc, s) => s.items.push(it));
      return;
    }
    if (d.kind === 'ink') {
      if (d.points.length > 1) {
        const it = SM.ink(simplify(d.points, 1.2), state.opts.inkColor, state.opts.inkW);
        mutate((sc, s) => s.items.push(it));
      } else renderOverlay();
      return;
    }
    if (d.kind === 'erase') {
      renderAll();
      return;
    }
    if (d.kind === 'pan') renderOverlay();
    void e;
  }

  // Simplification d'un tracé (Ramer–Douglas–Peucker)
  function simplify(pts, eps) {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    let idx = 0;
    let max = 0;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const d = Math.abs((b[1] - a[1]) * p[0] - (b[0] - a[0]) * p[1] + b[0] * a[1] - b[1] * a[0]) / L;
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (max > eps) return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
    return [a, b];
  }

  function onWheel(e) {
    if (!cur() || state.anim) return;
    e.preventDefault();
    const p = toWorld(e);
    zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p[0], p[1]);
  }

  // ───────── Glisser une pièce depuis la palette ─────────
  let chipDrag = null;
  function onChipDown(e) {
    const c = e.target.closest('.chip');
    if (!c || e.button !== 0) return;
    e.preventDefault();
    chipDrag = { key: c.dataset.preset, x: e.clientX, y: e.clientY, ghost: null };
  }
  function onChipMove(e) {
    if (!chipDrag) return;
    if (!chipDrag.ghost) {
      if (Math.hypot(e.clientX - chipDrag.x, e.clientY - chipDrag.y) < 5) return;
      const g = document.createElement('div');
      g.className = 'drag-ghost';
      g.innerHTML = presetSVG(chipDrag.key);
      document.body.appendChild(g);
      chipDrag.ghost = g;
    }
    chipDrag.ghost.style.left = `${e.clientX}px`;
    chipDrag.ghost.style.top = `${e.clientY}px`;
  }
  function onChipUp(e) {
    if (!chipDrag) return;
    const d = chipDrag;
    chipDrag = null;
    if (!d.ghost) {
      // Simple clic : on « arme » la pièce, le clic suivant sur la carte la pose
      const armed = state.tool === 'place' && state.place && state.place.key === d.key;
      if (armed) setTool('select');
      else {
        state.place = PRESETS[d.key];
        setTool('place');
      }
      return;
    }
    d.ghost.remove();
    const r = board().getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    const p = toWorld(e);
    const it = PRESETS[d.key].make(p[0], p[1]);
    mutate((sc, s) => s.items.push(it));
    state.selected = new Set([it.id]);
    renderAll();
  }

  // ───────── Actions sur la sélection ─────────
  function deleteSelected() {
    if (!state.selected.size) return;
    const ids = [...state.selected];
    mutate((sc, s) => removeItems(s, ids));
  }
  function cloneItems(items, offset) {
    const map = new Map();
    const out = items.map((i) => {
      const c = SM.clone(i);
      c.id = SM.uid(i.type[0]);
      map.set(i.id, c.id);
      return c;
    });
    for (const c of out) {
      if (offset) {
        if (SM.MOVABLE.has(c.type)) {
          c.x += offset;
          c.y += offset;
        } else if (c.type === 'arrow') {
          c.x1 += offset;
          c.y1 += offset;
          c.x2 += offset;
          c.y2 += offset;
          if (c.cx != null) {
            c.cx += offset;
            c.cy += offset;
          }
        } else if (c.type === 'ink') c.points = c.points.map(([x, y]) => [x + offset, y + offset]);
      }
      if (c.type === 'arrow' && c.from) c.from = map.get(c.from) || null;
    }
    return out;
  }
  function duplicateSelected() {
    const items = selectedItems();
    if (!items.length) return;
    const copies = cloneItems(items, 24);
    mutate((sc, s) => s.items.push(...copies));
    state.selected = new Set(copies.map((c) => c.id));
    renderAll();
  }
  function toggleDead() {
    const champs = selectedItems().filter((i) => i.type === 'champ');
    if (!champs.length) return;
    const dead = !champs.every((c) => c.dead);
    mutate((sc, s) => s.items.forEach((i) => state.selected.has(i.id) && i.type === 'champ' && (i.dead = dead)));
  }
  function copySelection() {
    const items = selectedItems();
    if (!items.length) return;
    state.clipboard = SM.clone(items);
    toast(`${plural(items.length, 'élément copié', 'éléments copiés')} : colle-les dans une autre étape avec Ctrl+V.`);
  }
  function paste() {
    if (!state.clipboard || !cur()) return;
    const s = step();
    const existing = new Set(s.items.map((i) => i.id));
    // Un pion absent de l'étape garde son id : il reste animable d'une étape à l'autre
    const keep = state.clipboard.filter((i) => !existing.has(i.id) && i.type !== 'arrow');
    const fresh = cloneItems(state.clipboard.filter((i) => existing.has(i.id) || i.type === 'arrow'), keep.length ? 0 : 24);
    const all = [...SM.clone(keep), ...fresh];
    mutate((sc, st) => st.items.push(...all));
    state.selected = new Set(all.map((i) => i.id));
    renderAll();
  }
  function placeLanes() {
    const s = step();
    const have = new Set(s.items.filter((i) => i.type === 'champ').map((i) => `${i.team}-${i.role}`));
    // Chaque équipe derrière sa première tour (la symétrie de la carte échange top et bot)
    const P = {
      blue: { top: [82, 318], jungle: [256, 525], mid: [440, 560], adc: [688, 910], support: [650, 903] },
      red: { top: [318, 82], jungle: [744, 475], mid: [560, 440], adc: [910, 688], support: [903, 650] },
    };
    const add = [];
    for (const team of ['blue', 'red']) {
      for (const r of ROLES) {
        if (have.has(`${team}-${r.id}`)) continue;
        const p = P[team][r.id];
        add.push(SM.champ(team, r.id, p[0], p[1]));
      }
    }
    if (!add.length) return toast('Les 10 pions sont déjà sur la carte.');
    mutate((sc, st) => st.items.push(...add));
  }

  // ───────── Étapes ─────────
  function goToStep(i, { animate = true } = {}) {
    const sc = cur();
    if (!sc) return;
    const target = SM.clamp(i, 0, sc.steps.length - 1);
    if (target === state.stepIndex && !state.anim) return;
    stopAnim();
    const from = sc.steps[state.stepIndex];
    const to = sc.steps[target];
    state.selected.clear();
    if (animate && Math.abs(target - state.stepIndex) === 1 && state.settings.speed > 0) {
      return runAnim(from, to, target);
    }
    state.stepIndex = target;
    if (from.camera || to.camera) state.view = to.camera ? { ...to.camera } : { ...FULL };
    renderAll();
    return Promise.resolve();
  }
  function runAnim(from, to, target) {
    return new Promise((resolve) => {
      const dur = state.settings.speed;
      const t0 = performance.now();
      const camMoves = from.camera || to.camera;
      board().classList.add('animating');
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const fr = SM.interpolate(from, to, t);
        if (camMoves) {
          state.view = clampView(fr.camera || { ...FULL });
          applyView();
        }
        renderItems(fr);
        if (t < 1) state.anim.raf = requestAnimationFrame(tick);
        else finish();
      };
      // Fenêtre réduite : le navigateur suspend les images, on termine quand même à l'heure
      const finish = () => {
        if (!state.anim || state.anim.resolve !== resolve) return;
        cancelAnimationFrame(state.anim.raf);
        clearTimeout(state.anim.guard);
        state.anim = null;
        board().classList.remove('animating');
        state.stepIndex = target;
        if (camMoves) state.view = to.camera ? { ...to.camera } : { ...FULL };
        renderAll();
        resolve();
      };
      state.stepIndex = target; // la barre des étapes suit tout de suite
      renderStepsBar();
      renderCaption();
      renderInspector();
      state.anim = { raf: requestAnimationFrame(tick), resolve, guard: setTimeout(finish, dur + 300) };
    });
  }
  function stopAnim() {
    if (!state.anim) return;
    cancelAnimationFrame(state.anim.raf);
    clearTimeout(state.anim.guard);
    const r = state.anim.resolve;
    state.anim = null;
    board().classList.remove('animating');
    renderAll();
    if (r) r();
  }
  async function play() {
    const sc = cur();
    if (!sc) return;
    if (state.playing) {
      state.playing = false;
      renderStepsBar();
      return;
    }
    state.playing = true;
    if (state.stepIndex >= sc.steps.length - 1) await goToStep(0, { animate: false });
    renderStepsBar();
    while (state.playing && state.stepIndex < cur().steps.length - 1) {
      await sleep(Math.max(900, state.settings.speed * 1.4));
      if (!state.playing) break;
      await goToStep(state.stepIndex + 1);
    }
    state.playing = false;
    renderStepsBar();
  }
  function addStep() {
    const sc = cur();
    if (!sc) return;
    const from = step();
    const ns = SM.nextStep(from, state.stepIndex + 1);
    ns.title = `Étape ${state.stepIndex + 2}`;
    ns.camera = from.camera ? { ...from.camera } : null;
    mutate((s) => s.steps.splice(state.stepIndex + 1, 0, ns), { render: 'none' });
    const moved = from.items.some((i) => i.type === 'arrow' && i.style === 'move' && i.from);
    goToStep(state.stepIndex + 1, { animate: moved });
    setTimeout(() => {
      const f = $('[data-step-f="title"]');
      if (f && !state.present) {
        f.focus();
        f.select();
      }
    }, moved ? state.settings.speed + 30 : 30);
  }
  function duplicateStep() {
    const s = SM.clone(step());
    s.id = SM.uid('s');
    s.title = `${s.title} (copie)`;
    mutate((sc) => sc.steps.splice(state.stepIndex + 1, 0, s), { render: 'none' });
    goToStep(state.stepIndex + 1, { animate: false });
  }
  async function deleteStep(i = state.stepIndex) {
    const sc = cur();
    if (!sc || sc.steps.length < 2) return;
    const s = sc.steps[i];
    if ((s.items.length || s.note) && !(await confirmBox(`Supprimer l'étape ${i + 1} « ${s.title} » ?`, 'Supprimer'))) return;
    mutate((x) => x.steps.splice(i, 1), { render: 'none' });
    state.stepIndex = Math.min(state.stepIndex, cur().steps.length - 1);
    renderAll();
  }
  function moveStep(from, to) {
    const sc = cur();
    if (!sc || from === to || to < 0 || to >= sc.steps.length) return;
    mutate((x) => {
      const [s] = x.steps.splice(from, 1);
      x.steps.splice(to, 0, s);
    }, { render: 'none' });
    state.stepIndex = to;
    renderAll();
  }

  // ───────── Présentation ─────────
  function setPresent(on) {
    stopAnim();
    state.present = on;
    state.playing = false;
    document.body.classList.toggle('present', on);
    state.selected.clear();
    if (on) setTool('select');
    api.setFullscreen(on);
    renderAll();
    setTimeout(layoutBoard, 250);
  }

  // ───────── Images ─────────
  function captureRect() {
    const svg = board().getBoundingClientRect();
    const cap = $('#caption').getBoundingClientRect();
    const bottom = Math.max(svg.bottom, cap.bottom);
    return { x: svg.left, y: svg.top, width: svg.width, height: bottom - svg.top };
  }
  async function withCapture(fn) {
    const sel = state.selected;
    state.selected = new Set();
    state.capturing = true;
    document.body.classList.add('capturing');
    renderItems();
    layoutBoard();
    await nextFrame();
    try {
      return await fn();
    } finally {
      document.body.classList.remove('capturing');
      state.capturing = false;
      state.selected = sel;
      renderItems();
      layoutBoard();
    }
  }
  async function imageAction(kind) {
    const sc = cur();
    if (!sc) return;
    if (kind === 'copy') {
      const r = await withCapture(() => api.copyImage(captureRect()));
      toast(r.ok ? "Image de l'étape copiée : colle-la dans Discord avec Ctrl+V." : r.error, r.ok ? 3400 : 6000);
    } else if (kind === 'save') {
      const r = await withCapture(() => api.saveImage({ rect: captureRect(), name: `${sc.name} - ${state.stepIndex + 1}` }));
      if (r.ok) toast('Image enregistrée.');
    } else if (kind === 'all') {
      const dir = await api.pickFolder();
      if (!dir) return;
      const keep = { i: state.stepIndex, view: { ...state.view } };
      await withCapture(async () => {
        for (let i = 0; i < sc.steps.length; i++) {
          state.stepIndex = i;
          const s = step();
          state.view = s.camera ? { ...s.camera } : { ...FULL };
          applyView();
          renderItems();
          renderCaption();
          await nextFrame();
          await api.saveImageTo({ rect: captureRect(), dir, name: `${sc.name} - ${String(i + 1).padStart(2, '0')} - ${s.title}` });
        }
      });
      state.stepIndex = keep.i;
      state.view = keep.view;
      renderAll();
      toast(`${plural(sc.steps.length, 'image enregistrée', 'images enregistrées')}.`);
      api.openFolder(dir);
    }
  }

  // ───────── Modales ─────────
  function openModal(html) {
    const m = $('#modal');
    m.innerHTML = html;
    m.classList.remove('hidden');
    const f = m.querySelector('input, select, textarea');
    if (f) f.focus();
  }
  function closeModal() {
    $('#modal').classList.add('hidden');
    $('#modal').innerHTML = '';
  }
  function confirmBox(msg, ok = 'Confirmer') {
    return new Promise((resolve) => {
      openModal(`<div class="modal-card narrow"><h3>Confirmer</h3><p>${esc(msg)}</p><div class="modal-actions"><button class="btn btn-ghost" data-m="no">Annuler</button><button class="btn btn-primary" data-m="yes">${esc(ok)}</button></div></div>`);
      $('#modal').onclick = (e) => {
        const b = e.target.closest('[data-m]');
        if (!b && e.target.id !== 'modal') return;
        closeModal();
        $('#modal').onclick = null;
        resolve(!!b && b.dataset.m === 'yes');
      };
    });
  }

  function scenarioForm(sc) {
    const isNew = !sc;
    const v = sc || { name: '', theme: 'macro', description: '' };
    openModal(`<form class="modal-card narrow" id="sf"><h3>${isNew ? 'Nouveau scénario' : 'Infos du scénario'}</h3>
      <label class="field"><span>Nom</span><input class="input" name="name" value="${esc(v.name)}" placeholder="Ex. Setup de drake côté rouge" required maxlength="120" /></label>
      <label class="field"><span>Thème</span><select name="theme">${THEMES.map((t) => `<option value="${t.id}" ${t.id === v.theme ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
      <label class="field"><span>Description <span class="muted">(facultatif)</span></span><textarea name="description" rows="3" maxlength="1000" placeholder="Le concept en une phrase.">${esc(v.description)}</textarea></label>
      ${isNew ? `<div class="field"><span>Départ</span><div class="seg" style="display:flex"><button type="button" class="active" data-start="lanes" style="flex:1">Les 10 en lane</button><button type="button" data-start="empty" style="flex:1">Carte vide</button></div></div>` : ''}
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Annuler</button><button class="btn btn-primary">${isNew ? 'Créer' : 'Enregistrer'}</button></div></form>`);
    let start = 'lanes';
    $('#sf').addEventListener('click', (e) => {
      const b = e.target.closest('[data-start]');
      if (!b) return;
      start = b.dataset.start;
      $$('#sf [data-start]').forEach((x) => x.classList.toggle('active', x === b));
    });
    $('#sf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const patch = { name: String(fd.get('name')).trim() || 'Scénario sans nom', theme: fd.get('theme'), description: String(fd.get('description')).trim() };
      closeModal();
      if (isNew) {
        const ns = SM.scenario(patch.name, { theme: patch.theme, description: patch.description });
        state.scenarios.unshift(ns);
        await api.saveScenario(ns);
        openScenario(ns.id);
        if (start === 'lanes') {
          placeLanes();
          state.undo = [];
          renderHead();
        }
      } else {
        const target = sc.template ? ensureEditable() : sc;
        Object.assign(target, patch);
        scheduleSave();
        renderAll();
      }
    });
  }

  function settingsForm() {
    const s = state.settings;
    openModal(`<form class="modal-card narrow" id="setf"><h3>Réglages</h3>
      <label class="field"><span>Fond de carte</span><select name="mapStyle"><option value="official" ${s.mapStyle !== 'schema' ? 'selected' : ''}>Carte officielle (minimap de Riot, connexion requise)</option><option value="schema" ${s.mapStyle === 'schema' ? 'selected' : ''}>Schéma Soryna (hors ligne)</option></select></label>
      <label class="check"><input type="checkbox" name="portraits" ${s.portraits ? 'checked' : ''}/> Portraits des champions <span class="muted small">(chargés depuis Data Dragon, connexion requise)</span></label>
      <label class="check"><input type="checkbox" name="labels" ${s.labels ? 'checked' : ''}/> Noms sous les pions</label>
      <label class="check"><input type="checkbox" name="vision" ${s.vision ? 'checked' : ''}/> Vision des wards (cercle)</label>
      <label class="field"><span>Vitesse des animations</span><select name="speed">${[[1500, 'Lente'], [900, 'Normale'], [500, 'Rapide'], [0, 'Sans animation']].map(([v, l]) => `<option value="${v}" ${Number(s.speed) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="hint">Tes scénarios sont enregistrés automatiquement sur ce PC. Pour les partager, utilise <b>Exporter</b> : l'autre coach les ouvre avec <b>Données › Importer</b>.</p>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Fermer</button><button class="btn btn-primary">Enregistrer</button></div></form>`);
    $('#setf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      state.settings = await api.setSettings({ portraits: fd.has('portraits'), labels: fd.has('labels'), vision: fd.has('vision'), speed: Number(fd.get('speed')), mapStyle: fd.get('mapStyle') });
      bgKey = '';
      closeModal();
      renderAll();
    });
  }

  // ───────── Menus ─────────
  function closeMenus() {
    $$('.menu').forEach((m) => m.classList.add('hidden'));
  }
  function contextMenu(x, y, entries) {
    const m = $('#ctx');
    m.innerHTML = entries.map((e) => (e === '-' ? '<hr />' : `<button data-ctx="${e[0]}" class="${e[2] || ''}">${esc(e[1])}</button>`)).join('');
    m.classList.remove('hidden');
    const r = m.getBoundingClientRect();
    m.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`;
    m.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
    return new Promise((resolve) => {
      m.onclick = (e) => {
        const b = e.target.closest('[data-ctx]');
        if (!b) return;
        m.classList.add('hidden');
        resolve(b.dataset.ctx);
      };
    });
  }
  async function scenarioMenu(id, x, y) {
    const sc = allScenarios().find((s) => s.id === id);
    if (!sc) return;
    const entries = sc.template
      ? [['copy', 'Créer ma copie'], ['export', 'Exporter…']]
      : [['info', 'Nom, thème, description…'], ['copy', 'Dupliquer'], ['export', 'Exporter…'], '-', ['del', 'Supprimer', 'danger']];
    const act = await contextMenu(x, y, entries);
    if (act === 'info') {
      if (state.currentId !== id) openScenario(id);
      scenarioForm(sc);
    } else if (act === 'copy') {
      const c = SM.duplicate(sc, sc.template ? sc.name : undefined);
      state.scenarios.unshift(c);
      await api.saveScenario(c);
      openScenario(c.id);
      toast('Copie créée dans « Mes scénarios ».');
    } else if (act === 'export') {
      const r = await api.exportScenarios([sc]);
      if (r.ok) toast('Scénario exporté.');
    } else if (act === 'del') {
      if (!(await confirmBox(`Supprimer « ${sc.name} » ? Cette action est définitive (exporte-le avant si besoin).`, 'Supprimer'))) return;
      await api.deleteScenario(id);
      state.scenarios = state.scenarios.filter((s) => s.id !== id);
      if (state.currentId === id) openScenario((state.scenarios[0] || TEMPLATES_RO[0]).id);
      else renderLibrary();
    }
  }
  async function itemMenu(it, x, y) {
    const entries = [];
    if (it.type === 'champ') entries.push(['dead', it.dead ? 'Vivant' : 'Mort']);
    if (it.type === 'arrow' && it.cx != null) entries.push(['straight', 'Redresser']);
    entries.push(['dup', 'Dupliquer'], ['copy', 'Copier (vers une autre étape)'], '-', ['del', 'Supprimer', 'danger']);
    const act = await contextMenu(x, y, entries);
    if (act === 'dead') toggleDead();
    else if (act === 'straight') mutate((sc, s) => s.items.forEach((i) => i.id === it.id && ((i.cx = null), (i.cy = null))));
    else if (act === 'dup') duplicateSelected();
    else if (act === 'copy') copySelection();
    else if (act === 'del') deleteSelected();
  }
  async function stepMenu(i, x, y) {
    const n = cur().steps.length;
    const act = await contextMenu(x, y, [['dup', "Dupliquer l'étape"], ['left', 'Déplacer à gauche'], ['right', 'Déplacer à droite'], '-', ['del', 'Supprimer', n < 2 ? 'hidden' : 'danger']]);
    if (act === 'dup') {
      state.stepIndex = i;
      duplicateStep();
    } else if (act === 'left') moveStep(i, i - 1);
    else if (act === 'right') moveStep(i, i + 1);
    else if (act === 'del') deleteStep(i);
  }

  // ───────── Branchements ─────────
  function bind() {
    const svg = board();
    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('dblclick', (e) => {
      const it = itemAt(e);
      if (it && it.type === 'text') {
        const input = $('#text-input');
        if (input) {
          input.focus();
          input.select();
        }
      } else if (it && it.type === 'champ') {
        const input = $('[data-f="champ"]');
        if (input) input.focus();
      }
    });
    svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (state.present || state.anim) return;
      const it = itemAt(e);
      if (!it) return;
      if (!state.selected.has(it.id)) {
        state.selected = new Set([it.id]);
        renderItems();
        renderInspector();
      }
      itemMenu(it, e.clientX, e.clientY);
    });

    document.addEventListener('pointerdown', onChipDown);
    document.addEventListener('pointermove', onChipMove);
    document.addEventListener('pointerup', onChipUp);

    $('#tools').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tool]');
      if (b) setTool(b.dataset.tool);
    });
    $('#tool-opts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-opt]');
      if (!b) return;
      const v = b.dataset.val;
      state.opts[b.dataset.opt] = b.dataset.opt === 'inkW' ? Number(v) : v;
      renderToolOpts();
    });
    $('#view-ctrl').addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const v = b.dataset.v;
      const c = state.view.x + state.view.w / 2;
      const m = state.view.y + state.view.w / 2;
      if (v === 'in') zoomAt(1 / 1.3, c, m);
      else if (v === 'out') zoomAt(1.3, c, m);
      else if (v === 'fit') {
        state.view = { ...FULL };
        applyView();
        renderOverlay();
      } else if (v === 'flip') {
        state.flip = !state.flip;
        renderBoard();
        renderStepsBar();
      } else if (v === 'vision') {
        state.settings.vision = !state.settings.vision;
        api.setSettings({ vision: state.settings.vision });
        renderBoard();
      }
    });
    $('#present-nav').addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]');
      if (!b) return;
      if (b.dataset.p === 'prev') goToStep(state.stepIndex - 1);
      else if (b.dataset.p === 'next') goToStep(state.stepIndex + 1);
      else setPresent(false);
    });
    api.onFullscreen((on) => {
      if (!on && state.present) setPresent(false);
    });

    // Bibliothèque
    $('#search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderLibrary();
    });
    $('#library').addEventListener('click', (e) => {
      const m = e.target.closest('[data-sc-menu]');
      if (m) {
        e.stopPropagation();
        const r = m.getBoundingClientRect();
        scenarioMenu(m.dataset.scMenu, r.left, r.bottom + 4);
        return;
      }
      const it = e.target.closest('[data-sc]');
      if (it && it.dataset.sc !== state.currentId) openScenario(it.dataset.sc);
    });
    $('#library').addEventListener('contextmenu', (e) => {
      const it = e.target.closest('[data-sc]');
      if (!it) return;
      e.preventDefault();
      scenarioMenu(it.dataset.sc, e.clientX, e.clientY);
    });

    // En-tête
    $('#stage-head').addEventListener('click', async (e) => {
      if (e.target.closest('#sc-title')) return scenarioForm(cur());
      if (e.target.closest('#btn-undo')) return undo();
      if (e.target.closest('#btn-redo')) return redo();
      if (e.target.closest('#btn-present')) return setPresent(true);
      if (e.target.closest('#btn-export')) {
        const r = await api.exportScenarios([cur()]);
        if (r.ok) toast('Scénario exporté : envoie le fichier, il s’ouvre avec Données › Importer.');
        return;
      }
      if (e.target.closest('#btn-image')) {
        e.stopPropagation();
        const m = $('#menu-image');
        const open = m.classList.contains('hidden');
        closeMenus();
        if (open) m.classList.remove('hidden');
        return;
      }
      const im = e.target.closest('[data-img]');
      if (im) {
        closeMenus();
        imageAction(im.dataset.img);
      }
    });

    // Étapes
    const bar = $('#steps-bar');
    bar.addEventListener('click', (e) => {
      const c = e.target.closest('[data-step]');
      if (c) return goToStep(Number(c.dataset.step));
      const b = e.target.closest('[data-st]');
      if (!b) return;
      const a = b.dataset.st;
      if (a === 'prev') goToStep(state.stepIndex - 1);
      else if (a === 'next') goToStep(state.stepIndex + 1);
      else if (a === 'play') play();
      else if (a === 'add') addStep();
    });
    bar.addEventListener('contextmenu', (e) => {
      const c = e.target.closest('[data-step]');
      if (!c || cur().template) return;
      e.preventDefault();
      stepMenu(Number(c.dataset.step), e.clientX, e.clientY);
    });
    // Réordonner les étapes par glisser-déposer
    let dragStep = null;
    bar.addEventListener('dragstart', (e) => {
      const c = e.target.closest('[data-step]');
      if (!c) return;
      dragStep = Number(c.dataset.step);
      e.dataTransfer.effectAllowed = 'move';
    });
    bar.addEventListener('dragover', (e) => {
      const c = e.target.closest('[data-step]');
      if (dragStep == null || !c) return;
      e.preventDefault();
      const r = c.getBoundingClientRect();
      $$('.st-card', bar).forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      c.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
    });
    bar.addEventListener('drop', (e) => {
      const c = e.target.closest('[data-step]');
      if (dragStep == null || !c) return;
      e.preventDefault();
      const r = c.getBoundingClientRect();
      let to = Number(c.dataset.step) + (e.clientX < r.left + r.width / 2 ? 0 : 1);
      if (to > dragStep) to -= 1;
      const from = dragStep;
      dragStep = null;
      moveStep(from, to);
    });
    bar.addEventListener('dragend', () => {
      dragStep = null;
      $$('.st-card', bar).forEach((x) => x.classList.remove('drop-before', 'drop-after'));
    });

    // Inspecteur
    const ins = $('#inspector');
    ins.addEventListener('click', (e) => {
      const wt = e.target.closest('[data-wt]');
      if (wt) {
        wardTeam = wt.dataset.wt;
        renderInspector();
        return;
      }
      const f = e.target.closest('button[data-f]');
      if (f) return setField(f.dataset.f, f.dataset.val);
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const act = a.dataset.act;
      if (act === 'del') deleteSelected();
      else if (act === 'dup') duplicateSelected();
      else if (act === 'dead') toggleDead();
      else if (act === 'lanes') placeLanes();
      else if (act === 'clear') {
        if (!step().items.length) return;
        mutate((sc, s) => {
          s.items = [];
        });
        state.selected.clear();
        renderAll();
      } else if (act === 'straight') mutate((sc, s) => selectedItems().forEach((i) => ((i.cx = null), (i.cy = null))));
      else if (act === 'detach') {
        mutate(() => {
          for (const i of selectedItems()) {
            if (i.type !== 'arrow' || !i.from) continue;
            const p = SM.arrowStart(i, step().items);
            [i.x1, i.y1] = [p[0] + 26, p[1]];
            i.from = null;
          }
        });
      } else if (act === 'cam') mutate((sc, s) => (s.camera = state.view.w >= SIZE - 0.5 ? null : { ...state.view }));
      else if (act === 'uncam') mutate((sc, s) => (s.camera = null));
      else if (act === 'step-dup') duplicateStep();
      else if (act === 'step-del') deleteStep();
      else if (act === 'rebuild') mutate((sc, s) => (s.down = []));
    });
    // Champs texte : un seul point d'historique par saisie
    ins.addEventListener('focusin', (e) => {
      if (e.target.matches('input[data-f], textarea[data-f], input[data-step-f], textarea[data-step-f]') && cur()) {
        e.target._hist = false;
      }
    });
    ins.addEventListener('input', (e) => {
      const t = e.target;
      if (!t.matches('[data-f], [data-step-f]')) return;
      const first = !t._hist;
      t._hist = true;
      if (t.dataset.stepF) {
        mutate((sc, s) => (s[t.dataset.stepF] = t.value), { history: first, render: 'none' });
        renderStepsBar();
        renderCaption();
        return;
      }
      if (t.type === 'checkbox') return;
      setField(t.dataset.f, t.value, { history: first, live: true });
    });
    ins.addEventListener('change', (e) => {
      const t = e.target;
      if (t.type === 'checkbox' && t.dataset.f) setField(t.dataset.f, t.checked);
      if (t.dataset.f === 'champ') renderInspector();
    });

    // Barre du haut
    $('#btn-new').addEventListener('click', () => scenarioForm(null));
    $('#btn-settings').addEventListener('click', settingsForm);
    $('#btn-sidebar').addEventListener('click', () => {
      state.settings.sidebar = !state.settings.sidebar;
      document.body.classList.toggle('no-sidebar', !state.settings.sidebar);
      api.setSettings({ sidebar: state.settings.sidebar });
      layoutBoard();
    });
    $('#btn-data').addEventListener('click', (e) => {
      e.stopPropagation();
      const m = $('#menu-data');
      const open = m.classList.contains('hidden');
      closeMenus();
      if (open) m.classList.remove('hidden');
    });
    $('#menu-data').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      closeMenus();
      if (b.dataset.act === 'import') {
        const r = await api.importScenarios();
        if (r.ok) {
          state.scenarios = await api.listScenarios();
          toast(`${plural(r.scenarios.length, 'scénario importé', 'scénarios importés')}.`);
          if (r.scenarios[0]) openScenario(r.scenarios[0].id);
        } else if (r.error) toast(r.error, 6000);
      } else if (b.dataset.act === 'export-all') {
        if (!state.scenarios.length) return toast("Tu n'as pas encore de scénario à toi.");
        const r = await api.exportScenarios(state.scenarios);
        if (r.ok) toast(`${plural(state.scenarios.length, 'scénario exporté', 'scénarios exportés')}.`);
      } else if (b.dataset.act === 'folder') api.openDataFolder();
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu') && !e.target.closest('.menu-wrap')) closeMenus();
    });
    $('#modal').addEventListener('mousedown', (e) => {
      if (e.target.id === 'modal' && !$('#modal').onclick) closeModal();
      if (e.target.closest('[data-close]')) closeModal();
    });

    document.addEventListener('keydown', onKey);
    new ResizeObserver(() => layoutBoard()).observe($('#board-wrap'));
  }

  function setField(field, raw, { history = true, live = false } = {}) {
    const items = selectedItems();
    if (!items.length) return;
    mutate(() => {
      for (const it of items) {
        let v = raw;
        if (field === 'size' || field === 'w' || field === 'r') v = Number(raw);
        if (field === 'champ') {
          const id = CHAMP_BY_NAME.get(norm(raw));
          if (!id && raw.trim()) continue;
          v = id || '';
        }
        if (field === 'team' && !(it.type === 'champ' || it.type === 'wave' || it.type === 'ward')) continue;
        if (field === 'team' && it.type === 'champ') {
          // Les flèches accrochées gardent la couleur de leur pion
          for (const a of step().items) if (a.type === 'arrow' && a.from === it.id && (a.color === 'blue' || a.color === 'red')) a.color = v === 'red' ? 'red' : 'blue';
        }
        it[field] = v;
      }
    }, { history, render: live ? 'board' : 'all' });
  }

  const typing = (e) => e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
  function onKey(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'F5') {
      e.preventDefault();
      return setPresent(!state.present);
    }
    if (!$('#modal').classList.contains('hidden')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (e.key === 'Escape') {
      if (typing(e)) return e.target.blur();
      if (state.present) return setPresent(false);
      closeMenus();
      if (drag) {
        drag = null;
        preview = '';
      }
      if (state.tool !== 'select') return setTool('select');
      state.selected.clear();
      renderItems();
      renderInspector();
      return;
    }
    if (typing(e)) {
      if (ctrl && e.key === 'Enter') {
        e.preventDefault();
        addStep();
      }
      return;
    }
    if (state.present) {
      if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) {
        e.preventDefault();
        goToStep(state.stepIndex + 1);
      } else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) {
        e.preventDefault();
        goToStep(state.stepIndex - 1);
      } else if (e.key === 'Home') goToStep(0, { animate: false });
      return;
    }
    const k = e.key.toLowerCase();
    if (ctrl && k === 'z' && !e.shiftKey) return e.preventDefault(), undo();
    if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) return e.preventDefault(), redo();
    if (ctrl && k === 'd') return e.preventDefault(), duplicateSelected();
    if (ctrl && k === 'c') return copySelection();
    if (ctrl && k === 'v') return paste();
    if (ctrl && k === 'a') {
      e.preventDefault();
      state.selected = new Set(step().items.map((i) => i.id));
      renderItems();
      renderInspector();
      return;
    }
    if (ctrl && e.key === 'Enter') return e.preventDefault(), addStep();
    if (ctrl) return;
    if (e.key === 'Delete' || e.key === 'Backspace') return e.preventDefault(), deleteSelected();
    if (e.key === ' ') return e.preventDefault(), play();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (state.selected.size) {
        const d = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        const [sx, sy] = state.flip ? [-dx, -dy] : [dx, dy];
        mutate(() => selectedItems().forEach((it) => {
          if (SM.MOVABLE.has(it.type)) {
            it.x += sx;
            it.y += sy;
          }
        }), { render: 'board' });
        return;
      }
      if (e.key === 'ArrowLeft') goToStep(state.stepIndex - 1);
      if (e.key === 'ArrowRight') goToStep(state.stepIndex + 1);
      return;
    }
    if (e.key === 'PageDown') return goToStep(state.stepIndex + 1);
    if (e.key === 'PageUp') return goToStep(state.stepIndex - 1);
    const tools = { v: 'select', f: 'arrow', z: 'zone', t: 'text', d: 'ink', e: 'eraser' };
    if (tools[k]) return setTool(tools[k]);
    if (k === 'k') return toggleDead();
  }

  // Hors ligne, la minimap de Riot ne se charge pas : on bascule sur le schéma
  function checkOfficialMap() {
    const img = new Image();
    img.onload = () => {
      state.mapOk = true;
      bgKey = '';
      renderBoard();
      renderStepsBar();
    };
    img.onerror = () => {
      state.mapOk = false;
      bgKey = '';
      renderBoard();
      renderStepsBar();
      if (state.settings.mapStyle !== 'schema') toast('Carte officielle indisponible (hors ligne ?) : affichage du schéma Soryna.', 5000);
    };
    img.src = RIFT.OFFICIAL_MAP;
  }

  // ───────── Démarrage ─────────
  async function init() {
    $('#champ-list').innerHTML = CHAMPIONS.map(([, name]) => `<option value="${esc(name)}"></option>`).join('');
    const [list, settings, info] = await Promise.all([api.listScenarios(), api.getSettings(), api.info()]);
    state.scenarios = list.map(SM.normalizeScenario).filter(Boolean);
    state.settings = { ...state.settings, ...settings };
    document.body.classList.toggle('no-sidebar', state.settings.sidebar === false);
    $('#app-version').textContent = `v${info.version}`;
    bind();
    const first = state.scenarios.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0] || TEMPLATES_RO[0];
    openScenario(first.id);
    checkOfficialMap();
  }
  init();
})();
