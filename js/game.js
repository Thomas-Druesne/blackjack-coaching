'use strict';
// Déroulé d'une partie de blackjack : mises, distribution, assurance, décisions, croupier, paiements, coach.
// Coordonnées dans la scène 1280x720. Les sièges sont le centre du cercle de mise ; on joue de droite à gauche
// (première base à droite du point de vue du joueur, troisième base à gauche).
const SEAT_SETS = {
  1: { pos: [[640, 512]], hero: 0 },
  2: { pos: [[455, 500], [825, 500]], hero: 0 },
  3: { pos: [[325, 462], [640, 512], [955, 462]], hero: 1 },
  4: { pos: [[290, 448], [520, 512], [760, 512], [990, 448]], hero: 1 },
};
const SHOE_POS = { x: 1030, y: 200 }, DISCARD_POS = { x: 250, y: 200 }, RACK_POS = { x: 640, y: 150 };
const MIN_BET = 10;

const $ = s => document.querySelector(s);
const sleep = async ms => { // respecte la pause (bilan ouvert)
  await new Promise(r => setTimeout(r, ms));
  while (S.paused) await new Promise(r => setTimeout(r, 150));
};
const S = { players: [], dealer: { cards: [], hidden: true }, shoe: [], rc: 0, round: 0, decisions: [], auto: false, paused: false,
  level: 'normal', L: null, lastBet: 0, lastNet: 0 };
const stats = { rounds: 0, decisions: 0, good: 0, ok: 0, errors: 0, items: [] };
let scale = 1;

Cards.init();
$('#croupierArt').innerHTML = People.croupier();

/* ---------------- Jetons ---------------- */
const HUNDREDS = ['#3a3d4d', '#2fa36b', '#9b6bd6', '#f2c14e'];
function breakdown(amount) {
  const out = [], h = Math.floor(amount / 100), f = Math.floor((amount % 100) / 50), t = Math.floor((amount % 50) / 10), c = Math.floor((amount % 10) / 5);
  if (h) out.push([h, null]); if (f) out.push([f, '#e84a5f']); if (t) out.push([t, '#4a90e2']); if (c) out.push([c, '#e9e4d8']);
  return out;
}
function stackHTML(amount, maxCols = 4) {
  if (amount <= 0) return '';
  const parts = breakdown(amount), total = parts.reduce((s, [n]) => s + n, 0), perCol = Math.max(8, Math.ceil(total / maxCols));
  let h = '<div class="cstack">', colIdx = 0;
  for (const [n, c0] of parts) for (let left = n; left > 0; left -= perCol) {
    const k = Math.min(perCol, left), col = c0 || HUNDREDS[colIdx % HUNDREDS.length]; colIdx++;
    h += `<div class="ccol" style="height:${8 + k * 4}px">`;
    for (let i = 0; i < k; i++) h += `<i class="cchip" style="--c:${col};bottom:${i * 4}px"></i>`;
    h += '</div>';
  }
  return h + '</div>';
}
const chipColors = amount => breakdown(amount).flatMap(([n, col]) => Array(Math.min(n, 5)).fill(col).map((c, i) => c || HUNDREDS[i % HUNDREDS.length]));

function say(text, ms = 1800) {
  const b = $('#bubble'); b.textContent = text; b.classList.add('show');
  clearTimeout(say.t); say.t = setTimeout(() => b.classList.remove('show'), ms);
}
function log(html) {
  const l = $('#log'), d = document.createElement('div'); d.innerHTML = html; l.appendChild(d);
  while (l.children.length > 11) l.firstChild.remove();
}
const nameHTML = p => `<b style="color:${p.color}">${p.name}</b>`;

/* ---------------- Comptage ---------------- */
const decksLeft = () => S.shoe.length / 52;
const tc = () => trueCount(S.rc, S.shoe.length);
const counting = () => S.L.count;
function seen(c) { S.rc += hiLo(c); renderCount(); }
function renderCount() {
  $('#countBox').classList.toggle('hidden', !S.L.showCount);
  $('#countBox').innerHTML = `<div><span>Compte courant</span><b>${S.rc > 0 ? '+' : ''}${S.rc}</b></div>
    <div><span>Vrai compte</span><b>${Coach.tcTxt(tc())}</b></div><div><span>Jeux restants</span><b>${fmt(decksLeft())}</b></div>`;
  $('#handinfo').textContent = `${S.L.label} · Manche #${S.round} · ${fmt(decksLeft())} jeux dans le sabot · Blackjack payé 3 pour 2 · Mise ${MIN_BET} à ${fmt(maxBet())}`;
}
const maxBet = () => S.L.unit * 25;

