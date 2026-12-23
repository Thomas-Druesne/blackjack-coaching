'use strict';
// Jazz génératif (Web Audio, aucun fichier). 12 morceaux dans 7 styles : swing, bebop, ballade, bossa,
// valse jazz, blues shuffle, modal. Chaque morceau suit une vraie forme de jazz : thème (mélodie fixe A A B A),
// chorus improvisés en phrasé bebop (approches chromatiques, arpèges, notes bleues), solos qui tournent entre
// instruments, retour au thème puis accord final. Tonalité et tempo varient à chaque passage.
// Ambiance de club (brouhaha, verres) + bruitages.
const Sound = (() => {
  let ctx = null, master, music, sfx, bassBus, keysBus, drums, noiseBuf;
  let timer = null, step = 0, nextT = 0, musicOn = true;
  let cur = null, grid = [], head = new Map(), pendingNext = false, onTrack = () => {};
  let order = [], orderPos = 0, room = null, clinkTimer = null;
  let line = { left: 0, rest: 2, m: 72, dir: 1, arp: [], target: null }, bassM = 40, compPat = [];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const nearest = (arr, m) => arr.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- Harmonie ---------- */
  const NOTE = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  // v = voicing sans fondamentale (main du pianiste), s = gamme du soliste, c = notes de l'accord
  const QUAL = {
    maj7: { v: [4, 7, 11, 14], s: [0, 2, 4, 7, 9, 11], c: [0, 4, 7, 11] },
    maj9: { v: [4, 11, 14, 19], s: [0, 2, 4, 6, 7, 9, 11], c: [0, 4, 7, 11] },
    69: { v: [4, 9, 14, 19], s: [0, 2, 4, 7, 9], c: [0, 4, 7, 9] },
    m7: { v: [3, 7, 10, 14], s: [0, 2, 3, 5, 7, 9, 10], c: [0, 3, 7, 10] },
    m9: { v: [3, 10, 14, 19], s: [0, 2, 3, 5, 7, 9, 10], c: [0, 3, 7, 10] },
    m11: { v: [5, 10, 15, 19], s: [0, 2, 3, 5, 7, 9, 10], c: [0, 3, 7, 10] }, // voicing en quartes (jazz modal)
    m6: { v: [3, 7, 9, 14], s: [0, 2, 3, 5, 7, 9, 11], c: [0, 3, 7, 9] },
    7: { v: [4, 10, 14, 21], s: [0, 2, 4, 5, 7, 9, 10], c: [0, 4, 7, 10] },
    13: { v: [4, 10, 14, 21], s: [0, 2, 4, 7, 9, 10], c: [0, 4, 7, 10] },
    '7b9': { v: [4, 10, 13, 19], s: [0, 1, 3, 4, 7, 8, 10], c: [0, 4, 7, 10] },
    '7alt': { v: [4, 10, 15, 20], s: [0, 1, 3, 4, 6, 8, 10], c: [0, 4, 8, 10] },
    m7b5: { v: [3, 6, 10, 12], s: [0, 1, 3, 5, 6, 8, 10], c: [0, 3, 6, 10] },
    sus: { v: [5, 7, 10, 14], s: [0, 2, 5, 7, 9, 10], c: [0, 5, 7, 10] },
    dim: { v: [3, 6, 9, 12], s: [0, 2, 3, 5, 6, 8, 9, 11], c: [0, 3, 6, 9] },
  };
  const inRange = (pc, ints, lo, hi) => {
    const out = new Set();
    for (let o = 24; o <= 96; o += 12) for (const i of ints) { const n = o + pc + i; if (n >= lo && n <= hi) out.add(n); }
    return [...out].sort((a, b) => a - b);
  };
  function chord(name, tr) {
    const [root, q0] = name.split(' ');
    const q = QUAL[q0], pc = (NOTE[root] + tr + 24) % 12;
    let r = 36 + pc; if (r > 45) r -= 12;
    let v = q.v.map(i => 48 + pc + i);
    while (Math.min(...v) < 50) v = v.map(n => n + 12);
    while (Math.min(...v) >= 62) v = v.map(n => n - 12);
    return { name, r, v, s: inRange(pc, q.s, 62, 88), c: inRange(pc, q.c, 62, 88), bc: inRange(pc, q.c, 31, 52), bs: inRange(pc, q.s, 31, 52) };
  }

  // Une case = une mesure ; « A|B » = deux accords dans la mesure.
  // lead = soliste du thème, alt = second soliste, comp = accompagnement, blues = tonique de la gamme blues
  const TUNES = [
    { name: 'Saint-Germain, 1962', feel: 'swing', bpm: 132, lead: 'sax', alt: 'piano', comp: 'piano', grid: ['C m7', 'F 7', 'Bb maj7', 'Eb maj7', 'A m7b5', 'D 7alt', 'G m9', 'G m9'] },
    { name: 'Rue des Martyrs', feel: 'bebop', bpm: 196, lead: 'trumpet', alt: 'sax', comp: 'piano', grid: ['Bb 69|G 7alt', 'C m7|F 7', 'D m7|G 7alt', 'C m7|F 7', 'F m7|Bb 7', 'Eb maj7|Ab 7', 'D m7|G 7alt', 'C m7|F 7'] },
    { name: 'Fumée bleue', feel: 'ballad', bpm: 62, lead: 'sax', alt: 'piano', comp: 'piano', grid: ['D m9', 'G 13', 'C maj9', 'A 7alt', 'D m9', 'G 13', 'E m7|A 7b9', 'D m7|G 7'] },
    { name: 'Bossa du casino', feel: 'bossa', bpm: 126, lead: 'flute', alt: 'guitar', comp: 'nylon', grid: ['C maj7', 'C maj7', 'A m7', 'A m7', 'D m9', 'G 13', 'E m7', 'A 7b9', 'D m9', 'D m9', 'G 13', 'G 13', 'C 69', 'A 7alt', 'D m7', 'G 7b9'] },
    { name: 'Le Caveau', feel: 'shuffle', bpm: 108, lead: 'trumpet', alt: 'organ', comp: 'organ', blues: 'F', grid: ['F 7', 'Bb 7', 'F 7', 'C m7|F 7', 'Bb 7', 'Bb 7', 'F 7', 'A m7|D 7b9', 'G m7', 'C 7', 'F 7|D 7b9', 'G m7|C 7'] },
    { name: 'Valse des jetons', feel: 'waltz', bpm: 156, lead: 'vibes', alt: 'piano', comp: 'piano', grid: ['F maj7', 'D m7', 'G m7', 'C 7', 'A m7', 'D 7b9', 'G m9', 'C 13', 'F maj7', 'F 7', 'Bb maj7', 'Bb m6', 'A m7', 'D 7alt', 'G m7', 'C 7b9'] },
    { name: 'Lounge en mineur', feel: 'modal', bpm: 138, lead: 'sax', alt: 'piano', comp: 'piano', grid: ['D m11', 'D m11', 'D m11', 'D m11', 'D m11', 'D m11', 'D m11', 'D m11', 'Eb m11', 'Eb m11', 'Eb m11', 'Eb m11', 'D m11', 'D m11', 'D m11', 'D m11'] },
    { name: 'Pluie sur Pigalle', feel: 'bossa', bpm: 112, lead: 'vibes', alt: 'sax', comp: 'rhodes', grid: ['F maj7', 'Bb 13', 'E m7b5', 'A 7b9', 'D m9', 'G 13', 'G m7', 'C 7alt'] },
    { name: 'Chat noir', feel: 'swing', bpm: 120, lead: 'clarinet', alt: 'vibes', comp: 'piano', blues: 'C', grid: ['C m7', 'C m7', 'C m7', 'C m7', 'F m9', 'F m9', 'C m7', 'C m7', 'Ab 7', 'G 7alt', 'C m7|A m7b5', 'D m7b5|G 7alt'] },
    { name: 'Les Néons', feel: 'swing', bpm: 164, lead: 'guitar', alt: 'trumpet', comp: 'guitar', grid: ['E m7|A 7', 'D maj7', 'D m7|G 7', 'C maj7', 'C m7|F 7', 'Bb maj7', 'E m7b5|A 7alt', 'D m7|G 7'] },
    { name: 'Dernier verre', feel: 'ballad', bpm: 56, lead: 'clarinet', alt: 'piano', comp: 'piano', grid: ['Db maj7', 'Bb m7', 'Eb m9', 'Ab 13', 'F m7', 'Bb 7alt', 'Eb m7|Ab 7', 'Db 69'] },
    { name: 'Minuit à Montmartre', feel: 'shuffle', bpm: 96, lead: 'sax', alt: 'organ', comp: 'organ', blues: 'Bb', grid: ['Bb 7', 'Eb 7', 'Bb 7', 'Bb 7', 'Eb 7', 'E dim', 'Bb 7', 'G 7alt', 'C m7', 'F 7', 'Bb 7|G 7', 'C m7|F 7'] },
  ];
  const FEEL = {
    swing: { beats: 4, sw: 0.64, run: [5, 12] }, bebop: { beats: 4, sw: 0.6, run: [8, 16] },
    ballad: { beats: 4, sw: 0.62, run: [3, 6] }, bossa: { beats: 4, sw: 0.5, run: [4, 9] },
    waltz: { beats: 3, sw: 0.63, run: [4, 9] }, shuffle: { beats: 4, sw: 0.68, run: [3, 8] },
    modal: { beats: 4, sw: 0.64, run: [6, 13] },
  };

  // Générateur pseudo-aléatoire à graine : le thème d'un morceau reste le même pendant tout le morceau
  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const chordAt = st => {
    const bar = Math.floor(st / cur.spb), cell = grid[bar % grid.length];
    return cell.length > 1 && st % cur.spb >= cur.spb / 2 ? cell[1] : cell[0];
  };

  // Thème : phrases de 2 mesures en forme A A B A ; même rythme pour chaque A, notes adaptées aux accords
  function buildHead(seed) {
    const R = rng(seed), span = 2 * cur.spb, ballad = cur.feel === 'ballad', motifs = {};
    const makeMotif = () => {
      const pos = new Set([R() < 0.7 ? 0 : 1]);
      const n = ballad ? 3 + ((R() * 3) | 0) : 4 + ((R() * 5) | 0);
      while (pos.size < n) pos.add((R() * (span - 3)) | 0);
      const ps = [...pos].sort((a, b) => a - b);
      return { ps, reg: 70 + ((R() * 8) | 0), steps: ps.map(() => [-2, -1, -1, 1, 1, 2, 0][(R() * 7) | 0]) };
    };
    head = new Map();
    for (let k = 0; k * 2 < grid.length; k++) {
      const letter = ['A', 'A', 'B', 'A'][k % 4];
      const mo = motifs[letter] || (motifs[letter] = makeMotif());
      let m = null;
      mo.ps.forEach((p, i) => {
        const st = k * span + p, ch = chordAt(st);
        if (m === null) m = nearest(ch.c, mo.reg);
        else {
          const idx = ch.s.indexOf(nearest(ch.s, m)) + mo.steps[i];
          m = ch.s[clamp(idx, 0, ch.s.length - 1)];
          if (p % 4 === 0 || (cur.blues && R() < 0.3)) m = nearest(cur.blues && R() < 0.5 ? cur.bluesS : ch.c, m);
        }
        const len = Math.min((mo.ps[i + 1] ?? span - 1) - p, ballad ? 6 : 4);
        head.set(st, { m, len });
      });
    }
  }

  function loadTune(i) {
    const t = TUNES[i], f = FEEL[t.feel], tr = ((Math.random() * 7) | 0) - 3;
    cur = { ...t, ...f, tr, spb: f.beats * 2, B: 60 / (t.bpm * rnd(0.95, 1.05)) };
    if (t.blues) cur.bluesS = inRange((NOTE[t.blues] + tr + 24) % 12, [0, 3, 5, 6, 7, 10], 62, 88);
    grid = t.grid.map(e => e.split('|').map(n => chord(n, tr)));
    const solos = grid.length <= 8 ? 3 : grid.length <= 12 ? 2 : 1;
    cur.plan = ['head', ...Array.from({ length: solos }, (_, k) => (k % 2 ? t.alt : t.lead)), 'head'];
    buildHead((Math.random() * 1e9) | 0);
    step = 0; line = { left: 0, rest: 4, m: 72, dir: 1, arp: [], target: null }; bassM = grid[0][0].r;
    onTrack(t.name);
  }
  // Ordre de lecture mélangé, sans répéter un morceau avant d'avoir entendu tous les autres
  function nextIndex() {
    if (orderPos >= order.length) {
      const last = order[order.length - 1];
      order = TUNES.map((_, i) => i).sort(() => Math.random() - 0.5);
      if (order[0] === last) order.push(order.shift());
      orderPos = 0;
    }
    return order[orderPos++];
  }

  /* ---------- Moteur audio ---------- */
  let send;
  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    music = ctx.createGain(); music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);

    // Réverbe de club : réponse impulsionnelle générée
    const rev = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    rev.buffer = ir;
    send = ctx.createGain(); send.gain.value = 0.3; send.connect(rev); rev.connect(music);

    bassBus = ctx.createBiquadFilter(); bassBus.type = 'lowpass'; bassBus.frequency.value = 650; bassBus.connect(music);
    keysBus = ctx.createBiquadFilter(); keysBus.type = 'lowpass'; keysBus.frequency.value = 3200; keysBus.connect(music); keysBus.connect(send);
    drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(music); drums.connect(send);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    loadTune(nextIndex());
  }

  function env(g, t, gain, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function tone(freq, t, dur, gain, dest, type = 'sine', attack = 0.005, detune = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    env(g, t, gain, attack, dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function noise(t, dur, gain, dest, type, freq, q = 0.8, attack = 0.002) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    env(g, t, gain, attack, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // Note tenue avec vibrato tardif (souffleurs)
  function wind(f, t, dur, gain, types, filt, vib = 0.01) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    lp.type = 'lowpass'; lp.Q.value = filt.q ?? 1;
    lp.frequency.setValueAtTime(filt.a, t); lp.frequency.linearRampToValueAtTime(filt.b, t + 0.06); lp.frequency.linearRampToValueAtTime(filt.c, t + dur);
    lfo.frequency.value = rnd(5, 5.8); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * vib, t + Math.min(0.4, dur));
    lfo.connect(lg);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + (filt.att ?? 0.035));
    g.gain.setValueAtTime(gain * 0.85, t + Math.max(0.05, dur * 0.75));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    types.forEach(([type, dt]) => {
      const o = ctx.createOscillator(); o.type = type; o.detune.value = dt;
      o.frequency.setValueAtTime(f * 0.975, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); // petit glissé d'attaque
      lg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + dur + 0.2);
    });
    let out = lp;
    if (filt.form) { const fm = ctx.createBiquadFilter(); fm.type = 'peaking'; fm.frequency.value = filt.form; fm.Q.value = 2; fm.gain.value = 6; lp.connect(fm); out = fm; }
    out.connect(g); g.connect(keysBus);
    lfo.start(t); lfo.stop(t + dur + 0.2);
  }

  /* ---------- Instruments ---------- */
  const sax = (m, t, dur, v = 1) => { wind(mtof(m) / 2, t, dur, 0.03 * v, [['sawtooth', 0], ['sawtooth', 7]], { a: 900, b: 2300, c: 1500, q: 1.2, form: 1100 }, 0.012); noise(t, dur * 0.8, 0.005 * v, keysBus, 'bandpass', 2400, 1.2, 0.04); };
  const trumpet = (m, t, dur, v = 1) => wind(mtof(m), t, dur, 0.02 * v, [['sawtooth', 0], ['sawtooth', -5]], { a: 1100, b: 3400, c: 2100, q: 0.9, form: 1500, att: 0.025 }, 0.008);
  const clarinet = (m, t, dur, v = 1) => wind(mtof(m), t, dur, 0.017 * v, [['square', 0]], { a: 1200, b: 2200, c: 1700, q: 0.7, att: 0.05 }, 0.006);
  const flute = (m, t, dur, v = 1) => { wind(mtof(m + 12), t, dur, 0.03 * v, [['sine', 0], ['triangle', 4]], { a: 3000, b: 4000, c: 3500, att: 0.07 }, 0.007); noise(t, 0.12, 0.006 * v, keysBus, 'bandpass', mtof(m) * 4, 2, 0.03); };
  const vibes = (m, t, dur, v = 1) => {
    const f = mtof(m), g = ctx.createGain(), trem = ctx.createOscillator(), tg = ctx.createGain();
    trem.frequency.value = 5.5; tg.gain.value = 0.35; trem.connect(tg); tg.connect(g.gain);
    const d = Math.max(dur, 0.9) * 1.3;
    env(g, t, 0.045 * v, 0.004, d); g.connect(keysBus);
    [[1, 1], [4, 0.12], [10, 0.03]].forEach(([k, a]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = f * k; og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + d + 0.1); });
    trem.start(t); trem.stop(t + d + 0.1);
  };
  // Piano acoustique : partiels légèrement inharmoniques, attaque de marteau
  const piano = (m, t, g = 0.035, dur = 1.4) => {
    const f = mtof(m);
    [[1, 1], [2.003, 0.45], [3.01, 0.22], [4.02, 0.1]].forEach(([k, a]) => tone(f * k, t, dur / k ** 0.6, g * a, keysBus, 'sine', 0.003));
    noise(t, 0.03, g * 0.25, keysBus, 'bandpass', f * 4, 1.5);
  };
  const rhodes = (m, t, g = 0.042, dur = 1.8) => {
    const f = mtof(m);
    tone(f, t, dur, g, keysBus); tone(f, t, dur * 0.7, g * 0.35, keysBus, 'triangle', 0.005, 5); tone(f * 2, t, 0.35, g * 0.22, keysBus);
  };
  // Guitare jazz (corps creux, son rond)
  const guitar = (m, t, dur, v = 1) => { const f = mtof(m - 12); tone(f, t, dur * 1.3 + 0.1, 0.05 * v, keysBus, 'triangle', 0.004); tone(f * 2, t, 0.25, 0.012 * v, keysBus, 'sine', 0.003); };
  const nylon = (m, t, g = 0.024) => { const f = mtof(m); tone(f, t, 0.9, g, keysBus, 'triangle', 0.003); tone(f * 2, t, 0.3, g * 0.3, keysBus, 'sine', 0.003); };
  // Orgue à tirettes avec effet tournant (trémolo)
  function organ(ms, t, dur, gain) {
    const g = ctx.createGain(), trem = ctx.createOscillator(), tg = ctx.createGain();
    trem.frequency.value = 6.4; tg.gain.value = gain * 0.25; trem.connect(tg); tg.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.setValueAtTime(gain, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    g.connect(keysBus);
    ms.forEach(m => [[0.5, 0.5], [1, 0.6], [1.5, 0.35], [2, 0.2]].forEach(([k, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = mtof(m) * k; og.gain.value = a / ms.length;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.1);
    }));
    trem.start(t); trem.stop(t + dur + 0.1);
  }
  function play(inst, m, t, dur, v = 1) {
    if (inst === 'sax') sax(m, t, dur, v);
    else if (inst === 'trumpet') trumpet(m, t, dur, v);
    else if (inst === 'clarinet') clarinet(m, t, dur, v);
    else if (inst === 'flute') flute(m, t, dur, v);
    else if (inst === 'vibes') vibes(m, t, dur, v);
    else if (inst === 'guitar') guitar(m, t, dur, v);
    else if (inst === 'organ') organ([m], t, dur, 0.03 * v);
    else piano(m, t, 0.04 * v, Math.max(0.5, dur * 2));
  }
  const bass = (m, t, dur = 0.55, v = 1) => { bassM = m; tone(mtof(m), t, dur, 0.28 * v, bassBus, 'triangle', 0.01); tone(mtof(m), t, dur * 0.6, 0.1 * v, bassBus, 'sine', 0.005); };
  const ride = (t, v = 1) => { noise(t, 0.45, 0.028 * v, drums, 'highpass', 6500); tone(5400 + Math.random() * 200, t, 0.25, 0.004 * v, drums); };
  const hat = (t, v = 1) => noise(t, 0.05, 0.028 * v, drums, 'highpass', 8500);
  const brush = (t, dur = 0.2, g = 0.02) => noise(t, dur, g, drums, 'bandpass', 2600, 0.6, dur * 0.15);
  const shaker = (t, v) => noise(t, 0.06, 0.012 * v, drums, 'highpass', 7000, 0.7, 0.01);
  const rim = t => { noise(t, 0.04, 0.05, drums, 'bandpass', 1700, 4); tone(820, t, 0.05, 0.02, drums, 'triangle'); };
  const snare = (t, v = 1) => { noise(t, 0.14, 0.05 * v, drums, 'bandpass', 1900, 0.9); tone(185, t, 0.08, 0.03 * v, drums, 'triangle'); };
  const crash = (t, v = 1) => noise(t, 1.8, 0.035 * v, drums, 'highpass', 4800, 0.6, 0.004);
  const kick = (t, g = 0.09) => {
    const o = ctx.createOscillator(), k = ctx.createGain();
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    k.gain.setValueAtTime(g, t); k.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(k); k.connect(drums); o.start(t); o.stop(t + 0.3);
  };

  /* ---------- Soliste : phrasé bebop ---------- */
  function soloStep(inst, pos, ch, nx, t, sd) {
    if (cur.feel === 'ballad') { // ballade : notes longues, quelques doubles croches de liaison
      if (pos % 2 === 0 && Math.random() < 0.42) {
        let m = nearest(Math.random() < 0.6 ? ch.c : ch.s, line.m + pick([-3, -2, -1, 1, 2, 3, 4]));
        m = clamp(m, 64, 84); line.m = m;
        play(inst, m, t, sd * 2 * pick([1, 2, 2, 3]), rnd(0.8, 1));
      } else if (pos % 2 === 1 && Math.random() < 0.15) play(inst, nearest(ch.s, line.m + pick([-1, 1])), t, sd * 0.9, 0.7);
      return;
    }
    if (line.rest > 0) { line.rest--; return; }
    if (line.left <= 0) { // nouvelle phrase
      line.left = Math.round(rnd(cur.run[0], cur.run[1]));
      line.m = nearest(ch.c, rnd(68, 80)); line.dir = Math.random() < 0.5 ? -1 : 1; line.arp = [];
    }
    let m;
    const changeNext = pos === cur.spb - 1 || (pos === cur.spb / 2 - 1 && nx !== ch);
    if (line.arp.length) m = line.arp.shift();
    else if (line.target != null) { m = line.target; line.target = null; }
    else if (changeNext && Math.random() < 0.75) { // approche chromatique de la note de l'accord suivant
      const tg = nearest(nx.c, line.m + line.dir * 2);
      m = tg + (Math.random() < 0.6 ? -1 : 1); line.target = tg;
    } else if (pos % 2 === 0 && Math.random() < 0.14) { // arpège de l'accord
      const base = nearest(ch.c, line.m), i = ch.c.indexOf(base);
      line.arp = line.dir > 0 ? ch.c.slice(i + 1, i + 4) : ch.c.slice(Math.max(0, i - 3), i).reverse();
      m = base;
    } else if (pos % 2 === 0 && Math.random() < 0.08) { // broderie autour d'une note de l'accord
      const tg = nearest(ch.c, line.m);
      m = tg + 2; line.arp = [tg - 1]; line.target = tg;
    } else {
      const sc = cur.blues && Math.random() < 0.55 ? cur.bluesS : ch.s;
      const i = sc.indexOf(nearest(sc, line.m)) + line.dir * (Math.random() < 0.8 ? 1 : 2);
      if (i <= 1 || i >= sc.length - 2 || Math.random() < 0.15) line.dir *= -1;
      m = sc[clamp(i, 0, sc.length - 1)];
      if (pos % 2 === 0 && Math.random() < 0.45) m = nearest(ch.c, m);
    }
    m = clamp(m, 62, 88);
    line.m = m; line.left--;
    const end = line.left <= 0;
    if (end) { line.rest = Math.round(rnd(2, 7)); line.arp = []; line.target = null; }
    // Accent sur les contretemps (swing), quelques notes fantômes
    const v = (pos % 2 && cur.feel !== 'bossa' ? 1 : 0.82) * (Math.random() < 0.1 ? 0.45 : 1);
    play(inst, m, t, end ? sd * 3 : sd * 0.95, v);
  }

  /* ---------- Accompagnement ---------- */
  const SWING_COMP = [[0, 3], [1, 4], [3, 7], [2, 5], [4, 7], [1, 3, 6], [0, 6], [3], [7]];
  function compChord(kind, ch, t, short, v = 1) {
    if (kind === 'piano') ch.v.forEach((m, i) => piano(m, t + i * 0.007, 0.028 * v, short ? 0.6 : 1.6));
    else if (kind === 'rhodes') ch.v.forEach((m, i) => rhodes(m, t + i * 0.006, 0.032 * v, short ? 0.5 : 1.6));
    else if (kind === 'guitar') ch.v.slice(0, 3).forEach((m, i) => guitar(m, t + i * 0.012, short ? 0.12 : 0.6, 0.45 * v));
    else if (kind === 'nylon') ch.v.forEach((m, i) => nylon(m, t + i * 0.012, 0.022 * v));
    else if (kind === 'organ') organ(ch.v, t, short ? 0.18 : 0.9, 0.032 * v);
  }

  /* ---------- Une croche ---------- */
  function playStep(st, t) {
    const n = grid.length, spb = cur.spb, bar = Math.floor(st / spb), pos = st % spb, beat = pos >> 1, off = pos & 1;
    const chorus = Math.floor(bar / n), section = cur.plan[chorus], inCh = st - chorus * n * spb;
    const cell = grid[bar % n], ch = chordAt(st), nextBarCh = chordAt((bar + 1) * spb);
    const nx = cell.length > 1 && pos < spb / 2 ? cell[1] : nextBarCh; // prochain accord
    const B = cur.B, sd = B * (off ? 1 - cur.sw : cur.sw);
    const isHead = section === 'head', solist = isHead ? cur.lead : section, last = beat === cur.beats - 1;
    const fill = bar % 8 === 7, newChorus = pos === 0 && bar % n === 0;

    // Mélodie : thème ou solo
    if (isHead) { const h = head.get(inCh); if (h) play(cur.lead, h.m, t, h.len * B * 0.5 * 0.95, pos % 2 ? 1 : 0.9); }
    else soloStep(solist, pos, ch, nx, t, sd);
    if (newChorus && chorus > 0) crash(t, 0.8);

    const compKind = solist === 'piano' && cur.comp === 'piano' ? 'guitar' : solist === 'organ' && cur.comp === 'organ' ? 'piano' : cur.comp;
    const feel = cur.feel;

    if (feel === 'swing' || feel === 'bebop' || feel === 'modal' || feel === 'shuffle') {
      // Contrebasse : en 2 sur le premier thème (swing), sinon walking bass avec approche chromatique
      if (!off) {
        const twoFeel = feel === 'swing' && chorus === 0;
        if (twoFeel) { if (beat === 0 || beat === 2) bass(beat === 0 ? ch.r : nearest(ch.bc, ch.r + 7), t, B * 1.7); }
        else {
          let m;
          if (beat === 0) m = nearest(ch.bc.filter(x => (x - ch.r) % 12 === 0), bassM);
          else if (last) m = nearest(nextBarCh.bc.filter(x => (x - nextBarCh.r) % 12 === 0), bassM) + (Math.random() < 0.65 ? -1 : 1);
          else { const sc = Math.random() < 0.5 ? ch.bc : ch.bs; m = sc[clamp(sc.indexOf(nearest(sc, bassM)) + pick([-1, 1, 1, 2]), 0, sc.length - 1)]; }
          bass(clamp(m, 30, 52), t, B * 0.9, beat === 0 ? 1 : 0.85);
        }
      }
      if (feel === 'shuffle') { // blues shuffle : charleston sur chaque croche, caisse claire sur 2 et 4
        hat(t, off ? 1 : 0.6);
        if (!off && (beat === 1 || beat === 3)) snare(t, 0.7);
        if (!off && (beat === 0 || beat === 2)) kick(t, 0.07);
      } else { // ride « ding, ding-a-ding », charleston au pied sur 2 et 4, caisse claire qui commente
        if (!off) ride(t, beat % 2 ? 1 : 0.85); else if (beat === 1 || beat === 3) ride(t, 0.55);
        if (!off && (beat === 1 || beat === 3)) hat(t, 0.8);
        if (!off) kick(t, 0.018);
        if (isHead && feel === 'swing' && !off) brush(t, B * 0.8, 0.012);
        else if (off && Math.random() < (feel === 'bebop' ? 0.16 : 0.1)) snare(t, rnd(0.25, 0.5));
      }
      if (fill && pos >= spb - 3) { snare(t, 0.8); if (pos === spb - 1) kick(t, 0.08); }
      // Accompagnement : rythmes variés par mesure, anticipation de l'accord suivant
      if (pos === 0) compPat = Math.random() < 0.12 && !isHead ? [] : pick(feel === 'shuffle' ? [[0, 3, 7], [3, 7], [1, 3, 5, 7]] : SWING_COMP);
      if (compKind === 'guitar' && cur.comp === 'guitar') { if (!off) compChord('guitar', ch, t, true, (beat % 2 ? 0.8 : 1) * (solist === 'guitar' ? 0.6 : 1)); } // guitare « quatre temps »
      else if (compPat.includes(pos)) compChord(compKind, pos === spb - 1 ? nextBarCh : ch, t, feel !== 'shuffle' || pos !== 0, solist === compKind ? 0.6 : 1);
      if (feel === 'shuffle' && pos === 0 && compKind === 'organ') organ(ch.v, t, B * 3.6, 0.014); // nappe d'orgue
    } else if (feel === 'waltz') {
      if (!off) {
        if (isHead) { if (beat === 0) bass(ch.r, t, B * 2.4); }
        else {
          const m = beat === 0 ? nearest(ch.bc.filter(x => (x - ch.r) % 12 === 0), bassM) : last ? nearest(nextBarCh.bc, bassM) + pick([-1, 1]) : nearest(ch.bc, bassM + pick([3, 4, 7, -3]));
          bass(clamp(m, 30, 52), t, B * 0.9);
        }
        ride(t, beat === 0 ? 1 : 0.8);
        if (beat >= 1) hat(t, 0.6);
        if (beat === 0) kick(t, 0.03);
      } else if (beat === 1) ride(t, 0.55);
      if ((pos === 2 || pos === 4) && Math.random() < 0.85) compChord(compKind, ch, t, true, solist === compKind ? 0.6 : 1);
    } else if (feel === 'bossa') {
      const fifth = ch.r + 7 - 12 >= 28 ? ch.r + 7 - 12 : ch.r + 7;
      if (pos === 0 || pos === 4) bass(ch.r, t, 0.5);
      if (pos === 3 || pos === 7) bass(fifth, t, 0.35);
      shaker(t, off ? 0.6 : 1);
      if ((bar % 2 === 0 ? [0, 3, 6] : [2, 4]).includes(pos)) rim(t);
      if (pos === 0) kick(t, 0.06);
      if ((bar % 2 === 0 ? [0, 3, 6] : [2, 5]).includes(pos) && Math.random() < 0.85) compChord(compKind, pos >= 6 ? nextBarCh : ch, t, true, solist === compKind ? 0.6 : 1);
    } else { // ballade : balais, accords arpégés, basse en blanches
      if (!off) {
        if (beat === 0) bass(ch.r, t, B * 1.8);
        if (beat === 2) bass(nearest(ch.bc, ch.r + (Math.random() < 0.5 ? 7 : 4)), t, B * 1.8);
        brush(t, B * 0.9, 0.012);
        if (beat === 1 || beat === 3) hat(t, 0.7);
      }
      if (pos === 0 || (pos === spb / 2 && grid[bar % n].length > 1)) ch.v.forEach((m, i) => piano(m, t + i * 0.05, solist === 'piano' ? 0.02 : 0.032, B * 3));
      if (pos === 5 && Math.random() < 0.3 && solist !== 'piano') piano(ch.v[3] + 12, t, 0.02, B * 2);
    }
  }

  // Accord final tenu, cymbale, puis on passe au morceau suivant
  function ending(t) {
    // Fin sur le dernier accord, sauf s'il est une dominante (il appelle la résolution) : on revient alors au premier
    const lastCh = grid[grid.length - 1].at(-1);
    const ch = /^(7|13|7b9|7alt|sus)$/.test(lastCh.name.split(' ')[1]) ? grid[0][0] : lastCh;
    bass(ch.r, t, 3, 1);
    ch.v.forEach((m, i) => piano(m, t + i * 0.06, 0.034, 3.5));
    play(cur.lead, nearest(ch.c, line.m || 74), t + 0.05, 2.6, 0.9);
    crash(t, 1); kick(t, 0.08);
    return 3.6;
  }

  function schedule() {
    while (nextT < ctx.currentTime + 0.25) {
      const bars = grid.length * cur.plan.length;
      if (step % cur.spb === 0 && (pendingNext || step / cur.spb >= bars)) {
        if (!pendingNext) nextT += ending(nextT);
        else nextT += 0.8;
        pendingNext = false;
        loadTune(nextIndex());
      }
      playStep(step, nextT);
      nextT += step % 2 === 0 ? cur.B * cur.sw : cur.B * (1 - cur.sw); // croches swinguées (droites en bossa)
      step++;
    }
  }

  // Ambiance de club : brouhaha de conversations (bruit filtré modulé) et verres qui tintent
  function startRoom() {
    if (room) return;
    room = ctx.createGain(); room.gain.value = 1; room.connect(master);
    room.nodes = [];
    for (let v = 0; v < 4; v++) {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 380 + v * 180; bp.Q.value = 1.4;
      const g = ctx.createGain(); g.gain.value = 0.012;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 2.2 + v * 0.9; lg.gain.value = 0.009;
      const slow = ctx.createOscillator(), sg = ctx.createGain(); slow.frequency.value = 0.07 + v * 0.05; sg.gain.value = 0.006;
      lfo.connect(lg); lg.connect(g.gain); slow.connect(sg); sg.connect(g.gain);
      src.connect(bp); bp.connect(g); g.connect(room);
      src.start(ctx.currentTime, Math.random()); lfo.start(); slow.start();
      room.nodes.push(src, lfo, slow);
    }
    const clink = () => {
      if (!room) return;
      const t = ctx.currentTime, f = 2600 + Math.random() * 1800, n = Math.random() < 0.4 ? 2 : 1;
      for (let k = 0; k < n; k++) { tone(f, t + k * 0.09, 0.5, 0.008, room); tone(f * 2.76, t + k * 0.09, 0.25, 0.003, room); }
      clinkTimer = setTimeout(clink, 2500 + Math.random() * 7000);
    };
    clinkTimer = setTimeout(clink, 3000);
  }
  function stopRoom() {
    if (!room) return;
    clearTimeout(clinkTimer);
    room.nodes.forEach(n => { try { n.stop(); } catch (e) { /* déjà arrêté */ } });
    room.disconnect(); room = null;
  }

  function startMusic() {
    init();
    ctx.resume();
    startRoom();
    if (timer) return;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 50);
  }
  function stopMusic() { clearInterval(timer); timer = null; stopRoom(); }

  return {
    init, startMusic,
    resume() { if (ctx && ctx.state !== 'running') ctx.resume(); },
    toggleMusic() { musicOn = !musicOn; if (musicOn) startMusic(); else stopMusic(); return musicOn; },
    nextTrack() { if (!ctx) return; if (timer) pendingNext = true; else loadTune(nextIndex()); },
    onTrack(cb) { onTrack = cb; if (cur) cb(cur.name); },
    setVolume(v) { if (master) master.gain.value = v; },
    card() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.08, 0.25, sfx, 'bandpass', 3800, 1.2); },
    chip() {
      if (!ctx) return; const t = ctx.currentTime;
      for (let k = 0; k < 3; k++) tone(2800 + Math.random() * 1800, t + k * 0.035, 0.09, 0.05, sfx);
      noise(t, 0.05, 0.06, sfx, 'highpass', 5000);
    },
    turn() { if (!ctx) return; const t = ctx.currentTime; tone(660, t, 0.35, 0.06, sfx); tone(990, t + 0.09, 0.4, 0.05, sfx); },
    notify() { if (!ctx) return; const t = ctx.currentTime; tone(1046, t, 0.5, 0.05, sfx); tone(1568, t + 0.12, 0.6, 0.045, sfx); },
    win() { if (!ctx) return; const t = ctx.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.08, 0.6, 0.05, sfx)); },
  };
})();
