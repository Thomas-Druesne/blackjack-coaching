// Lancer : node tests/people.test.js
const assert = require('assert');
const { People } = require('../js/people.js');
global.People = People;
const { makePersonas } = require('../js/ai.js');

// 150 personnages, moitié femmes moitié hommes, tous différents
assert.strictEqual(People.ROSTER.length, 150);
assert.strictEqual(People.ROSTER.filter(p => p.g === 'f').length, 75);
const noIds = s => s.replace(/ry\d+/g, 'ry');
assert.strictEqual(new Set(People.ROSTER.map(p => noIds(People.avatar(p)))).size, 150);
assert.strictEqual(new Set(People.ROSTER.map(p => p.g + p.style + p.tone)).size, 150); // jamais deux fois la même coiffure sur le même teint
for (let t = 0; t < 10; t++) assert(People.ROSTER.filter(p => p.tone === t).length >= 8, `teint ${t} trop rare`);
for (const g of ['f', 'h']) for (const s in People.STYLES[g]) assert(People.ROSTER.some(p => p.g === g && p.style === s), `coiffure ${s} jamais utilisée`);
for (const p of [...People.ROSTER, People.HERO]) assert(!/undefined|NaN|null/.test(People.avatar(p)), `dessin invalide : ${p.id}`);

assert(!/undefined|NaN|null/.test(People.croupier()));

// 500 prénoms différents, aucun Thomas
const all = [...People.NAMES.f, ...People.NAMES.h];
assert.strictEqual(People.NAMES.f.length, 250, `prénoms féminins : ${People.NAMES.f.length}`);
assert.strictEqual(People.NAMES.h.length, 250, `prénoms masculins : ${People.NAMES.h.length}`);
assert.strictEqual(new Set(all.map(n => n.toLowerCase())).size, 500, 'doublon : ' + all.filter((n, i) => all.indexOf(n) !== i));
assert(!all.includes('Thomas'));

// Tirage d'une table : toi en premier, puis 3 joueurs distincts au prénom accordé
for (let i = 0; i < 2000; i++) {
  const [me, ...o] = makePersonas();
  assert(me.hero && me.name === 'Thomas' && o.length === 3);
  for (const k of ['name', 'color', 'look', 'style']) assert.strictEqual(new Set(o.map(p => p[k])).size, 3, k);
  o.forEach(p => assert(People.NAMES[p.look.g].includes(p.name) && p.play && p.bet));
}

console.log('people.test.js : OK');
