// Rendu SVG des éléments d'une étape. Attributs en ligne uniquement : le même rendu sert à l'appli, au site et aux exports.
(function (root) {
  const SM = root.SM || (typeof require !== 'undefined' ? require('./model') : null);
  const INK = '#0b0b10';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f = (n) => Math.round(n * 10) / 10;
  const FONT = 'Chakra Petch, Inter, sans-serif';
  const DDRAGON = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/';

  // Texte toujours lisible, même carte retournée
  const upright = (x, y, flip) => (flip ? ` transform="rotate(180 ${f(x)} ${f(y)})"` : '');
  const halo = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`;

  function champSVG(it, o) {
    const color = SM.TEAMS[it.team].color;
    const r = 18;
    const x = f(it.x);
    const y = f(it.y);
    const parts = [];
    parts.push(`<circle cx="${x}" cy="${y}" r="${r + 7}" fill="transparent"/>`); // zone de clic
    if (it.champ && o.portraits) {
      const cid = `cp-${esc(it.id)}`;
      parts.push(`<clipPath id="${cid}"><circle cx="${x}" cy="${y}" r="${r - 2}"/></clipPath>`);
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`);
      parts.push(`<g${upright(it.x, it.y, o.flip)}><image href="${o.portraitUrl ? o.portraitUrl(it.champ) : DDRAGON + encodeURIComponent(it.champ) + '.png'}" x="${f(it.x - r)}" y="${f(it.y - r)}" width="${r * 2}" height="${r * 2}" clip-path="url(#${cid})" preserveAspectRatio="xMidYMid slice"/></g>`);
      parts.push(`<circle cx="${x}" cy="${y}" r="${r - 1}" fill="none" stroke="${color}" stroke-width="3.5"/>`);
      // Petit badge de rôle
      const bx = it.x + 13;
      const by = it.y + 13;
      parts.push(`<circle cx="${f(bx)}" cy="${f(by)}" r="7.5" fill="${color}" stroke="${INK}" stroke-width="2"/>`);
      parts.push(`<text x="${f(bx)}" y="${f(by)}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="700" font-size="9" fill="${INK}"${upright(bx, by, o.flip)}>${SM.roleOf(it.role).letter}</text>`);
    } else {
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${INK}" stroke-width="3"/>`);
      parts.push(`<text x="${x}" y="${f(it.y + 0.5)}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="700" font-size="17" fill="${INK}"${upright(it.x, it.y, o.flip)}>${SM.roleOf(it.role).letter}</text>`);
    }
    if (it.dead) {
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" opacity=".55"/>`);
      parts.push(`<path d="M${f(it.x - 9)} ${f(it.y - 9)}L${f(it.x + 9)} ${f(it.y + 9)}M${f(it.x + 9)} ${f(it.y - 9)}L${f(it.x - 9)} ${f(it.y + 9)}" stroke="#f3f2ee" stroke-width="3.5" stroke-linecap="round"/>`);
    }
    const label = it.label || (it.champ && o.champName ? o.champName(it.champ) : '');
    if (label && o.labels !== false) {
      const ly = it.y + (o.flip ? -r - 11 : r + 11);
      parts.push(`<text x="${x}" y="${f(ly)}" text-anchor="middle" dominant-baseline="central" font-family="Inter, sans-serif" font-weight="700" font-size="11" fill="#f3f2ee" ${halo}${upright(it.x, ly, o.flip)}>${esc(label)}</text>`);
    }
    return { body: parts.join(''), opacity: it.dead ? 0.85 : 1 };
  }

  function waveSVG(it, o) {
    const color = SM.TEAMS[it.team].color;
    const n = it.size * 3;
    const cols = Math.min(n, 6);
    const rows = Math.ceil(n / cols);
    const gap = 8;
    const w = cols * gap + 8;
    const h = rows * gap + 8;
    const x0 = it.x - w / 2;
    const y0 = it.y - h / 2;
    const parts = [`<rect x="${f(x0 - 3)}" y="${f(y0 - 3)}" width="${f(w + 6)}" height="${f(h + 6)}" rx="7" fill="transparent"/>`];
    parts.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" rx="6" fill="${INK}" fill-opacity=".75" stroke="${color}" stroke-width="2"/>`);
    for (let i = 0; i < n; i++) {
      const cx = x0 + 4 + gap / 2 + (i % cols) * gap;
      const cy = y0 + 4 + gap / 2 + Math.floor(i / cols) * gap;
      parts.push(`<rect x="${f(cx - 2.6)}" y="${f(cy - 2.6)}" width="5.2" height="5.2" transform="rotate(45 ${f(cx)} ${f(cy)})" fill="${color}"/>`);
    }
    void o;
    return { body: parts.join('') };
  }

  function wardSVG(it, o) {
    const w = SM.wardOf(it.kind);
    const x = f(it.x);
    const y = f(it.y);
    const parts = [];
    if (o.vision !== false) {
      parts.push(`<circle cx="${x}" cy="${y}" r="${w.radius}" fill="${w.color}" fill-opacity=".07" stroke="${w.color}" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="5 4"/>`);
    }
    parts.push(`<circle cx="${x}" cy="${y}" r="14" fill="transparent"/>`);
    const team = SM.TEAMS[it.team].color;
    // Losange de la ward, liseré de l'équipe
    parts.push(`<rect x="${f(it.x - 7)}" y="${f(it.y - 7)}" width="14" height="14" rx="2.5" transform="rotate(45 ${x} ${y})" fill="${w.color}" stroke="${team}" stroke-width="3"/>`);
    parts.push(`<circle cx="${x}" cy="${y}" r="2.6" fill="${INK}"/>`);
    return { body: parts.join('') };
  }

  function zoneSVG(it, o) {
    const c = SM.inkColor(it.color);
    const parts = [`<circle cx="${f(it.x)}" cy="${f(it.y)}" r="${f(it.r)}" fill="${c}" fill-opacity=".12" stroke="${c}" stroke-opacity=".8" stroke-width="2.5" stroke-dasharray="9 6"/>`];
    if (it.label) {
      const ly = o.flip ? it.y + it.r - 12 : it.y - it.r + 12;
      parts.push(`<text x="${f(it.x)}" y="${f(ly)}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="700" font-size="12" letter-spacing=".5" fill="${c}" ${halo}${upright(it.x, ly, o.flip)}>${esc(it.label)}</text>`);
    }
    return { body: parts.join('') };
  }

  function textSVG(it, o) {
    const c = SM.inkColor(it.color);
    return {
      body: `<text x="${f(it.x)}" y="${f(it.y)}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="700" font-size="17" letter-spacing=".3" fill="${c}" stroke="${INK}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"${upright(it.x, it.y, o.flip)}>${esc(it.text)}</text>`,
    };
  }

  function arrowGeometry(it, items) {
    const p0 = SM.arrowStart(it, items);
    const c = SM.arrowControl(it, p0);
    const p1 = [it.x2, it.y2];
    // Décalage du départ pour ne pas recouvrir le pion
    let s = p0;
    if (it.from) {
      const d = Math.hypot(c[0] - p0[0], c[1] - p0[1]) || 1;
      const off = Math.min(22, d * 0.5);
      s = [p0[0] + ((c[0] - p0[0]) / d) * off, p0[1] + ((c[1] - p0[1]) / d) * off];
    }
    return { p0, s, c, p1 };
  }

  function arrowSVG(it, o, items) {
    const color = SM.inkColor(it.color);
    const { s, c, p1 } = arrowGeometry(it, items);
    const width = it.style === 'pressure' ? 5 : it.style === 'path' ? 3 : 4;
    // Pointe : direction de la tangente en bout de courbe
    const dx = p1[0] - c[0];
    const dy = p1[1] - c[1];
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const L = it.style === 'pressure' ? 17 : 15;
    const W = it.style === 'pressure' ? 10 : 8.5;
    const bx = p1[0] - ux * L;
    const by = p1[1] - uy * L;
    const head = `${f(p1[0])},${f(p1[1])} ${f(bx - uy * W)},${f(by + ux * W)} ${f(bx + uy * W)},${f(by - ux * W)}`;
    // La ligne s'arrête sous la pointe
    const ex = p1[0] - ux * (L - 3);
    const ey = p1[1] - uy * (L - 3);
    const dPath = `M${f(s[0])} ${f(s[1])}Q${f(c[0])} ${f(c[1])} ${f(ex)} ${f(ey)}`;
    const dash = it.style === 'pressure' ? ' stroke-dasharray="14 9"' : it.style === 'path' ? ' stroke-dasharray="1 9"' : '';
    return {
      body: [
        `<path d="${dPath}" fill="none" stroke="transparent" stroke-width="18"/>`,
        `<path d="${dPath}" fill="none" stroke="${INK}" stroke-opacity=".7" stroke-width="${width + 4}" stroke-linecap="round"${dash}/>`,
        `<path d="${dPath}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dash}/>`,
        `<polygon points="${head}" fill="${color}" stroke="${INK}" stroke-opacity=".7" stroke-width="2" stroke-linejoin="round"/>`,
      ].join(''),
    };
  }

  function inkSVG(it) {
    const c = SM.inkColor(it.color);
    const d = it.points.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');
    return {
      body: `<path d="${d}" fill="none" stroke="transparent" stroke-width="${it.w + 12}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>`,
    };
  }

  const ORDER = { zone: 0, ink: 1, ward: 2, wave: 3, arrow: 4, champ: 5, text: 6 };
  const RENDER = { champ: champSVG, wave: waveSVG, ward: wardSVG, zone: zoneSVG, text: textSVG, arrow: arrowSVG, ink: inkSVG };

  /**
   * Éléments d'une étape en SVG.
   * o : { flip, portraits, vision, labels, champName(id), portraitUrl(id), selected: Set d'ids, interactive }
   */
  function itemsSVG(items, o = {}) {
    const sorted = items.map((it, i) => [it, i]).sort((a, b) => (ORDER[a[0].type] - ORDER[b[0].type]) || a[1] - b[1]);
    const sel = o.selected || new Set();
    return sorted
      .map(([it]) => {
        const fn = RENDER[it.type];
        if (!fn) return '';
        const { body, opacity = 1 } = fn(it, o, items);
        const a = (it._alpha == null ? 1 : it._alpha) * opacity;
        const attrs = o.interactive ? ` data-id="${esc(it.id)}" class="it it-${it.type}${sel.has(it.id) ? ' sel' : ''}"` : '';
        return `<g${attrs}${a < 1 ? ` opacity="${f(a * 100) / 100}"` : ''}>${body}</g>`;
      })
      .join('');
  }

  const RENDERER = { itemsSVG, arrowGeometry, esc, DDRAGON };
  if (typeof module !== 'undefined' && module.exports) module.exports = RENDERER;
  else root.SR = RENDERER;
})(this);