/* ---------------- Rendu ---------------- */
function fitStage() {
  const w = $('#stageWrap');
  scale = Math.min(w.clientWidth / 1280, w.clientHeight / 720);
  $('#stage').style.transform = `scale(${scale})`;
}
function stageRect(el) {
  const r = el.getBoundingClientRect(), sr = $('#stage').getBoundingClientRect();
  return { x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale, w: r.width / scale, h: r.height / scale };
}
const center = el => { const r = stageRect(el); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

function buildSeats() {
  const set = SEAT_SETS[S.players.length];
  S.players.forEach((p, i) => {
    const [x, y] = set.pos[i];
    const el = document.createElement('div');
    el.className = 'bjseat' + (p.hero ? ' hero' : ''); el.id = 'seat' + i;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.innerHTML = `<div class="hands"></div>
      <div class="plate" style="--pc:${p.hero ? '#f2c14e' : p.color}"><div class="avatar" style="background:${p.color}">${People.avatar(p.look)}</div>
      <div class="info"><div class="name">${p.name}</div><div class="stack"></div></div></div><div class="badge"></div>`;
    $('#stage').appendChild(el);
    p.el = el;
  });
}
const handEl = (p, k) => p.el.querySelectorAll('.hand')[k];
// Reconstruit les mains d'un joueur (cartes déjà posées, sans animation)
function renderHands(p) {
  const box = p.el.querySelector('.hands');
  box.classList.toggle('multi', p.hands.length > 1);
  box.innerHTML = p.hands.map(() => `<div class="hand"><div class="htot"></div><div class="hcards"></div><div class="hbet"><div class="chips"></div><span></span></div><div class="hres"></div></div>`).join('');
  p.hands.forEach((h, k) => {
    handEl(p, k).querySelector('.hcards').innerHTML = h.cards.map(c => cwHTML(Cards.html(c), c)).join('');
    updateHand(p, k);
  });
}
function updateHand(p, k) {
  const h = p.hands[k], el = handEl(p, k);
  if (!el) return;
  const shown = h.cards.slice(0, h.visible ?? h.cards.length);
  const tot = el.querySelector('.htot');
  const txt = shown.length ? handTxt(shown, h.done) : '';
  if (tot.textContent !== txt) { tot.textContent = txt; bump(tot); }
  tot.classList.toggle('show', !!tot.textContent);
  tot.classList.toggle('bust', handTotal(shown).total > 21);
  tot.classList.toggle('bj', isBJ(shown) && !h.fromSplit && p.hands.length === 1);
  const chips = el.querySelector('.chips'), v = String(h.bet);
  if (chips.dataset.v !== v) { chips.dataset.v = v; chips.innerHTML = stackHTML(h.bet); el.querySelector('.hbet span').textContent = h.bet ? fmt(h.bet) : ''; }
  el.querySelector('.hbet').classList.toggle('empty', !h.bet);
  el.classList.toggle('active', S.active === h);
  const res = el.querySelector('.hres');
  res.textContent = h.res || ''; res.className = 'hres ' + (h.resCls || '') + (h.res ? ' show' : '');
}
function renderPlayer(p) {
  p.el.querySelector('.stack').textContent = p.out ? 'Partie finie' : fmt(p.bank);
  p.el.classList.toggle('turn', S.turnP === p);
  p.el.classList.toggle('out', !!p.out);
  p.hands.forEach((h, k) => updateHand(p, k));
}
const renderAll = () => S.players.forEach(renderPlayer);

function renderDealer() {
  const d = S.dealer, box = $('#dealerCards');
  const tot = $('#dealerTot');
  const shown = d.hidden ? d.cards.slice(0, 1) : d.cards;
  const txt = shown.length ? handTxt(shown, !d.hidden && handTotal(shown).total >= 17).replace('Blackjack', 'Blackjack !') : '';
  if (tot.textContent !== txt) { tot.textContent = txt; bump(tot); }
  tot.classList.toggle('show', !!shown.length);
  tot.classList.toggle('bust', handTotal(shown).total > 21);
  if (!box.children.length && d.cards.length) box.innerHTML = d.cards.map((c, i) => cwHTML(i === 1 && d.hidden ? '<div class="card back"></div>' : Cards.html(c), c)).join('');
}

// Relance une petite animation CSS « rebond »
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function popBadge(p, text, cls) {
  const b = p.el.querySelector('.badge');
  b.textContent = text; b.className = 'badge ' + cls;
  void b.offsetWidth; b.classList.add('pop');
}

/* ---------------- Animations ---------------- */
const EASE = 'cubic-bezier(.22,1,.36,1)';
const SPRING = 'cubic-bezier(.34,1.56,.64,1)';
// Petite inclinaison propre à chaque carte (stable d'un rendu à l'autre) : effet « posé à la main »
const tilt = c => ((c * 37) % 7 - 3) * 0.9;
const cwHTML = (inner, c) => `<div class="cw" style="rotate:${tilt(c)}deg">${inner}</div>`;
function squash(el, k = 1) {
  el.animate([{ transform: `scale(${1 + .14 * k},${1 - .12 * k})` }, { transform: `scale(${1 - .04 * k},${1 + .06 * k}) translateY(-3px)` }, { transform: 'none' }],
    { duration: 240 * pace(), easing: 'ease-out' });
}
async function flyCardTo(target, c = 0) {
  const t = stageRect(target);
  const g = document.createElement('div');
  g.className = 'card back ghost'; g.style.width = t.w + 'px'; g.style.height = t.h + 'px';
  $('#stage').appendChild(g);
  Sound.card();
  $('.shoe').animate([{ translate: '0 0' }, { translate: '-5px 3px' }, { translate: '0 0' }], { duration: 180 });
  const x0 = SHOE_POS.x - t.w / 2, y0 = SHOE_POS.y - t.h / 2, mx = (x0 + t.x) / 2, my = Math.min(y0, t.y) - 70;
  await g.animate([
    { transform: `translate3d(${x0}px,${y0}px,0) rotate(-30deg) scale(.55)`, opacity: 0 },
    { transform: `translate3d(${mx}px,${my}px,0) rotate(190deg) scale(1.12)`, opacity: 1, offset: 0.5 },
    { transform: `translate3d(${t.x}px,${t.y}px,0) rotate(${360 + tilt(c)}deg) scale(1)`, opacity: 1 },
  ], { duration: 290 * pace(), easing: 'cubic-bezier(.3,.75,.35,1)', fill: 'forwards' }).finished;
  g.remove();
}
async function flyChips(from, to, amount) {
  const cols = chipColors(amount).slice(0, 7);
  if (!cols.length) return;
  Sound.chip();
  await Promise.all(cols.map((col, i) => {
    const g = document.createElement('i');
    g.className = 'cchip chipfly'; g.style.setProperty('--c', col);
    $('#stage').appendChild(g);
    const jx = (Math.random() - 0.5) * 16, jy = (Math.random() - 0.5) * 8, mx = (from.x + to.x) / 2 + jx * 2, my = Math.min(from.y, to.y) - 70 - i * 6;
    const ex = to.x - 11 + jx * 0.3, ey = to.y - 4;
    return g.animate([
      { transform: `translate3d(${from.x - 11 + jx}px,${from.y - 4 + jy}px,0) scale(.7) rotate(0)`, opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { transform: `translate3d(${mx - 11}px,${my}px,0) scale(1.3,1.1) rotate(${jx > 0 ? 25 : -25}deg)`, offset: 0.5 },
      { transform: `translate3d(${ex}px,${ey + 2}px,0) scale(1.25,.7) rotate(0)`, offset: 0.84 },
      { transform: `translate3d(${ex}px,${ey - 5}px,0) scale(.95,1.1)`, offset: 0.93 },
      { transform: `translate3d(${ex}px,${ey}px,0) scale(1)`, opacity: 1 },
    ], { duration: 560 * pace(), delay: i * 45, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'forwards' }).finished.then(() => g.remove());
  }));
  popRing(to);
}
// Onde douce là où les jetons atterrissent
function popRing(pos, color = '#ffe08a') {
  const r = document.createElement('i');
  r.className = 'popring'; r.style.left = pos.x + 'px'; r.style.top = pos.y + 'px'; r.style.setProperty('--c', color);
  $('#stage').appendChild(r);
  r.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: .9 }, { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }],
    { duration: 480, easing: 'ease-out' }).finished.then(() => r.remove());
}
// Étincelles mignonnes (gain, blackjack)
function sparkle(pos, n = 10, colors = ['#ffe08a', '#ff9db0', '#9be7c4', '#a9c8ff']) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.className = 'sparkle'; s.textContent = i % 3 ? '✦' : '♥';
    s.style.left = pos.x + 'px'; s.style.top = pos.y + 'px'; s.style.color = colors[i % colors.length];
    $('#stage').appendChild(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * .5, d = 40 + Math.random() * 45;
    s.animate([
      { transform: 'translate(-50%,-50%) scale(.2) rotate(0)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 20}px)) scale(1.1) rotate(${a * 60}deg)`, opacity: 1, offset: .6 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.15}px), calc(-50% + ${Math.sin(a) * d + 10}px)) scale(.4) rotate(${a * 90}deg)`, opacity: 0 },
    ], { duration: 900 + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(() => s.remove());
  }
}
const pace = () => (S.auto ? 0.55 : 1);
const betPos = (p, k) => center(handEl(p, k).querySelector('.hbet'));
const platePos = p => center(p.el.querySelector('.avatar'));

// Tire une carte du sabot et la pose sur une main (face visible), avec l'animation.
async function dealTo(p, k) {
  const h = p.hands[k], c = draw();
  h.cards.push(c); h.visible = h.cards.length - 1;
  const wrap = document.createElement('div'); wrap.className = 'cw pending'; wrap.style.rotate = tilt(c) + 'deg';
  handEl(p, k).querySelector('.hcards').appendChild(wrap);
  await flyCardTo(wrap, c);
  wrap.classList.remove('pending'); wrap.innerHTML = Cards.html(c, 'flip'); squash(wrap);
  h.visible = h.cards.length; seen(c);
  updateHand(p, k);
  return c;
}
async function dealDealer(faceUp) {
  const c = draw(); S.dealer.cards.push(c);
  const wrap = document.createElement('div'); wrap.className = 'cw pending'; wrap.style.rotate = tilt(c) + 'deg';
  $('#dealerCards').appendChild(wrap);
  await flyCardTo(wrap, c);
  wrap.classList.remove('pending'); squash(wrap);
  wrap.innerHTML = faceUp ? Cards.html(c, 'flip') : '<div class="card back"></div>';
  if (faceUp) seen(c);
  renderDealer();
}
async function revealHole() {
  if (!S.dealer.hidden) return;
  S.dealer.hidden = false;
  const c = S.dealer.cards[1];
  const w = $('#dealerCards').children[1];
  w.innerHTML = Cards.html(c, 'flip'); squash(w, .7);
  Sound.card(); seen(c); renderDealer();
  await sleep(500 * pace());
}
function draw() {
  if (!S.shoe.length) S.shoe = newShoe(); // sécurité : ne devrait pas arriver avec la carte de coupe
  return S.shoe.pop();
}
// Fin de manche : les cartes partent vers la défausse
async function clearTable() {
  const ws = [...document.querySelectorAll('#stage .cw')];
  await Promise.all(ws.map((w, i) => {
    const r = stageRect(w);
    const dx = DISCARD_POS.x - r.x - r.w / 2, dy = DISCARD_POS.y - r.y - r.h / 2;
    return w.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(-12px) scale(1.06)', opacity: 1, offset: .22 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${200 + i * 7}deg) scale(.5)`, opacity: 0 },
    ], { duration: 520, delay: i * 30, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).finished;
  }));
  $('#dealerCards').innerHTML = ''; $('#dealerTot').classList.remove('show');
  S.dealer = { cards: [], hidden: true };
  S.players.forEach(p => { p.hands = [{ cards: [], bet: 0 }]; p.insurance = 0; renderHands(p); });
  $('#discardPile').style.height = Math.min(60, 4 + (S.L.decks * 52 - S.shoe.length) / 5) + 'px';
}

/* ---------------- Mises ---------------- */
let betResolve = null;
function heroBetPhase(p) {
  const h = p.hands[0];
  const want = Math.min(p.bank, Math.max(MIN_BET, S.lastBet || S.L.unit));
  h.bet = Math.min(want, maxBet()); updateHand(p, 0); renderPlayer(p);
  const refresh = () => {
    if ($('#betVal').textContent !== fmt(h.bet)) bump($('#betVal'));
    $('#betVal').textContent = fmt(h.bet);
    $('#btnDeal').disabled = h.bet < MIN_BET;
    $('#betInfo').innerHTML = `Bankroll <b>${fmt(p.bank - h.bet)}</b> · unité conseillée <b>${fmt(S.L.unit)}</b>${S.L.hint && counting() ? '' : ''}`;
    updateHand(p, 0);
  };
  $('#betChips').innerHTML = [10, 50, 100, 500].map(v => `<button class="chipbtn" data-v="${v}" style="--c:${breakdown(v)[0][1] || HUNDREDS[0]}"><span>${v}</span></button>`).join('');
  $('#betChips').querySelectorAll('button').forEach(b => b.onclick = () => {
    const before = h.bet; h.bet = Math.min(p.bank, maxBet(), h.bet + +b.dataset.v);
    if (h.bet > before) flyChips(center(b), betPos(p, 0), h.bet - before); else Sound.chip();
    bump(b); refresh();
  });
  $('#btnClear').onclick = () => { h.bet = 0; refresh(); };
  $('#btnHalf').onclick = () => { h.bet = Math.max(MIN_BET, Math.floor(h.bet / 20) * 10); refresh(); };
  $('#btnDoubleBet').onclick = () => { h.bet = Math.min(p.bank, maxBet(), h.bet * 2); Sound.chip(); refresh(); };
  refresh();
  $('#betbar').classList.remove('hidden');
  return new Promise(res => {
    betResolve = () => { if (h.bet < MIN_BET) return; betResolve = null; $('#betbar').classList.add('hidden'); res(h.bet); };
    if (S.auto) setTimeout(autoBet, 900);
  });
}
function autoBet() {
  if (!betResolve || !S.auto) return;
  if (S.paused) return setTimeout(autoBet, 400);
  const p = S.players.find(q => q.hero);
  p.hands[0].bet = Math.max(MIN_BET, Math.min(p.bank, AI.bet({ play: 'perfect' }, S.L.unit, p.bank, counting() ? tc() : null)));
  betResolve();
}
$('#btnDeal').onclick = () => betResolve && betResolve();

/* ---------------- Décisions du joueur ---------------- */
let heroResolve = null;
function heroTurn(p, h, opts) {
  Sound.turn();
  const up = cardVal(S.dealer.cards[0]);
  $('#btnHit').disabled = false; $('#btnStand').disabled = false;
  $('#btnDouble').disabled = !opts.canDouble; $('#btnSplit').disabled = !opts.canSplit; $('#btnSurrender').disabled = !opts.canSurrender;
  $('#abInfo').innerHTML = `Ta main : <b>${handTxt(h.cards)}</b> · Croupier : <b>${UP_FR(up)}</b>${p.hands.length > 1 ? ` · main ${p.hands.indexOf(h) + 1}/${p.hands.length}` : ''} · mise ${fmt(h.bet)}`;
  $('#btnHint').classList.toggle('hidden', !S.L.hint);
  $('#hintTxt').textContent = '';
  $('#btnHint').onclick = () => { $('#hintTxt').textContent = 'Conseil : ' + Coach.ACT[recommend(h.cards, up, opts, null).action]; };
  $('#actionbar').classList.remove('hidden');
  return new Promise(res => { heroResolve = a => { heroResolve = null; $('#actionbar').classList.add('hidden'); res(a); }; });
}
const btnAct = (id, a) => { $(id).onclick = () => heroResolve && !$(id).disabled && heroResolve(a); };
btnAct('#btnHit', 'H'); btnAct('#btnStand', 'S'); btnAct('#btnDouble', 'D'); btnAct('#btnSplit', 'P'); btnAct('#btnSurrender', 'R');

let insResolve = null;
function heroInsurance(p, evenMoney) {
  Sound.turn();
  $('#insInfo').innerHTML = evenMoney
    ? `Le croupier montre un <b>As</b> et tu as un <b>blackjack</b> : paiement égal (1 pour 1 tout de suite) ?`
    : `Le croupier montre un <b>As</b>. Assurance (${fmt(p.hands[0].bet / 2)}, payée 2 pour 1 s'il a un blackjack) ?`;
  $('#insbar').classList.remove('hidden');
  return new Promise(res => { insResolve = a => { insResolve = null; $('#insbar').classList.add('hidden'); res(a); }; });
}
$('#btnInsYes').onclick = () => insResolve && insResolve(true);
$('#btnInsNo').onclick = () => insResolve && insResolve(false);

/* ---------------- Manche ---------------- */
const seated = () => S.players.filter(p => !p.out);
const order = () => seated().slice().sort((a, b) => parseFloat(b.el.style.left) - parseFloat(a.el.style.left)); // de droite à gauche

async function playRound() {
  S.round++; S.decisions = []; S.active = null; S.turnP = null;
  const hero = S.players.find(q => q.hero);
  const bankStart = hero.bank;
  // Carte de coupe atteinte : nouveau sabot
  if (S.shoe.length < S.L.decks * 52 * (1 - PENETRATION)) {
    S.shoe = newShoe(); S.rc = 0;
    say('Carte de coupe : nouveau sabot !', 2200); log('<b>Nouveau sabot</b> (6 jeux mélangés) — le compte repart à 0');
    $('#discardPile').style.height = '4px';
    await sleep(1200);
  }
  renderCount();
  const hc = $('#handCounter');
  hc.classList.remove('hidden'); hc.querySelector('b').textContent = S.round;
  hc.classList.remove('bump'); void hc.offsetWidth; hc.classList.add('bump');
  log(`<b>Manche #${S.round}</b>`);

  // 1. Mises (les autres joueurs misent pendant que tu choisis)
  const tcBet = tc(), rcBet = S.rc;
  for (const p of order()) if (!p.hero) {
    const b = AI.bet(p, S.L.unit, p.bank, null);
    p.hands[0].bet = b; renderPlayer(p);
    flyChips(platePos(p), betPos(p, 0), b);
  }
  say('Faites vos jeux !', 1400);
  const bet = await heroBetPhase(hero);
  const bd = Coach.analyzeBet({ bet, bank: hero.bank, unit: S.L.unit, tc: tcBet, rc: rcBet, counting: counting(), lastBet: S.lastBet, lastNet: S.lastNet });
  if (bd) S.decisions.push({ kind: 'bet', bet, bank: hero.bank, unit: S.L.unit, tc: tcBet, rc: rcBet, counting: counting(), lastBet: S.lastBet, lastNet: S.lastNet });
  S.lastBet = bet;
  for (const p of seated()) { p.bank -= p.hands[0].bet; renderPlayer(p); }
  await flyChips(platePos(hero), betPos(hero, 0), bet);
  say('Rien ne va plus', 1000);
  await sleep(300);

  // 2. Distribution : une carte à chacun, la carte visible du croupier, une deuxième carte à chacun, la carte cachée
  for (let r = 0; r < 2; r++) {
    for (const p of order()) { await dealTo(p, 0); }
    await dealDealer(r === 0);
  }
  const up = cardVal(S.dealer.cards[0]);

  // 3. Assurance si As visible
  if (up === 11) {
    say('Assurance ?', 1600);
    for (const p of order()) {
      const h = p.hands[0], ev = isBJ(h.cards);
      let take;
      if (p.hero && !S.auto) {
        const t = tc(), r = S.rc;
        take = await heroInsurance(p, ev);
        S.decisions.push({ kind: 'insurance', took: take, evenMoney: ev, tc: t, rc: r, counting: counting(), cards: h.cards.slice(), up, bet: h.bet });
      } else if (p.hero) take = counting() && tc() >= INSURANCE_INDEX;
      else take = p.insure && Math.random() < 0.6;
      const ins = Math.floor(h.bet / 10) * 5;
      if (take && p.bank >= ins && ins > 0) {
        p.insurance = ins; p.bank -= ins; renderPlayer(p);
        popBadge(p, ev ? 'Paiement égal' : 'Assurance', 'check');
        log(`${nameHTML(p)} ${ev ? 'prend le paiement égal' : `prend l'assurance (${fmt(ins)})`}`);
        flyChips(platePos(p), RACK_POS, ins);
      } else if (p.hero || take) log(`${nameHTML(p)} refuse l'assurance`);
      await sleep(250 * pace());
    }
  }
  // 4. Le croupier vérifie son blackjack (As ou 10 visible)
  const dealerBJ = isBJ(S.dealer.cards);
  if (up >= 10) {
    say('Le croupier vérifie…', 1200);
    await sleep(900 * pace());
    if (dealerBJ) {
      await revealHole();
      say('Blackjack du croupier !', 2200); log('<b>Croupier</b> : blackjack');
    } else if (up === 11) {
      say('Pas de blackjack', 1200);
      for (const p of seated()) if (p.insurance) { log(`${nameHTML(p)} perd son assurance`); p.insurance = 0; }
    }
  }

  // 5. Les joueurs jouent, de droite à gauche
  if (!dealerBJ) {
    for (const p of order()) {
      S.turnP = p; renderAll();
      for (let k = 0; k < p.hands.length; k++) {
        const h = p.hands[k];
        S.active = h; renderPlayer(p);
        if (h.cards.length === 1) { await dealTo(p, k); await sleep(120 * pace()); } // main issue d'une séparation
        if (isBJ(h.cards) && p.hands.length === 1) {
          h.done = true; h.res = 'Blackjack !'; h.resCls = 'bj';
          popBadge(p, 'Blackjack !', 'win'); Sound.win(); log(`${nameHTML(p)} : blackjack !`);
          updateHand(p, k); await sleep(500 * pace());
          continue;
        }
        while (!h.done) {
          const { total } = handTotal(h.cards);
          if (total >= 21 || h.splitAces) { h.done = true; break; }
          const opts = {
            canDouble: h.cards.length === 2 && p.bank >= h.bet,
            canSplit: isPair(h.cards) && p.hands.length < 4 && p.bank >= h.bet,
            canSurrender: h.cards.length === 2 && p.hands.length === 1,
          };
          let a;
          if (p.hero && !S.auto) {
            const t = tc(), r = S.rc, before = h.cards.slice();
            a = await heroTurn(p, h, opts);
            if (a === 'auto') a = AI.decide({ play: 'perfect' }, h.cards, up, opts, counting() ? tc() : null);
            else S.decisions.push({ kind: 'play', cards: before, up, opts, act: a, tc: t, rc: r, counting: counting(), bet: h.bet, hand: k, nHands: p.hands.length });
          } else {
            await sleep((500 + Math.random() * 500) * pace());
            a = AI.decide(p.hero ? { play: 'perfect' } : p, h.cards, up, opts, counting() ? tc() : null);
          }
          if ((a === 'D' && !opts.canDouble) || (a === 'P' && !opts.canSplit) || (a === 'R' && !opts.canSurrender)) a = 'H';
          await applyAction(p, k, a);
        }
        updateHand(p, k);
        const fin = handTotal(h.cards).total;
        if (fin > 21 && !h.res) {
          h.res = 'Sauté'; h.resCls = 'lose';
          popBadge(p, 'Sauté !', 'fold');
          updateHand(p, k);
          const amt = h.bet; h.lost = true;
          await flyChips(betPos(p, k), RACK_POS, amt);
          h.bet = 0; updateHand(p, k);
        }
      }
      S.active = null; renderPlayer(p);
    }
  }
  S.turnP = null; renderAll();

  // 6. Le croupier joue
  await revealHole();
  const live = seated().some(p => p.hands.some(h => !h.lost && !h.surr && h.res !== 'Blackjack !'));
  if (!dealerBJ && live) {
    while (handTotal(S.dealer.cards).total < 17) { await sleep(220 * pace()); await dealDealer(true); }
    const dt = handTotal(S.dealer.cards).total;
    say(dt > 21 ? 'Le croupier saute !' : `Le croupier fait ${dt}`, 1800);
    log(`<b>Croupier</b> : ${dt > 21 ? 'saute (' + dt + ')' : dt}`);
  }
  await sleep(400 * pace());

  // 7. Paiements
  await settle(dealerBJ);
  renderAll();
  S.lastNet = hero.bank - bankStart;
  coachReport(bankStart);
  S.players.forEach(p => { if (!p.out && p.bank < MIN_BET) { p.out = true; log(`${nameHTML(p)} n'a plus de jetons et quitte la table`); popBadge(p, 'Ruiné', 'fold'); } });
  renderAll();
}

async function applyAction(p, k, a) {
  const h = p.hands[k];
  const lbl = { H: 'Carte', S: 'Reste', D: 'Double', P: 'Sépare', R: 'Abandonne' }[a];
  popBadge(p, lbl, { H: 'call', S: 'check', D: 'raise', P: 'raise', R: 'fold' }[a]);
  log(`${nameHTML(p)} ${{ H: 'tire', S: `reste sur ${handTxt(h.cards, true)}`, D: 'double', P: 'sépare sa paire', R: 'abandonne' }[a]}`);
  if (a === 'S') { h.done = true; return; }
  if (a === 'H') { await dealTo(p, k); return; }
  if (a === 'D') {
    p.bank -= h.bet; renderPlayer(p);
    await flyChips(platePos(p), betPos(p, k), h.bet);
    h.bet *= 2; updateHand(p, k);
    await dealTo(p, k); h.done = true; h.doubled = true;
    return;
  }
  if (a === 'R') {
    h.done = true; h.surr = true; h.res = 'Abandon'; h.resCls = 'push';
    const back = h.bet / 2;
    await flyChips(betPos(p, k), RACK_POS, back);
    p.bank += back; h.bet = 0; updateHand(p, k); renderPlayer(p);
    await flyChips(betPos(p, k), platePos(p), back);
    return;
  }
  // Séparation : la deuxième carte part dans une nouvelle main, misée du même montant
  const aces = cardVal(h.cards[0]) === 11;
  const nh = { cards: [h.cards.pop()], bet: h.bet, fromSplit: true, splitAces: aces };
  h.fromSplit = true; h.splitAces = aces;
  p.bank -= h.bet;
  p.hands.splice(k + 1, 0, nh);
  renderHands(p); renderPlayer(p);
  await flyChips(platePos(p), betPos(p, k + 1), nh.bet);
  await dealTo(p, k);
  if (aces) { await dealTo(p, k + 1); h.done = true; nh.done = true; }
}

async function settle(dealerBJ) {
  const dt = handTotal(S.dealer.cards).total;
  for (const p of seated()) {
    let net = 0;
    if (p.insurance) {
      if (dealerBJ) { const g = p.insurance * 3; p.bank += g; log(`${nameHTML(p)} : assurance payée ${fmt(p.insurance * 2)}`); await flyChips(RACK_POS, platePos(p), g); }
      else net -= p.insurance;
    }
    for (let k = 0; k < p.hands.length; k++) {
      const h = p.hands[k];
      if (h.lost || h.surr) continue;
      const pt = handTotal(h.cards).total, bj = isBJ(h.cards) && p.hands.length === 1;
      let win = 0;
      if (dealerBJ) win = bj ? h.bet : 0;
      else if (bj) win = h.bet * 2.5;
      else if (dt > 21 || pt > dt) win = h.bet * 2;
      else if (pt === dt) win = h.bet;
      const evenMoney = bj && p.insurance && dealerBJ; // paiement égal : le blackjack égalise mais l'assurance paie
      if (!h.res || h.res === 'Blackjack !') {
        if (dealerBJ) { h.res = bj ? 'Égalité' : 'Perdu'; h.resCls = bj ? 'push' : 'lose'; }
        else if (bj) { h.res = 'Blackjack ! +' + fmt(h.bet * 1.5); h.resCls = 'bj'; }
        else if (win > h.bet) { h.res = '+' + fmt(h.bet); h.resCls = 'win'; }
        else if (win === h.bet) { h.res = 'Égalité'; h.resCls = 'push'; }
        else { h.res = 'Perdu'; h.resCls = 'lose'; }
        if (evenMoney) h.res = 'Paiement égal';
      }
      updateHand(p, k);
      if (h.resCls === 'bj' || h.resCls === 'win') sparkle(betPos(p, k), h.resCls === 'bj' ? 18 : 9, h.resCls === 'bj' ? ['#ffe08a', '#ffd04a', '#fff3c4'] : undefined);
      if (win > h.bet) await flyChips(RACK_POS, betPos(p, k), win - h.bet);
      else if (win === 0) await flyChips(betPos(p, k), RACK_POS, h.bet);
      if (win) { p.bank += win; await flyChips(betPos(p, k), platePos(p), win); }
      h.bet = 0; updateHand(p, k);
      net += win;
    }
    renderPlayer(p);
  }
  const hero = S.players.find(q => q.hero);
  if (hero.hands.some(h => /^\+|Blackjack/.test(h.res || ''))) Sound.win();
}

/* ---------------- Coach ---------------- */
const VERDICT = { good: '✔ Bon', ok: '≈ Imprécision', mistake: '✖ Erreur', blunder: '‼ Grosse erreur' };
function coachReport(bankStart) {
  const hero = S.players.find(q => q.hero);
  const delta = hero.bank - bankStart;
  stats.rounds++;
  const el = document.createElement('div');
  el.className = 'msg coach';
  const deltaHTML = `<span class="delta ${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${fmt(delta)}</span>`;
  const dealerTxt = `${cardsHTML(S.dealer.cards)} → <b>${handTxt(S.dealer.cards, true)}</b>`;
  const handsTxt = hero.hands.map(h => `${cardsHTML(h.cards)} → <b>${handTxt(h.cards, true)}</b> (${h.res || ''})`).join('<br>');
  const meta = `<span>Tes cartes : ${handsTxt}</span><span>Croupier : ${dealerTxt}</span>` +
    (counting() ? `<span>Compte en fin de manche : courant ${S.rc > 0 ? '+' : ''}${S.rc} · vrai compte ${Coach.tcTxt(tc())} · ${fmt(decksLeft())} jeux restants</span>` : '');
  let body;
  if (!S.decisions.length) body = `<div class="summary"><span class="pill">${S.auto ? 'Jeu automatique' : 'Aucune décision à prendre sur cette manche'}</span></div>`;
  else {
    const rep = Coach.analyzeRound(S.decisions);
    stats.decisions += rep.items.length; stats.good += rep.goods; stats.ok += rep.oks; stats.errors += rep.errors;
    stats.items.push(...rep.items);
    bumpTally(rep.items);
    const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
    body = `<div class="summary">
      <span class="pill ${rep.errors ? 'mistake' : 'good'}">${rep.errors ? plural(rep.errors, 'erreur') : 'Aucune erreur'}</span>
      ${rep.oks ? `<span class="pill ok">${plural(rep.oks, 'imprécision')}</span>` : ''}
      ${rep.goods ? `<span class="pill good">${plural(rep.goods, 'bon choix', 'bons choix').replace('bon choixs', 'bons choix')}</span>` : ''}</div>`;
    body += rep.items.map((it, n) => {
      const step = it.kind === 'bet' ? 'Mise' : it.kind === 'insurance' ? 'Assurance' : `Décision${it.nHands > 1 ? ` · main ${it.hand + 1}` : ''}`;
      const ctx = it.kind === 'play' ? `<div class="ctxline">Ta main : ${cardsHTML(it.cards)} = <b>${handTxt(it.cards)}</b> · croupier : <b>${UP_FR(it.up)}</b> · mise ${fmt(it.bet)}</div>` : '';
      const cnt = counting() ? `<div class="ctxline">Compte courant ${it.rc > 0 ? '+' : ''}${it.rc} · vrai compte ${Coach.tcTxt(it.tc)}</div>` : '';
      return `<div class="dec ${it.verdict}">
      <div class="dt"><span class="step">Étape ${n + 1} · ${step}</span><span class="vlabel ${it.verdict}">${VERDICT[it.verdict]}</span><span class="concept">${it.concept}</span></div>
      ${ctx}${cnt}
      <div class="did">${it.did}</div>
      <div class="why">${it.why}</div>
      ${it.evs ? `<div class="evs" title="Espérance de chaque option, en % de la mise (modèle mathématique)">Espérance : ${it.evs}</div>` : ''}
      ${it.verdict !== 'good' ? `<div class="should"><b>À faire :</b> ${it.should}</div>` : ''}</div>`;
    }).join('');
  }
  el.innerHTML = `<div class="msg-head"><b>Manche #${S.round}</b>${deltaHTML}</div><div class="meta">${meta}</div><div class="msg-body">${body}</div>`;
  $('#cpMsgs').appendChild(el);
  const acc = stats.decisions ? Math.round(100 * (stats.good + stats.ok * 0.5) / stats.decisions) : 100;
  $('#cpStats').textContent = `${stats.rounds} manches · ${stats.decisions} décisions · ${stats.errors} erreurs · précision ${acc} %`;
  if (S.auto) return;
  toggleCoach(true);
  $('#cpMsgs').scrollTop = el.offsetTop - $('#cpMsgs').offsetTop - 8;
  Sound.notify();
}

const tally = { good: 0, ok: 0, mistake: 0, blunder: 0 };
function bumpTally(items) {
  const add = { good: 0, ok: 0, mistake: 0, blunder: 0 };
  items.forEach(it => add[it.verdict]++);
  Object.keys(add).filter(k => add[k]).forEach((k, i) => setTimeout(() => {
    tally[k] += add[k];
    const box = $('#tally .' + k);
    box.querySelector('b').textContent = tally[k];
    box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
    const f = document.createElement('em'); f.textContent = '+' + add[k];
    f.addEventListener('animationend', () => f.remove());
    box.appendChild(f);
  }, 450 + i * 260));
}
function toggleCoach(open = !$('#coachPanel').classList.contains('open')) {
  $('#coachPanel').classList.toggle('open', open);
  if (open) { $('#badge').classList.add('hidden'); $('#toast').classList.remove('show'); }
}
$('#coachBtn').onclick = () => toggleCoach();
$('#cpClose').onclick = () => toggleCoach(false);
$('#toast').onclick = () => toggleCoach(true);
document.addEventListener('pointerdown', e => {
  if ($('#coachPanel').classList.contains('open') && !e.target.closest('#coachPanel, #coachBtn, #toast')) toggleCoach(false);
});

/* ---------------- Boucle de jeu ---------------- */
$('#autoBtn').onclick = () => {
  S.auto = !S.auto;
  $('#autoBtn').classList.toggle('on', S.auto);
  $('#autoBtn').textContent = S.auto ? 'Jeu automatique : ON' : 'Jeu automatique';
  if (S.auto) {
    toggleCoach(false);
    if (heroResolve) heroResolve('auto');
    if (insResolve) insResolve(false);
    if (betResolve) autoBet();
    if (waitNext.res) autoNext();
  }
};

function showRecap(title, over) {
  S.paused = !over;
  const sum = Coach.summarize(stats.items);
  const hero = S.players.find(q => q.hero);
  const delta = hero ? hero.bank - S.L.stack : 0;
  const weak = sum.weak.length
    ? sum.weak.map((w, i) => `<div class="rc-item"><div class="rc-rank">${i + 1}</div>
        <div><div class="rc-name">${w.concept} <span class="rc-count">${w.errors ? `${w.errors} erreur${w.errors > 1 ? 's' : ''}` : 'imprécisions'} sur ${w.total} coup${w.total > 1 ? 's' : ''}</span></div>
        <div class="rc-fix">👉 ${w.fix}</div></div></div>`).join('')
    : `<p class="rc-empty">${sum.decisions ? 'Aucune erreur récurrente. Continue comme ça !' : 'Pas encore assez de décisions pour un bilan : joue quelques manches.'}</p>`;
  const strong = sum.strong.length ? `<h3>Tes points forts</h3><div class="rc-strong">${sum.strong.map(s => `<span class="pill good">✔ ${s.concept}</span>`).join('')}</div>` : '';
  $('#recapBody').innerHTML = `<h1>${title}</h1>
    <div class="rc-stats">
      <div><b>${S.round}</b><span>manches</span></div>
      <div><b class="${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${fmt(delta)}</b><span>jetons</span></div>
      <div><b>${sum.precision} %</b><span>précision</span></div>
      <div><b>${sum.errors}</b><span>erreurs</span></div>
    </div>
    <h3>À corriger en priorité</h3>${weak}${strong}`;
  $('#recapResume').classList.toggle('hidden', over);
  $('#recapModal').classList.remove('hidden');
}
$('#endBtn').onclick = () => { if (S.players.length) showRecap('Bilan de ta partie', false); };
$('#recapResume').onclick = () => { $('#recapModal').classList.add('hidden'); S.paused = false; };
$('#recapNew').onclick = () => location.reload();

async function gameLoop() {
  for (;;) {
    await playRound();
    if (S.players.find(q => q.hero).out) return showRecap('Plus de jetons — ton bilan', true);
    await waitNext(); // les cartes restent visibles jusqu'à « Manche suivante »
    await clearTable();
  }
}
function waitNext() {
  $('#btnNext').classList.remove('hidden');
  const p = new Promise(res => { waitNext.res = () => { waitNext.res = null; $('#btnNext').classList.add('hidden'); res(); }; });
  if (S.auto) autoNext();
  return p;
}
$('#btnNext').onclick = () => waitNext.res && waitNext.res();
function autoNext() {
  setTimeout(() => { if (!S.auto || !waitNext.res) return; if (S.paused) return autoNext(); waitNext.res(); }, 2000);
}

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  const k = e.key.toLowerCase();
  if (k === 'tab') { e.preventDefault(); toggleCoach(); return; }
  if (k === 'm') { $('#musicBtn').click(); return; }
  if (k === 'n') { Sound.nextTrack(); return; }
  if (insResolve) { if (k === 'o') $('#btnInsYes').click(); else if (k === 'x') $('#btnInsNo').click(); return; }
  if (betResolve) {
    if (k === ' ' || k === 'enter') { e.preventDefault(); $('#btnDeal').click(); }
    else if ('1234'.includes(k) && k) $('#betChips').querySelectorAll('button')[+k - 1].click();
    else if (k === 'backspace') $('#btnClear').click();
    return;
  }
  if (k === ' ' && waitNext.res) { e.preventDefault(); waitNext.res(); return; }
  if (!heroResolve) return;
  const id = { t: '#btnHit', r: '#btnStand', d: '#btnDouble', s: '#btnSplit', a: '#btnSurrender', c: '#btnHint' }[k];
  if (id) $(id).click();
});

