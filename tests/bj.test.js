// Lancer : node tests/bj.test.js
const assert = require('assert');
Object.assign(global, require('../js/bj.js'));
const { Coach } = require('../js/coach.js');

// Cartes : "T 6" -> [10, 6] (couleurs différentes pour éviter les doublons)
const C = s => s.split(' ').map((t, i) => '23456789TJQKA'.indexOf(t) * 4 + (i % 4));
const ALL = { canDouble: true, canSplit: true, canSurrender: true };
const NO = { canDouble: false, canSplit: false, canSurrender: false };

// Totaux
assert.deepStrictEqual(handTotal(C('A 6')), { total: 17, soft: true });
assert.deepStrictEqual(handTotal(C('A 6 T')), { total: 17, soft: false });
assert.deepStrictEqual(handTotal(C('A A 9')), { total: 21, soft: true });
assert(isBJ(C('A K')) && !isBJ(C('A 5 5')));
assert.strictEqual(handTxt(C('A 7')), '8/18');
assert.strictEqual(handTxt(C('A 7'), true), '18');

// Stratégie de base (6 jeux S17 DAS abandon)
const B = (h, up, o = ALL) => basicAction(C(h), up, o);
assert.strictEqual(B('T 6', 10), 'R');
assert.strictEqual(B('T 6', 10, NO), 'H');
assert.strictEqual(B('T 2', 2), 'H');
assert.strictEqual(B('T 2', 4), 'S');
assert.strictEqual(B('9 2', 11), 'H'); // S17 : on ne double pas 11 contre As
assert.strictEqual(B('A 7', 9), 'H');
assert.strictEqual(B('A 7', 4), 'D');
assert.strictEqual(B('A 7', 4, NO), 'S');
assert.strictEqual(B('8 8', 10), 'P');
assert.strictEqual(B('T T', 6), 'S');
assert.strictEqual(B('5 5', 6), 'D');
assert.strictEqual(B('9 9', 7), 'S');
assert.strictEqual(B('7 8', 10), 'R');
assert.strictEqual(B('7 8', 11), 'H');

// Espérances proches des tables exactes 6 jeux (Wizard of Odds, appendice 9)
const E = (h, up) => evOptions(C(h), up, ALL);
const near = (a, b, tol = 0.02) => assert(Math.abs(a - b) < tol, `${a} ≉ ${b}`);
near(E('T 6', 10).S, -0.541); near(E('T 6', 10).H, -0.535);
near(E('9 2', 11).H, 0.147); near(E('T 2', 2).H, -0.252); near(E('A 7', 9).H, -0.098);
near(bustChance(6), 0.42, 0.01); near(bustChance(2), 0.353, 0.01);

// Déviations (vrai compte)
const Rc = (h, up, tc, o = NO) => recommend(C(h), up, o, tc).action;
assert.strictEqual(Rc('T 6', 10, 0), 'S');
assert.strictEqual(Rc('T 6', 10, -1), 'H');
assert.strictEqual(Rc('T 2', 3, 2), 'S');
assert.strictEqual(Rc('T 3', 2, -2), 'H');
assert.strictEqual(Rc('T T', 6, 4, ALL), 'P');
assert.strictEqual(Rc('T T', 6, 3, ALL), 'S');
assert.strictEqual(Rc('8 8', 10, 2, ALL), 'P'); // pas de déviation 16 sur une paire de 8
assert.strictEqual(Rc('9 2', 11, 1, ALL), 'D');
assert.strictEqual(Rc('T 4', 10, 3, ALL), 'R'); // Fab 4
assert.strictEqual(Rc('T 5', 10, -1, ALL), 'H'); // 15 contre 10 sous 0 : on n'abandonne pas
assert.strictEqual(Rc('T 6', 10, -3, ALL), 'R'); // 16 contre 10 : abandon de base
assert.strictEqual(Rc('T 6', 10, null, ALL), 'R');

// Verdicts du coach
const play = (h, up, act, o = ALL, extra = {}) => Coach.analyzePlay({ cards: C(h), up, opts: o, act, bet: 100, tc: 0, counting: false, ...extra });
assert.strictEqual(play('T 7', 10, 'S').verdict, 'good');
assert.strictEqual(play('T 7', 10, 'H').verdict, 'blunder');
assert.strictEqual(play('T T', 6, 'P').verdict, 'blunder');
assert.strictEqual(play('T 2', 2, 'S').verdict, 'mistake');
assert.strictEqual(play('T 2', 4, 'H').verdict, 'ok');
assert.strictEqual(play('A 7', 9, 'S').verdict, 'mistake');
assert.strictEqual(play('A A', 10, 'H').verdict, 'blunder');
assert.strictEqual(play('T 6', 10, 'S', ALL, { counting: true, tc: 2 }).verdict, 'mistake'); // rester au lieu d'abandonner
assert.strictEqual(play('T 6', 10, 'S', NO, { counting: true, tc: 2 }).verdict, 'good'); // déviation jouée
assert.strictEqual(play('T 6', 10, 'S', NO, { counting: true, tc: 2 }).concept, 'Comptage · déviations');
assert.strictEqual(Coach.analyzeInsurance({ took: true, counting: false, tc: 0 }).verdict, 'mistake');
assert.strictEqual(Coach.analyzeInsurance({ took: true, counting: true, tc: 3.2 }).verdict, 'good');
assert.strictEqual(Coach.analyzeInsurance({ took: false, counting: true, tc: 3.2 }).verdict, 'ok');
assert.strictEqual(Coach.analyzeBet({ bet: 40, bank: 4000, unit: 40, counting: false, lastBet: 40, lastNet: 40 }), null);
assert.strictEqual(Coach.analyzeBet({ bet: 1500, bank: 4000, unit: 40, counting: false }).verdict, 'mistake');
assert.strictEqual(Coach.analyzeBet({ bet: 80, bank: 4000, unit: 40, counting: false, lastBet: 40, lastNet: -40 }).concept, 'Gestion de la mise');
assert.strictEqual(Coach.analyzeBet({ bet: 480, bank: 6000, unit: 60, counting: true, tc: -1 }).verdict, 'blunder');
assert.strictEqual(Coach.analyzeBet({ bet: 60, bank: 6000, unit: 60, counting: true, tc: 4 }).verdict, 'ok');
assert.strictEqual(Coach.analyzeBet({ bet: 240, bank: 6000, unit: 60, counting: true, tc: 3 }).verdict, 'good');

// Comptage Hi-Lo : un sabot complet est équilibré
assert.strictEqual(newShoe().reduce((s, c) => s + hiLo(c), 0), 0);
assert.strictEqual(newShoe().length, 312);

console.log('bj.test.js : OK');
