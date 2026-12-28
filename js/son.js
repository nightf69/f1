// Musique, ambiances, coups, pas, flèches : des enregistrements CC0 (sons/SOURCES.md). Souffles, onde et bips sont calculés ici.
// Si un fichier manque, le jeu continue sans lui.
const DOSSIER = new URL('../sons/', import.meta.url), VARIANTES = { tete: 4, lourd: 4, corps: 3, garde: 3, chute: 0, cri: 8, mort: 6, bois: 3, corde: 0, plante: 3, terre: 6, pierre: 6, herse: 0 };
const BOUCLES = { balade: 78.54544, combat: 54.85714, chef: 111.42447, foret: 37, riviere: 19.5, vent: 27, feu: 14.5 }, SEULES = ['victoire', 'defaite'];
const G = { maitre: .95, musique: .42 }, rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), loin = d => 1 / (1 + d * d * .012);
export class Son {
  constructor() { this.muet = false; this.sansMusique = false; this.t = {}; this.piste = null; this.voulue = null; this.estSourd = false; this.dernier = {}; this.nappes = {}; this.criT = 0; this.cote = 0; }
  /** À appeler depuis un geste : le navigateur l'exige. */
  demarrer() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } // iPhone, iPad : le son sort même avec le bouton silence
    const c = this.c = new C(), gain = v => { const g = c.createGain(); g.gain.value = v; return g; }; this.g = gain(this.muet ? 0 : G.maitre); const k = c.createDynamicsCompressor(); k.threshold.value = -9; k.knee.value = 6; k.ratio.value = 10; k.attack.value = .002; k.release.value = .16; this.g.connect(k).connect(c.destination);
    const n = c.sampleRate * 2, b = this.bruit = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // réverbération : une cour de pierre
    const L = c.sampleRate * 1.3, ir = c.createBuffer(2, L, c.sampleRate); for (let h = 0; h < 2; h++) { const x = ir.getChannelData(h); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.6) * (i < 700 ? i / 700 : 1); } this.rev = c.createConvolver(); this.rev.buffer = ir; this.revG = gain(.16); this.rev.connect(this.revG).connect(this.g);
    this.mus = gain(this.sansMusique ? 0 : G.musique); this.filtre = c.createBiquadFilter(); this.filtre.type = 'lowpass'; this.filtre.frequency.value = this.estSourd ? 480 : 19000; this.filtre.Q.value = .5; this.filtre.connect(this.mus).connect(this.g); this.amb = gain(1); this.amb.connect(this.g); this.charger();
  }
  async lire(nom) { const r = await fetch(new URL(nom + '.mp3', DOSSIER)); if (!r.ok) throw new Error(nom + ' ' + r.status); return this.c.decodeAudioData(await r.arrayBuffer()); }
  async charger() {
    if (this.voulue) this.musique(this.voulue, true);
    await Promise.all(Object.entries(VARIANTES).flatMap(([n, v]) => (v ? Array.from({ length: v }, (_, i) => n + (i + 1)) : [n]).map(async nom => { try { const b = await this.lire(nom), x = b.getChannelData(0); let i = 0; while (i < x.length && Math.abs(x[i]) < .012) i++; (this.t[n] ||= []).push({ b, d: Math.max(0, i / b.sampleRate - .002) }); } catch (e) { console.warn('Son absent :', e.message); } })));
    for (const n of ['foret', 'riviere', 'vent', 'feu']) try { const b = await this.lire(n), g = this.c.createGain(), s = this.boucler(b, n, g); g.gain.value = 0; g.connect(this.amb); s.start(0, rnd(.2, 10)); this.nappes[n] = g; } catch (e) { console.warn('Ambiance absente :', e.message); }
  }
  boucler(b, nom, vers) { const s = this.c.createBufferSource(); s.buffer = b; if (BOUCLES[nom]) { s.loop = true; s.loopStart = .125; s.loopEnd = .125 + BOUCLES[nom]; } s.connect(vers); return s; }
  /** Joue un enregistrement, jamais deux fois de suite le même. Rend faux s'il n'est pas chargé. */
  jouer(nom, vol = 1, vit = 1, rev = 0, quand = 0, pan = 0) {
    if (!this.ok()) return true; const l = this.t[nom]; if (!l?.length) return false; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === this.dernier[nom]) i = (i + 1) % l.length; this.dernier[nom] = i;
    const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = l[i].b; s.playbackRate.value = vit; g.gain.value = vol; s.connect(g); let o = g; if (pan && c.createStereoPanner) { o = c.createStereoPanner(); o.pan.value = clamp(pan, -.8, .8); g.connect(o); } o.connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } s.start(quand || c.currentTime, l[i].d); return true;
  }
  /** Passe à une musique en fondu : 'balade', 'combat', 'chef', 'victoire', 'defaite'. */
  async musique(nom, force) {
    if (this.voulue === nom && !force) return; this.voulue = nom; if (!this.c) return; if (this.piste?.n === nom && !force) { this.enCours = null; return; } if (this.enCours === nom) return; this.enCours = nom;
    try {
      const b = (this.mem ||= {})[nom] ||= await this.lire(nom); if (this.enCours !== nom) return; const c = this.c, t = c.currentTime, g = c.createGain(), s = this.boucler(b, nom, g), a = this.piste, vif = nom !== 'balade'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(SEULES.includes(nom) ? .8 : 1, t + (vif ? .25 : 1.8)); g.connect(this.filtre); s.start(t, SEULES.includes(nom) ? 0 : .13); this.piste = { n: nom, s, g };
      if (a) { a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(0, t, vif ? .25 : .9); a.s.stop(t + (vif ? 1.6 : 5)); }
    } catch (e) { console.warn('Musique absente :', e.message); } if (this.enCours === nom) this.enCours = null;
  }
  /** Musique et ambiance derrière une porte : chute, pause. */
  sourd(oui) { if (this.estSourd === oui) return; this.estSourd = oui; if (!this.c) return; const t = this.c.currentTime; this.filtre.frequency.cancelScheduledValues(t); this.filtre.frequency.setTargetAtTime(oui ? 480 : 19000, t, oui ? .10 : .05); this.amb.gain.setTargetAtTime(oui ? .35 : 1, t, .2); }
  couper(oui) { this.muet = oui; if (this.g) this.g.gain.setTargetAtTime(oui ? 0 : G.maitre, this.c.currentTime, .02); }
  couperMusique(oui) { this.sansMusique = oui; if (this.mus) this.mus.gain.setTargetAtTime(oui ? 0 : G.musique, this.c.currentTime, .05); }
  /** p : place du héros. feux : [[x, y, z, force]]. Appelé à chaque image, agit dix fois par seconde. */
  ambiance(p, feux, lieu = 'monde') {
    if (!this.c || !this.nappes.feu) return; const t = this.c.currentTime; if (t - (this.ambT || 0) < .1) return; this.ambT = t; const v = (n, x) => this.nappes[n]?.gain.setTargetAtTime(x, t, .3), bois = clamp((p.z - 8) / 50); let f = 0; for (const [x, y, z, k] of feux) f = Math.max(f, k / (1 + ((p.x - x) ** 2 + (p.z - z) ** 2 + Math.max(0, y - 2) ** 2) * .16));
    v('feu', Math.min(.9, f)); if (lieu !== 'monde') { const [a, b, c] = { anciens: [.95, .34, .13], crypte: [0, .30, .42], cimes: [0, 1.15, .16] }[lieu]; v('foret', a); v('vent', b); v('riviere', 0); this.revG.gain.setTargetAtTime(c, t, .3); return; }
    v('foret', .20 + .80 * bois); v('vent', .75 - .45 * bois); v('riviere', 1.1 / (1 + Math.pow(Math.abs(p.z - 30) / 9, 2))); this.revG.gain.setTargetAtTime(.10 + .16 * (1 - bois), t, .3);
  }
  /** Bruit filtré avec enveloppe. */
  souffler(t, d, f0, f1, vol, type = 'bandpass', q = 1, rev = 0) { vol *= 1.5; const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bruit; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } s.start(t, Math.random()); s.stop(t + d + .05); }
  ton(t, d, f0, f1, vol, type = 'sine', rev = 0) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(this.g); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } o.start(t); o.stop(t + d + .05); }
  ok() { return this.c && !this.muet && this.c.state === 'running'; } get T() { return this.c.currentTime; }
  // ---- combat
  coup(k, zone) { if (!this.ok()) return; const lourd = zone !== 'corps' && k > .8; this.jouer(zone === 'corps' ? 'corps' : lourd ? 'lourd' : 'tete', Math.min(1.05, .62 + k * .35), (lourd ? 1 : 1.03) + rnd(-.06, .06), .35); if (k > .75 && this.T > this.criT && Math.random() < .75) { this.criT = this.T + .7; this.jouer('cri', .20 + .10 * k, rnd(.80, .92), .3, this.T + .03); } }
  bloc(k) { if (this.ok()) this.jouer('garde', Math.min(.85, .45 + k * .25), rnd(.92, 1.08), .2); }
  gros() { if (this.ok()) this.jouer('lourd', 1.15, .8, .9); }
  sol() { if (this.ok()) this.jouer('chute', .95, rnd(.95, 1.05), .3); }
  vent() { if (this.ok()) this.souffler(this.T, .20, 700, 2100, .30, 'bandpass', 1.6, .2); }
  souffle(k) { if (this.ok()) this.souffler(this.T, .11, 900, 1700, .18 * k, 'bandpass', 1.4); }
  elan(d) { if (this.ok()) this.souffler(this.T + d * .7, .16, 420, 1100, .22, 'bandpass', 1.4); }
  /** Voix d'un adversaire vaincu : grave pour les grands. */
  cri(k) { if (this.ok()) { this.criT = this.T + 1; this.jouer('mort', .34, ({ colosse: .66, gardien: .52, chef: .74, conjureur: .80, archer: .96, spectre: 1.18 }[k] || .86) * rnd(.96, 1.04), .5); } }
  charge() { if (!this.ok()) return; const t = this.T; this.ton(t, .7, 90, 420, .22, 'triangle', .6); this.souffler(t, .62, 300, 2600, .22, 'bandpass', 1.2, .6); }
  onde() { if (!this.ok()) return; const t = this.T; this.ton(t, 1.1, 88, 24, .95, 'sine', 1); this.souffler(t, .7, 1600, 90, .55, 'lowpass', .7, 1); this.jouer('lourd', .8, .62, 1); }
  // ---- magie et lames : tout est calculé ici
  cloche(t, f, v, d = 1.4, rev = 1) { for (const [k, a] of [[1, 1], [2.01, .45], [2.98, .22], [4.17, .10]]) this.ton(t, d / Math.sqrt(k), f * k, f * k * .998, v * a, 'sine', rev); }
  lameVent(k = 1) { if (!this.ok()) return; const t = this.T; this.souffler(t, .16, 2600, 6200, .13 * k, 'bandpass', 3.2, .25); this.souffler(t, .12, 900, 2100, .12 * k, 'bandpass', 1.4); }
  lame(k) { if (!this.ok()) return; const t = this.T, f = rnd(2300, 2900); this.jouer('corps', .5 + k * .25, rnd(1.15, 1.3), .3); this.souffler(t, .09, 7200, 3000, .34, 'highpass', .8, .3); for (const [a, v] of [[1, .10], [1.47, .07], [2.09, .045]]) this.ton(t, .28, f * a, f * a * .99, v * (.6 + k * .5), 'triangle', .5); }
  charge2() { if (this.ok()) this.souffler(this.T, .34, 380, 1500, .34, 'bandpass', 1.1, .2); }
  ecuOuvre() { if (!this.ok()) return; const t = this.T; this.ton(t, .30, 210, 640, .16, 'sawtooth', .5); this.ton(t, .42, 420, 1270, .10, 'sine', .7); this.souffler(t, .24, 1200, 5200, .12, 'bandpass', 2, .4); }
  ecuPare(k) { if (!this.ok()) return; const t = this.T; this.ton(t, .34, 520, 130, .30 * k, 'triangle', .6); this.souffler(t, .16, 3800, 700, .30 * k, 'bandpass', 1.1, .5); this.ton(t, .5, 1240, 1180, .06 * k, 'sine', .8); }
  ecuBrise() { if (!this.ok()) return; const t = this.T; for (let i = 0; i < 7; i++) this.ton(t + i * .035, .3, rnd(1500, 4200), rnd(700, 1500), .07, 'triangle', .7); this.ton(t, .7, 320, 42, .4, 'sawtooth', .6); this.souffler(t, .5, 5200, 400, .4, 'bandpass', .8, .7); }
  renvoi() { if (!this.ok()) return; const t = this.T; this.cloche(t, 880, .20, 1.1); this.ton(t, .5, 160, 60, .5, 'sine', .5); this.souffler(t, .22, 900, 6000, .30, 'bandpass', 1.2, .7); }
  incante(d, L = 0) { if (!this.ok()) return; const t = this.T, v = loin(L * .6); this.ton(t, d, 95, 330, .15 * v, 'sawtooth', .7); this.ton(t, d, 141, 498, .11 * v, 'sine', .8); }
  orbe(L = 0) { if (!this.ok()) return; const t = this.T, v = loin(L * .5); this.ton(t, .42, 620, 150, .24 * v, 'triangle', .7); this.souffler(t, .34, 2200, 500, .22 * v, 'bandpass', 1.4, .5); }
  trait() { if (!this.ok()) return; const t = this.T; this.ton(t, .30, 1350, 240, .24, 'sawtooth', .5); this.ton(t, .22, 2700, 620, .10, 'square', .4); this.souffler(t, .26, 5200, 900, .30, 'bandpass', 1.1, .5); }
  impactMagie(L = 0) { if (!this.ok()) return; const t = this.T, v = loin(L * .6); this.ton(t, .4, 260, 55, .5 * v, 'sine', .7); this.souffler(t, .28, 4200, 500, .38 * v, 'bandpass', .9, .7); }
  disparait(L = 0) { if (!this.ok()) return; const t = this.T, v = loin(L * .6); this.souffler(t, .36, 3600, 260, .30 * v, 'bandpass', 1.6, .8); this.ton(t, .3, 480, 120, .10 * v, 'sine', .8); }
  appel() { if (this.ok()) this.cloche(this.T, 523, .11, 1.8); }
  rune() { if (!this.ok()) return; const t = this.T; for (const [d, f] of [[0, 196], [.35, 247], [.7, 294], [1.05, 392]]) this.ton(t + d, 1.0, f, f * 1.004, .11, 'triangle', 1); }
  eveil(i) { if (!this.ok()) return; const t = this.T; [392, 440, 523][i] && this.cloche(t, [392, 440, 523][i], .24, 2.4); this.ton(t, 1.2, 65, 48, .5, 'sine', 1); }
  sceau(n) { if (!this.ok()) return; const t = this.T; this.jouer('garde', .6, .7, .5); this.cloche(t, 311 + n * 58, .13, .9); }
  sceauBrise() { if (!this.ok()) return; const t = this.T; this.jouer('lourd', .8, .7, .9); for (let i = 0; i < 9; i++) this.ton(t + i * .04, .35, rnd(900, 3200), rnd(400, 900), .07, 'triangle', .9); this.ton(t, 1.1, 110, 30, .6, 'sine', 1); }
  fanal() { if (!this.ok()) return; const t = this.T; this.souffler(t, 1.0, 300, 2400, .42, 'bandpass', .7, .8); this.cloche(t + .06, 587, .15, 2.2); }
  passage() { if (!this.ok()) return; const t = this.T; for (const [d, f] of [[0, 220], [.16, 330], [.32, 440], [.48, 660]]) this.ton(t + d, 1.6, f, f * 1.003, .10, 'sine', 1); }
  portail() { if (!this.ok()) return; const t = this.T; this.souffler(t, 1.2, 260, 5200, .34, 'bandpass', 1.0, 1); this.ton(t, 1.2, 80, 520, .22, 'triangle', 1); }
  don() { if (!this.ok()) return; const t = this.T; for (const [d, f] of [[0, 262], [.22, 330], [.44, 392], [.66, 523], [1.1, 659], [1.1, 784]]) { this.cloche(t + d, f, .13, 2.6); this.ton(t + d, 1.4, f / 2, f / 2, .10, 'triangle', 1); } }
  // ---- arc
  tendre(k) { if (this.ok()) this.souffler(this.T, .06, 500 + 700 * k, 420 + 700 * k, .05, 'bandpass', 7); }
  corde(k, L = 0) { if (!this.ok()) return; const v = (.30 + .45 * k) * loin(L); this.jouer('corde', v, rnd(.94, 1.06), .3); this.souffler(this.T + .02, .22, 2400, 900, .12 * k * loin(L), 'bandpass', 2, .2); }
  fiche(d = 0) { if (this.ok()) this.jouer('plante', .5 * loin(d), rnd(.9, 1.1), .4); }
  perce(d = 0) { if (this.ok()) { this.jouer('corps', .55 * loin(d * .6), 1.25, .3); this.jouer('plante', .34 * loin(d * .6), 1.2, .3); } }
  // ---- décor
  pas(v, sol) { if (!this.ok()) return; const k = clamp((v - .6) / 4.4); this.jouer(sol, (sol === 'terre' ? .20 : .15) + .22 * k, rnd(.92, 1.08) * (1 + k * .06), sol === 'pierre' ? .25 : 0, 0, (this.cote = -this.cote || .14)); }
  bois() { if (this.ok()) this.jouer('bois', .62, rnd(.92, 1.1), .3); }
  herse() { if (this.ok()) this.jouer('herse', .55, 1, .5); }
  manger() { if (!this.ok()) return; const t = this.T; for (const [d, f] of [[0, 523], [.08, 659], [.16, 784]]) this.ton(t + d, .22, f, f, .13, 'triangle', .4); }
  // ---- menus et compte
  compte(n) { if (this.ok()) { const t = this.T; this.ton(t, .30, 196 + n * 9, 180 + n * 9, .26, 'triangle', .7); this.souffler(t, .05, 1800, 900, .2, 'bandpass', 1.5, .5); } }
  valider() { if (this.ok()) { const t = this.T; this.ton(t, .12, 440, 440, .15, 'triangle', .3); this.ton(t + .09, .22, 660, 660, .15, 'triangle', .4); } }
  scene() { if (this.ok()) { const t = this.T; for (const [f, v] of [[73, .5], [110, .22], [147, .12]]) this.ton(t, 1.4, f, f * .985, v, 'triangle', 1); } }
}
