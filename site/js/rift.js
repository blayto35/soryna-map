// Carte schématique de la Faille de l'invocateur, sur une grille de 1000 × 1000.
// Bleu en bas à gauche, rouge en haut à droite. Le côté rouge est le symétrique du bleu par rapport au centre.
// Partagé par l'appli et le site : aucune dépendance, sortie en texte SVG.
(function (root) {
  const SIZE = 1000;
  const mirror = ([x, y]) => [SIZE - x, SIZE - y];

  const COLORS = {
    wall: '#0d0d14',
    ground: '#191924',
    groundEdge: '#2a2a39',
    lane: '#22222f',
    river: '#132331',
    riverEdge: '#1d3446',
    brush: '#1a2c25',
    brushEdge: '#25433a',
    camp: '#2f2f40',
    label: '#6f6e80',
    blue: '#4f9dff',
    red: '#ff5a6a',
    down: '#3a3a48',
  };

  // ── Côté bleu (le rouge s'en déduit) ──
  const BLUE = {
    fountain: [34, 966],
    base: { c: [30, 970], r: 245 },
    nexus: [96, 904],
    structures: [
      // id, type, lane, position
      ['top-1', 'tower', 'top', [80, 290]],
      ['top-2', 'tower', 'top', [80, 535]],
      ['top-3', 'tower', 'top', [80, 700]],
      ['top-inhib', 'inhib', 'top', [80, 752]],
      ['mid-1', 'tower', 'mid', [395, 605]],
      ['mid-2', 'tower', 'mid', [336, 664]],
      ['mid-3', 'tower', 'mid', [262, 738]],
      ['mid-inhib', 'inhib', 'mid', [224, 776]],
      ['bot-1', 'tower', 'bot', [710, 920]],
      ['bot-2', 'tower', 'bot', [465, 920]],
      ['bot-3', 'tower', 'bot', [300, 920]],
      ['bot-inhib', 'inhib', 'bot', [248, 920]],
      ['nexus-1', 'tower', 'nexus', [124, 842]],
      ['nexus-2', 'tower', 'nexus', [158, 876]],
      ['nexus', 'nexus', 'nexus', [96, 904]],
    ],
    camps: [
      ['gromp', 'Gromp', [150, 432], 'small'],
      ['blue', 'Buff bleu', [256, 472], 'buff'],
      ['wolves', 'Loups', [252, 578], 'small'],
      ['raptors', 'Corbins', [470, 632], 'small'],
      ['red', 'Buff rouge', [528, 732], 'buff'],
      ['krugs', 'Krugs', [566, 826], 'small'],
    ],
    // Chemins de la jungle : polylignes praticables
    paths: [
      [[80, 430], [150, 432], [256, 472]],
      [[256, 472], [300, 418], [345, 362]],
      [[256, 472], [252, 578]],
      [[252, 578], [318, 612], [372, 628]],
      [[252, 578], [205, 640], [160, 772]],
      [[150, 432], [150, 340], [176, 290], [215, 252]],
      [[150, 432], [142, 560], [80, 625]],
      [[470, 632], [430, 570]],
      [[470, 632], [528, 732]],
      [[470, 632], [552, 596], [598, 606]],
      [[528, 732], [566, 826]],
      [[566, 826], [600, 920]],
      [[528, 732], [420, 784], [262, 856]],
      [[528, 732], [610, 742], [655, 712]],
      [[566, 826], [672, 862], [752, 830], [796, 806]],
      [[372, 628], [430, 570]],
    ],
    clearings: [
      [[150, 432], 26], [[256, 472], 30], [[252, 578], 26], [[470, 632], 28], [[528, 732], 30], [[566, 826], 26],
      [[178, 300], 30], [[700, 838], 30],
    ],
    brushes: [
      // centre, rx, ry, rotation (degrés)
      [[176, 296], 22, 13, -55],
      [[700, 846], 22, 13, -35],
      [[300, 448], 16, 9, -50],
      [[574, 704], 16, 9, -40],
      [[360, 584], 18, 9, -45],
      [[438, 646], 18, 9, -45],
      [[56, 182], 9, 26, 0],
      [[818, 944], 26, 9, 0],
      [[226, 640], 14, 8, -60],
      [[618, 864], 14, 8, -20],
    ],
  };

  // Rivière, fosses et brushs de rivière (au centre, déjà symétriques)
  const RIVER = {
    line: [[112, 112], [230, 246], [370, 392], [500, 500], [630, 608], [770, 754], [888, 888]],
    width: 58,
    center: [[500, 500], 52],
    pits: [
      ['baron', 'Nashor', [342, 292], 42],
      ['dragon', 'Drake', [658, 708], 42],
    ],
    scuttles: [[[288, 356], 'Carapateur'], [[712, 644], 'Carapateur']],
    brushes: [
      [[402, 388], 22, 9, 45],
      [[598, 612], 22, 9, 45],
      [[250, 268], 18, 9, 45],
      [[750, 732], 18, 9, 45],
      [[468, 440], 10, 7, 45],
      [[532, 560], 10, 7, 45],
    ],
  };

  const LANES = {
    top: [[80, 780], [80, 130], [86, 100], [100, 86], [130, 80], [780, 80]],
    mid: [[210, 790], [790, 210]],
    bot: [[220, 920], [870, 920], [900, 914], [914, 900], [920, 870], [920, 220]],
  };
  const LANE_WIDTH = 50;

  // ── Positions réelles du jeu ──
  // Coordonnées en unités du jeu (0 à 14 870, origine en bas à gauche), converties sur la grille de 1000.
  // Ce sont elles qui calent les bâtiments et les camps sur la minimap officielle de Riot.
  const GAME = 14870;
  const fromGame = ([x, y]) => [Math.round((x / GAME) * SIZE * 10) / 10, Math.round((SIZE - (y / GAME) * SIZE) * 10) / 10];
  const GAME_STRUCTURES = {
    blue: {
      'top-1': [981, 10441], 'top-2': [1512, 6699], 'top-3': [1169, 4287], 'top-inhib': [1171, 3571],
      'mid-1': [5846, 6396], 'mid-2': [5048, 4812], 'mid-3': [3651, 3696], 'mid-inhib': [3203, 3208],
      'bot-1': [10504, 1029], 'bot-2': [6919, 1483], 'bot-3': [4281, 1253], 'bot-inhib': [3452, 1236],
      'nexus-1': [1748, 2270], 'nexus-2': [2177, 1807], nexus: [1551, 1659],
    },
    red: {
      'top-1': [4318, 13875], 'top-2': [7943, 13411], 'top-3': [10481, 13650], 'top-inhib': [11261, 13676],
      'mid-1': [8955, 8510], 'mid-2': [9767, 10113], 'mid-3': [11134, 11207], 'mid-inhib': [11598, 11667],
      'bot-1': [13866, 4505], 'bot-2': [13327, 8226], 'bot-3': [13624, 10572], 'bot-inhib': [13604, 11316],
      'nexus-1': [12611, 13084], 'nexus-2': [13052, 12612], nexus: [13204, 12968],
    },
  };
  const GAME_CAMPS = {
    blue: { blue: [3821, 8101], gromp: [2288, 8448], wolves: [3783, 6495], raptors: [6823, 5508], red: [7765, 4020], krugs: [8394, 2641] },
    red: { blue: [11031, 6990], gromp: [12703, 6443], wolves: [11008, 8387], raptors: [7986, 9471], red: [7101, 10900], krugs: [6317, 12146] },
  };
  const GAME_PITS = { baron: [4950, 10400], dragon: [9866, 4414] };
  const GAME_SCUTTLES = [[4400, 9600], [10500, 5100]];

  // ── Construction des listes complètes ──
  const STRUCTURES = [];
  for (const team of ['blue', 'red']) {
    for (const [id, type, lane] of BLUE.structures) {
      const [x, y] = fromGame(GAME_STRUCTURES[team][id]);
      STRUCTURES.push({ id: `${team[0]}-${id}`, team, type, lane, x, y });
    }
  }
  // Camps : positions du jeu (carte officielle) et positions du schéma (carte hors ligne)
  const CAMPS = [];
  const SCHEMA_CAMPS = [];
  for (const [id, name, pos, kind] of BLUE.camps) {
    for (const team of ['blue', 'red']) {
      const [x, y] = fromGame(GAME_CAMPS[team][id]);
      CAMPS.push({ id: `${team[0]}-${id}`, side: team, name, kind, x, y });
    }
    SCHEMA_CAMPS.push({ id: `b-${id}`, side: 'blue', name, kind, x: pos[0], y: pos[1] });
    const m = mirror(pos);
    SCHEMA_CAMPS.push({ id: `r-${id}`, side: 'red', name, kind, x: m[0], y: m[1] });
  }
  for (const [id, name, pos, r] of RIVER.pits) {
    const [x, y] = fromGame(GAME_PITS[id]);
    CAMPS.push({ id, side: 'river', name, kind: 'epic', x, y, r });
    SCHEMA_CAMPS.push({ id, side: 'river', name, kind: 'epic', x: pos[0], y: pos[1], r });
  }
  RIVER.scuttles.forEach(([pos, name], i) => {
    const [x, y] = fromGame(GAME_SCUTTLES[i]);
    CAMPS.push({ id: `scuttle-${i ? 'bot' : 'top'}`, side: 'river', name, kind: 'scuttle', x, y });
    SCHEMA_CAMPS.push({ id: `scuttle-${i ? 'bot' : 'top'}`, side: 'river', name, kind: 'scuttle', x: pos[0], y: pos[1] });
  });

  // Minimap officielle de la Faille, servie par Data Dragon (Riot). Chargée à l'affichage, jamais incluse dans l'appli.
  const OFFICIAL_MAP = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/map/map11.png';

  const both = (list, fn) => list.flatMap((a) => [a, fn(a)]);
  const mirrorPath = (pts) => pts.map(mirror);
  const ALL_PATHS = both(BLUE.paths, mirrorPath);
  const ALL_CLEARINGS = both(BLUE.clearings, ([p, r]) => [mirror(p), r]);
  const ALL_BRUSHES = [...both(BLUE.brushes, ([p, rx, ry, a]) => [mirror(p), rx, ry, a]), ...RIVER.brushes];

  // Positions de référence (pour placer les pions et les modèles)
  const SPOTS = {
    blue: { fountain: BLUE.fountain, top: [80, 330], jungle: [256, 520], mid: [430, 570], adc: [700, 905], sup: [680, 885] },
    red: {},
  };
  for (const k of Object.keys(SPOTS.blue)) SPOTS.red[k] = mirror(SPOTS.blue[k]);

  // ── Rendu ──
  const f = (n) => Math.round(n * 10) / 10;
  const pts = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
  const poly = (list, attrs) => `<polyline points="${pts(list)}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${attrs}/>`;
  const ellipse = ([[x, y], rx, ry, a], attrs) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${x} ${y})" ${attrs}/>`;

  function walkable(stroke, extra) {
    const w = extra || 0;
    return [
      `<circle cx="${BLUE.base.c[0]}" cy="${BLUE.base.c[1]}" r="${BLUE.base.r + w / 2}" fill="${stroke}"/>`,
      `<circle cx="${SIZE - BLUE.base.c[0]}" cy="${SIZE - BLUE.base.c[1]}" r="${BLUE.base.r + w / 2}" fill="${stroke}"/>`,
      ...ALL_PATHS.map((p) => poly(p, `stroke="${stroke}" stroke-width="${34 + w}"`)),
      ...ALL_CLEARINGS.map(([[x, y], r]) => `<circle cx="${x}" cy="${y}" r="${r + w / 2}" fill="${stroke}"/>`),
      ...Object.values(LANES).map((p) => poly(p, `stroke="${stroke}" stroke-width="${LANE_WIDTH + w}"`)),
      poly(RIVER.line, `stroke="${stroke}" stroke-width="${RIVER.width + w}"`),
      `<circle cx="500" cy="500" r="${RIVER.center[1] + w / 2}" fill="${stroke}"/>`,
      ...RIVER.pits.map(([, , [x, y], r]) => `<circle cx="${x}" cy="${y}" r="${r + w / 2}" fill="${stroke}"/>`),
    ].join('');
  }

  function structureSVG(s, down, flip) {
    const c = down ? COLORS.down : COLORS[s.team];
    const stroke = down ? '#55556a' : '#0b0b10';
    const x = s.x;
    const y = s.y;
    let shape;
    if (s.type === 'nexus') {
      const r = 17;
      const hex = [0, 1, 2, 3, 4, 5].map((i) => [x + r * Math.cos((Math.PI / 3) * i + Math.PI / 6), y + r * Math.sin((Math.PI / 3) * i + Math.PI / 6)]);
      shape = `<polygon points="${pts(hex)}" fill="${c}" stroke="${stroke}" stroke-width="3"/><polygon points="${pts(hex.map(([a, b]) => [x + (a - x) * 0.45, y + (b - y) * 0.45]))}" fill="#0b0b10" opacity=".5"/>`;
    } else if (s.type === 'inhib') {
      shape = `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" rx="2" transform="rotate(45 ${x} ${y})" fill="${c}" stroke="${stroke}" stroke-width="2.5"/>`;
    } else {
      shape = `<circle cx="${x}" cy="${y}" r="10" fill="${c}" stroke="${stroke}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="3.5" fill="#0b0b10" opacity=".55"/>`;
    }
    const cross = down ? `<path d="M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}" stroke="#8a8a9c" stroke-width="2" stroke-linecap="round"/>` : '';
    void flip;
    return `<g class="struct${down ? ' down' : ''}" data-struct="${s.id}" style="cursor:pointer">${shape}${cross}</g>`;
  }

  function labelSVG(x, y, text, flip, size = 10, fill = COLORS.label) {
    const t = flip ? ` transform="rotate(180 ${x} ${y})"` : '';
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Chakra Petch, Inter, sans-serif" font-weight="700" font-size="${size}" letter-spacing="1.5" fill="${fill}"${t}>${text}</text>`;
  }

  function campsSVG(list) {
    const out = [];
    for (const c of list) {
      if (c.kind === 'epic') continue;
      if (c.kind === 'scuttle') {
        out.push(`<rect x="${c.x - 6}" y="${c.y - 6}" width="12" height="12" rx="3" transform="rotate(45 ${c.x} ${c.y})" fill="none" stroke="${COLORS.camp}" stroke-width="2.5"/>`);
        continue;
      }
      const r = c.kind === 'buff' ? 11 : 8;
      const tint = c.kind === 'buff' ? (c.name === 'Buff bleu' ? '#4f9dff' : '#ff8a5c') : COLORS.camp;
      out.push(`<circle cx="${c.x}" cy="${c.y}" r="${r}" fill="${COLORS.wall}" stroke="${tint}" stroke-opacity="${c.kind === 'buff' ? 0.7 : 1}" stroke-width="2.5"/>`);
    }
    return out.join('');
  }

  /**
   * Fond de carte. opts : { official (bool), mapUrl, flip, camps (bool), labels (bool), mini (bool) }
   * official : la minimap de Riot, assombrie pour que les pions ressortent ; sinon le schéma Soryna (hors ligne).
   */
  function backgroundSVG(opts = {}) {
    if (opts.official) return officialSVG(opts);
    return schemaSVG(opts);
  }

  function officialSVG(opts) {
    const out = [];
    out.push(`<rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="#000"/>`);
    out.push(`<image href="${opts.mapUrl || OFFICIAL_MAP}" x="0" y="0" width="${SIZE}" height="${SIZE}" preserveAspectRatio="none"/>`);
    out.push(`<rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="${COLORS.wall}" opacity="${opts.mini ? 0.2 : 0.32}"/>`);
    if (opts.camps !== false) out.push(campsSVG(CAMPS));
    if (opts.labels !== false && !opts.mini) {
      for (const c of CAMPS) if (c.kind === 'epic') out.push(labelSVG(c.x, c.y, c.name.toUpperCase(), !!opts.flip, 10, '#d6d5de'));
    }
    return out.join('');
  }

  function schemaSVG(opts) {
    const flip = !!opts.flip;
    const out = [];
    out.push(`<rect x="0" y="0" width="${SIZE}" height="${SIZE}" fill="${COLORS.wall}"/>`);
    // Grille tactique discrète
    if (!opts.mini) {
      const g = [];
      for (let i = 50; i < SIZE; i += 50) g.push(`M${i} 0V${SIZE}M0 ${i}H${SIZE}`);
      out.push(`<path d="${g.join('')}" stroke="#ffffff" stroke-opacity=".025" stroke-width="1"/>`);
    }
    // Zones praticables : contour puis remplissage, pour un réseau d'un seul tenant
    out.push(`<g>${walkable(COLORS.groundEdge, 5)}</g>`);
    out.push(`<g>${walkable(COLORS.ground, 0)}</g>`);
    // Teinte des bases
    out.push(`<circle cx="${BLUE.base.c[0]}" cy="${BLUE.base.c[1]}" r="${BLUE.base.r}" fill="${COLORS.blue}" opacity=".07"/>`);
    out.push(`<circle cx="${SIZE - BLUE.base.c[0]}" cy="${SIZE - BLUE.base.c[1]}" r="${BLUE.base.r}" fill="${COLORS.red}" opacity=".07"/>`);
    // Voies
    out.push(Object.values(LANES).map((p) => poly(p, `stroke="${COLORS.lane}" stroke-width="${LANE_WIDTH}"`)).join(''));
    // Rivière
    out.push(poly(RIVER.line, `stroke="${COLORS.riverEdge}" stroke-width="${RIVER.width}"`));
    out.push(`<circle cx="500" cy="500" r="${RIVER.center[1]}" fill="${COLORS.riverEdge}"/>`);
    out.push(poly(RIVER.line, `stroke="${COLORS.river}" stroke-width="${RIVER.width - 8}"`));
    out.push(`<circle cx="500" cy="500" r="${RIVER.center[1] - 4}" fill="${COLORS.river}"/>`);
    // Voie du milieu par-dessus la rivière
    out.push(poly(LANES.mid, `stroke="${COLORS.lane}" stroke-width="${LANE_WIDTH - 6}" opacity=".85"`));
    // Fosses
    for (const [, , [x, y], r] of RIVER.pits) {
      out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${COLORS.river}" stroke="${COLORS.riverEdge}" stroke-width="4"/>`);
      out.push(`<circle cx="${x}" cy="${y}" r="${r - 14}" fill="none" stroke="${COLORS.riverEdge}" stroke-width="2" stroke-dasharray="4 5"/>`);
    }
    // Brushs
    out.push(ALL_BRUSHES.map((b) => ellipse(b, `fill="${COLORS.brush}" stroke="${COLORS.brushEdge}" stroke-width="1.5"`)).join(''));
    // Fontaines
    for (const [p, team] of [[BLUE.fountain, 'blue'], [mirror(BLUE.fountain), 'red']]) {
      out.push(`<circle cx="${p[0]}" cy="${p[1]}" r="22" fill="${COLORS[team]}" opacity=".14"/><circle cx="${p[0]}" cy="${p[1]}" r="22" fill="none" stroke="${COLORS[team]}" stroke-opacity=".45" stroke-width="2"/>`);
    }
    // Camps
    if (opts.camps !== false) out.push(campsSVG(SCHEMA_CAMPS));
    // Noms des fosses
    if (opts.labels !== false && !opts.mini) {
      for (const [, name, [x, y]] of RIVER.pits) out.push(labelSVG(x, y, name.toUpperCase(), flip, 10));
    }
    return out.join('');
  }

  /** Bâtiments ; down = liste des ids détruits. */
  function structuresSVG(down = [], opts = {}) {
    const set = new Set(down);
    return STRUCTURES.map((s) => structureSVG(s, set.has(s.id), opts.flip)).join('');
  }

  const RIFT = { SIZE, COLORS, STRUCTURES, CAMPS, SCHEMA_CAMPS, LANES, RIVER, SPOTS, OFFICIAL_MAP, GAME, fromGame, mirror, backgroundSVG, structuresSVG };
  if (typeof module !== 'undefined' && module.exports) module.exports = RIFT;
  else root.RIFT = RIFT;
})(this);
