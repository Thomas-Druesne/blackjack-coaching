'use strict';
// Les autres joueurs de la table. Ils ne jouent pas contre toi (chacun affronte le croupier), mais ils consomment des cartes
// du sabot : à surveiller pour le comptage. Chacun a un style tiré au hasard à chaque partie (caché au joueur).
const STYLES = [
  { style: 'Stratège', play: 'basic', insure: false, bet: [1, 2] },
  { style: 'Prudent (ne veut jamais sauter)', play: 'nobust', insure: true, bet: [1, 1] },
  { style: 'Imite le croupier', play: 'dealer', insure: false, bet: [1, 3] },
  { style: 'Fonceur', play: 'gambler', insure: true, bet: [2, 5] },
  { style: 'Superstitieux', play: 'hunch', insure: true, bet: [1, 4] },
];
const LEVELS = {
  // unit : unité de mise conseillée (1 % de la bankroll de départ) · count : le coach juge le comptage · showCount : compte affiché
  easy: { label: 'Facile', stack: 200, unit: 10, count: false, showCount: false, hint: true },
  normal: { label: 'Normal', stack: 500, unit: 20, count: false, showCount: false, hint: false },
  hard: { label: 'Difficile', stack: 1000, unit: 20, count: true, showCount: true, hint: false },
  extreme: { label: 'Extrême', stack: 2000, unit: 40, count: true, showCount: false, hint: false },
};

function makePersonas() {
  const picks = STYLES.slice().sort(() => Math.random() - 0.5);
  return [{ name: 'Thomas', hero: true, color: '#d4af37', look: People.HERO }, ...People.cast(3).map((p, i) => ({ ...picks[i], ...p }))];
}

const AI = {
  // Décision d'un joueur de la table (ou de toi en jeu automatique : style 'perfect')
  decide(p, cards, up, opts, tc) {
    const { total, soft } = handTotal(cards);
    const basic = basicAction(cards, up, opts);
    switch (p.play) {
      case 'perfect': return recommend(cards, up, opts, tc).action;
      case 'nobust': if (!soft && total >= 12) return 'S'; return basic === 'R' ? 'H' : basic === 'D' && total !== 11 ? 'H' : basic;
      case 'dealer': return total >= 17 ? 'S' : 'H';
      case 'gambler':
        if (opts.canDouble && total >= 8 && total <= 12 && !soft) return 'D';
        if (opts.canSplit && isPair(cards)) return 'P';
        return basic === 'R' ? 'H' : basic;
      case 'hunch': return Math.random() < 0.25 ? (total < 17 ? (Math.random() < 0.5 ? 'H' : 'S') : 'S') : basic;
      default: return basic;
    }
  },
  bet(p, unit, bank, tc) {
    if (p.play === 'perfect') return Math.min(bank, unit * (tc === null ? 1 : rampUnits(tc)));
    const [a, b] = p.bet, u = a + Math.floor(Math.random() * (b - a + 1));
    return Math.min(bank, Math.max(10, Math.round(unit * u / 10) * 10));
  },
};

if (typeof module !== 'undefined') module.exports = { AI, LEVELS, STYLES, makePersonas };
