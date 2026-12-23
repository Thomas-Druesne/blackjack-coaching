'use strict';
// Coach : analyse chacune de tes décisions de la manche et dit ce qu'il aurait fallu faire.
// Référence : stratégie de base 6 jeux S17/DAS/abandon tardif ; aux niveaux avec comptage, Hi-Lo + Illustrious 18 + Fab 4,
// assurance à vrai compte +3, rampe de mise 1-8 unités. La gravité d'une erreur vient de ce qu'elle coûte en espérance
// (fraction de la mise perdue en moyenne par rapport au bon coup) : < 2 % imprécision, < 10 % erreur, au-delà grosse erreur.
const Coach = (() => {
  const pct = x => Math.round(x * 100) + ' %';
  const spct = x => (x > 0.0005 ? '+' : x < -0.0005 ? '−' : '') + Math.abs(Math.round(x * 1000) / 10).toLocaleString('fr-FR') + ' %';
  const ACT = { H: 'Tirer', S: 'Rester', D: 'Doubler', P: 'Séparer', R: 'Abandonner' };
  const ACT_DID = { H: 'Tu as tiré', S: 'Tu es resté', D: 'Tu as doublé', P: 'Tu as séparé ta paire', R: 'Tu as abandonné' };
  const tcTxt = tc => (tc >= 0 ? '+' : '−') + Math.abs(Math.round(tc * 10) / 10).toLocaleString('fr-FR');
  const R = (verdict, concept, why, should) => ({ verdict, concept, why, should });
  const sev = cost => (cost < 0.02 ? 'ok' : cost < 0.1 ? 'mistake' : 'blunder');

  function conceptOf(cards, act, rec) {
    const { soft } = handTotal(cards);
    if ([act, rec].includes('P')) return 'Séparer les paires';
    if ([act, rec].includes('R')) return 'Abandon';
    if ([act, rec].includes('D')) return 'Doubler';
    return soft ? 'Totaux souples (avec un As)' : 'Totaux durs (tirer ou rester)';
  }

  // Pourquoi `a` est le bon coup dans cette situation (règle + chiffres)
  function reason(cards, up, a, opts, rec) {
    const { total: t, soft } = handTotal(cards);
    const U = UP_FR(up), bust = pct(bustChance(up)), pb = pct(playerBustChance(t, soft)), weak = up <= 6;
    const dev = rec.dev && rec.action !== rec.basic && a === rec.action;
    const pv = isPair(cards) ? cardVal(cards[0]) : 0;
    if (dev) {
      const hi = rec.dev.idx >= 0 && a !== 'H';
      return `Déviation au compte (${rec.dev.kind}, ${rec.dev.label} : indice ${tcTxt(rec.dev.idx)}). ` + (hi
        ? `Avec un vrai compte de ${tcTxt(rec.tc)}, il reste beaucoup de 10 et d'As dans le sabot : ${a === 'S' ? 'tu sauterais plus souvent en tirant et le croupier saute plus souvent lui aussi, rester devient meilleur' : a === 'D' ? 'ta carte suivante a plus de chances d\'être un 10, doubler devient rentable' : a === 'R' ? 'ta main perd encore plus souvent, abandonner limite la casse' : 'chaque main de 10 est très forte, séparer contre une carte faible rapporte plus que garder 20'}.`
        : `Avec un vrai compte de ${tcTxt(rec.tc)}, le sabot est riche en petites cartes : tu sauterais moins en tirant et le croupier saute moins souvent, ${a === 'H' ? 'tirer devient meilleur' : 'la stratégie de base change'}.`);
    }
    switch (a) {
      case 'P':
        if (pv === 11) return "On sépare toujours les As : chaque As est le départ d'un 21 possible (près d'une carte sur trois vaut 10), alors que deux As gardés ensemble ne font qu'un 12 souple très faible.";
        if (pv === 8) return `On sépare toujours les 8 : 16 est le pire total du jeu. Deux mains qui partent de 8 perdent beaucoup moins${up >= 9 ? `, même contre un ${U}` : ''}.`;
        if (pv === 9) return `Contre un ${U}, 18 n'est pas assez solide : deux mains qui partent de 9 rapportent plus.`;
        return `Le croupier montre une carte faible (${U} : il saute ${bust} du temps). Séparer met plus d'argent sur la table quand il est en difficulté, et tu peux doubler après la séparation.`;
      case 'D':
        if (soft) return `Avec un total souple (${t - 10}/${t}), une seule carte ne peut pas te faire sauter, et le croupier avec un ${U} saute ${bust} du temps : c'est le moment de mettre plus d'argent.`;
        return `Avec ${t}, près d'une carte sur trois vaut 10 et te donne ${t + 10}. Le croupier avec un ${U} ${weak ? `est faible (il saute ${bust} du temps)` : `part moins bien que toi`} : tu as l'avantage, il faut en profiter en doublant.`;
      case 'S':
        if (pv === 10) return '20 est une main excellente (elle gagne environ 8 fois sur 10) : on ne la casse jamais pour deux mains de 10.';
        if (pv === 9 && up === 7) return 'Contre un 7, le croupier finit très souvent à 17 : ton 18 le bat déjà, inutile de séparer.';
        if (soft) return t >= 19 ? `${t} souple est déjà une main forte : on reste.` : `18 souple bat le 17 probable du croupier et fait souvent égalité contre 18 : on reste contre un ${U}.`;
        if (t >= 17) return `Avec ${t}, tirer te ferait sauter ${pb} du temps : on reste.`;
        return `Le croupier avec un ${U} saute ${bust} du temps. En tirant sur ${t}, tu sauterais ${pb} du temps : laisse-le prendre le risque, c'est lui qui est obligé de tirer jusqu'à 17.`;
      case 'H':
        if (soft) return t >= 18 ? `18 souple est trop faible contre un ${U} (le croupier finit souvent à 19 ou 20). Une carte ne peut pas te faire sauter : on améliore.`
          : `Total souple ${t - 10}/${t} : aucune carte ne peut te faire sauter, et 17 ou moins gagne rarement. On tire toujours${opts.canDouble ? '' : ' (doubler n\'est plus possible ici)'}.`;
        if (t <= 11 && opts.canDouble && t >= 9) return `Avec ${t}, tu ne peux pas sauter, mais doubler n'est rentable que si tu pars avec l'avantage. Contre un ${U}, le croupier est trop fort${up === 11 ? ' (il peut faire 21 avec n\'importe quel 10)' : ''} : on tire simplement, sans mettre plus d'argent.`;
        if (t <= 11) return `Avec ${t}, impossible de sauter : tirer ne coûte rien${opts.canDouble ? '' : ' (doubler n\'est possible que sur les deux premières cartes)'}.`;
        if (t === 12 && up <= 3) return `Exception classique : contre un ${U}, le croupier saute moins souvent (${bust}) et seule une carte de valeur 10 te fait sauter (${pb}) : on tire sur 12.`;
        return `Contre un ${U}, le croupier finit à 17 ou plus ${pct(1 - bustChance(up))} du temps. En restant sur ${t}, tu ne gagnes que s'il saute (${bust}). Tirer est moins perdant, même si tu sautes ${pb} du temps.`;
      case 'R':
        return `Avec ${t} contre un ${U}, tu perds en moyenne plus de la moitié de ta mise quoi que tu fasses. Abandonner (possible seulement sur tes deux premières cartes) limite la perte à exactement 50 %.`;
    }
    return '';
  }

  // Piège classique derrière le mauvais choix, quand il y en a un
  function trap(cards, up, act, rec) {
    const { total: t, soft } = handTotal(cards), pv = isPair(cards) ? cardVal(cards[0]) : 0;
    if (act === 'S' && !soft && t >= 12 && t <= 16 && up >= 7) return "Le réflexe « surtout ne pas sauter » est l'erreur la plus fréquente au blackjack : contre une carte forte, rester sur 12-16 perd plus souvent que tirer.";
    if (act === 'S' && soft && t <= 17) return "Rester sur un total souple de 17 ou moins est une erreur classique : 17 ne bat presque rien, et tu ne pouvais pas sauter.";
    if (act === 'P' && pv === 10) return 'Ne casse jamais un 20 avec la stratégie de base.';
    if (act === 'P' && pv === 5) return "Une paire de 5, c'est un 10 dur : on double (ou on tire), on ne sépare jamais.";
    if (act === 'H' && !soft && t >= 17) return 'Tirer sur un 17 dur ou plus fait sauter dans la grande majorité des cas.';
    if (act === 'D' && !soft && t >= 12) return 'Doubler sur un total dur de 12 ou plus met deux fois plus d\'argent sur une main faible, avec une seule carte pour la sauver.';
    if (act === 'R' && rec !== 'R') return "L'abandon coûte 50 % de la mise d'office : il ne se justifie que sur les pires mains (16 contre 9, 10 ou As ; 15 contre 10).";
    if (act === 'H' && !soft && t >= 12 && t <= 16 && up <= 6) return 'Contre une carte faible (2 à 6), c\'est le croupier qui est en danger : tu dois lui laisser le risque de sauter.';
    if (act === 'S' && rec === 'D') return 'Ne pas doubler dans une situation favorable laisse de l\'argent sur la table : les doubles sont une grande partie de ce que le joueur gagne au blackjack.';
    return '';
  }

  const evLine = (evs, act, rec) => Object.entries(evs).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<span class="ev${k === rec ? ' best' : ''}${k === act && act !== rec ? ' mine' : ''}">${ACT[k]} ${spct(v)}</span>`).join('');

  function analyzePlay(d) {
    const { cards, up, opts, act, bet } = d;
    const rec = { ...recommend(cards, up, opts, d.counting ? d.tc : null), tc: d.tc };
    const evs = evOptions(cards, up, opts);
    const concept0 = conceptOf(cards, act, rec.action);
    const isDev = rec.dev && (rec.action !== rec.basic || act === rec.dev.at);
    const concept = isDev ? 'Comptage · déviations' : concept0;
    const base = { evs: evLine(evs, act, rec.action), did: ACT_DID[act] };
    if (act === rec.action) return { ...base, ...R('good', concept, reason(cards, up, act, opts, rec), ACT[act]) };
    const cost = Math.max(0, (evs[rec.action] ?? 0) - (evs[act] ?? -1));
    let verdict = sev(cost), why = reason(cards, up, rec.action, opts, rec);
    if (rec.dev && rec.action !== rec.basic && act === rec.basic) {
      verdict = 'ok'; // tu as joué la stratégie de base mais le compte demandait une déviation
      why += ` Tu as joué la stratégie de base : correct sans comptage, mais ici le compte (vrai compte ${tcTxt(d.tc)}) demandait de dévier.`;
    } else if (rec.dev && act === rec.dev.at && rec.action === rec.basic) {
      verdict = verdict === 'blunder' ? 'mistake' : 'ok';
      why = `${rec.dev.label} : la déviation ne se joue qu'à partir d'un vrai compte de ${tcTxt(rec.dev.idx)}, or il n'était que de ${tcTxt(d.tc)}. ` + reason(cards, up, rec.action, opts, { ...rec, dev: null });
    } else {
      const t = trap(cards, up, act, rec.action);
      if (t) why += ' ' + t;
    }
    if (cost >= 0.005) why += ` Ce choix te coûte en moyenne ~${pct(cost)} de ta mise (≈ ${fmt(cost * bet)} jetons).`;
    else why += ' Écart minime en espérance, mais la bonne habitude est de suivre le tableau.';
    return { ...base, ...R(verdict, concept, why, ACT[rec.action]) };
  }

  function analyzeInsurance(d) {
    const take = d.counting && d.tc >= INSURANCE_INDEX;
    const label = d.evenMoney ? 'le paiement égal (« even money »)' : "l'assurance";
    const did = d.took ? `Tu as pris ${label}` : `Tu as refusé ${label}`;
    const math = "L'assurance paie 2 pour 1 : elle n'est rentable que si plus d'un tiers des cartes restantes valent 10. Avec un sabot neutre, le croupier n'a un 10 caché que ~31 % du temps : avantage de la maison ~7 % sur cette mise.";
    const em = d.evenMoney ? " Avec un blackjack, accepter le paiement égal revient exactement à prendre l'assurance : tu renonces au 3 pour 2 en moyenne." : '';
    if (d.counting) {
      if (take && d.took) return { did, ...R('good', 'Assurance', `Vrai compte ${tcTxt(d.tc)} ≥ +3 (indice n°1 de l'Illustrious 18) : le sabot est assez riche en 10 pour que l'assurance devienne rentable.`, 'Prendre') };
      if (take) return { did, ...R('ok', 'Comptage · déviations', `Vrai compte ${tcTxt(d.tc)} ≥ +3 : c'est la déviation la plus rentable de toutes, l'assurance devient favorable quand le sabot est riche en 10.`, "Prendre l'assurance") };
      if (d.took) return { did, ...R('mistake', 'Assurance', `${math} Un compteur ne la prend qu'à partir d'un vrai compte de +3 ; ici il était de ${tcTxt(d.tc)}.${em}`, 'Refuser') };
      return { did, ...R('good', 'Assurance', `Vrai compte ${tcTxt(d.tc)} (< +3) : pas assez de 10 dans le sabot, on refuse.`, 'Refuser') };
    }
    if (d.took) return { did, ...R('mistake', 'Assurance', math + em, 'Refuser') };
    return { did, ...R('good', 'Assurance', 'Bien vu : sans compter les cartes, on refuse toujours l\'assurance. ' + math + em, 'Refuser') };
  }

  // Taille de mise. Sans comptage : gestion de bankroll et progressions ; avec comptage : rampe selon le vrai compte.
  function analyzeBet(d) {
    const units = d.bet / d.unit, part = d.bet / d.bank;
    const did = `Tu as misé ${fmt(d.bet)} (${fmt(units)} unité${units >= 2 ? 's' : ''} de ${fmt(d.unit)})`;
    if (d.counting) {
      const want = rampUnits(d.tc), tc = tcTxt(d.tc);
      const should = `Miser ~${fmt(want * d.unit)} (${want} unité${want > 1 ? 's' : ''})`;
      if (d.tc < 1 && units >= 3) return { did, ...R(units >= 6 ? 'blunder' : 'mistake', 'Comptage · mise', `Vrai compte ${tc} : le sabot est neutre ou défavorable (la maison a l'avantage). On mise le minimum et on garde les grosses mises pour les comptes positifs.`, should) };
      if (d.tc >= 2 && units < want / 2) return { did, ...R('ok', 'Comptage · mise', `Vrai compte ${tc} : chaque point de vrai compte rapporte ~0,5 % d'avantage, ici c'est toi qui as l'avantage. C'est le moment d'augmenter la mise (rampe conseillée : 2 unités à +2, 4 à +3, 6 à +4, 8 à +5).`, should) };
      if (units > want * 2.5 && units >= 4) return { did, ...R('ok', 'Comptage · mise', `Vrai compte ${tc} : mise trop forte pour cet avantage, la variance peut te ruiner. Reste proche de la rampe.`, should) };
      return { did, ...R('good', 'Comptage · mise', `Vrai compte ${tc} : mise cohérente avec la rampe (${want} unité${want > 1 ? 's' : ''}).`, should) };
    }
    if (part > 0.25 && d.bank > d.unit * 4) return { did, ...R('mistake', 'Gestion de la mise', `Tu as misé ${pct(part)} de ta bankroll sur une seule manche. Même joué parfaitement, le blackjack reste un jeu à léger désavantage (~0,5 %) avec beaucoup de variance : quelques mains perdues d'affilée (c'est fréquent) suffisent à te ruiner. Vise 1 à 5 % de ta bankroll par mise.`, `Miser ${fmt(d.unit)} à ${fmt(d.unit * 2)}`) };
    if (d.lastNet < 0 && d.lastBet && d.bet >= d.lastBet * 2) return { did, ...R('ok', 'Gestion de la mise', "Doubler la mise après une perte (Martingale) ne change rien à l'avantage de la maison : chaque manche est presque indépendante de la précédente. La progression finit toujours par une série perdante qui coûte très cher. Mise à plat (même montant), sauf si tu comptes les cartes.", `Garder ta mise de ${fmt(d.lastBet)}`) };
    if (part > 0.1 && d.bank > d.unit * 4) return { did, ...R('ok', 'Gestion de la mise', `${pct(part)} de ta bankroll sur une manche, c'est beaucoup : la variance du blackjack est forte (doubles, séparations). Vise 1 à 5 %.`, `Miser ${fmt(d.unit)} à ${fmt(d.unit * 2)}`) };
    return null; // rien à signaler
  }

  function analyzeRound(decisions) {
    const items = decisions.map(d => {
      const r = d.kind === 'bet' ? analyzeBet(d) : d.kind === 'insurance' ? analyzeInsurance(d) : analyzePlay(d);
      return r && { ...r, kind: d.kind, cards: d.cards, up: d.up, tc: d.tc, rc: d.rc, hand: d.hand, nHands: d.nHands, bet: d.bet };
    }).filter(Boolean);
    const count = v => items.filter(i => i.verdict === v).length;
    return { items, goods: count('good'), oks: count('ok'), errors: count('mistake') + count('blunder') };
  }

  const FIX = {
    'Totaux durs (tirer ou rester)': "Retiens deux familles : contre 2 à 6, tu restes dès 13 (dès 12 contre 4-6) et tu laisses le croupier sauter ; contre 7 à As, tu tires jusqu'à 17. N'aie pas peur de sauter.",
    'Totaux souples (avec un As)': "Une main avec un As compté 11 ne peut pas sauter avec une carte : tire toujours jusqu'à 18 souple, double les souples contre 4-5-6 (et 3 pour 17-18), tire sur 18 souple contre 9, 10, As.",
    'Doubler': 'Double 11 contre tout sauf As, 10 contre 2 à 9, 9 contre 3 à 6, et les totaux souples contre les cartes faibles. Les doubles sont ta principale source de gains : ne les rate pas.',
    'Séparer les paires': 'Toujours As et 8 ; jamais 10 ni 5 ; 2-3-7 contre 2 à 7 ; 6 contre 2 à 6 ; 9 contre tout sauf 7, 10, As ; 4 seulement contre 5-6.',
    'Abandon': "Abandonne seulement 16 contre 9, 10, As (sauf paire de 8 : sépare) et 15 contre 10. Ailleurs, abandonner c'est jeter 50 % de ta mise.",
    'Assurance': "Sans comptage, refuse toujours l'assurance et le paiement égal (avantage maison ~7 %). En comptant : seulement à partir d'un vrai compte de +3.",
    'Gestion de la mise': 'Mise à plat 1 à 5 % de ta bankroll. Les progressions (Martingale, etc.) ne battent pas la maison, elles augmentent seulement le risque de ruine.',
    'Comptage · déviations': "Révise l'Illustrious 18 et le Fab 4 : assurance à +3, 16 contre 10 rester à 0+, 15 contre 10 rester à +4, 12 contre 3 rester à +2, 12 contre 2 à +3, 11 contre As doubler à +1, 10-10 séparer contre 5 (+5) et 6 (+4)…",
    'Comptage · mise': "Mise le minimum tant que le vrai compte est sous +2, puis monte : 2 unités à +2, 4 à +3, 6 à +4, 8 à +5. Vrai compte = compte courant ÷ jeux restants.",
  };

  function summarize(items) {
    const w = { blunder: 2, mistake: 1, ok: 0.5, good: 0 };
    const by = {};
    for (const it of items) {
      const b = (by[it.concept] ||= { concept: it.concept, score: 0, errors: 0, good: 0, total: 0 });
      b.total++; b.score += w[it.verdict];
      if (it.verdict === 'mistake' || it.verdict === 'blunder') b.errors++;
      if (it.verdict === 'good') b.good++;
    }
    const all = Object.values(by);
    const weak = all.filter(b => b.score > 0).sort((a, b) => b.score - a.score || b.errors - a.errors).slice(0, 3).map(b => ({ ...b, fix: FIX[b.concept] || '' }));
    const strong = all.filter(b => b.good >= 2 && b.errors === 0).sort((a, b) => b.good - a.good).slice(0, 2);
    const count = v => items.filter(i => i.verdict === v).length;
    const errors = count('mistake') + count('blunder');
    const precision = items.length ? Math.round(100 * (count('good') + count('ok') * 0.5) / items.length) : 0;
    return { weak, strong, errors, blunders: count('blunder'), decisions: items.length, precision };
  }

  return { analyzeRound, analyzePlay, analyzeInsurance, analyzeBet, summarize, FIX, ACT, pct, tcTxt };
})();

if (typeof module !== 'undefined') module.exports = { Coach };