$('#musicBtn').onclick = () => { const on = Sound.toggleMusic(); $('#musicBtn').textContent = 'Musique : ' + (on ? 'ON' : 'OFF'); };
$('#vol').oninput = e => Sound.setVolume(+e.target.value);
$('#nextTrackBtn').onclick = () => Sound.nextTrack();
Sound.onTrack(name => { $('#trackName').textContent = '♪ ' + name; });
window.addEventListener('resize', fitStage);

/* ---------------- Menu principal ---------------- */
const personas = makePersonas();
let level = 'normal', nPlayers = 3;
try { level = localStorage.getItem('bj.level') || 'normal'; nPlayers = +localStorage.getItem('bj.players') || 3; } catch (e) { /* stockage indisponible */ }
function pickLevel(l) {
  if (!LEVELS[l]) l = 'normal';
  level = l;
  document.querySelectorAll('#levels button').forEach(b => b.classList.toggle('on', b.dataset.level === l));
  $('#introStack').textContent = fmt(LEVELS[l].stack);
}
function pickPlayers(n) {
  if (!(n >= 1 && n <= 4)) n = 3;
  nPlayers = n;
  document.querySelectorAll('#nplayers button').forEach(b => b.classList.toggle('on', +b.dataset.n === n));
  $('#introOpps').innerHTML = personas.slice(1, n).map(p => `<div><span class="mini-av" style="background:${p.color}">${People.avatar(p.look)}</span><b>${p.name}</b></div>`).join('')
    || '<div class="solo">Seul face au croupier</div>';
}
document.querySelectorAll('#levels button').forEach(b => b.onclick = () => pickLevel(b.dataset.level));
document.querySelectorAll('#nplayers button').forEach(b => b.onclick = () => pickPlayers(+b.dataset.n));
pickLevel(level); pickPlayers(nPlayers);

