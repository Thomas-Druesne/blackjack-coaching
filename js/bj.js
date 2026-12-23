'use strict';
// Moteur du blackjack : sabot, totaux, stratégie de base, déviations Hi-Lo et calcul d'espérance.
// Règles de la table : 6 jeux, le croupier reste sur tous les 17 (S17), blackjack payé 3 pour 2,
// double sur deux cartes quelconques et après séparation (DAS), jusqu'à 4 mains, As séparés : une carte chacun,
// abandon tardif (après vérification du blackjack), le croupier vérifie son blackjack avec un As ou un 10 visible,
// assurance payée 2 pour 1.
// Sources : tableau de stratégie de base 4-8 jeux S17/DAS/abandon (Wizard of Odds), Illustrious 18 et Fab 4
// (Don Schlesinger, Blackjack Attack — indices Hi-Lo 6 jeux S17 DAS), valeurs Hi-Lo (Harvey Dubner / Stanford Wong).

// Cartes : entier 0..51 -> rang = c>>2 (0=2 ... 8=10, 9=V, 10=D, 11=R, 12=As), couleur = c&3 (0=♠ 1=♥ 2=♦ 3=♣)
const RANKS = '23456789TJQKA';
const SUIT_SYM = ['♠', '♥', '♦', '♣'];
const RANK_ONE = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valet', 'Dame', 'Roi', 'As'];
const SUIT_NAME = ['pique', 'cœur', 'carreau', 'trèfle'];
const DECKS = 6, PENETRATION = 0.75; // carte de coupe aux trois quarts du sabot (4,5 jeux distribués)

const fmt = n => (Math.round(n * 10) / 10).toLocaleString('fr-FR');
const cardVal = c => { const r = c >> 2; return r <= 8 ? r + 2 : r === 12 ? 11 : 10; };
const hiLo = c => { const v = cardVal(c); return v <= 6 ? 1 : v >= 10 ? -1 : 0; };
const UP_FR = v => (v === 11 ? 'As' : String(v));
const COLS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const col = up => COLS.indexOf(up);

