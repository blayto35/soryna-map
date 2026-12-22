// Scénarios fournis avec l'appli. Côté bleu en bas à gauche.
// Chaque modèle est écrit étape par étape : on ne note que ce qui change, le constructeur fait le reste.
(function (root) {
  const SM = root.SM || (typeof require !== 'undefined' ? require('./model') : null);

  const KEYS = { t: 'top', j: 'jungle', m: 'mid', a: 'adc', s: 'support' };
  const TEAM = { b: 'blue', r: 'red' };

  /**
   * spec : {
   *   id, name, theme, description,
   *   start : { bt:[x,y], …, rs:[x,y] }           position des 10 pions (absents si omis)
   *   champs : { bm: 'Ahri', … }                  champions affichés (facultatif)
   *   steps : [{
   *     title, note,
   *     set : { bm:[x,y], wave1:[x,y] }           repositionne des éléments
   *     add : [élément avec id]                   éléments qui restent jusqu'à `remove`
   *     remove : [ids]
   *     show : [éléments]                         éléments de cette étape seulement (flèches libres, zones, textes)
   *     mv : [[clé, x, y, cx?, cy?, couleur?]]     flèche de déplacement : le pion y sera à l'étape suivante
   *     push : [[clé, x, y, cx?, cy?]]             flèche de pression (ne déplace pas)
   *     dead : { bm:true }, down : [ids de bâtiments détruits], camera : {x,y,w}
   *   }]
   * }
   */
  function build(spec) {
    const pieces = new Map(); // id → élément courant (persistant)
    const order = [];
    const put = (it) => {
      if (!pieces.has(it.id)) order.push(it.id);
      pieces.set(it.id, it);
    };
    for (const [key, p] of Object.entries(spec.start || {})) {
      const team = TEAM[key[0]];
      const role = KEYS[key[1]];
      put(SM.champ(team, role, p[0], p[1], { id: key, champ: (spec.champs || {})[key] || '' }));
    }
    let down = [];
    let pending = new Map(); // déplacements prévus par l'étape précédente
    const steps = [];
    spec.steps.forEach((st, n) => {
      for (const [id, p] of pending) pieces.set(id, { ...pieces.get(id), x: p[0], y: p[1] });
      pending = new Map();
      for (const it of st.add || []) put({ ...it });
      for (const id of st.remove || []) pieces.delete(id);
      for (const [id, p] of Object.entries(st.set || {})) {
        if (!pieces.has(id)) throw new Error(`${spec.id} étape ${n + 1} : ${id} inconnu`);
        pieces.set(id, { ...pieces.get(id), x: p[0], y: p[1] });
      }
      for (const [id, v] of Object.entries(st.dead || {})) pieces.set(id, { ...pieces.get(id), dead: v });
      if (st.down) down = [...new Set([...down, ...st.down])];
      if (st.up) down = down.filter((d) => !st.up.includes(d));
      const items = order.filter((id) => pieces.has(id)).map((id) => ({ ...pieces.get(id) }));
      let k = 0;
      const arrowId = () => `${spec.id}-s${n + 1}-a${++k}`;
      for (const [key, x, y, cx, cy, color] of st.mv || []) {
        const p = pieces.get(key);
        if (!p) throw new Error(`${spec.id} étape ${n + 1} : ${key} inconnu`);
        const col = color || (p.team === 'red' ? 'red' : 'blue');
        items.push(SM.arrow(p.x, p.y, x, y, 'move', col, { id: arrowId(), from: key, cx: cx ?? null, cy: cy ?? null }));
        pending.set(key, [x, y]);
      }
      for (const [key, x, y, cx, cy] of st.push || []) {
        const p = pieces.get(key);
        items.push(SM.arrow(p.x, p.y, x, y, 'pressure', p.team === 'red' ? 'red' : 'blue', { id: arrowId(), from: key, cx: cx ?? null, cy: cy ?? null }));
      }
      (st.show || []).forEach((it, i) => items.push({ ...it, id: it.id || `${spec.id}-s${n + 1}-x${i}` }));
      steps.push({ id: `${spec.id}-s${n + 1}`, title: st.title, note: st.note || '', items, down: [...down], camera: st.camera || null });
    });
    return { id: spec.id, name: spec.name, theme: spec.theme, description: spec.description, createdAt: 0, updatedAt: 0, template: true, steps };
  }

  const { wave, ward, zone, text, arrow } = SM;
  const W = (id, team, x, y, size = 1) => wave(team, x, y, size, { id });
  const V = (id, kind, team, x, y) => ward(kind, team, x, y, { id });
  const Z = (x, y, r, color, label) => zone(x, y, r, color, label);
  const T = (x, y, s, color = 'white') => text(x, y, s, color);
  const A = (x1, y1, x2, y2, style, color, cx, cy) => arrow(x1, y1, x2, y2, style, color, { cx: cx ?? null, cy: cy ?? null });

  // ───────────────────────── Setup de drake ─────────────────────────
  const drake = build({
    id: 'tpl-drake',
    name: 'Setup de drake',
    theme: 'objectifs',
    description: "Préparer un drake côté bleu : prio des lanes, vision, rotation, puis le drake dos au pit.",
    start: { bt: [82, 215], bj: [528, 712], bm: [535, 465], ba: [905, 812], bs: [936, 790], rt: [160, 82], rj: [470, 300], rm: [600, 400], ra: [915, 668], rs: [942, 652] },
    steps: [
      {
        title: '60 s avant : la prio des lanes',
        note: "Le drake apparaît dans une minute. Avant de penser au pit, regarde les vagues : le bot et le mid poussent la leur sous la tour adverse.\n\nL'équipe qui a la prio arrive la première dans la rivière. Sans prio, pas de setup : on concède ou on échange ailleurs.",
        add: [W('wb', 'blue', 918, 742, 2), W('wm', 'blue', 566, 434, 1), W('wt', 'red', 82, 150, 1)],
        mv: [['bs', 778, 690, 880, 700], ['bj', 628, 778]],
        show: [Z(918, 760, 70, 'jade', 'PRIO'), Z(560, 440, 62, 'jade', 'PRIO')],
      },
      {
        title: 'Vision : on pose avant de se montrer',
        note: "Le support pose en profondeur, à l'entrée de la jungle adverse côté bot : c'est par là qu'arrivera le jungler rouge.\n\nLe jungler balaie le brush du pit et pose une pink dans la rivière. La ward rouge est retirée : l'adversaire ne verra pas le setup.",
        remove: ['wb'],
        add: [V('vr1', 'yellow', 'red', 750, 732)],
        show: [A(628, 778, 720, 742, 'path', 'pink', 690, 790), Z(750, 732, 34, 'red', 'Balayé'), A(778, 690, 704, 588, 'path', 'yellow', 760, 620)],
        mv: [['bm', 610, 625, 600, 520]],
      },
      {
        title: 'Rotation : on arrive les premiers',
        note: "La vague bot a crash : le duo peut quitter la lane sans perdre de CS. Le mid suit après avoir poussé.\n\nLe top garde son TP pour rejoindre le combat. En face, les Rouges sortent de leur jungle : ils arrivent après nous, et sans vision.",
        remove: ['vr1', 'wm'],
        add: [V('vb1', 'yellow', 'blue', 704, 588), V('vb2', 'pink', 'blue', 720, 742), V('vb3', 'pink', 'blue', 598, 612)],
        set: { bs: [760, 640] },
        mv: [['ba', 742, 780, 880, 860], ['bs', 712, 636], ['bj', 658, 708], ['rj', 690, 520, 600, 380], ['rm', 628, 470], ['ra', 866, 618], ['rs', 836, 598]],
        show: [T(150, 260, 'TP prêt', 'jade')],
      },
      {
        title: 'Le drake commence, dos au pit',
        note: "Le jungler ne lance le drake que quand l'équipe est en place. Les autres font face aux entrées adverses, entre le pit et la jungle rouge.\n\nSi les Rouges engagent, ils doivent passer par un couloir étroit, sous notre vision : on se bat avec l'avantage du terrain.",
        add: [],
        show: [Z(690, 640, 95, 'jade', 'Notre zone'), T(658, 760, 'Smite', 'yellow')],
        push: [['rj', 680, 600], ['rs', 760, 620], ['rm', 630, 560]],
        mv: [['bm', 645, 585], ['ba', 700, 700, 740, 740], ['bt', 690, 880, 120, 900, 'jade']],
      },
      {
        title: 'Drake pris : on enchaîne',
        note: "Drake pris sans combat, ou combat gagné grâce à la position. Les wards restent : on garde le contrôle de la rivière.\n\nOn enchaîne : la vague bot arrive, le duo la repousse et pressure la tour. Le mid repart en lane avant la vague suivante.",
        show: [T(658, 708, 'DRAKE ✓', 'jade')],
        set: { rj: [744, 470], rm: [640, 380], ra: [905, 560], rs: [880, 540] },
        mv: [['bm', 520, 480, 560, 560], ['ba', 905, 820, 840, 760], ['bs', 935, 790, 880, 700], ['bj', 528, 732, 600, 760]],
      },
    ],
  });

  // ───────────────────────── Setup de Nashor ─────────────────────────
  const baron = build({
    id: 'tpl-baron',
    name: 'Setup de Nashor',
    theme: 'objectifs',
    description: "Transformer un pick en Nashor : vision de la rivière haute, sortie des Rouges couverte, Nashor rapide.",
    start: { bt: [300, 150], bj: [258, 470], bm: [400, 470], ba: [470, 520], bs: [360, 520], rt: [260, 82], rj: [470, 268], rm: [606, 395], ra: [745, 420], rs: [700, 430] },
    steps: [
      {
        title: 'Le pick ouvre la fenêtre',
        note: "26:00, le Nashor est en vie. Le jungler rouge vient de mourir en jungle : il reste 45 secondes avant son retour. C'est la fenêtre.\n\nPremière question : où sont les vagues ? Les deux lanes de côté doivent pousser vers la base rouge pour que personne n'ait à les défendre.",
        dead: { rj: true },
        add: [W('w1', 'blue', 920, 520, 2), W('w2', 'blue', 520, 80, 1)],
        show: [T(470, 230, '+45 s', 'red')],
        mv: [['bs', 400, 400, 340, 460], ['bj', 330, 350, 300, 420]],
      },
      {
        title: 'Vision : rivière haute et entrée rouge',
        note: "Le support et le jungler posent ensemble : une pink dans le brush de la rivière, une ward à l'entrée de la jungle rouge, près du buff rouge.\n\nLe jungler balaie la ward adverse dans le pit. Plus personne ne voit le Nashor.",
        add: [V('vb1', 'pink', 'blue', 402, 388), V('vb2', 'yellow', 'blue', 440, 300), V('vb3', 'yellow', 'blue', 250, 268)],
        show: [Z(342, 292, 46, 'red', 'Balayé')],
        mv: [['bm', 430, 380, 440, 440], ['ba', 330, 332, 420, 420], ['bt', 290, 200]],
      },
      {
        title: 'On lance le Nashor',
        note: "Le jungler et l'ADC tapent. Le mid et le support font face à la sortie rouge, au niveau des pinks : c'est là que les Rouges doivent passer pour contester.\n\nLe top surveille la rivière côté lane : il coupe la route du top rouge.",
        dead: { rj: false },
        set: { rj: [960, 40], bj: [350, 300], bs: [400, 340] },
        show: [Z(342, 292, 46, 'jade', 'Nashor'), Z(420, 350, 80, 'jade', 'Mur')],
        push: [['rm', 470, 400], ['rs', 520, 420]],
      },
      {
        title: "Nashor pris : le buff s'utilise",
        note: "Le buff dure 3 minutes. On repart ensemble vers une lane où la vague est déjà poussée : ici le bot, où la grosse vague attend.\n\nOn ne lâche pas les wards en partant : elles couvrent la retraite.",
        show: [T(342, 250, 'NASHOR ✓', 'jade')],
        mv: [['bm', 600, 600, 450, 600], ['ba', 860, 620, 600, 450], ['bs', 830, 600, 600, 460], ['bj', 780, 640, 560, 520], ['bt', 560, 80]],
      },
    ],
  });

  // ───────────────────────── Split push 1-3-1 ─────────────────────────
  const split = build({
    id: 'tpl-split',
    name: 'Split push 1-3-1',
    theme: 'macro',
    description: "Un joueur fort en duel tient une lane de côté, le reste joue au centre : l'adversaire doit choisir.",
    start: { bt: [330, 80], bj: [480, 560], bm: [500, 520], ba: [920, 560], bs: [440, 560], rt: [700, 80], rj: [640, 420], rm: [600, 410], ra: [920, 300], rs: [680, 380] },
    steps: [
      {
        title: 'La formation 1-3-1',
        note: "Le top, fort en duel, part seul en lane du haut. L'ADC tient la lane du bas. Le mid, le jungler et le support restent au centre, devant la tour du mid.\n\nLes vagues de côté poussent vers les Rouges : quelqu'un doit aller les défendre.",
        add: [W('wt', 'blue', 400, 80, 2), W('wb', 'blue', 920, 500, 1), W('wm', 'blue', 545, 455, 1)],
        mv: [['bt', 560, 80], ['ba', 920, 440]],
        show: [T(330, 130, '1', 'jade'), T(470, 610, '3', 'jade'), T(870, 560, '1', 'jade')],
      },
      {
        title: 'La pression oblige une réponse',
        note: "Le top arrive sur la deuxième tour. Les Rouges doivent répondre : en général deux joueurs montent, car leur top seul perd le duel.\n\nC'est exactement ce que l'on cherche : il ne reste que trois Rouges face à nos trois du centre.",
        set: { wt: [520, 80] },
        mv: [['rj', 560, 180, 640, 220], ['rs', 600, 140, 640, 240]],
        show: [Z(535, 100, 65, 'red', 'Tour 2')],
      },
      {
        title: 'Vision et timing pour ne pas se faire prendre',
        note: "Une ward en profondeur montre les Rouges qui arrivent. Le top recule dès qu'il voit deux joueurs : son travail est de les attirer, pas de mourir.\n\nAu centre, on profite du 3 contre 3 : la tour du mid est vulnérable.",
        add: [V('v1', 'yellow', 'blue', 500, 200)],
        push: [['bm', 600, 420], ['bj', 590, 450]],
        mv: [['bt', 380, 90], ['rj', 470, 120], ['rs', 450, 110]],
      },
      {
        title: 'Jouer en avantage de nombre',
        note: "Les deux Rouges sont trop loin pour revenir. Le centre prend la tour du mid, l'ADC prend la tour bot.\n\nRésultat : deux tours contre rien, sans combattre. Le top a donné ce temps en reculant au bon moment.",
        down: ['r-mid-1', 'r-bot-1'],
        set: { wm: [600, 400] },
        mv: [['bm', 560, 460], ['bj', 540, 480], ['bs', 520, 500]],
        show: [T(605, 360, 'Tour ✓', 'jade'), T(920, 670, 'Tour ✓', 'jade')],
      },
    ],
  });

  // ───────────────────────── Invade niveau 1 ─────────────────────────
  const invade = build({
    id: 'tpl-invade',
    name: 'Invade niveau 1',
    theme: 'teamfight',
    description: "Les cinq Bleus entrent dans la jungle rouge avant l'apparition des camps : embuscade sur le buff rouge.",
    start: { bt: [330, 400], bj: [310, 420], bm: [360, 380], ba: [380, 420], bs: [340, 440], rt: [870, 120], rj: [880, 140], rm: [900, 100], ra: [860, 80], rs: [900, 130] },
    steps: [
      {
        title: '1:10 : regroupement dans la rivière',
        note: "Composition avec du contrôle et du dégât au niveau 1. Les cinq se regroupent dans la rivière haute, cachés dans les brushs.\n\nLe support pose une ward à l'entrée de la jungle rouge, côté buff rouge : on saura si les Rouges arrivent.",
        add: [V('v1', 'yellow', 'blue', 455, 310)],
        mv: [['bs', 440, 320, 400, 400], ['bm', 450, 300, 400, 330], ['bt', 410, 270, 360, 340], ['bj', 395, 312], ['ba', 420, 360]],
        show: [T(380, 480, 'Ward', 'yellow')],
      },
      {
        title: 'Entrée et brushs autour du buff',
        note: "On entre en silence, sans se montrer. Deux joueurs prennent le brush à côté du buff, les autres coupent la route vers la base rouge.\n\nLes Rouges ne savent pas qu'on est là : leur jungler vient commencer son buff rouge.",
        mv: [['bs', 426, 296], ['bm', 515, 330], ['bt', 430, 230], ['bj', 448, 260], ['ba', 498, 362], ['rj', 485, 260, 700, 200], ['rs', 540, 250, 750, 230]],
        show: [Z(470, 268, 50, 'jade', 'Buff rouge')],
      },
      {
        title: "L'embuscade",
        note: "Le jungler rouge arrive avec son support. Ils sont deux contre cinq : on engage dès qu'ils sont au contact du buff.\n\nObjectif : un kill ou un flash, et le buff rouge volé.",
        dead: { rs: true },
        push: [['bt', 472, 255], ['bm', 495, 275], ['ba', 490, 270]],
        mv: [['rj', 760, 180, 600, 140]],
        show: [T(540, 220, 'First blood', 'jade'), T(470, 330, 'Buff volé', 'yellow')],
      },
      {
        title: 'Retour à temps pour les lanes',
        note: "On ne s'attarde pas : chacun repart vers sa lane pour ne pas perdre l'XP des premières vagues. Le jungler rouge commence sans son buff, en retard.\n\nLe jungler bleu suit son chemin habituel, avec un buff d'avance.",
        mv: [['bt', 82, 330, 240, 180], ['bm', 430, 570], ['ba', 700, 900, 720, 640], ['bs', 680, 880, 720, 620], ['bj', 256, 472, 360, 300]],
      },
    ],
  });

  // ───────────────────────── Slow push et roam ─────────────────────────
  const roam = build({
    id: 'tpl-roam',
    name: 'Crash de vague et roam mid',
    theme: 'wave',
    description: "Le mid pousse sa vague sous la tour, puis profite du temps gagné pour aller aider le bot.",
    start: { bm: [500, 500], rm: [560, 440], bj: [528, 732], ba: [790, 920], bs: [770, 900], ra: [860, 920], rs: [880, 900] },
    champs: {},
    steps: [
      {
        title: 'Pousser la vague sous la tour',
        note: "Le mid nettoie sa vague vite et la pousse jusqu'à la tour rouge. Le mid rouge doit rester pour la défendre : il perd du temps, pas nous.\n\nLa vague bleue suivante arrive dans environ 30 secondes. C'est la fenêtre.",
        add: [W('wm', 'blue', 580, 420, 2), W('wb', 'blue', 820, 920, 1), W('wr', 'red', 840, 920, 1)],
        mv: [['bm', 560, 460]],
        show: [Z(605, 395, 54, 'jade', 'Crash')],
      },
      {
        title: 'Ward et départ par la rivière',
        note: "Avant de partir, une ward dans la rivière côté rouge : on verra si le mid rouge suit.\n\nLe mid part par la rivière, hors de vue. Le jungler se rapproche du bot pour jouer à trois.",
        set: { wm: [605, 400] },
        add: [V('v1', 'yellow', 'blue', 600, 520)],
        mv: [['bm', 720, 780, 640, 600], ['bj', 690, 860, 640, 830]],
      },
      {
        title: 'Le 3 contre 2 au bot',
        note: "Le duo bot attire l'adversaire en avant. Le mid et le jungler arrivent par la rivière et le tri-brush : 4 contre 2.\n\nLe mid rouge est encore coincé au mid avec la vague : il ne peut pas suivre à temps.",
        push: [['bm', 840, 880], ['bj', 830, 910], ['ba', 840, 920]],
        mv: [['rm', 640, 470]],
        show: [Z(850, 910, 60, 'red', 'Piège')],
      },
      {
        title: 'Retour avant de perdre la vague',
        note: "Double kill bot. Le mid repart tout de suite : sa vague l'attend sous la tour bleue, il ne perd presque rien.\n\nLa vague a payé le roam : c'est tout l'intérêt du crash avant de bouger.",
        dead: { ra: true, rs: true },
        remove: ['wm'],
        add: [W('wm2', 'red', 440, 560, 1)],
        mv: [['bm', 420, 580, 640, 700]],
        show: [T(860, 860, 'Double kill', 'jade')],
      },
    ],
  });

  // ───────────────────────── Gank top ─────────────────────────
  const gank = build({
    id: 'tpl-gank',
    name: 'Gank top par le tri-brush',
    theme: 'placement',
    description: "Le jungler entre derrière le top adverse quand la vague est chez nous.",
    start: { bt: [80, 240], rt: [80, 190], bj: [256, 520], rj: [744, 528] },
    steps: [
      {
        title: 'La vague est chez nous',
        note: "La vague rouge pousse vers notre tour : le top rouge est loin de la sienne. Notre top recule et laisse faire.\n\nLe jungler bleu termine son camp et regarde la carte : le jungler rouge s'est montré côté bot.",
        add: [W('wr', 'red', 80, 260, 2), V('vr', 'yellow', 'red', 150, 300)],
        show: [T(744, 470, 'Vu au bot', 'red')],
        mv: [['bj', 160, 360, 230, 400]],
      },
      {
        title: 'Retirer la ward et contourner',
        note: "La ward rouge du tri-brush couvre l'arrivée directe. Le jungler la retire avec une pink, puis passe par le tri-brush pour arriver dans le dos.\n\nNotre top ne montre rien : il continue de farmer sous la tour.",
        remove: ['vr'],
        add: [V('vb', 'pink', 'blue', 176, 296)],
        mv: [['bj', 120, 150, 200, 200]],
        show: [Z(150, 300, 30, 'red', 'Retirée')],
      },
      {
        title: 'Le gank',
        note: "Le jungler arrive derrière le top rouge : il ne peut plus fuir vers sa tour. Notre top engage au même moment.\n\nKill, ou au minimum le flash du top rouge.",
        push: [['bj', 84, 176], ['bt', 82, 200]],
        show: [Z(82, 190, 50, 'jade', 'Pris en tenaille')],
      },
      {
        title: 'Après le kill',
        note: "Le top rouge est mort. Notre top pousse la vague vers la tour rouge pour en profiter (plaques). Le jungler repart vers ses camps ou prend la rivière.",
        dead: { rt: true },
        mv: [['bt', 82, 120], ['bj', 230, 260, 160, 200]],
        set: { wr: [80, 160] },
      },
    ],
  });

  const TEMPLATES = [drake, baron, split, invade, roam, gank];
  if (typeof module !== 'undefined' && module.exports) module.exports = TEMPLATES;
  else root.TEMPLATES = TEMPLATES;
})(this);