$('#startBtn').onclick = () => {
  if (S.players.length) return;
  S.level = level; S.L = { ...LEVELS[level], decks: DECKS };
  try { localStorage.setItem('bj.level', level); localStorage.setItem('bj.players', nPlayers); } catch (e) { /* stockage indisponible */ }
  $('#intro').classList.add('hidden');
  Sound.resume();
  // Ordre des sièges de gauche à droite ; toi au siège prévu par la disposition
  const set = SEAT_SETS[nPlayers], others = personas.slice(1, nPlayers);
  const list = [];
  for (let i = 0, o = 0; i < nPlayers; i++) list.push(i === set.hero ? personas[0] : others[o++]);
  S.players = list.map((p, i) => ({ ...p, idx: i, bank: S.L.stack, hands: [{ cards: [], bet: 0 }], insurance: 0, out: false }));
  S.shoe = newShoe();
  buildSeats();
  S.players.forEach(p => { renderHands(p); renderPlayer(p); });
  renderCount();
  $('#countBox').classList.toggle('hidden', !S.L.showCount);
  say('Bienvenue à la table !', 1600);
  gameLoop();
};
fitStage();
// Musique dès l'ouverture de l'app. Si le navigateur bloque le son tant qu'on n'a pas cliqué, elle part au premier clic ou à la première touche.
Sound.startMusic();
const unlockAudio = () => { Sound.resume(); removeEventListener('pointerdown', unlockAudio); removeEventListener('keydown', unlockAudio); };
addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);