function newShoe(rng = Math.random) {
  const d = [];
  for (let k = 0; k < DECKS; k++) for (let i = 0; i < 52; i++) d.push(i);
  for (let i = d.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

// Total d'une main : { total, soft } (soft = un As compte 11 sans dépasser 21)
function handTotal(cards) {
  let t = 0, aces = 0;
  for (const c of cards) { const v = cardVal(c); t += v; if (v === 11) aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { total: t, soft: aces > 0 };
}
const isBJ = cards => cards.length === 2 && handTotal(cards).total === 21;
const isPair = cards => cards.length === 2 && cardVal(cards[0]) === cardVal(cards[1]);

/* ---------- Stratégie de base (6 jeux, S17, DAS, abandon tardif) ---------- */
// Colonnes : carte visible du croupier 2 3 4 5 6 7 8 9 10 As
// H tirer · S rester · D doubler (sinon tirer) · X doubler (sinon rester) · R abandonner (sinon tirer) · P séparer
const HARD = { 5: 'HHHHHHHHHH', 6: 'HHHHHHHHHH', 7: 'HHHHHHHHHH', 8: 'HHHHHHHHHH', 9: 'HDDDDHHHHH', 10: 'DDDDDDDDHH', 11: 'DDDDDDDDDH',
  12: 'HHSSSHHHHH', 13: 'SSSSSHHHHH', 14: 'SSSSSHHHHH', 15: 'SSSSSHHHRH', 16: 'SSSSSHHRRR', 17: 'SSSSSSSSSS' };
const SOFT = { 13: 'HHHDDHHHHH', 14: 'HHHDDHHHHH', 15: 'HHDDDHHHHH', 16: 'HHDDDHHHHH', 17: 'HDDDDHHHHH', 18: 'SXXXXSSHHH',
  19: 'SSSSSSSSSS', 20: 'SSSSSSSSSS', 21: 'SSSSSSSSSS' };
const PAIRS = { 2: 'PPPPPPHHHH', 3: 'PPPPPPHHHH', 4: 'HHHPPHHHHH', 6: 'PPPPPHHHHH', 7: 'PPPPPPHHHH', 8: 'PPPPPPPPPP',
  9: 'PPPPPSPPSS', 10: 'SSSSSSSSSS', 11: 'PPPPPPPPPP' };

// opts : { canDouble, canSplit, canSurrender }
function basicCode(cards, up, opts) {
  const { total, soft } = handTotal(cards);
  if (opts.canSplit && isPair(cards) && PAIRS[cardVal(cards[0])] && PAIRS[cardVal(cards[0])][col(up)] === 'P') return 'P';
  if (soft && total >= 13) return SOFT[total][col(up)];
  return HARD[Math.max(5, Math.min(17, total))][col(up)];
}
function resolve(code, opts) {
  if (code === 'R') return opts.canSurrender ? 'R' : 'H';
  if (code === 'D') return opts.canDouble ? 'D' : 'H';
  if (code === 'X') return opts.canDouble ? 'D' : 'S';
  return code;
}
const basicAction = (cards, up, opts) => resolve(basicCode(cards, up, opts), opts);

/* ---------- Déviations au compte Hi-Lo (vrai compte) ---------- */
// Illustrious 18 (hors assurance, traitée à part) : on applique `at` si vrai compte >= idx, sinon `below`.
const I18 = [
  { t: 16, up: 10, idx: 0, at: 'S', below: 'H', label: '16 contre 10' },
  { t: 15, up: 10, idx: 4, at: 'S', below: 'H', label: '15 contre 10' },
  { pair: 10, up: 5, idx: 5, at: 'P', below: 'S', label: '10-10 contre 5' },
  { pair: 10, up: 6, idx: 4, at: 'P', below: 'S', label: '10-10 contre 6' },
  { t: 10, up: 10, idx: 4, at: 'D', below: 'H', label: '10 contre 10' },
  { t: 12, up: 3, idx: 2, at: 'S', below: 'H', label: '12 contre 3' },
  { t: 12, up: 2, idx: 3, at: 'S', below: 'H', label: '12 contre 2' },
  { t: 11, up: 11, idx: 1, at: 'D', below: 'H', label: '11 contre As' },
  { t: 9, up: 2, idx: 1, at: 'D', below: 'H', label: '9 contre 2' },
  { t: 10, up: 11, idx: 4, at: 'D', below: 'H', label: '10 contre As' },
  { t: 9, up: 7, idx: 3, at: 'D', below: 'H', label: '9 contre 7' },
  { t: 16, up: 9, idx: 5, at: 'S', below: 'H', label: '16 contre 9' },
  { t: 13, up: 2, idx: -1, at: 'S', below: 'H', label: '13 contre 2' },
  { t: 12, up: 4, idx: 0, at: 'S', below: 'H', label: '12 contre 4' },
  { t: 12, up: 5, idx: -2, at: 'S', below: 'H', label: '12 contre 5' },
  { t: 12, up: 6, idx: -1, at: 'S', below: 'H', label: '12 contre 6' },
  { t: 13, up: 3, idx: -2, at: 'S', below: 'H', label: '13 contre 3' },
];
// Fab 4 : abandons au compte (abandonner si vrai compte >= idx)
const FAB4 = [
  { t: 14, up: 10, idx: 3, label: '14 contre 10' },
  { t: 15, up: 10, idx: 0, label: '15 contre 10' },
  { t: 15, up: 9, idx: 2, label: '15 contre 9' },
  { t: 15, up: 11, idx: 1, label: '15 contre As' },
];
const INSURANCE_INDEX = 3;

// Action recommandée. tc = vrai compte (null = joueur sans comptage : stratégie de base seule).
// Retourne { action, basic, dev } ; dev = déviation qui s'applique (même si elle conseille l'action de base).
function recommend(cards, up, opts, tc = null) {
  const basic = basicAction(cards, up, opts);
  if (tc === null) return { action: basic, basic, dev: null };
  const { total, soft } = handTotal(cards);
  if (opts.canSurrender && !soft) {
    const f = FAB4.find(d => d.t === total && d.up === up);
    if (f) {
      if (tc >= f.idx) return { action: 'R', basic, dev: { ...f, kind: 'Fab 4', applies: true, act: 'R' } };
    } else if (basic === 'R') return { action: 'R', basic, dev: null };
  }
  const pairV = isPair(cards) ? cardVal(cards[0]) : 0;
  const d = I18.find(x => x.up === up && (x.pair ? opts.canSplit && x.pair === pairV : !soft && x.t === total && basic !== 'P'));
  // Les déviations « doubler » (9/10/11) ne concernent que les deux premières cartes
  if (d && !(d.at === 'D' && !opts.canDouble)) {
    const act = tc >= d.idx ? d.at : d.below;
    return { action: act, basic, dev: { ...d, kind: 'Illustrious 18', applies: tc >= d.idx, act } };
  }
  // Fab 4 non déclenché : on ne joue pas l'abandon de base sur ces mains (ex. 15 contre 10 sous 0)
  if (opts.canSurrender && !soft && FAB4.some(f => f.t === total && f.up === up)) {
    const alt = resolve(basicCode(cards, up, { ...opts, canSurrender: false }), { ...opts, canSurrender: false });
    return { action: alt, basic, dev: { ...FAB4.find(f => f.t === total && f.up === up), kind: 'Fab 4', applies: false, act: alt } };
  }
  return { action: basic, basic, dev: null };
}

/* ---------- Espérance de chaque option (modèle « sabot infini », croupier sans blackjack) ---------- */
// shortcut: probabilités d'un sabot infini (écart < 1 % avec 6 jeux) ; resplit ignoré dans la valeur de séparation.
const PV = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(v => [v, v === 10 ? 4 / 13 : 1 / 13]);
function addCard(t, s, v) {
  t += v;
  if (v === 11) { if (s) t -= 10; else s = true; }
  if (t > 21 && s) { t -= 10; s = false; }
  return [t, s];
}
const dealerMemo = new Map();
function dealerFinal(t, s) { // distribution [17,18,19,20,21,bust]
  if (t > 21) return [0, 0, 0, 0, 0, 1];
  if (t >= 17) { const r = [0, 0, 0, 0, 0, 0]; r[t - 17] = 1; return r; }
  const k = t * 2 + (s ? 1 : 0);
  if (dealerMemo.has(k)) return dealerMemo.get(k);
  const r = [0, 0, 0, 0, 0, 0];
  for (const [v, p] of PV) { const [t2, s2] = addCard(t, s, v); dealerFinal(t2, s2).forEach((x, i) => { r[i] += p * x; }); }
  dealerMemo.set(k, r);
  return r;
}
const distMemo = {};
function dealerDist(up) { // sachant que le croupier n'a pas de blackjack (il a vérifié)
  if (distMemo[up]) return distMemo[up];
  const excl = up === 11 ? 10 : up === 10 ? 11 : 0;
  const pEx = excl ? PV.find(([v]) => v === excl)[1] : 0;
  const r = [0, 0, 0, 0, 0, 0];
  for (const [v, p] of PV) {
    if (v === excl) continue;
    const [t, s] = addCard(up, up === 11, v);
    dealerFinal(t, s).forEach((x, i) => { r[i] += p / (1 - pEx) * x; });
  }
  return (distMemo[up] = r);
}
const bustChance = up => dealerDist(up)[5];

function makeEV(up) {
  const D = dealerDist(up), hitMemo = new Map();
  // Rester : on gagne si le croupier saute ou finit plus bas (sous 17, seulement s'il saute)
  const standFix = t => {
    if (t > 21) return -1;
    let ev = D[5];
    for (let f = 17; f <= 21; f++) ev += (f < t ? 1 : f > t ? -1 : 0) * D[f - 17];
    return ev;
  };
  const best = (t, s) => (t > 21 ? -1 : t === 21 ? standFix(21) : Math.max(standFix(t), hit(t, s)));
  function hit(t, s) {
    const k = t * 2 + (s ? 1 : 0);
    if (hitMemo.has(k)) return hitMemo.get(k);
    let ev = 0;
    for (const [v, p] of PV) { const [t2, s2] = addCard(t, s, v); ev += p * best(t2, s2); }
    hitMemo.set(k, ev);
    return ev;
  }
  const dbl = (t, s) => { let ev = 0; for (const [v, p] of PV) ev += p * standFix(addCard(t, s, v)[0]); return 2 * ev; };
  function split(v) {
    let ev = 0;
    for (const [w, p] of PV) {
      const [t, s] = addCard(v, v === 11, w);
      ev += p * (v === 11 ? standFix(t) : Math.max(standFix(t), hit(t, s), dbl(t, s)));
    }
    return 2 * ev;
  }
  return { stand: standFix, hit, dbl, split };
}
const evCache = {};
// Espérance (en mises de départ de la main) de chaque option disponible.
function evOptions(cards, up, opts) {
  const E = (evCache[up] ||= makeEV(up));
  const { total, soft } = handTotal(cards);
  const out = { S: E.stand(total), H: total >= 21 ? -1 : E.hit(total, soft) };
  if (opts.canDouble) out.D = E.dbl(total, soft);
  if (opts.canSplit && isPair(cards)) out.P = E.split(cardVal(cards[0]));
  if (opts.canSurrender) out.R = -0.5;
  return out;
}
// Probabilité de sauter en tirant une carte sur un total dur
const playerBustChance = (total, soft) => (soft ? 0 : PV.reduce((s, [v, p]) => s + (total + (v === 11 ? 1 : v) > 21 ? p : 0), 0));

/* ---------- Comptage ---------- */
const trueCount = (rc, cardsLeft) => rc / Math.max(0.5, cardsLeft / 52);
// Rampe de mise conseillée (en unités) selon le vrai compte (écart 1-8, prudent pour 6 jeux)
const rampUnits = tc => (tc < 2 ? 1 : tc < 3 ? 2 : tc < 4 ? 4 : tc < 5 ? 6 : 8);

// Noms de cartes en toutes lettres
const cardName = c => `${RANK_ONE[c >> 2]} de ${SUIT_NAME[c & 3]}`;
const cardNameHTML = c => `<span class="cn${(c & 3) % 3 ? ' red' : ''}">${cardName(c)} <b>${SUIT_SYM[c & 3]}</b></span>`;
const cardsHTML = cs => cs.map(cardNameHTML).join(', ');
// final : main terminée, on n'affiche plus la double valeur « 8/18 »
const handTxt = (cards, final = false) => { const { total, soft } = handTotal(cards); return isBJ(cards) ? 'Blackjack' : soft && total < 21 && !final ? `${total - 10}/${total}` : String(total); };

if (typeof module !== 'undefined') module.exports = {
  RANKS, cardVal, hiLo, newShoe, handTotal, isBJ, isPair, basicAction, recommend, evOptions, dealerDist, bustChance,
  playerBustChance, trueCount, rampUnits, I18, FAB4, INSURANCE_INDEX, HARD, SOFT, PAIRS, DECKS, PENETRATION, UP_FR, fmt, handTxt,
};
