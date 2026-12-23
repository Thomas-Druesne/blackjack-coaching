'use strict';
// Faces de cartes en SVG, style arrondi et doux : index sans empattement, enseignes aux angles adoucis,
// figures (Valet, Dame, Roi) en illustration plate à double tête. Toutes les faces sont générées une fois dans un sprite <symbol>.
const Cards = (() => {
  const RED = '#e2435c', BLACK = '#2e3150'; // rouge framboise, noir encre douce
  const GOLD = '#f2c14e', GOLD_D = '#c08a1e', SKIN = '#f8d9bd', SKIN_D = '#ecc3a0', INK = '#2e3150';
  // Couleur principale (habit) et d'accent (bijoux, chapeau) de chaque enseigne : pique, cœur, carreau, trèfle
  const MAIN = ['#3d4f9a', '#e2435c', '#f08a3c', '#2f8f6f'];
  const ACCENT = ['#e2435c', '#3d4f9a', '#3d4f9a', '#e2435c'];
  const FONT = "Fredoka, 'Arial Rounded MT Bold', Nunito, 'Segoe UI', sans-serif";
  // Enseignes dessinées dans une boîte d'environ -40..40
  const SUIT_PATHS = [
    // pique
    '<path d="M0,-38 C-12,-22 -40,-8 -38,12 C-36,28 -14,30 -4,18 C-6,28 -10,34 -16,38 L16,38 C10,34 6,28 4,18 C14,30 36,28 38,12 C40,-8 12,-22 0,-38Z"/>',
    // cœur
    '<path d="M0,34 C-14,18 -40,4 -38,-16 C-36,-34 -12,-38 0,-20 C12,-38 36,-34 38,-16 C40,4 14,18 0,34Z"/>',
    // carreau
    '<path d="M0,-38 C8,-24 18,-12 28,0 C18,12 8,24 0,38 C-8,24 -18,12 -28,0 C-18,-12 -8,-24 0,-38Z"/>',
    // trèfle
    '<g><circle cx="0" cy="-18" r="15"/><circle cx="-17" cy="6" r="15"/><circle cx="17" cy="6" r="15"/><circle cx="0" cy="2" r="8"/>' +
      '<path d="M-3,4 C-4,22 -9,32 -16,38 L16,38 C9,32 4,22 3,4Z"/></g>',
  ];
  // Petit reflet brillant sur chaque enseigne
  const SHINE = '<ellipse cx="-7" cy="-15" rx="6" ry="3.8" transform="rotate(-35 -7 -15)" fill="#fff" stroke="none" opacity=".4"/>';
  const colorOf = s => (s === 1 || s === 2 ? RED : BLACK);
  // Le contour arrondi (stroke-linejoin round) adoucit les pointes du pique et du carreau
  const pip = (s, x, y, k, flip = false) =>
    `<use href="#suit${s}" fill="${colorOf(s)}" stroke="${colorOf(s)}" stroke-width="6" stroke-linejoin="round" transform="translate(${x} ${y}) scale(${k})${flip ? ' rotate(180)' : ''}"/>`;

  // Positions classiques (x, y, retournée ?) dans une carte 100x140
  const L = 30, M = 50, R = 70, T = 26, B = 114;
  const LAYOUT = {
    2: [[M, T], [M, B, 1]],
    3: [[M, T], [M, 70], [M, B, 1]],
    4: [[L, T], [R, T], [L, B, 1], [R, B, 1]],
    5: [[L, T], [R, T], [M, 70], [L, B, 1], [R, B, 1]],
    6: [[L, T], [R, T], [L, 70], [R, 70], [L, B, 1], [R, B, 1]],
    7: [[L, T], [R, T], [M, 48], [L, 70], [R, 70], [L, B, 1], [R, B, 1]],
    8: [[L, T], [R, T], [M, 48], [L, 70], [R, 70], [M, 92, 1], [L, B, 1], [R, B, 1]],
    9: [[L, T], [R, T], [L, 55], [R, 55], [M, 70], [L, 85, 1], [R, 85, 1], [L, B, 1], [R, B, 1]],
    10: [[L, T], [R, T], [M, 41], [L, 55], [R, 55], [L, 85, 1], [R, 85, 1], [M, 99, 1], [L, B, 1], [R, B, 1]],
  };

  // Tête commune : cou, visage ovale, yeux en amande avec reflet
  const head = (smile = true) =>
    `<rect x="46.5" y="45" width="7" height="8" rx="2" fill="${SKIN_D}"/>` +
    `<ellipse cx="50" cy="39.5" rx="9" ry="10" fill="${SKIN}"/>` +
    `<ellipse cx="46.6" cy="40" rx="1.3" ry="1.6" fill="${INK}"/><ellipse cx="53.4" cy="40" rx="1.3" ry="1.6" fill="${INK}"/>` +
    `<circle cx="47" cy="39.4" r=".45" fill="#fff"/><circle cx="53.8" cy="39.4" r=".45" fill="#fff"/>` +
    (smile ? `<path d="M48.2 44.6 Q50 46.2 51.8 44.6" stroke="#b9645a" stroke-width=".9" fill="none" stroke-linecap="round"/>` : '');
  // Épaules arrondies dans la couleur de l'enseigne
  const shoulders = main => `<path d="M24 70 C24 57.5 35 51.5 50 51.5 C65 51.5 76 57.5 76 70Z" fill="${main}"/>` +
    `<path d="M28 70 C29 61 37 56 44 54.5" stroke="#ffffff30" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;

  // Moitié haute d'une figure (cadre 20..80 x 16..70), copiée ensuite retournée.
  function figureHalf(rank, s) {
    const main = MAIN[s], acc = ACCENT[s];
    let h = shoulders(main);
    if (rank === 11) { // Roi : barbe blanche, couronne, col d'hermine, sceptre
      h += `<path d="M30 59 Q50 71 70 59 L70 55 Q50 66.5 30 55Z" fill="#fff"/>` +
        [[36, 59.6], [43.5, 62.6], [56.5, 62.6], [64, 59.6]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx=".9" ry="1.4" fill="${INK}"/>`).join('');
      h += `<ellipse cx="40.6" cy="38" rx="2.6" ry="4.8" fill="#e9e4dc"/><ellipse cx="59.4" cy="38" rx="2.6" ry="4.8" fill="#e9e4dc"/>`;
      h += head(false);
      h += `<path d="M41 40.5 C41 51 45 56.5 50 56.5 C55 56.5 59 51 59 40.5 C57 46 54 47.2 50 47.2 C46 47.2 43 46 41 40.5Z" fill="#eeeae3"/>`;
      h += `<path d="M45.4 45.6 Q50 42.6 54.6 45.6 Q50 47 45.4 45.6Z" fill="#d6cfc4"/>`;
      h += `<path d="M39 31.5 L38.6 21 L44.2 26 L50 18 L55.8 26 L61.4 21 L61 31.5 Q50 34 39 31.5Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width=".8" stroke-linejoin="round"/>`;
      h += `<circle cx="38.6" cy="20.6" r="1.7" fill="${GOLD}"/><circle cx="50" cy="17.6" r="1.7" fill="${GOLD}"/><circle cx="61.4" cy="20.6" r="1.7" fill="${GOLD}"/>`;
      h += `<circle cx="50" cy="28.2" r="1.9" fill="${acc}"/><circle cx="43.5" cy="29.4" r="1.1" fill="#fff"/><circle cx="56.5" cy="29.4" r="1.1" fill="#fff"/>`;
      h += `<path d="M71 70 L71 45" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round"/><circle cx="71" cy="42" r="3.4" fill="${acc}" stroke="${GOLD}" stroke-width="1.3"/>`;
    } else if (rank === 10) { // Dame : cheveux longs dorés, diadème, collier de perles, rose
      h += `<path d="M38.5 40 C38.5 26.5 61.5 26.5 61.5 40 L62.5 56 C58 58.5 42 58.5 37.5 56Z" fill="#e0a23c"/>`;
      h += head(true);
      h += `<path d="M40.6 37.5 C41 28.6 59 28.6 59.4 37.5 C56 33.4 53 32.8 50 34.4 C47 32.8 44 33.4 40.6 37.5Z" fill="#e8ae48"/>`;
      h += `<path d="M42 30.5 Q50 26 58 30.5 L56 27.4 L53 28.3 L50 23.6 L47 28.3 L44 27.4Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width=".6" stroke-linejoin="round"/><circle cx="50" cy="27" r="1.4" fill="${acc}"/>`;
      h += `<path d="M38 55 Q50 64 62 55" stroke="${GOLD}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
      h += [40.5, 44.5, 48.3, 51.7, 55.5, 59.5].map((x, i) => `<circle cx="${x}" cy="${[56.4, 58.6, 59.6, 59.6, 58.6, 56.4][i]}" r="1.1" fill="#fff" stroke="#e8dcc8" stroke-width=".3"/>`).join('');
      h += `<path d="M29 70 C29 63 30 56 30 50" stroke="#3a9d5d" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M30 60 q-5 -2 -6 -6 q5 0 6 6Z" fill="#3a9d5d"/>`;
      h += `<circle cx="30" cy="47.5" r="3.6" fill="${acc}"/><path d="M28.2 47.2 q1.8 -2 3.6 0 q-1.8 2 -3.6 0Z" fill="#ffffff66"/>`;
    } else { // Valet : cheveux courts, béret à plume, tunique à boutons, épée
      h += `<path d="M43 52 Q50 57.5 57 52 L56 55.5 Q50 60 44 55.5Z" fill="#fff"/>`;
      h += `<circle cx="50" cy="61.5" r="1.4" fill="${GOLD}"/><circle cx="50" cy="66.5" r="1.4" fill="${GOLD}"/>`;
      h += `<ellipse cx="41" cy="40" rx="1.8" ry="3.4" fill="#7a4a2a"/><ellipse cx="59" cy="40" rx="1.8" ry="3.4" fill="#7a4a2a"/>`;
      h += head(true);
      h += `<path d="M40.8 38.5 C40.5 30 59.5 30 59.2 38.5 C57 34.6 54 33.6 50 34.2 C46 33.6 43 34.6 40.8 38.5Z" fill="#8a5632"/>`;
      h += `<path d="M38.5 31 C39.5 21.5 62.5 21.5 63.5 31 Q51 34 38.5 31Z" fill="${acc}"/><path d="M39.5 30.4 Q51 33.2 62.5 30.4" stroke="${GOLD}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
      h += `<path d="M60 27 C67 18 74 15.5 77 18.5 C72 19.6 67 22.6 62.4 28.4Z" fill="#fff" stroke="#e3dccf" stroke-width=".6"/><circle cx="60.6" cy="27.6" r="1.6" fill="${GOLD}"/>`;
      h += `<path d="M29 70 L29 41" stroke="#c9d1da" stroke-width="2.2" stroke-linecap="round"/><path d="M25 46.5 H33" stroke="${GOLD}" stroke-width="2.2" stroke-linecap="round"/><circle cx="29" cy="49" r="1.2" fill="${GOLD}"/>`;
    }
    return h;
  }

  function face(c) {
    const r = c >> 2, s = c & 3, col = colorOf(s);
    const label = { 8: '10', 9: 'V', 10: 'D', 11: 'R' }[r] || RANKS[r]; // index à la française
    const idx = `<text x="11" y="21" text-anchor="middle" fill="${col}" font-family="${FONT}" font-weight="600" font-size="${label === '10' ? 15 : 18}" letter-spacing="-.5">${label}</text>${pip(s, 11, 31, 0.15)}`;
    let body = '';
    if (r <= 8) {
      (LAYOUT[r + 2] || []).forEach(([x, y, f]) => { body += pip(s, x, y, 0.21, !!f); });
    } else if (r === 12) { // As : grande enseigne sur un disque doux
      body = `<circle cx="50" cy="70" r="29" fill="${col}" opacity=".07"/>` + pip(s, 50, 70, s === 0 ? 0.55 : 0.46);
    } else {
      const half = figureHalf(r, s);
      body = `<clipPath id="fc${c}"><rect x="20" y="16" width="60" height="54" rx="12"/></clipPath>` +
        `<g clip-path="url(#fc${c})">${half}</g><g clip-path="url(#fc${c})" transform="rotate(180 50 70)">${half}</g>` +
        `<path d="M24 70 H76" stroke="${col}" stroke-opacity=".5" stroke-width="1" stroke-linecap="round" stroke-dasharray=".1 3"/>` +
        pip(s, 27, 23, 0.1) + pip(s, 73, 117, 0.1, true);
    }
    return `<symbol id="card${c}" viewBox="0 0 100 140">
      <rect x=".5" y=".5" width="99" height="139" rx="12" fill="#fffaf2"/>
      ${idx}<g transform="rotate(180 50 70)">${idx}</g>${body}</symbol>`;
  }

  function init() {
    // <g> (pas <symbol>) pour garder les enseignes centrées sur l'origine.
    const defs = SUIT_PATHS.map((p, i) => `<g id="suit${i}">${p}${SHINE}</g>`).join('') +
      '<pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r=".7" fill="#c9a06a" opacity=".22"/></pattern>';
    let faces = '';
    for (let c = 0; c < 52; c++) faces += face(c);
    const sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    sprite.setAttribute('width', '0'); sprite.setAttribute('height', '0');
    sprite.style.position = 'absolute';
    sprite.innerHTML = `<defs>${defs}</defs>${faces}`;
    document.body.prepend(sprite);
  }

  const html = (c, extra = '') => `<div class="card ${extra}"><svg viewBox="0 0 100 140"><use href="#card${c}"/></svg></div>`;
  return { init, html, colorOf };
})();
