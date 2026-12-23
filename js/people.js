'use strict';
// Les joueurs de la table : 150 personnages humains (75 femmes, 75 hommes) dessinés en SVG à plat, et 500 prénoms.
// La galerie est fixe : le personnage n° 12 a toujours la même tête. Le prénom, lui, est tiré au hasard à chaque partie.
const People = (() => {
  const mix = (a, b, k) => '#' + [1, 3, 5].map(i => {
    const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
    return Math.round(x + (y - x) * k).toString(16).padStart(2, '0');
  }).join('');
  const mirror = s => `<g transform="translate(100 0) scale(-1 1)">${s}</g>`;
  const both = s => s + mirror(s);
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const line = (d, col, w = 1.2, more = '') => `<path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const dots = (pts, r, fill) => pts.map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q || r}" fill="${fill}"/>`).join('');

  /* ---------- Palettes ---------- */
  const SKINS = ['#fbe3d2', '#f6d3b8', '#efc3a0', '#e3b08a', '#d29a70', '#bd8259', '#a26a45', '#855237', '#69402b', '#4e2f21'];
  const HAIR = {
    noir: '#1d1a1c', brunFonce: '#35241d', brun: '#553725', chatain: '#7a5133', chatainClair: '#a07043',
    blond: '#d3a85c', blondClair: '#ecd08e', roux: '#b8542a', auburn: '#7d3322', poivre: '#77757a', gris: '#a9a8ac', blanc: '#e6e3de',
  };
  const IRIS = ['#4a2f1d', '#6b4526', '#7a6a35', '#4d7652', '#4a7ba0', '#6d8794'];
  const CLOTHES = ['#2f4a6d', '#8c3440', '#3f6b58', '#d9d2c3', '#34363f', '#c98b3c', '#6b4d78', '#4f86a0', '#b65f45', '#7b8450', '#ece7dc', '#a8697c'];
  // Couleurs de siège (fond du portrait, nom dans l'historique) : lisibles sur fond sombre
  const SEAT_COLORS = ['#6fa8dc', '#e08a72', '#7fbf8e', '#c79be0', '#e0a95a', '#6fc4bd', '#e08fae', '#a9b665', '#93a4ec', '#d0a08a'];

  /* ---------- Coiffures ---------- */
  // Calotte : contour extérieur du crâne (sommet top, bas des côtés y), fermée par une ligne d'implantation.
  const cap = (top, y, edge, x = 27.5) => `M${x} ${y} C${x - 2.5} ${top + 11} 36 ${top} 50 ${top} C64 ${top} ${102.5 - x} ${top + 11} ${100 - x} ${y} ${edge}Z`;
  const EDGE = {
    droit: 'L70.6 47 C70 40 67 35 61 34.5 Q50 33 39 34.5 C33 35 30 40 29.4 47',
    raie: 'L70.6 47 C70 41 68 37 64 34.5 C54 36.5 44 34 38 28.5 C36 35 31 39 29.4 47',
    frange: 'L70.8 50 C70.6 45 69.5 42.5 68 41 Q50 44.5 32 41 C30.5 42.5 29.4 45 29.2 50',
    milieu: 'L71 54 C69.5 43 61 37 50 28 C39 37 30.5 43 29 54',
    golfe: 'L70.6 47 C70 40 68.5 33 63.5 29.5 C60 33 57 31.5 50 31 C43 31.5 40 33 36.5 29.5 C31.5 33 30 40 29.4 47',
    pointe: 'L70.6 47 C70 39 66 32.5 60 32.5 Q55 32.5 50 36.5 Q45 32.5 40 32.5 C34 32.5 30 39 29.4 47',
    meche: 'L70.8 50 C70.5 44 69 41 67 39 C58 40 46 37 40 29 C38 37 32 42 29.2 50',
  };
  const LONG = 'M27 46 C23 26 36 15.5 50 15.5 C64 15.5 77 26 73 46 C74 62 76 78 79 96 L21 96 C24 78 26 62 27 46Z';
  const MID = 'M27 46 C23 26 36 15.5 50 15.5 C64 15.5 77 26 73 46 C75 58 76 68 75 78 Q62 82 50 80 Q38 82 25 78 C24 68 25 58 27 46Z';
  const BOB = 'M27 46 C23 26 36 15.5 50 15.5 C64 15.5 77 26 73 46 C75.5 55 76 63 73.5 69 Q66 72 60 69 L40 69 Q34 72 26.5 69 C24 63 24.5 55 27 46Z';
  const LOCK = 'M29 45 C24.5 58 25 76 21.5 95 L32 95 C34.5 80 32 64 31.5 50Z'; // mèche longue devant l'épaule
  // Couronne de boucles autour du visage : rx, ry du nuage, r = taille d'une boucle, bas = angle où elle s'arrête
  const cloud = (rx, ry, r, low, cy = 40) => {
    const pts = [];
    for (let a = -low; a <= 180 + low; a += 15) pts.push([+(50 + rx * Math.cos(a * Math.PI / 180)).toFixed(1), +(cy - ry * Math.sin(a * Math.PI / 180)).toFixed(1)]);
    return pts;
  };
  const row = (y0, r, bow = 4, n = 8, x0 = 31) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1) * 2 - 1;
    return [+(50 + t * (50 - x0)).toFixed(1), +(y0 + bow * t * t).toFixed(1), r];
  });
  const ropes = (xs, y0, y1, w, H, D) => xs.map((x, i) => line(`M${x} ${y0} Q${x + (x < 50 ? -4 : 4)} ${(y0 + y1) / 2} ${x + (x < 50 ? -3 : 3)} ${y1 - (i % 3) * 3}`, i % 2 ? H : D, w)).join('');
  // Tresse : chapelet de mailles
  const braid = (pts, H, D, r = 4) => pts.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.95}" fill="${i % 2 ? H : D}"/>`).join('');
  const down = (x, y0, y1, dx = 0) => { const o = []; for (let y = y0, k = 0; y <= y1; y += 5, k++) o.push([x + dx * k, y]); return o; };

  // Chaque coiffure rend { b : derrière la tête, f : devant }. H = teinte, D = ombre, L = reflet.
  const STYLES = {
    h: { // hommes
      rase: (H) => ({ f: P(cap(22, 46, EDGE.droit, 28.6), H, 'opacity=".6"') }),
      boule: () => ({ f: line('M38 29 Q45 24.5 53 25.5', '#ffffff', 2.4, 'opacity=".35"') }),
      militaire: (H, D, L) => ({ f: P(cap(20.5, 45, EDGE.droit, 28.4), H) + line('M38 26 Q50 22.5 62 26', L, 1.2, 'opacity=".6"') }),
      raieCote: (H, D, L) => ({ f: P(cap(16.5, 47, EDGE.raie), H) + line('M38 28.5 Q38 22 41 18.5', D) + line('M44 28 Q56 26 65 31 M46 22 Q58 21 67 28', L, 1.2, 'opacity=".6"') }),
      gomine: (H, D, L) => ({ f: P(cap(18, 47, EDGE.pointe), H) + line('M43 32 Q44 24 50 19.5 M50 35 Q51 26 54 20 M58 32 Q60 25 60 21 M36 34 Q36 27 42 21', L, 1, 'opacity=".55"') }),
      banane: (H, D, L) => ({ f: P(cap(20, 47, EDGE.droit), D) + P('M33 34 C28 22 36 9.5 51 9.5 C65 9.5 74 18 70 32 C62 27 52 34 44 31 Q38 30 33 34Z', H) + line('M38 25 C41 16 53 13 63 18 M42 29 C46 22 56 20 65 25', L, 1.3, 'opacity=".6"') }),
      degrade: (H, D, L) => ({ f: P(cap(21, 48, EDGE.droit, 28.4), H, 'opacity=".45"') + P('M32 33 C29 18 40 13.5 51 13.5 C63 13.5 71 19 68 33 Q50 28.5 32 33Z', H) + line('M40 21 Q50 16.5 61 21', L, 1.3, 'opacity=".5"') }),
      brosse: (H, D) => ({ f: P(cap(22, 48, EDGE.droit, 28.4), H, 'opacity=".5"') + P('M31 35 C29 29 29.5 22 33 19 Q36 16.5 41 16.5 L59 16.5 Q64 16.5 67 19 C70.5 22 71 29 69 35 Q50 29.5 31 35Z', H) + line('M38 19.5 v4 M44 18.5 v4 M50 18.5 v4 M56 18.5 v4 M62 19.5 v4', D, 1.1, 'opacity=".55"') }),
      afroCourt: (H) => ({ b: dots(cloud(21, 21, 0, 0), 6, H) + `<ellipse cx="50" cy="35" rx="23" ry="18" fill="${H}"/>`, f: P(cap(19, 46, EDGE.droit), H) }),
      afro: (H, D, L) => ({ b: dots(cloud(27, 27, 0, 12, 37), 8.5, H) + `<ellipse cx="50" cy="35" rx="29" ry="26" fill="${H}"/>`, f: P(cap(19, 46, EDGE.droit), H) + line('M31 17 q3 -3 6 -1 M46 11 q4 -2 7 0 M63 16 q4 0 5 3 M25 32 q1 -4 4 -4', L, 1.3, 'opacity=".45"') }),
      boucle: (H, D, L) => ({ f: P(cap(19, 46, EDGE.droit), H) + dots([...row(29, 5, 7, 7, 31), ...row(21, 5.8, 9, 6, 33)], 5, H) + line('M35 25 q3 -4 6 0 M46 21 q3 -4 6 0 M58 24 q3 -4 6 0 M41 30 q3 -3 5 0 M54 29 q3 -3 5 0', L, 1.2, 'opacity=".5"') }),
      decoiffe: (H, D, L) => ({ f: P(cap(18, 48, 'L70.6 48 L68 38 L64 41 L60 34 L55 40 L50 33 L44 40 L40 34 L35 40 L32 37 L29.4 48'), H) + P('M30 30 Q26.5 24 29.5 20 Q33 20 35 21 Q35 15 40 13.5 Q43 15 44.5 17 Q48 12 54 12.5 Q55.5 14.5 55.5 17 Q61 13.5 66 16 Q66 19 65 21 Q70 21 72 25 Q71 28 69.5 31Z', H) + line('M39 21 L43 27 M52 18 L53 26 M62 21 L60 28', L, 1.2, 'opacity=".5"') }),
      rideau: (H, D, L) => ({ b: P(cap(15.5, 60, 'L70 62 L30 62', 26.5), D), f: P(cap(16, 55, EDGE.milieu, 26.5), H) + line('M50 28 V17', D) + line('M44 24 C36 29 32 36 31 45 M56 24 C64 29 68 36 69 45', L, 1.1, 'opacity=".5"') }),
      long: (H, D, L) => ({ b: P(LONG, D), f: P(cap(15.5, 56, EDGE.milieu, 26), H) + both(P(LOCK, H)) + line('M50 28 V17', D) + line('M44 23 C35 29 31 38 30 52 M56 23 C65 29 69 38 70 52', L, 1.1, 'opacity=".45"') }),
      chignon: (H, D, L) => ({ b: `<circle cx="50" cy="13" r="8.5" fill="${D}"/><circle cx="50" cy="12.5" r="7.2" fill="${H}"/>`, f: P(cap(19, 46, EDGE.pointe), H) + line('M41 32 Q43 24 49 20 M50 35 V20 M59 32 Q57 24 51 20', L, 1, 'opacity=".5"') + line('M45 10.5 Q50 7.5 55 10.5', L, 1.1, 'opacity=".6"') }),
      catogan: (H, D, L) => ({ b: P('M66 58 C76 62 78 76 73 90 Q66 88 66 80Z', H), f: P(cap(18, 48, EDGE.raie), H) + line('M44 28 Q56 26 66 32 M45 22 Q58 21 67 28', L, 1.1, 'opacity=".5"') }),
      dreads: (H, D) => ({ b: ropes([28, 32, 37, 63, 68, 72], 30, 88, 6, H, D), f: P(cap(16, 46, EDGE.droit), H) + ropes([29, 71], 40, 82, 5.4, H, D) + line('M36 33 Q36 24 40 19 M43 33 Q43 24 46 17 M50 33 V17 M57 33 Q57 24 54 17 M64 33 Q64 24 60 19', D, 1.4, 'opacity=".8"') }),
      dreadsCourtes: (H, D) => ({ b: ropes([27, 73], 32, 56, 5, H, D), f: P(cap(17, 45, EDGE.droit), H) + [33, 39, 45, 51, 57, 63, 68].map((x, i) => line(`M${x} 24 Q${x - 2} 31 ${x - 1 + (i % 2) * 2} ${37 + (i % 3)}`, i % 2 ? H : D, 4.6)).join('') }),
      nattes: (H, D, L) => ({ b: ropes([33, 40, 60, 67], 60, 86, 3.6, H, D), f: P(cap(20, 46, EDGE.droit), H) + line('M34 36 Q33 28 39 23 M39.5 34.5 Q39 27 43.5 21.5 M45 34 Q45 27 47.5 21 M50 34 V20.5 M55 34 Q55 27 52.5 21 M60.5 34.5 Q61 27 56.5 21.5 M66 36 Q67 28 61 23', L, 1.1, 'opacity=".75" stroke-dasharray="1.6 1.4"') }),
      twists: (H, D) => ({ f: P(cap(20, 46, EDGE.droit), D) + dots([...row(31, 3.6, 6, 9, 31), ...row(24, 3.8, 8, 8, 32), ...row(18.5, 3.6, 6, 6, 36)], 3.6, H) }),
      degarni: (H, D, L) => ({ f: P(cap(19.5, 47, EDGE.golfe), H) + line('M42 27 Q50 23 58 27', L, 1.1, 'opacity=".5"') }),
      couronne: (H) => ({ f: both(P('M28.8 49 C26 42 26.5 34 31 29 C33.5 32 32.5 38 31.8 42 Q30.5 45 28.8 49Z', H)) + line('M40 27.5 Q47 24 54 25', '#ffffff', 2, 'opacity=".3"') }),
      cesar: (H, D, L) => ({ f: P(cap(18.5, 47, 'L70.6 47 C70 42 69 40 67 38 L62 37 L57 38.6 L52 37 L47 38.6 L42 37 L37 38.4 L33 38 C31 40 30 42 29.4 47'), H) + line('M39 27 Q50 22 61 27', L, 1.2, 'opacity=".5"') }),
      ondule: (H, D, L) => ({ b: P(cap(15, 58, 'L70 60 L30 60', 26), D), f: P(cap(15, 52, 'L72 53 C72 45 69 40 64 35 C58 38 53 33 48 35 C42 37 40 31 37 30 C36 37 31 42 28 53', 26), H) + line('M38 24 q5 -5 10 -1 t10 0 t9 3 M35 30 q3 -3 6 -1', L, 1.3, 'opacity=".55"') }),
      crete: (H, D, L) => ({ f: P(cap(21.5, 47, EDGE.droit, 28.5), H, 'opacity=".4"') + P('M39.5 34 C37.5 25 39 17 43.5 14 Q46 14.5 47 16 Q49 12 52.5 12 Q54 13.5 54 15.5 Q57 14 58.5 16 C62 20 62 27 60.5 34 Q50 30.5 39.5 34Z', H) + line('M47 28 V17 M53 28 V17', L, 1.2, 'opacity=".5"') }),
      bol: (H, D, L) => ({ f: P(cap(15.5, 51, EDGE.frange, 26.5), H) + line('M34 31 C38 22 49 18.5 60 21.5', L, 1.6, 'opacity=".45"') }),
      frangeMeche: (H, D, L) => ({ f: P(cap(16, 50, EDGE.meche, 27), H) + line('M41 27 C46 34 56 37 65 36.5 M44 22 C50 28 59 31 67 31', L, 1.2, 'opacity=".5"') }),
      turban: (H, D, L, c) => ({ f: P('M27 42 C22 22 36 9 50 9 C64 9 78 22 73 42 C67 33 58 31 50 36 C42 31 33 33 27 42Z', c) + line('M50 36 C44 28 34 26 27 33 M50 36 C46 22 36 17 30 23 M50 36 C56 28 66 26 73 33 M50 36 C54 22 64 17 70 23 M50 34 V11', mix(c, '#000000', 0.3), 1.2) }),
      bonnet: (H, D, L, c) => ({ f: both(P('M29 50 C27.5 45 28 42 29 39 L33 39 Q31 44 29 50Z', H)) + P('M27.5 34 C26 18 37 11.5 50 11.5 C63 11.5 74 18 72.5 34Z', c) + P('M26.5 32 Q50 25.5 73.5 32 L73.5 39.5 Q50 33.5 26.5 39.5Z', mix(c, '#000000', 0.18)) }),
      casquette: (H, D, L, c) => ({ f: both(P('M29 50 C27.5 45 28 41 29 38 L33 38 Q31 44 29 50Z', H)) + P('M28 35 C26 19 38 13 50 13 C62 13 74 19 72 35 Q50 28 28 35Z', c) + P('M29 34 Q50 25.5 71 34 Q74 38.5 70 40 Q50 32.5 30 40 Q26 38.5 29 34Z', mix(c, '#000000', 0.28)) + line('M50 13 V28', mix(c, '#000000', 0.2), 1) }),
    },
    f: { // femmes
      longRaie: (H, D, L) => ({ b: P(LONG, D), f: P(cap(15.5, 56, EDGE.milieu, 26), H) + both(P(LOCK, H)) + line('M50 28 V17', D) + line('M44 23 C35 29 31 38 30 54 M56 23 C65 29 69 38 70 54', L, 1.1, 'opacity=".5"') }),
      longFrange: (H, D, L) => ({ b: P(LONG, D), f: P(cap(15.5, 52, EDGE.frange, 26), H) + both(P(LOCK, H)) + line('M38 38 V30 M46 40 V31 M54 40 V31 M62 38 V30', D, 1, 'opacity=".5"') + line('M35 27 C40 20.5 51 18.5 61 21.5', L, 1.6, 'opacity=".5"') }),
      longCote: (H, D, L) => ({ b: P(LONG, D), f: P(cap(15.5, 54, EDGE.meche, 26), H) + P(LOCK, H) + P('M69 40 C76 54 74 76 79 95 L67 95 C68 80 69 64 68.5 50Z', H) + line('M41 27 C47 34 57 37 66 37 M44 21 C51 27 60 30 68 31', L, 1.2, 'opacity=".5"') }),
      ondule: (H, D, L) => ({ b: P('M27 44 C22 24 36 15 50 15 C64 15 78 24 73 44 C80 52 74 60 79 68 C84 78 78 86 80 95 L20 95 C22 86 16 78 21 68 C26 60 20 52 27 44Z', D), f: P(cap(15, 54, EDGE.raie, 26), H) + both(P('M29 46 C23 54 28 62 23 70 C19 79 24 86 21 95 L32 95 C35 86 29 80 32 71 C35 62 30 56 31.5 50Z', H)) + line('M44 28 Q56 26 66 33 M27 60 q-2 6 -1 10 M73 60 q2 6 1 10', L, 1.2, 'opacity=".5"') }),
      bouclesLongues: (H, D, L) => ({ b: dots([[26, 34], [23, 44], [21, 55], [20, 66], [21, 77], [25, 87], [74, 34], [77, 44], [79, 55], [80, 66], [79, 77], [75, 87], [34, 80], [66, 80]], 8, D) + P(MID, D), f: P(cap(17, 48, EDGE.droit), H) + dots([...row(28, 5.6, 8, 7, 29), ...row(20, 6, 9, 6, 33)], 5.6, H) + dots([[26, 46], [24, 56], [23, 67], [24, 78], [74, 46], [76, 56], [77, 67], [76, 78]], 5.6, H) + line('M35 25 q3 -4 6 0 M47 20 q3 -4 6 0 M59 24 q3 -4 6 0 M23 56 q3 -3 5 0 M73 67 q3 -3 5 0', L, 1.2, 'opacity=".5"') }),
      carre: (H, D, L) => ({ b: P(BOB, D), f: P(cap(15.5, 52, EDGE.raie, 26), H) + both(P('M28.6 44 C25 54 25 63 26.5 69 Q30 71 33 68.5 C31 61 31.5 54 31 47Z', H)) + line('M45 27 Q57 26 66 33 M46 21 Q58 20 68 28', L, 1.2, 'opacity=".5"') }),
      carreFrange: (H, D, L) => ({ b: P(BOB, D), f: P(cap(15.5, 52, EDGE.frange, 26), H) + both(P('M28.6 44 C25 54 25 63 26.5 69 Q30 71 33 68.5 C31 61 31.5 54 31 47Z', H)) + line('M35 27 C40 20.5 51 18.5 61 21.5', L, 1.6, 'opacity=".5"') }),
      carreLong: (H, D, L) => ({ b: P(MID, D), f: P(cap(15.5, 54, EDGE.milieu, 26), H) + both(P('M29 46 C24.5 57 25 68 25 78 Q29 80 33 77 C31.5 68 32 58 31.5 50Z', H)) + line('M50 28 V17', D) + line('M44 23 C36 29 32 37 30.5 50 M56 23 C64 29 68 37 69.5 50', L, 1.1, 'opacity=".5"') }),
      garconne: (H, D, L) => ({ f: P(cap(17, 50, 'L71 52 L69 43 C64 38 54 39 45 36 Q40 33 38 29 C37 36 32 41 29 52'), H) + line('M41 27 C46 33 56 35 66 36 M45 21.5 C52 26 60 28 68 31', L, 1.2, 'opacity=".5"') }),
      garconneCourte: (H, D, L) => ({ f: P(cap(19, 47, 'L70.6 48 L68.5 40 L64 37.5 L60 39 L55 36 L50 38.4 L45 36 L40 38 L36 37 L32 40 L29.4 48'), H) + line('M39 27 Q50 22 61 27', L, 1.2, 'opacity=".5"') }),
      queueHaute: (H, D, L) => ({ b: P('M58 13 C74 6 86 20 82 40 C80 54 85 62 80 74 C72 64 70 52 71 40 C71 30 66 22 58 19Z', H) + line('M66 14 C76 18 79 30 77 44', L, 1.3, 'opacity=".5"'), f: P(cap(18, 47, EDGE.droit), H) + `<ellipse cx="59" cy="16.5" rx="4" ry="3.4" fill="${D}"/>` + line('M36 34 Q42 23 56 18 M50 33 Q52 24 58 19 M64 35 Q66 26 60 19', L, 1, 'opacity=".5"') }),
      queueBasse: (H, D, L) => ({ b: '', f: P(cap(17.5, 50, EDGE.raie), H) + P('M68 66 C77 70 77 84 71 96 Q63 92 65 80 Q63 72 68 66Z', H) + `<circle cx="68" cy="67.5" r="2.6" fill="${D}"/>` + line('M44 28 Q56 26 66 32 M45 22 Q58 21 67 28', L, 1.1, 'opacity=".5"') }),
      chignonHaut: (H, D, L) => ({ b: `<circle cx="50" cy="11.5" r="10" fill="${D}"/><circle cx="50" cy="11" r="8.6" fill="${H}"/>` + line('M44 9 Q50 4.5 56 9 M45.5 13 Q50 9.5 54.5 13', L, 1.1, 'opacity=".55"'), f: P(cap(18.5, 47, EDGE.droit), H) + line('M38 33 Q42 25 48 20 M50 33 V20 M62 33 Q58 25 52 20', L, 1, 'opacity=".5"') }),
      chignonBas: (H, D, L) => ({ b: `<ellipse cx="50" cy="70" rx="15" ry="9" fill="${D}"/>` + both(`<circle cx="31" cy="67" r="6" fill="${H}"/>`), f: P(cap(16.5, 50, EDGE.milieu, 27), H) + line('M50 28 V18', D) + line('M44 24 C37 29 33 36 31 45 M56 24 C63 29 67 36 69 45', L, 1.1, 'opacity=".5"') }),
      deuxChignons: (H, D, L) => ({ b: both(`<circle cx="31" cy="18" r="8.4" fill="${D}"/><circle cx="31" cy="17.5" r="7" fill="${H}"/>`), f: P(cap(18, 48, EDGE.milieu), H) + line('M50 28 V19', D) + line('M44 24 Q36 30 32 40 M56 24 Q64 30 68 40', L, 1, 'opacity=".5"') }),
      deuxTresses: (H, D, L) => ({ b: '', f: P(cap(16.5, 52, EDGE.milieu, 26.5), H) + line('M50 28 V18', D) + braid([...down(27, 57, 92, -.6)], H, D) + braid([...down(73, 57, 92, .6)], H, D) + line('M44 24 Q36 30 31 42 M56 24 Q64 30 69 42', L, 1, 'opacity=".5"') }),
      tresseCote: (H, D, L) => ({ b: '', f: P(cap(16.5, 52, EDGE.raie, 26.5), H) + braid(down(72, 56, 94, -.8), H, D, 5) + line('M44 28 Q56 26 66 33 M45 22 Q58 21 68 28', L, 1.1, 'opacity=".5"') }),
      tresseCouronne: (H, D, L) => ({ b: '', f: P(cap(18, 48, EDGE.milieu), H) + braid(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (0.08 + 0.84 * i / 12); return [+(50 - 21.5 * Math.cos(a)).toFixed(1), +(37 - 18.5 * Math.sin(a)).toFixed(1)]; }), mix(H, L, 0.25), D, 3.9) }),
      afro: (H, D, L) => ({ b: dots(cloud(29, 28, 0, 18, 38), 9.5, H) + `<ellipse cx="50" cy="37" rx="31" ry="28" fill="${H}"/>`, f: P(cap(18, 46, EDGE.droit), H) + line('M29 17 q3 -3 6 -1 M46 9.5 q4 -2 7 0 M65 16 q4 0 5 3 M21 36 q1 -4 4 -4 M76 34 q3 1 3 5', L, 1.3, 'opacity=".45"') }),
      afroPuffs: (H, D, L) => ({ b: both(dots([[25, 20, 9], [19, 27, 7], [28, 11, 7], [18, 17, 7]], 7, H)), f: P(cap(19, 46, EDGE.milieu.replace(/54/g, '47')), H) + line('M50 28 V20', D) + both(line('M22 15 q3 -3 6 -1', L, 1.2, 'opacity=".45"')) }),
      afroChignon: (H, D, L, c) => ({ b: dots([[50, 9, 11], [38, 13, 8], [62, 13, 8], [43, 5, 7], [57, 5, 7]], 8, H), f: P(cap(19, 46, EDGE.droit), H) + line('M31 27 Q50 11.5 69 27', c, 3.6) }),
      bouclesCourtes: (H, D, L) => ({ b: dots([[27, 40], [26, 50], [73, 40], [74, 50]], 6.5, H), f: P(cap(18, 48, EDGE.droit), H) + dots([...row(29, 5.2, 8, 7, 30), ...row(21, 6, 9, 6, 32)], 5.2, H) + line('M35 26 q3 -4 6 0 M47 21 q3 -4 6 0 M59 25 q3 -4 6 0', L, 1.2, 'opacity=".5"') }),
      locks: (H, D) => ({ b: ropes([25, 30, 35, 65, 70, 75], 32, 95, 6.4, H, D), f: P(cap(15.5, 48, EDGE.raie, 26.5), H) + ropes([28, 72], 40, 93, 6, H, D) + line('M42 31 Q42 23 46 17 M50 34 Q50 24 51 16 M57 35 Q57 25 56 17 M64 35 Q64 25 61 19', D, 1.4, 'opacity=".8"') }),
      nattesLongues: (H, D, L) => ({ b: ropes([24, 28, 32, 36, 64, 68, 72, 76], 34, 97, 4, H, D), f: P(cap(16, 48, EDGE.milieu, 26.5), H) + ropes([28, 31, 69, 72], 44, 95, 3.6, H, mix(H, L, 0.35)) + line('M50 28 V17', L, 1, 'opacity=".6"') + line('M45 25 L36 21 M41 29 L31 27 M55 25 L64 21 M59 29 L69 27', L, 1, 'opacity=".6"') }),
      nattesChignon: (H, D, L) => ({ b: `<circle cx="50" cy="12" r="10.5" fill="${H}"/>` + line('M42 10 Q50 4 58 10 M41.5 14 Q50 8 58.5 14 M44 18 Q50 13 56 18', L, 1.1, 'opacity=".6"'), f: P(cap(19, 47, EDGE.droit), H) + line('M34 36 Q35 27 45 20 M40 34.5 Q41 27 47 20 M46 34 Q46 27 49 20 M54 34 Q54 27 51 20 M60 34.5 Q59 27 53 20 M66 36 Q65 27 55 20', L, 1, 'opacity=".7"') }),
      demiQueue: (H, D, L) => ({ b: P(LONG, D) + `<circle cx="50" cy="13" r="6.6" fill="${H}"/>`, f: P(cap(17, 52, EDGE.droit, 26.5), H) + both(P(LOCK, H)) + line('M38 33 Q42 25 48 19 M50 33 V19 M62 33 Q58 25 52 19', L, 1, 'opacity=".5"') }),
      effile: (H, D, L) => ({ b: P('M27 46 C22 26 36 15 50 15 C64 15 78 26 73 46 L78 58 L73 60 L79 72 L72 72 L75 83 L62 78 L38 78 L25 83 L28 72 L21 72 L27 60 L22 58Z', D), f: P(cap(15, 52, 'L73 56 L69 44 L64 47 L62 39 L56 43 L50 36 L44 43 L38 39 L36 47 L31 44 L27 56', 26), H) + line('M40 27 Q44 20 52 19 M58 26 Q60 22 58 19', L, 1.3, 'opacity=".5"') }),
      rasee: (H) => ({ f: P(cap(22, 45, EDGE.droit, 28.6), H, 'opacity=".55"') }),
      coteRase: (H, D, L) => ({ f: P(cap(21.5, 47, EDGE.droit, 28.5), H, 'opacity=".4"') + P('M37 27 C38 17 48 14 56 15 C70 17 77 28 74 46 C75 55 75 62 72 68 C68 62 71 54 70 46 C67 38 54 38 37 27Z', H) + line('M43 24 C51 31 62 32 70 39 M48 19 C57 23 66 26 72 35', L, 1.2, 'opacity=".5"') }),
      bandeau: (H, D, L, c) => ({ b: P(MID, D), f: P(cap(15.5, 54, EDGE.droit, 26), H) + both(P('M29 46 C24.5 57 25 68 25 78 Q29 80 33 77 C31.5 68 32 58 31.5 50Z', H)) + line('M28.5 33 C34 17.5 66 17.5 71.5 33', c, 4.4) }),
      volume: (H, D, L) => ({ b: P('M26 46 C18 24 34 9 50 9 C66 9 82 24 74 46 C80 56 80 66 84 71 C78 78 68 77 64 72 L36 72 C32 77 22 78 16 71 C20 66 20 56 26 46Z', D), f: P(cap(10.5, 52, EDGE.meche, 25), H) + both(P('M28 44 C23 54 23 64 17.5 70 C23 75 31 74 34 69 C31 62 31.5 54 31 47Z', H)) + line('M38 21 C46 13.5 58 14 66 21 M42 27 C50 33 60 35 67 35', L, 1.4, 'opacity=".5"') }),
      foulard: (H, D, L, c) => ({ b: P('M26 46 C21 24 36 13 50 13 C64 13 79 24 74 46 C76 62 78 74 80 86 L20 86 C22 74 24 62 26 46Z', mix(c, '#000000', 0.2)), f: P('M50 13 C32 13 23 27 26 48 C27 64 34 78 50 84 C66 78 73 64 74 48 C77 27 68 13 50 13Z M50 30 C62 30 68.5 38 68.5 50 C68.5 65 61 76.5 50 76.5 C39 76.5 31.5 65 31.5 50 C31.5 38 38 30 50 30Z', c, 'fill-rule="evenodd"') + P('M28 66 C34 82 60 82 73 62 C76 74 74 84 66 92 C50 96 34 94 26 86Z', c) + line('M31 74 C40 86 60 85 71 72 M35 21 C41 16 52 15 60 17', mix(c, '#000000', 0.25), 1.2) }),
      beret: (H, D, L, c) => ({ b: P(MID, D), f: P(cap(18, 54, EDGE.raie, 26), H) + both(P('M29 46 C24.5 57 25 68 25 78 Q29 80 33 77 C31.5 68 32 58 31.5 50Z', H)) + `<g transform="rotate(-9 50 20)"><ellipse cx="49" cy="20" rx="26" ry="10.5" fill="${c}"/><path d="M28 25 Q50 33 72 25" stroke="${mix(c, '#000000', 0.3)}" stroke-width="2.4" fill="none"/><path d="M49 10 v-3.5" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/></g>` }),
    },
  };
  const TEXTURES = new Set(['afroCourt', 'afro', 'dreads', 'dreadsCourtes', 'nattes', 'twists', 'afroPuffs', 'afroChignon', 'locks', 'nattesLongues', 'nattesChignon']);

  /* ---------- Visage et tenue ---------- */
  const HEADS = {
    ovale: 'M29 46 C29 30 38 22.5 50 22.5 C62 22.5 71 30 71 46 L71 53 C71 66 61.5 79 50 79 C38.5 79 29 66 29 53Z',
    rond: 'M28.5 46 C28.5 30 38 22.5 50 22.5 C62 22.5 71.5 30 71.5 46 L71.5 55 C71.5 69 62 78 50 78 C38 78 28.5 69 28.5 55Z',
    carre: 'M29 46 C29 30 38 22.5 50 22.5 C62 22.5 71 30 71 46 L71 58 C70.5 67 66 73 60 77 Q50 80.5 40 77 C34 73 29.5 67 29 58Z',
    fin: 'M29.5 46 C29.5 30 38 22.5 50 22.5 C62 22.5 70.5 30 70.5 46 L70 54 C69 65 60 80 50 80 C40 80 31 65 30 54Z',
  };
  function eyes(o, S2) {
    const lid = o.g === 'f' ? 1.9 : 1.4, ink = '#2a1c18';
    const shape = { rond: ['M36 50.5 Q41 45.2 46 50.5 Q41 54.8 36 50.5Z', 'M36 50.3 Q41 45.2 46 50.3'], amande: ['M35.6 50.4 Q41 45.6 46.4 50.4 Q41 54 35.6 50.2Z', 'M35.4 50.2 Q41 45.2 46.4 50'], bride: ['M35.6 49.9 Q40.5 46.4 46.4 50.7 Q41 53.4 35.6 49.8Z', 'M35.2 49.6 Q40.5 46 46.6 50.6'] }[o.eye];
    let e = P(shape[0], '#fbf7f2') + `<circle cx="41" cy="50.2" r="2.3" fill="${o.iris}"/><circle cx="41" cy="50.2" r="1.15" fill="#15100e"/><circle cx="41.8" cy="49.3" r=".65" fill="#fff"/>` + line(shape[1], ink, lid);
    if (o.g === 'f') e += line('M35.8 49.6 L33.8 48.2', ink, 1.3);
    if (o.age) e += line('M37 55 Q41 56.6 45 55 M33 52.6 l-2 1 M33.2 54.4 l-1.8 1.4', S2, 0.8);
    return both(e);
  }
  function brows(o, col) {
    const w = o.g === 'f' ? 1.5 : 2.5;
    return both(line({ arc: 'M35.4 44.6 Q40 41 46 43.4', droit: 'M35.4 43.8 Q41 42.4 46.2 43.6', haut: 'M35.4 43.6 Q40 39.6 46 42.6' }[o.brow], col, w));
  }
  const NOSES = {
    fin: 'M47.4 60 Q50 62 52.6 60', rond: 'M45.8 59.4 Q46.6 62 50 62 Q53.4 62 54.2 59.4', large: 'M44.6 59 Q45 62.2 48 61.6 Q50 63 52 61.6 Q55 62.2 55.4 59', droit: 'M51.6 51 L53.2 59.4 Q51.5 61.6 48 60.8',
  };
  function mouth(o, S2) {
    const lip = o.lip || mix(o.skin, '#9c4a44', 0.42), ink = mix(lip, '#2a1010', 0.45);
    if (o.g === 'f') return P('M43.4 66.8 Q47 65.2 50 66.4 Q53 65.2 56.6 66.8 Q50 74.4 43.4 66.8Z', lip) + (o.mouth === 'rire' ? P('M44.6 67.3 Q50 69 55.4 67.3 Q50 71.6 44.6 67.3Z', '#fffaf4') : line(o.mouth === 'calme' ? 'M43.8 67.2 Q50 69.2 56.2 67.2' : 'M43 66.4 Q50 70.8 57 66.4', ink, 1));
    if (o.mouth === 'rire') return P('M43 66.6 Q50 68 57 66.6 Q55 73 50 73 Q45 73 43 66.6Z', '#6d2a2a') + P('M44.4 67.1 Q50 68.4 55.6 67.1 L54.8 69 Q50 70 45.2 69Z', '#fffaf4');
    return line({ sourire: 'M43.6 67 Q50 71.4 56.4 67', calme: 'M44.4 68 Q50 69.4 55.6 68', coin: 'M44 68.4 Q51 70.4 56.6 66.6' }[o.mouth], ink, 1.8) + line('M47 72.6 Q50 73.6 53 72.6', S2, 1);
  }
  function facial(o, H) {
    const D = mix(H, '#000000', 0.12);
    const full = 'M29.2 52 C29 68 37 82 50 82 C63 82 71 68 70.8 52 C68.6 59 65 62.6 59 62.8 Q50 59.6 41 62.8 C35 62.6 31.4 59 29.2 52Z';
    const mous = 'M41.5 65.6 Q45 61.4 50 63 Q55 61.4 58.5 65.6 Q54 65.8 50 65 Q46 65.8 41.5 65.6Z';
    switch (o.beard) {
      case 'ombre': return P(full, H, 'opacity=".2"');
      case 'courte': return P(full, H, 'opacity=".72"');
      case 'pleine': return P(full, H) + P('M33 66 C34 84 42 91 50 91 C58 91 66 84 67 66 C62 76 38 76 33 66Z', H) + P(mous, D);
      case 'bouc': return P(mous, H) + P('M43 71 Q50 69.4 57 71 Q57.6 81 50 83 Q42.4 81 43 71Z', H) + both(line('M42.6 65.6 Q41.6 69 43.6 72.4', H, 2));
      case 'moustache': return P(mous, H);
      case 'barbiche': return P('M45.6 73.4 Q50 72 54.4 73.4 Q54.4 81.6 50 83 Q45.6 81.6 45.6 73.4Z', H);
      default: return '';
    }
  }
  const GLASSES = {
    rondes: both('<circle cx="41" cy="50.4" r="7" fill="#ffffff1c" stroke="#3a3230" stroke-width="1.4"/><path d="M34 49 L29 47.6" stroke="#3a3230" stroke-width="1.2"/>') + line('M48 49.6 Q50 48 52 49.6', '#3a3230', 1.4),
    carrees: both('<rect x="33.6" y="44.8" width="14.4" height="11" rx="2.6" fill="#ffffff1c" stroke="#1d1a1c" stroke-width="2"/><path d="M33.6 48 L29 47" stroke="#1d1a1c" stroke-width="1.4"/>') + line('M48 48.6 Q50 47.4 52 48.6', '#1d1a1c', 1.8),
    fines: both('<rect x="34" y="46" width="13.6" height="8.8" rx="3.6" fill="#ffffff1c" stroke="#b08d3e" stroke-width="1.1"/><path d="M34 48.6 L29 47.4" stroke="#b08d3e" stroke-width="1"/>') + line('M47.6 49 Q50 47.8 52.4 49', '#b08d3e', 1.1),
    papillon: both('<path d="M32.4 45 Q41 43.4 48 47.4 Q48.4 56 41 56 Q34.6 56 34.2 49.6Z" fill="#ffffff1c" stroke="#7d2b3c" stroke-width="1.8"/>') + line('M48 49 Q50 47.8 52 49', '#7d2b3c', 1.6),
  };
  const TORSO = depth => `M11 104 C12 91 23 85.5 39.5 82 Q50 ${depth} 60.5 82 C77 85.5 88 91 89 104Z`;
  function outfit(o, S2) {
    const c = o.cloth, D = mix(c, '#000000', 0.22), W = '#f3efe6';
    const collar = col => both(P('M40 80.5 L49.6 90 L42 95.5 L35.5 84Z', col, `stroke="${mix(col, '#000000', 0.18)}" stroke-width=".7"`));
    switch (o.top) {
      case 'chemise': return P(TORSO(92), c) + collar(mix(c, '#ffffff', 0.16)) + line('M50 91 V104', D, 1);
      case 'veste': return P(TORSO(92), W) + both(P('M11 104 C12 91 22 86 37 82.6 L47 104Z', c) + P('M37 82.4 L31.5 90 L36 92.5 L33.5 95 L46.6 104Z', D)) + collar(W);
      case 'cravate': return P(TORSO(92), W) + P('M47.4 90 L52.6 90 L51.8 93.4 L54 104 L46 104 L48.2 93.4Z', o.accent) + both(P('M11 104 C12 91 22 86 37 82.6 L46 104Z', c) + P('M37 82.4 L31.5 90 L36 92.5 L33.5 95 L45.6 104Z', D)) + collar(W);
      case 'croupier': return P(TORSO(92), W) + both(P('M22 104 C22 95 27 88.5 34 85 L50 104Z', c)) + collar(W) + both(P('M50 90.5 L42 86.4 Q40.4 90.5 42 94.6Z', '#8c2430')) + '<rect x="47.8" y="88.2" width="4.4" height="4.6" rx="1.2" fill="#6a1822"/>';
      case 'colRoule': return P(TORSO(88), c) + P('M39.6 75.5 Q50 82.5 60.4 75.5 L62 84.5 Q50 91 38 84.5Z', mix(c, '#ffffff', 0.12)) + line('M40 80 Q50 86.6 60 80', D, 0.9);
      case 'capuche': return P(TORSO(93), c) + P('M36.5 81 C30 86 33 93 50 98.5 C67 93 70 86 63.5 81 Q61 90 50 92.5 Q39 90 36.5 81Z', D) + line('M45 96 V104 M55 96 V104', W, 1.3);
      case 'colV': return P('M11 104 C12 91 23 85.5 39 82 L50 98 L61 82 C77 85.5 88 91 89 104Z', c) + line('M39 82 L50 98 L61 82', D, 1.8);
      case 'raye': return `<clipPath id="ry${o.uid}"><path d="${TORSO(92)}"/></clipPath>` + P(TORSO(92), W) + `<g clip-path="url(#ry${o.uid})">` + [87, 92.5, 98].map(y => `<rect x="5" y="${y}" width="90" height="2.6" fill="${c}"/>`).join('') + '</g>';
      case 'robe': return P('M13 104 C14 93 23 88 32 85.4 Q36 99 50 99 Q64 99 68 85.4 C77 88 86 93 87 104Z', c) + line('M32.5 86 Q36 99 50 99 Q64 99 67.5 86', D, 1.1);
      default: return P(TORSO(92), c) + line('M39.5 82 Q50 92 60.5 82', D, 1.8); // t-shirt, pull
    }
  }

  let uid = 0;
  function draw(o0) {
    const o = { ...o0, uid: ++uid };
    const H = o.hair, D = mix(H, '#000000', 0.28), L = mix(H, '#ffffff', 0.38), S2 = mix(o.skin, '#5a2416', 0.3);
    const h = STYLES[o.g][o.style](H, D, L, o.accent);
    const ears = o.style === 'foulard' ? '' : both(`<ellipse cx="28.6" cy="52" rx="3.6" ry="5.4" fill="${o.skin}"/>` + line('M27 50 Q29.6 51 28 55', S2, 0.9));
    const rings = !o.ring || o.style === 'foulard' ? '' : both(o.ring === 'creole' ? '<circle cx="27.4" cy="61" r="3.4" fill="none" stroke="#dcae45" stroke-width="1.3"/>' : `<circle cx="27.6" cy="58" r="1.6" fill="${o.ring === 'perle' ? '#fbf6ea' : '#dcae45'}"/>`);
    const freckles = o.freckles ? both(dots([[36, 57], [39, 58.6], [42, 57.2], [37.6, 60]], 0.6, S2)) : '';
    const lines = o.age ? both(line('M43.4 62 Q40.4 65 41 69', S2, 0.9)) + line('M42 38.6 Q50 37.2 58 38.6', S2, 0.8, 'opacity=".7"') : '';
    return `${h.b || ''}<path d="M11 104 C12 91 23 85.5 41.5 82 L41.5 66 L58.5 66 L58.5 82 C77 85.5 88 91 89 104Z" fill="${o.skin}"/>`
      + P('M41.5 74 Q50 86 58.5 74 L58.5 79 Q50 89 41.5 79Z', S2, 'opacity=".75"') + outfit(o, S2) + ears
      + P(HEADS[o.head], o.skin) + lines + freckles + eyes(o, S2) + brows(o, D)
      + line(NOSES[o.nose], S2, 1.5) + facial(o, H) + mouth(o, S2) + h.f + (GLASSES[o.glasses] || '') + rings;
  }
  const avatar = o => `<svg viewBox="0 0 100 100" aria-hidden="true">${draw(o)}</svg>`;

  /* ---------- Galerie : 75 femmes et 75 hommes, composés une fois pour toutes ---------- */
  function rng(seed) {
    return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const ROSTER = (() => {
    const R = rng(1961), pick = a => a[(R() * a.length) | 0], list = [];
    for (const g of ['f', 'h']) {
      const styles = Object.keys(STYLES[g]);
      const used = Object.fromEntries(styles.map(s => [s, []])); // teints déjà vus avec cette coiffure
      for (let i = 0; i < 75; i++) {
        const style = styles[i % styles.length], tex = TEXTURES.has(style);
        // Chaque teinte de peau revient aussi souvent ; coiffures crépues surtout sur peaux mates à noires
        let tone = (i * 7 + (g === 'h' ? 3 : 0)) % 10;
        if (tex && tone < 4) tone += 5;
        while (used[style].includes(tone)) tone = tex ? 4 + (tone - 3) % 6 : (tone + 1) % 10;
        used[style].push(tone);
        const age = ['couronne', 'degarni'].includes(style) || (!tex && !['crete', 'decoiffe', 'coteRase'].includes(style) && R() < 0.16);
        const tones = age ? ['poivre', 'gris', 'blanc'] : tone <= 2 ? ['noir', 'brun', 'chatain', 'chatainClair', 'blond', 'blondClair', 'roux', 'auburn']
          : tone <= 5 ? ['noir', 'brunFonce', 'brun', 'chatain', 'chatainClair', 'auburn'] : ['noir', 'noir', 'brunFonce', 'brun'];
        const hairName = pick(tones), cloth = pick(CLOTHES);
        const redhead = hairName === 'roux' || hairName === 'auburn';
        list.push({
          id: list.length + 1, g, style, tone, age, hairName, skin: SKINS[tone], hair: HAIR[hairName],
          head: pick(g === 'f' ? ['ovale', 'rond', 'fin'] : ['ovale', 'rond', 'carre', 'carre', 'fin']),
          eye: pick(['rond', 'amande', 'amande', 'bride']), iris: tone <= 2 ? pick(IRIS) : tone <= 5 ? pick(IRIS.slice(0, 4)) : pick(IRIS.slice(0, 2)),
          brow: pick(['arc', 'droit', 'haut']), nose: pick(['fin', 'rond', 'droit', 'large']),
          mouth: pick(['sourire', 'calme', 'coin', 'rire']),
          lip: g === 'f' ? mix(SKINS[tone], pick(['#a8323f', '#b04a58', '#8c2f45', '#c0604f']), 0.62) : '',
          beard: g === 'h' ? pick(['', '', 'ombre', 'courte', 'pleine', 'bouc', 'moustache', 'barbiche']) : '',
          glasses: R() < 0.24 ? pick(g === 'f' ? ['rondes', 'carrees', 'fines', 'papillon'] : ['rondes', 'carrees', 'fines']) : '',
          ring: g === 'f' ? pick(['', 'creole', 'perle', 'clou']) : R() < 0.1 ? 'clou' : '',
          freckles: tone <= 3 && (redhead || R() < 0.12),
          top: pick(g === 'f' ? ['tshirt', 'chemise', 'veste', 'colRoule', 'capuche', 'colV', 'raye', 'robe', 'robe'] : ['tshirt', 'chemise', 'veste', 'cravate', 'colRoule', 'capuche', 'colV', 'raye']),
          cloth, accent: pick(CLOTHES.filter(c => c !== cloth && c !== '#ece7dc')),
        });
      }
    }
    return list;
  })();

  // Ton portrait : toujours le même, en dehors des 150
  const HERO = { g: 'h', style: 'raieCote', tone: 1, skin: SKINS[1], hair: HAIR.brun, head: 'ovale', eye: 'amande', iris: IRIS[1], brow: 'droit', nose: 'fin',
    mouth: 'sourire', beard: '', glasses: '', ring: '', top: 'chemise', cloth: '#2f4a6d', accent: '#8c3440' };

  // Le croupier : chemise blanche, gilet noir, nœud papillon, mains posées sur la table (buste coupé pour laisser voir le rack de jetons)
  const DEALER = { g: 'h', style: 'gomine', skin: SKINS[3], hair: HAIR.noir, head: 'carre', eye: 'amande', iris: IRIS[0], brow: 'droit', nose: 'droit',
    mouth: 'sourire', beard: 'moustache', glasses: '', ring: '', top: 'croupier', cloth: '#23242b', accent: '#8c2430' };
  function croupier() {
    const W = '#f3efe6', S = '#d5cfc1', skin = DEALER.skin, S2 = mix(skin, '#5a2416', 0.3);
    const arm = P('M66 127 C46 130 33 140 32 156 Q32 168 37 178 L59 178 C62 168 61 158 66 147Z', W) + line('M64 141 C60 152 62 164 58.5 172', S, 1.5)
      + P('M36 171 L60 171 L59 179 L38 179Z', '#fbf9f3', `stroke="${S}" stroke-width="1"`)
      + P('M39 178 L58 178 C62 182 62 188 58 189 Q48 191 40 189 C36 187 36 182 39 178Z', skin) + line('M45 184 v4.6 M50 184 v5 M55 184 v4.4', S2, 1.1);
    return `<svg viewBox="0 0 200 190" width="190" height="180" aria-hidden="true"><clipPath id="crBuste"><path d="M0 0H200V147H0Z"/></clipPath>
      <g clip-path="url(#crBuste)"><g transform="translate(22 -4) scale(1.56)">${draw(DEALER)}</g></g>${arm}<g transform="translate(200 0) scale(-1 1)">${arm}</g></svg>`;
  }

  /* ---------- 500 prénoms : 250 féminins, 250 masculins ---------- */
  const NAMES = {
    f: `Adèle Agathe Agnès Aïcha Aïssatou Alba Alexandra Alice Alicia Aline Alix Alma Amandine Amélie Amina Amira Ana Anaïs Anastasia Andréa
      Angela Angélique Anissa Anita Anna Annabelle Anouk Apolline Ariane Assia Astrid Aude Audrey Aurélie Aurore Ava Awa Aya Ayumi Barbara
      Beatriz Bérénice Bianca Blanche Bruna Camélia Camille Capucine Carina Carla Carmen Caroline Cassandre Catalina Cécile Célestine Céline Chantal Charlène Charlotte
      Chiara Chloé Christelle Claire Clara Clarisse Claudia Clémence Clotilde Constance Coralie Coumba Cynthia Daniela Daphné Deborah Delphine Diana Dina Dounia
      Edith Eléa Elena Eliane Elif Elisa Elise Ella Elodie Eloïse Elsa Emilia Emma Erika Esma Esperanza Estelle Esther Eugénie Eva
      Fabienne Fanny Fanta Farah Fatima Fatou Faustine Fiona Flavie Fleur Flora Florence Francesca Frida Gabriela Gaëlle Garance Gloria Grace Greta
      Gwenaëlle Hana Hannah Haruka Héloïse Helena Hélène Hermine Hortense Ida Imane Inaya Inès Ingrid Irène Iris Isabelle Isaure Ivana Jade
      Jana Jasmine Jeanne Jennifer Jessica Joana Joséphine Judith Julia Julie Juliette Justine Kadiatou Karima Katia Kenza Khadija Kim Laetitia Laura
      Laure Laurence Léa Leïla Léna Léonie Leonor Leslie Lila Lina Linh Lisa Livia Lola Lou Louane Louise Lucie Lucille Ludivine
      Luna Lydia Lyna Madeleine Maëlle Maëva Mai Malika Manon Margaux Margot Maria Mariam Marianne Marina Marion Marjorie Marthe Mathilde Maya
      Mei Mélanie Mélissa Mia Mila Mina Mona Monica Myriam Nadia Naomi Nathalie Nawel Nina Noémie Nora Océane Odile Olga Olivia
      Ophélie Pauline Penda Perrine Priya Rachel Rania Rebecca Romane Rosa Rose Roxane Sabrina Salma Samira Sandra Sarah Selma Simone Sofia
      Solène Sonia Sophie Stella Suzanne Tatiana Valérie Victoire Yasmine Zoé`,
    h: `Aaron Abdel Abel Achille Adam Adel Adrien Ahmed Akira Alain Alan Alban Albert Aldo Alessandro Alexandre Alexis Alfred Ali Alioune
      Alphonse Amadou Amine Amir Anatole Andréas Andreï Ange Anthony Antoine Antonio Antony Armand Arnaud Arthur Aubin Auguste Aurélien Axel Aymeric
      Ayoub Baptiste Basile Bastien Benjamin Benoît Bernard Bilal Boris Boubacar Brahim Brice Bruno Carlos Cédric César Charles Cheikh Christian Christophe
      Clément Cléo Colin Côme Corentin Cyprien Cyril Damien Daniel Dario Darius David Denis Désiré Diego Dimitri Djibril Dominique Dorian Driss
      Dylan Eddy Edgar Edmond Eduardo Edouard Elias Elie Eliott Emile Emmanuel Enzo Eric Erwan Esteban Etienne Eugène Evan Fabien Fabrice
      Fabio Farid Félix Fernando Filipe Flavien Florent Florian Francis Franck François Frédéric Gabin Gabriel Gaël Gaétan Gaspard Gauthier Georges Gérald
      Gérard Germain Ghislain Gilles Giovanni Grégoire Grégory Guillaume Gustave Habib Hakim Hamza Haroun Hassan Hector Henri Hervé Hiroshi Hugo Ibrahim
      Idriss Igor Ilan Ilyes Isaac Ismaël Issa Ivan Jacques Jamal Jason Javier Jean Jérémie Jérôme Joachim Joël Jonas Jonathan Jordan
      Jorge José Joseph Joshua Jules Julien Junior Justin Kader Kamel Karim Kenji Kévin Khalil Kofi Lamine Laurent Léandre Léo Léon
      Léonard Liam Loïc Lorenzo Louis Luc Luca Lucas Lucien Ludovic Luis Maël Malik Mamadou Manuel Marc Marcel Marco Marius Martin
      Marvin Mateo Mathieu Mathis Matthias Maurice Max Maxence Maxime Mehdi Mickaël Miguel Milan Milo Mohamed Moussa Nabil Naël Nathan Nicolas
      Noah Noé Nolan Octave Olivier Omar Oscar Otto Ousmane Pablo Pascal Patrick Paul Pedro Philippe Pierre Quentin Rachid Rafael Raphaël
      Rayan Rémi Romain Samuel Sébastien Simon Théo Victor William Yanis`,
  };
  for (const g in NAMES) NAMES[g] = NAMES[g].trim().split(/\s+/);

  // n joueurs au hasard : personnages, prénoms et couleurs tous différents, prénom accordé au personnage
  function cast(n) {
    const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };
    const names = { f: shuffle(NAMES.f), h: shuffle(NAMES.h) }, colors = shuffle(SEAT_COLORS);
    return shuffle(ROSTER).slice(0, n).map((look, i) => ({ name: names[look.g][i], color: colors[i], look }));
  }

  return { ROSTER, NAMES, HERO, STYLES, SKINS, avatar, croupier, cast };
})();

if (typeof module !== 'undefined') module.exports = { People };
