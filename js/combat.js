// Les règles : coups, parades, esquives et contre du jeu de boxe, avec plusieurs adversaires, des chutes et l'arc.
import * as THREE from 'three';
import { TYPES, Acteur } from './anim.js';
import { Perso } from './perso.js';
import { Arc, Fleches } from './arc.js';
import { Lames } from './pouvoirs.js';
import { Magie } from './magie.js';
import { devant, droite, ecart } from './camera.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), plat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// tele : temps d'annonce d'un coup adverse. suite : temps entre deux coups enchaînés. garde, esquive : chances de parer ou d'éviter. coupe : chance qu'un coup net arrête celui qui se prépare.
export const NIVEAUX = {
  facile: { nom: 'Facile', tele: .64, suite: .47, attente: [1.3, 2.6], garde: .16, esquive: .03, degats: .45, vie: .75, coupe: .85, combos: 1, tirs: [3.6, 5.6], fleche: 6 },
  normal: { nom: 'Normal', tele: .52, suite: .38, attente: [.9, 2.0], garde: .28, esquive: .08, degats: .70, vie: 1, coupe: .6, combos: 2, tirs: [2.6, 4.4], fleche: 9 },
  difficile: { nom: 'Difficile', tele: .42, suite: .31, attente: [.5, 1.4], garde: .42, esquive: .15, degats: 1, vie: 1.25, coupe: .35, combos: 3, tirs: [1.8, 3.2], fleche: 12 } };
export const SORTES = {
  brigand: { nom: 'Brigand', vie: 55, dist: 1.36, vit: 3.3, degats: .8, tele: 1, garde: 1, r: .33, combos: 0, nb: 4 }, archer: { nom: 'Archer', vie: 38, dist: 1.36, vit: 3.3, degats: .7, tele: 1.05, garde: .7, r: .33, combos: -1, nb: 2 },
  colosse: { nom: 'Colosse', vie: 185, dist: 1.52, vit: 2.4, degats: 1.6, tele: 1.28, garde: .5, r: .46, combos: 0, lourd: 1, nb: 1 }, chef: { nom: 'Le sénéchal', vie: 360, dist: 1.55, vit: 2.9, degats: 1.25, tele: 1, garde: 1.25, r: .45, combos: 1, lourd: 1, nb: 1 },
  // ceux des quêtes : même corps qu'un autre, autre allure et autres armes
  lame: { nom: 'Garde aux lames', modele: 'brigand', vie: 62, dist: 1.62, vit: 3.7, degats: 1, tele: .92, garde: 1.3, r: .33, combos: 1, nb: 3, lames: [1.5, .28, .16], teinte: 0x6f6a72 }, spectre: { nom: 'Spectre', modele: 'archer', vie: 46, dist: 1.36, vit: 2.4, degats: .8, tele: 1, garde: .3, r: .33, combos: -1, nb: 4, mage: 1, aura: [.22, .16, .70], orbe: [.95, .28, 1.25], teinte: 0x4b5a86, peau: 0x8fa4c4 },
  gardien: { nom: 'Le gardien de pierre', modele: 'colosse', vie: 230, dist: 1.52, vit: 2.3, degats: 1.5, tele: 1.3, garde: 0, r: .46, combos: 0, lourd: 1, nb: 1, pierre: 1, aura: [.01, .07, .09], teinte: 0xffffff, peau: 0xffffff }, conjureur: { nom: 'Le conjureur', modele: 'chef', vie: 270, dist: 1.55, vit: 3.0, degats: 1.05, tele: 1, garde: .8, r: .42, combos: 1, lourd: 1, nb: 1, mage: 1, aura: [.26, .11, .72], orbe: [.95, .28, 1.25], teinte: 0x5b5f9c, peau: 0x9aa6c8 } };
const COMBOS = [
  [['L', 'jab', 'tete']], [['R', 'direct', 'tete']], [['L', 'crochet', 'tete']], [['L', 'jab', 'corps']], [['R', 'crochet', 'tete']], [['L', 'jab', 'tete'], ['R', 'direct', 'tete']],
  [['L', 'jab', 'tete'], ['L', 'jab', 'tete']], [['L', 'jab', 'corps'], ['R', 'crochet', 'tete']], [['R', 'uppercut', 'tete']], [['L', 'jab', 'tete'], ['R', 'direct', 'tete'], ['L', 'crochet', 'tete']], [['L', 'crochet', 'corps'], ['L', 'crochet', 'tete']], [['R', 'uppercut', 'tete'], ['L', 'crochet', 'tete']] ];
const LIMITE = [5, 8, 10, 12], ARR = [.85, 1.35]; // combinaisons ouvertes ; écartement de ceux qui attendent leur tour

export class Combat {
  /** io : { son, ecran(evt, data) }. L'écran affiche, le combat ne connaît pas la page. */
  constructor(R, M, P, modeles, io) {
    this.R = R; this.M = M; this.P = P; this.io = io; this.niveau = NIVEAUX.normal; this.E = []; this.T = 0; this.lent = 1; this.gel = 0; this.mode = 'attente'; this.t = 0; this.vP = 0; this.autour = 0; this.mur = -999; this.arriere = 999; this.objets = []; this.zone = null;
    this.entree = { garde: 0, x: 0, bas: 0, filme: false, v: 0, cap: null, arc: false, tension: 0, pitch: 0, yaw: 0, but: null, aimant: 0 }; // v négatif : il recule. but : point { x, z } à rejoindre en reculant, commencé arc bandé
    this.modeles = modeles; this.buts = []; this.but0 = { f: { world: (k, o) => P.f.world('spine01', o) } }; this.pool = {}; for (const k in SORTES) this.pool[k] = []; this.prevoir({ brigand: 4, archer: 2, colosse: 1, chef: 1 });
    this.arc = new Arc(P, R.scene); this.F = new Fleches(R, M); this.mg = new Magie(this); P.onThud = () => this.auSol(P); P.onPas = (v, c) => io.son?.pas(v, this.surface(P.pos)); P.onGlisse = a => M.pousser(a.pos, .3); this.reset();
  }
  /** Fabrique d'avance les adversaires d'une scène : { sorte: nombre }. */
  prevoir(L) { for (const k in L) while (this.pool[k].length < Math.min(L[k], SORTES[k].nb)) this.pool[k].push(this.fabriquer(this.modeles[SORTES[k].modele || k], k, this.pool[k].length)); }
  fabriquer(modele, k, i) {
    const f = new Perso(modele), s = SORTES[k], e = { k, S: s, f, vivant: false, etat: 'libre' }; if (k === 'brigand' || k === 'archer') { f.group.scale.setScalar([1, 1.03, .97, 1.05][i]); f.mat.tenue.color.setHex([0xffffff, 0xd9c3a8, 0xb9c4cc, 0xd7b2a4][i]); }
    f.u.uPierre.value = s.pierre || 0; if (s.teinte) f.mat.tenue.color.setHex(s.teinte); if (s.peau) f.mat.peau.color.setHex(s.peau); if (s.modele === 'brigand' || s.modele === 'archer') f.group.scale.setScalar([1.04, 1, 1.06, .98][i]);
    const A = e.A = new Acteur(f, { sol: (x, z) => e.haut ?? this.M.hauteur(x, z), lourd: s.lourd }); A.bounce = s.lourd ? .55 : 1; A.onThud = () => this.auSol(A, e); A.onGlisse = () => { if (e.haut === undefined) this.M.pousser(A.pos, .3); }; f.group.visible = false; this.R.scene.add(f.group); if (k === 'archer') { e.arc = new Arc(A, this.R.scene, { dos: false, couleur: 0x33251a }); e.arc.g.visible = false; } if (s.lames) { e.lames = new Lames(A, this.R.scene, { dos: false, lueur: s.lames, acier: 0x9aa0aa }); e.lames.visible = false; } return e;
  }
  surface(p) { const n = this.M.nom; if (n === 'crypte') return 'pierre'; if (n === 'anciens') return Math.hypot(p.x, p.z + 22) < 12.6 ? 'pierre' : 'terre'; if (n === 'cimes') return p.z > 34 ? 'terre' : 'pierre'; return p.z > 42.5 || (p.z > 12.5 && p.z < 18.5) ? 'terre' : 'pierre'; }
  reset() { this.j = { vie: 100, max: 100, souffle: 100, jauge: 0, chutes: 0, combo: 0, comboT: 0, st: { lances: 0, touches: 0, bloques: 0, evites: 0, contres: 0, renvois: 0, traits: 0, quetes: 0, tires: 0, mouche: 0, combo: 0, chutes: 0, vaincus: 0, coups: { jab: 0, direct: 0, crochet: 0, uppercut: 0 } } }; this.suite = null; this.recents = []; this.tJeu = 0; this.mg.reset(); }
  passer(m) { this.mode = m; this.t = 0; }

  // ---------------------------------------------------------------- adversaires
  /** Fait entrer un adversaire. opt : alerte (distance de réveil), haut (posté en hauteur), yaw, calme. */
  entrer(k, x, z, opt = {}) {
    let e = this.pool[k].find(e => e.etat === 'libre'); if (!e) { const n = this.pool[k].length; this.prevoir({ [k]: n + 1 }); e = this.pool[k][n]; } if (!e) return null; const A = e.A, n = this.niveau; e.max = e.vie = Math.round(e.S.vie * n.vie); e.souffle = 100; e.vivant = true; e.haut = opt.haut; e.poste = opt.haut !== undefined; e.etat = opt.alerte ? 'repos' : 'actif'; e.alerte = opt.alerte || 0; e.ia = { attente: rnd(.6, 1.4), file: [], ouvert: 0, couvre: 0, esquive: 0, tir: rnd(.4, 1.6), tours: 0, arc: 0, salve: [], saut: 1.5 }; e.t = 0; e.v = V(); e.vu = 0; e.boss = !!opt.boss; e.chutes = 0; e.ang = null; e.rang = this.E.length % 4; e.cote = 0; e.retard = 0; e.lance = 0; e.scene = opt.scene; e.saut = null; e.loin = undefined; e.lances = 0; e.der = 0;
    A.pos.set(x, opt.haut ?? this.M.hauteur(x, z), z); if (!e.poste) this.M.pousser(A.pos, e.S.r, false); A.last.copy(A.pos); A.vol.set(0, 0, 0); A.yaw = opt.yaw ?? Math.atan2(this.P.pos.x - x, this.P.pos.z - z); A.state = 'garde'; A.p = null; A.prev = null; A.st = 9; A.cb = 0; A.cbT = 0; A.arc = A.arcT = 0; A.tension = 0; A.coverT = 0; A.slipT.set(0, 0, 0); A.opp = null; A.velS = null; A.velS2 = null; for (const s of [A.head, A.chest, A.kick]) { s.x.set(0, 0, 0); s.v.set(0, 0, 0); } e.f.u.uFondu.value = 0; e.f.u.uChoc.value = 0; e.f.u.uAura.value.set(...(e.S.aura || [0, 0, 0])); e.f.group.visible = true; if (e.lames) e.lames.visible = true; if (e.arc) e.arc.g.visible = true; A.update(.001); /* une pose tout de suite : une orbe peut le toucher avant sa première image */ this.E.push(e); return e;
  }
  sortir(e) { e.etat = 'libre'; e.vivant = false; e.f.group.visible = false; e.f.group.position.y = -50; if (e.arc) e.arc.g.visible = false; if (e.lames) e.lames.visible = false; const i = this.E.indexOf(e); if (i >= 0) this.E.splice(i, 1); if (this.je === e) this.je = null; if (this.cible === e) this.cible = null; }
  vider() { while (this.E.length) this.sortir(this.E[0]); this.F.vider(); this.mg.O.vider(); this.je = this.cible = this.boss = null; this.enCombat = false; }
  reveiller(e) { if (e.etat !== 'repos') return; for (const x of this.E) if (x.etat === 'repos' && plat(x.A.pos, e.A.pos) < 14) { x.etat = 'actif'; x.t = 0; x.retard = x === e ? 0 : rnd(.15, .7); } this.io.son?.cri(e.k); }
  actifs() { return this.E.filter(e => e.vivant && e.etat === 'actif' && !e.poste); }
  /** Tout ce que le joueur peut viser de loin : adversaires, et cristaux ou sceaux des quêtes. */
  cibles() { return this.buts.length ? [...this.E, ...this.buts.filter(b => b.vivant && b.loin)] : this.E; }
  restants(sc) { return this.E.reduce((n, e) => n + (e.vivant && (sc === undefined || e.scene === sc) ? 1 : 0), 0); }

  // ---------------------------------------------------------------- coups du héros
  frapper(side, type, zone = 'tete', force = 1, rapide = true) {
    const P = this.P, j = this.j; if (this.mode === 'compte') { this.effort++; this.io.ecran('effort', { n: this.effort, but: this.but }); return true; } if (this.mode !== 'jeu' || P.state !== 'garde' || P.arcT > .5) return false; if (this.ruee) return true;
    if (P.p && (P.p.t < P.p.wind + P.p.T.strike || (P.p.side === side && P.p.t < P.p.wind + P.p.T.strike + P.p.T.hold + P.p.T.rec * .35))) { this.suite = { c: [side, type, zone, force, rapide], t: this.T }; return false; } this.suite = null; // un coup lancé trop tôt attend la fin du précédent
    const c0 = this.cible, L0 = c0 ? plat(c0.A.pos, P.pos) : 99; if (this.elan && c0 && c0.etat !== 'sol' && !c0.poste && L0 > c0.S.dist + .55 && L0 < 5.4) { this.ruee = { c: [side, type, zone, force, rapide], t: this.T, e: c0 }; this.io.son?.charge2(); return true; } // il arrive en courant : il finit sa course, puis frappe
    const trait = this.mg.cible(type); j.st.lances++; j.st.coups[type]++; j.souffle = Math.max(0, j.souffle - (type === 'jab' ? 4 : 6.5)); const usure = lerp(.45, 1, clamp(j.souffle / 45, 0, 1)); this.recents.push(this.T); this.poingT = 1.1; const e = this.cible;
    P.punch(side, type, zone, { power: force * usure, quick: rapide, onContact: p => trait ? this.mg.tirer(p.side, trait) : this.contactHeros(p) }); if (trait) this.vers = { e: trait, t: .4 }; this.io.son?.[this.mg.arme ? 'lameVent' : 'souffle'](.5); if (e && !trait && plat(e.A.pos, P.pos) < e.S.dist + 1.6) this.reagir(e, side, type, zone); return true;
  }
  /** L'adversaire voit partir le coup : il se couvre, esquive, ou encaisse. */
  reagir(e, side, type, zone) {
    const n = this.niveau, ia = e.ia; if (e.etat !== 'actif' || e.A.busy() || ia.ouvert > 0 || e.poste || e.S.pierre) return; const rythme = this.recents.filter(t => this.T - t < 2.2).length, lecture = clamp((rythme - 3) * .07, 0, .32), u = Math.random(), esq = e.S.lourd && e.k !== 'chef' ? 0 : n.esquive;
    if (zone === 'tete' && u < esq) { const s = side === 'L' ? -1 : 1; e.A.slipT.set(type === 'crochet' ? 0 : s * .24, type === 'crochet' ? .24 : .05, 0); ia.esquive = .34; } else if (u < esq + (n.garde + lecture) * e.S.garde) { ia.couvre = rnd(.45, .9); e.A.coverT = 1; }
  }
  contactHeros(p) {
    const P = this.P, j = this.j, e = this.cible, arme = this.mg.arme, pos = arme ? this.mg.lames.pointe(p.side) : P.f.glove(p.side); this.casserPres(pos, p); this.buterPres(pos); if (!e || !e.vivant || e.etat === 'sol' || e.poste) return; const d = plat(e.A.pos, P.pos), R = e.A, ia = e.ia; if (d > e.S.dist + (arme ? 1.02 : .62) || e.saut || R.state !== 'garde') { this.io.son?.vent(); return; } if (e.etat === 'repos') this.reveiller(e);
    const dir = p.type === 'crochet' ? V(p.side === 'L' ? -1 : 1, 0, -.35) : V(p.side === 'L' ? -.35 : .35, p.type === 'uppercut' ? .9 : 0, -1), monde = dir.clone().applyAxisAngle(UP, P.yaw + Math.PI), loc = monde.clone().applyAxisAngle(UP, -R.yaw);
    if (ia.esquive > 0 && p.zone === 'tete') { this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquivé', c: 'froid' }); ia.attente = Math.min(ia.attente, .15); return; }
    const couvert = p.zone === 'tete' && ia.couvre > 0 && R.cover > .35, ouvert = ia.ouvert > 0; let f = p.T.dg * p.power * (p.zone === 'corps' ? .85 : 1); if (ouvert) f *= 1.65; if (arme) f *= 1.35; const elan = this.elan; if (elan) { f *= 1.5; this.elanT = -9; } const dur = e.S.pierre && !ouvert; if (dur) f *= .22; if (couvert) f *= p.type === 'uppercut' ? .45 : arme ? .28 : .16; const k = clamp(f / 10, .25, 1.6);
    if (couvert) { R.blockHit(loc, k * 2 + .4); this.io.son?.bloc(k + .3); this.R.impact(pos, .25, true); this.R.shake = Math.max(this.R.shake, .18); this.io.ecran('texte', { t: 'Bloqué', c: 'froid' }); e.vie -= f; if (e.vie <= 0) this.vaincre(e, monde, .2); return; }
    if (dur) { R.react(loc, .25, p.zone); this.io.son?.bloc(1.2); this.R.impact(pos, .3, false, [.75, .8, .85]); this.R.jet(pos, monde, 9, { v: 2.6, t: .014, c: [.55, .58, .6] }); this.io.ecran('texte', { t: 'De la pierre', c: 'froid' }); e.vie -= f; this.charger(1); this.io.ecran('vie', {}); if (e.vie <= 0) this.vaincre(e, monde, .4); return; }
    j.st.touches++; j.combo = this.T - j.comboT < 1.9 ? j.combo + 1 : 1; j.comboT = this.T; j.st.combo = Math.max(j.st.combo, j.combo); this.charger(ouvert ? 7 : 4); if (ouvert) j.st.contres++;
    R.react(loc, k * (ouvert ? 1.2 : 1) * (e.S.lourd ? .6 : 1), p.zone); e.f.u.uChoc.value = .22 + k * .25; if (arme) { this.io.son?.lame(k); this.mg.lames.feu = 1; this.R.jet(pos, monde, 12, { v: 4.5, t: .010, c: [1.4, 2.2, 3.2], g: 6, vie: [.12, .35], a: 1, ouvert: .7 }); } else this.io.son?.coup(k, p.zone); if (arme && p.type === 'crochet') this.faucher(e, p, f * .7, monde); this.R.impact(pos, k * .7, false); this.R.jet(pos, monde, Math.round(5 + k * 12), { v: 2.4 + k * 1.6, t: .009, c: [.95, .92, .85] }); this.R.shake = Math.max(this.R.shake, .22 + k * .5); this.gel = .035 + .05 * k; if (p.zone === 'corps') e.souffle = Math.max(0, e.souffle - 9 * k);
    const final = elan ? k > .4 : j.combo >= 3 && (p.type === 'crochet' || p.type === 'uppercut') && k > .5; e.vie -= f; this.io.ecran('vie', {}); this.io.ecran('combo', { n: j.combo });
    if (elan) this.io.ecran('texte', { t: 'Charge !', c: 'or' }); else if (ouvert) this.io.ecran('texte', { t: 'Contre', c: 'or' }); else if (final) this.io.ecran('texte', { t: { crochet: 'Crochet !', uppercut: 'Uppercut !' }[p.type], c: 'chaud' });
    if (k > .55 && Math.random() < this.niveau.coupe * (e.S.lourd ? .4 : 1)) { ia.file = []; if (R.p && R.p.t < R.p.wind * .7) R.p = null; }
    if (e.vie <= 0) this.vaincre(e, monde, final || e.S.lourd ? .8 : rnd(.15, .5)); else if (final) { if (e.S.lourd) { ia.ouvert = 1.25; ia.file = []; R.p = null; R.vol.addScaledVector(monde.setY(0).normalize(), 1.6); this.io.son?.gros(); } else this.projeter(e, monde, .75); }
  }
  /** Un crochet donné avec les lames touche aussi les voisins, devant et sur les côtés. */
  faucher(e, p, f, dir) {
    const P = this.P; let n = 0; for (const o of [...this.E]) { if (o === e || !o.vivant || o.poste || o.etat === 'sol' || o.saut || plat(o.A.pos, P.pos) > 2.35 || Math.abs(ecart(P.yaw, Math.atan2(o.A.pos.x - P.pos.x, o.A.pos.z - P.pos.z))) > 1.75) continue; this.reveiller(o); o.vie -= f * (o.S.pierre && o.ia.ouvert <= 0 ? .22 : 1); n++; const d = V().copy(o.A.pos).sub(P.pos).setY(0).normalize(); o.f.u.uChoc.value = .35; o.A.react(d.clone().applyAxisAngle(UP, -o.A.yaw), .9, 'corps'); o.ia.file = []; if (o.A.p && o.A.p.t < o.A.p.wind * .7) o.A.p = null; if (o.vie <= 0) this.vaincre(o, d, .4); } if (n) this.io.ecran('texte', { t: n > 1 ? 'Fauchés' : 'Fauché', c: 'or' });
  }
  /** Blessure reçue de loin : flèche ou trait. */
  blesser(e, dg, dir, p, { tete = false, sorte = 'fleche' } = {}) {
    const dur = e.S.pierre && e.ia.ouvert <= 0; if (dur) dg *= .3; this.charger(4); this.reveiller(e); e.vie -= dg; e.f.u.uChoc.value = .4; const magie = sorte === 'trait'; if (magie) this.io.son?.impactMagie(p.distanceTo(this.P.pos)); else this.io.son?.perce(p.distanceTo(this.P.pos)); this.R.impact(p, .35, false, dur ? [.75, .8, .85] : undefined); this.R.jet(p, dir, 8, { v: 2, t: .009, c: magie ? [.7, 1.6, 2.8] : [.9, .85, .75] }); this.io.ecran('texte', { t: dur ? 'De la pierre' : tete ? 'En pleine tête' : 'Touché', c: dur ? 'froid' : tete ? 'or' : 'chaud' }); this.io.ecran('vie', {});
    e.A.react(dir.clone().applyAxisAngle(UP, -e.A.yaw), dur ? .4 : 1.1, tete ? 'tete' : 'corps'); e.ia.tir = Math.max(e.ia.tir, 1.2); if (!dur && e.S.mage && !e.boss && e.A.p) e.A.p = null; if (e.A.arcT) { e.A.tension *= .2; e.ia.arc = 0; } this.vise = e; this.viseT = 2.5; if (e.vie <= 0) this.vaincre(e, dir, e.poste ? 0 : .35);
  }
  charger(n) { const j = this.j, a = j.jauge; j.jauge = Math.min(100, a + n); if (a < 100 && j.jauge >= 100) this.io.ecran('jauge', {}); }
  /** Envoie un adversaire au sol ; il renverse ceux qui sont derrière lui. */
  projeter(e, dir, force) {
    const A = e.A, d = V(dir.x, 0, dir.z).normalize(); e.etat = 'sol'; e.t = 0; e.chutes++; e.ia.file = []; e.lance = .5; e.dl = d; A.coverT = 0; A.slipT.set(0, 0, 0); A.yaw += clamp(ecart(A.yaw, Math.atan2(-d.x, -d.z)), -1, 1); A.tomber(d, force * (e.S.lourd ? .5 : 1)); if (this.je === e) this.je = null; this.io.son?.gros(); this.lent = .35; this.lentT = Math.max(this.lentT || 0, .22);
  }
  vaincre(e, dir, force) {
    if (!e.vivant) return; e.vie = 0; e.vivant = false; this.j.st.vaincus++; this.projeter(e, dir, force); e.etat = 'mort'; e.t = 0; this.charger(8); const dernier = !this.actifs().length && !this.E.some(x => x.vivant && x.scene === e.scene); if (dernier || e.boss) { this.lent = .20; this.lentT = e.boss ? 1.9 : 1.0; } this.io.ecran('vaincu', { e, dernier });
  }
  auSol(A, e) { this.io.son?.sol(); this.R.poussiere(A.f.world('spine03').setY(A.pos.y + .08), 16, .55); this.R.shake = Math.max(this.R.shake, .55); if (e) e.lance = 0; }

  /** Attaque renvoyée par l'écu : celui qui frappait reste ouvert. */
  repousser(e, dir) { const A = e.A; e.ia.file = []; e.ia.couvre = 0; e.ia.ouvert = Math.max(e.ia.ouvert, e.S.lourd ? 1.7 : 1.4); A.coverT = 0; A.react(V(0, 0, -1), 1.5, 'tete'); A.vol.addScaledVector(V(-dir.x, 0, -dir.z).normalize(), e.S.lourd ? 1.4 : 2.6); e.f.u.uChoc.value = .5; }
  /** Attaque évitée : texte, jauge, compte. */
  eviter(n) { this.j.st.evites++; this.charger(n); this.io.son?.vent(); this.io.ecran('texte', { t: 'Esquive !', c: 'froid' }); }

  // ---------------------------------------------------------------- coups reçus
  choisir(e) { const n = this.niveau, c = COMBOS.slice(0, LIMITE[clamp(n.combos - 1 + e.S.combos, 0, 3)]); e.ia.file = pick(c).map((x, i) => ({ side: x[0], type: x[1], zone: x[2], tele: (i ? n.suite : n.tele) * (i ? 1 : e.S.tele) * rnd(.92, 1.12) })); if (e.souffle < 25) e.ia.file.length = 1; e.ia.tours++; }
  coupSuivant(e) { const x = e.ia.file.shift(); if (!x) return; e.souffle = Math.max(0, e.souffle - 5); e.ia.couvre = 0; e.A.coverT = .1; e.A.punch(x.side, x.type, x.zone, { tele: x.tele, lock: true, onContact: p => this.contactAdverse(e, p) }); this.io.son?.elan(x.tele); this.io.ecran('annonce', { e, ...x }); }
  contactAdverse(e, p) {
    const P = this.P, j = this.j, E = this.entree, A = e.A; if (this.mode !== 'jeu' || P.state !== 'garde' || !e.vivant || plat(A.pos, P.pos) > e.S.dist + .7) return; const g = p.side === 'L' ? 1 : -1, pos = A.f.glove(p.side), dernier = !e.ia.file.length;
    // esquive : de côté contre les coups droits et l'uppercut, en bas contre tout sauf l'uppercut
    const cote = Math.abs(E.x) > .5, bas = E.bas > .45, evite = p.zone === 'tete' ? (p.type === 'uppercut' ? cote : p.type === 'crochet' ? bas || (cote && this.niveau.combos === 1) : cote || bas) : cote && p.type !== 'crochet';
    if (evite) { this.eviter(6); e.ia.ouvert = dernier ? e.S.pierre ? 2.3 : 1.0 : .3; return; }
    const garde = E.garde > .5 && !(P.p && P.p.k > .3); let f = p.T.dg * this.niveau.degats * e.S.degats * rnd(.9, 1.15) * (e.souffle < 25 ? .75 : 1); const dir = p.type === 'crochet' ? V(p.side === 'L' ? -1 : 1, 0, -.35) : V(g * -.3, p.type === 'uppercut' ? .9 : 0, -1), monde = dir.applyAxisAngle(UP, A.yaw + Math.PI);
    const ecu = this.mg.bloquer(this.mg.ecu.o.position.clone().lerp(pos, .35), monde, clamp(f * 1.2, 6, 24)); if (ecu === 2) return this.repousser(e, monde); if (ecu) { if (dernier) e.ia.ouvert = e.S.pierre ? 1.5 : .6; return; }
    if (garde && dernier) e.ia.ouvert = e.S.pierre ? 1.5 : .55; if (!garde && dernier) e.ia.ouvert = e.S.pierre ? .9 : .25; this.encaisser(f * (garde ? (p.zone === 'corps' ? .45 : .14) : 1), monde, pos, p.zone, garde, clamp(f / 10, .25, 1.5));
  }
  encaisser(f, monde, pos, zone, garde, k) {
    const P = this.P, j = this.j, loc = monde.clone().applyAxisAngle(UP, -P.yaw); if (garde) { j.st.bloques++; this.charger(3); P.blockHit(loc, k * 1.6); this.io.son?.bloc(k); this.R.impact(pos, .25, true); this.R.shake = Math.max(this.R.shake, .3); this.io.ecran('texte', { t: 'Paré', c: 'froid' }); j.souffle = Math.max(0, j.souffle - 3); }
    else { j.combo = 0; P.react(loc, k, zone); P.f.u.uChoc.value = .3; this.io.son?.coup(k, zone); this.R.impact(pos, k * .6, false); this.R.jet(pos, monde, Math.round(6 + k * 10), { v: 2.4, t: .009, c: [.95, .92, .85] }); this.R.shake = Math.max(this.R.shake, .45 + k * .7); this.gel = .03 + .045 * k; this.douleur = Math.min(1, (this.douleur || 0) + .35 + k * .4); if (P.arcT) this.entree.arc = false; }
    j.vie -= f; this.io.ecran('vie', {}); if (j.vie <= 0) this.tomber(monde);
  }
  tomber(dir) { const j = this.j, P = this.P; j.vie = 0; j.chutes++; j.st.chutes++; P.p = null; P.arcT = 0; P.tomber(V(dir.x, 0, dir.z).normalize(), .12); this.corps = P; this.lent = .22; this.lentT = 1.15; this.effort = 0; this.but = 8 + j.chutes * 5; this.compte = 0; for (const e of this.E) { e.ia.file = []; e.ia.salve = []; e.A.p = null; } this.mg.O.vider(); this.ruee = null; this.passer('compte'); this.io.son?.gros(); this.io.ecran('chute', { but: this.but, dernier: j.chutes >= 3 }); }
  relever() { const j = this.j; j.vie = Math.max(35, 75 - j.chutes * 12); j.souffle = 80; this.P.vite = 1.7; this.P.setState('releve'); this.passer('reprise'); this.io.ecran('releve', {}); this.io.ecran('vie', {}); }
  soigner(n) { const j = this.j; j.vie = Math.min(j.max, j.vie + n); this.io.ecran('vie', {}); }

  /** Jauge pleine, bras levés : une onde renverse tout le monde autour. */
  special() {
    const P = this.P; if (this.mode !== 'jeu' || P.state !== 'garde' || this.j.jauge < 100 || this.onde > 0) return false; this.j.jauge = 0; this.onde = 1.0; P.setState('victoire'); this.io.son?.charge(); this.io.ecran('texte', { t: 'Onde de choc', c: 'or' }); return true;
  }
  eclater() {
    const P = this.P; P.setState('garde'); this.R.lancerOnde(P.pos); this.R.poussiere(P.pos, 40, .8); this.R.shake = 1.4; this.io.son?.onde(); this.gel = .07; for (const e of [...this.E]) { const d = plat(e.A.pos, P.pos); if (!e.vivant || e.poste || d > 5.6 || e.etat === 'sol') continue; const dir = V().copy(e.A.pos).sub(P.pos).setY(0).normalize(); this.reveiller(e); e.vie -= 40; if (e.vie <= 0) this.vaincre(e, dir, .9); else if (e.S.lourd) { e.ia.ouvert = 1.8; e.ia.file = []; e.A.p = null; e.A.vol.addScaledVector(dir, 4); e.A.react(V(0, 0, -1), 1.6, 'tete'); } else this.projeter(e, dir, .9); } for (const b of this.buts) if (b.vivant && !b.perche && plat(b.p, P.pos) < 4.8) b.toucher('onde'); for (const o of this.objets) if (!o.casse && Math.hypot(o.x - P.pos.x, o.z - P.pos.z) < 4.5) this.casser(o, V(o.x - P.pos.x, .4, o.z - P.pos.z).normalize()); this.io.ecran('vie', {});
  }

  // ---------------------------------------------------------------- arc
  arcPossible() { return this.mode === 'jeu' && this.P.state === 'garde' && !this.E.some(e => e.vivant && e.etat === 'actif' && !e.poste && plat(e.A.pos, this.P.pos) < 2.1); }
  /** Point visé depuis la caméra, aimanté vers l'adversaire le plus proche de la ligne de tir. */
  viser(cam, angle) {
    const o = cam.position, d = cam.getWorldDirection(V()); let best = null, ba = angle; for (const e of this.cibles()) { if (!e.vivant || !e.f.group.visible) continue; for (const [k, r] of [['tete', .8], ['corps', 1]]) { const c = k === 'tete' ? e.f.headCenter(V()) : e.f.world('spine02', V()), v = c.clone().sub(o), L = v.length(); if (L > 75 || L < 2) continue; const a = Math.acos(clamp(v.dot(d) / L, -1, 1)) * r; if (a < ba) { ba = a; best = { e, p: c, L, tete: k === 'tete' }; } } }
    if (best) { let libre = true; const n = Math.ceil(best.L / .5); for (let i = 3; i < n - 1; i++) { const p = V().lerpVectors(o, best.p, i / n); if (this.M.plein(p.x, p.y, p.z)) { libre = false; break; } } if (!libre) best = null; } this.verrou = best; if (best) return best.p;
    const p = o.clone(); for (let i = 0; i < 260; i++) { p.addScaledVector(d, .3); if (i > 8 && this.M.plein(p.x, p.y, p.z)) break; } return p;
  }
  /** Hausse vers un adversaire, vue de l'épaule du héros s'il était en (x, z), et si rien ne masque ni la visée ni la flèche. */
  ligne(e, x, z) {
    const y = this.M.hauteur(x, z) + 1.76, c = e.f.world('spine02', V()), r = droite(Math.atan2(c.x - x, c.z - z)); let hausse = 0, libre = true;
    for (const k of [.68, 0]) { const a = V(x + r.x * k, y, z + r.z * k), v = c.clone().sub(a), L = v.length(), n = Math.ceil(L / .3); if (k) { hausse = Math.atan2(v.y, Math.hypot(v.x, v.z)); a.addScaledVector(v, -1.3 / L); } for (let i = k ? 5 : 2; i < n - 2 && libre; i++) { const p = V().lerpVectors(a, c, i / n); libre = !this.M.plein(p.x, p.y, p.z, .1); } } return { hausse, libre };
  }
  /** Trop près sous un archer posté : point où reculer, vers le milieu du chemin, pour le tirer à l'aise. null si la place est bonne, ou si reculer n'y change rien. */
  placeTir(e) {
    const p = this.P.pos, bon = (x, z) => { const l = this.ligne(e, x, z); return l.libre && l.hausse < .80; }; if (!e.poste || bon(p.x, p.z)) return null;
    for (let d = .5; d <= 15; d += .5) { const z = p.z + d, x = lerp(p.x, this.M.couloir(z)[0], Math.min(1, d / 13)); if (z > this.arriere) break; if (bon(x, z)) return { x, z: Math.min(this.arriere, z + .4) }; } return null;
  }
  /** Avance du héros vers ce point, sans se retourner. */
  rejoindre(dt) {
    const E = this.entree, p = this.P.pos, x = E.but ? E.but.x - p.x : 0, z = E.but ? E.but.z - p.z : 0, l = Math.hypot(x, z); if (E.but && (z < .05 || (E.butT -= dt) < 0)) E.but = null; this.vP += ((E.but ? -2 : 0) - this.vP) * (1 - Math.exp(-9 * dt)); if (E.but) { p.x -= x / l * this.vP * dt; p.z -= z / l * this.vP * dt; }
  }
  decocher(cam) {
    const P = this.P, k = P.tension; P.tension = 0; if (k < .3 || P.arc < .7) return false; P.recul = 1; const g = P.f.glove('L', V()), c = this.viser(cam, this.entree.filme ? .13 : this.entree.aimant || .035).clone(), L = c.distanceTo(g), v = lerp(30, 52, k), G = 3.2, t = L / v; if (this.verrou) c.addScaledVector(this.verrou.e.v || V(), t * .8); c.y += .5 * G * t * t; const dir = c.sub(g).normalize(); this.F.tirer(g.addScaledVector(dir, .1), dir, v, { heros: true, dg: lerp(13, 32, k), g: G, mur: p => { this.io.son?.fiche(p.distanceTo(P.pos)); this.R.poussiere(p, 3, .2); } }); this.j.st.tires++; this.io.son?.corde(k); this.R.shake = Math.max(this.R.shake, .12); return true;
  }
  toucheFleche(f, a, b) {
    const ab = V().copy(b).sub(a), L2 = ab.lengthSq() || 1, pres = c => { const t = clamp(V().copy(c).sub(a).dot(ab) / L2, 0, 1); return V().copy(a).addScaledVector(ab, t); };
    if (!f.o.heros) { // flèche adverse
      const P = this.P, c = P.f.world('spine01', V()), p = pres(c), E = this.entree; if (this.mg.ouvert && !f.passe) { const q = this.mg.ecu.o.position, m = pres(q); if (m.distanceTo(q) < .62) { const k = this.mg.bloquer(m, V().copy(f.v).normalize(), 8), t = f.o.de; if (k === 2 && t?.vivant) { const c2 = t.f.world('spine02', V()), L = c2.distanceTo(m), v = 32, tt = L / v; c2.y += 1.6 * tt * tt; const dir = c2.sub(m).normalize(); this.F.tirer(V().copy(m).addScaledVector(dir, .3), dir, v, { heros: true, dg: 30, g: 3.2, mur: p => this.R.poussiere(p, 3, .2) }); } if (k) return { os: null }; } } if (f.passe || p.distanceTo(c) > .55 || P.state !== 'garde' || this.mode !== 'jeu') return null; const dir = V().copy(f.v).normalize(); if (Math.abs(E.x) > .45 || E.bas > .45 || (this.vP > 3.8 && !E.filme)) { f.passe = true; this.eviter(5); return null; } const garde = E.garde > .5; this.encaisser(this.niveau.fleche * (garde ? .2 : 1), dir, p, 'tete', garde, .7); return garde ? { os: null } : { os: P.f.b.spine02, gr: P.f.group, p }; }
    for (const e of this.E) { if (e.etat === 'libre' || (!e.vivant && e.t > 1)) continue; const h = e.f.headCenter(V()), ph = pres(h), c = e.f.world('spine02', V()), pc = pres(c), hb = e.f.world('root', V()), pb = pres(hb), g = e.S.lourd ? 1.25 : 1; let os = null, p = null, tete = false; if (ph.distanceTo(h) < .19 * g) { os = 'head'; p = ph; tete = true; } else if (pc.distanceTo(c) < .30 * g) { os = 'spine02'; p = pc; } else if (pb.distanceTo(hb) < .30 * g) { os = 'root'; p = pb; } if (!os) continue;
      if (e.vivant) { const dir = V().copy(f.v).normalize(), dg = f.o.dg * (tete ? (e.S.lourd ? 1.6 : 2.4) : 1); this.j.st.mouche++; this.blesser(e, dg, dir, p, { tete }); if (e.vivant && !e.S.lourd && !e.poste && f.o.dg > 26) e.v.multiplyScalar(0); }
      return { os: e.f.b[os], gr: e.f.group, p }; }
    for (const t of this.buts) if (t.vivant && pres(t.p).distanceTo(t.p) < t.r) { this.j.st.mouche++; t.toucher('fleche'); return { os: null }; }
    for (const o of this.objets) if (!o.casse) { const c = V(o.x, o.y + .45, o.z), p = pres(c); if (Math.hypot(p.x - o.x, p.z - o.z) < .42 && Math.abs(p.y - c.y) < .6) { this.casser(o, V().copy(f.v).normalize()); return { os: null }; } } return null;
  }

  // ---------------------------------------------------------------- objets
  casserPres(pos, p) { for (const o of this.objets) if (!o.casse && Math.hypot(o.x - pos.x, o.z - pos.z) < .85 && Math.abs(o.y + .5 - pos.y) < 1.4) { this.casser(o, V().copy(pos).sub(this.P.pos).setY(.3).normalize()); return; } }
  /** Un coup donné devant un sceau : il compte même s'il n'est pas tout à fait dans l'axe. */
  buterPres(pos) { const P = this.P.pos; for (const b of this.buts) if (b.vivant && !b.perche && plat(b.p, P) < 2.0 && (plat(b.p, pos) < .95 || Math.abs(ecart(this.P.yaw, Math.atan2(b.p.x - P.x, b.p.z - P.z))) < 1.1)) { b.toucher('coup'); return; } }
  casser(o, dir) { o.casse = true; this.io.ecran('casse', { o, dir }); this.io.son?.bois(); this.R.shake = Math.max(this.R.shake, .35); this.gel = Math.max(this.gel, .03); }

  // ---------------------------------------------------------------- boucle
  bougerHeros(dt) {
    const P = this.P, E = this.entree, x = this.cible; this.poingT = Math.max(0, (this.poingT || 0) - dt); const libre = this.mode === 'jeu' && P.state === 'garde', arc = libre && E.arc && this.arcPossible(); P.arcT = arc ? 1 : 0; if (!arc) { P.tension = Math.max(0, P.tension - dt * 4); } else P.tension = P.recul > .35 ? 0 : E.tension;
    if (this.vP > 3.9 && !this.enCombat) this.elanT = this.T; this.elan = libre && this.T - (this.elanT ?? -9) < 1.3; if (this.ruee) { const u = this.ruee, L = plat(u.e.A.pos, P.pos); if (!libre || !u.e.vivant || u.e.etat === 'sol' || u.e.saut || this.T - u.t > .9) this.ruee = null; else if (L < u.e.S.dist + .5) { this.ruee = null; this.elanT = this.T; this.cible = u.e; P.opp = u.e.A; this.frapper(...u.c); } else { const d = V().copy(u.e.A.pos).sub(P.pos).setY(0).normalize(); P.yaw += ecart(P.yaw, Math.atan2(d.x, d.z)) * (1 - Math.exp(-16 * dt)); P.cbT = .55; P.opp = null; this.vP = lerp(this.vP, 7, 1 - Math.exp(-12 * dt)); P.pos.addScaledVector(d, this.vP * dt); } }
    if (this.vers && ((this.vers.t -= dt) < 0 || !this.vers.e.vivant)) this.vers = null; if (this.vers && !this.enCombat) P.yaw += ecart(P.yaw, Math.atan2(this.vers.e.A.pos.x - P.pos.x, this.vers.e.A.pos.z - P.pos.z)) * (1 - Math.exp(-24 * dt));
    if (this.ruee) { /* la course est menée plus haut */ } else if (arc) { P.visee.pitch = E.pitch; P.visee.yaw = 0; P.yaw += ecart(P.yaw, E.yaw) * (1 - Math.exp(-20 * dt)); P.cbT = 0; P.opp = null; this.rejoindre(dt); }
    else if (this.enCombat && x && libre) {
      const d = V().copy(x.A.pos).sub(P.pos).setY(0), L = d.length(), c = Math.atan2(d.x, d.z); P.yaw += ecart(P.yaw, c) * (1 - Math.exp(-9 * dt)); P.cbT = 1; P.opp = L < 3.4 ? x.A : null; d.normalize(); let v = 0; const veut = !this.vers && this.T - (this.recents[this.recents.length - 1] ?? -9) < .7 || E.v > .5; if (E.v < -.2 && !P.busy()) v = -2.2; else if (L > x.S.dist + .22 && L < 4.2 && veut && x.etat !== 'sol') v = Math.min(3.6, (L - x.S.dist) * 5); else if (L < x.S.dist - .30 && x.etat !== 'sol') v = -1.2; else if (x.etat === 'sol' && L < 1.5) v = -1.0; this.vP = lerp(this.vP, v, 1 - Math.exp(-10 * dt)); P.pos.addScaledVector(d, this.vP * dt);
    } else if (libre && E.but && Math.abs(E.v) < .5 && E.garde < .5) { P.cbT = 0; P.opp = null; this.rejoindre(dt); } // flèche partie trop tôt : il finit de reculer
    else if (libre) { E.but = null; const v = this.poingT > .3 && E.v > 0 ? 0 : E.v; P.cbT = this.poingT > 0 || E.garde > .6 && Math.abs(v) < .5 ? 1 : 0; P.opp = null; this.vP += (v - this.vP) * (1 - Math.exp(-(Math.abs(v) > Math.abs(this.vP) ? 5 : 8) * dt)); if (E.cap !== null && Math.abs(v) > .2 && !this.vers) P.yaw += clamp(ecart(P.yaw, E.cap) * (1 - Math.exp(-9 * dt)), -7 * dt, 7 * dt); P.pos.addScaledVector(devant(P.yaw), this.vP * dt); }
    else this.vP *= Math.exp(-10 * dt);
    this.M.pousser(P.pos, .34); for (const o of this.objets) if (!o.casse) { const dx = P.pos.x - o.x, dz = P.pos.z - o.z, l = Math.hypot(dx, dz) || .01, r = o.r + .32; if (l < r) { P.pos.x += dx / l * (r - l); P.pos.z += dz / l * (r - l); } } P.pos.z = clamp(P.pos.z, this.mur, this.arriere); const h = this.M.hauteur(P.pos.x, P.pos.z); P.pos.y = P.pos.y > h + .5 ? h : lerp(P.pos.y, h, 1 - Math.exp(-22 * dt));
  }
  /** Ceux qui se battent de loin en ce moment. */
  loin(e) { return !!e.S.mage && (!e.boss || e.loin !== false); }
  jeton() { // un seul attaque à la fois ; les autres tournent autour
    const L = this.actifs().filter(e => !this.loin(e)), P = this.P; if (this.je && this.loin(this.je)) this.je = null; if (this.je && (!this.je.vivant || this.je.etat !== 'actif' || plat(this.je.A.pos, P.pos) > 9)) this.je = null; const autres = L.filter(e => e !== this.je);
    if (this.je && !this.je.A.busy() && !this.je.ia.file.length && this.je.ia.ouvert <= 0 && this.je.ia.tours >= 2 && autres.length && Math.random() < .012) { this.je.ia.tours = 0; this.je = null; }
    if (!this.je && L.length) { let b = null, m = 1e9; for (const e of L) { const c = plat(e.A.pos, P.pos) + (e.k === 'archer' ? 3 : 0) + (e.ia.tours ? .8 : 0) + Math.abs(ecart(P.yaw, Math.atan2(e.A.pos.x - P.pos.x, e.A.pos.z - P.pos.z))) * .5; if (c < m) { m = c; b = e; } } this.je = b; b.ia.tours = 0; b.ia.attente = Math.max(b.ia.attente, rnd(.3, .8)); }
  }
  bougerAdverse(e, dt) {
    const A = e.A, P = this.P, ia = e.ia, n = this.niveau, d = V().copy(P.pos).sub(A.pos).setY(0), L = d.length(); d.normalize(); e.t += dt; const u = e.f.u; u.uChoc.value = Math.max(0, u.uChoc.value - dt * 3.2);
    if (e.etat === 'mort') { if (e.lance > 0) this.bousculer(e, dt); if (e.t > 2.4) u.uFondu.value = Math.min(1, (e.t - 2.4) / .9); if (e.t > 3.4) this.sortir(e); return; }
    if (e.etat === 'sol') { if (e.lance > 0) this.bousculer(e, dt); if (A.state === 'chute' && e.t > 1.5) { A.vite = 2.0; A.setState('releve'); } if (A.state === 'garde') { e.etat = 'actif'; ia.attente = rnd(.4, 1); ia.ouvert = 0; } return; }
    if (this.mode !== 'jeu') { ia.file = []; A.coverT = 0; A.tension = 0; }
    if (e.poste) return e.S.mage ? this.mg.conjurer(e, dt, d, L) : this.tirer(e, dt, d, L); if (e.etat === 'repos') { if (L < e.alerte && this.mode === 'jeu') this.reveiller(e); return; } if (e.retard > 0) { e.retard -= dt; return; } if (e.S.mage && (e.boss ? this.mg.phase(e, dt) : true)) return this.mg.conjurer(e, dt, d, L); if (this.mg.sautant(e, dt)) return;
    if (e.S.pierre) { const a = u.uAura.value, o = ia.ouvert > 0 ? 1 : 0; const q = 1 - Math.exp(-9 * dt), c = o ? [.85, .30, .06] : e.S.aura; a.set(lerp(a.x, c[0], q), lerp(a.y, c[1], q), lerp(a.z, c[2], q)); }
    ia.ouvert = Math.max(0, ia.ouvert - dt); ia.esquive = Math.max(0, ia.esquive - dt); if (!ia.esquive) A.slipT.set(0, 0, 0); ia.couvre = Math.max(0, ia.couvre - dt); if (!ia.couvre) A.coverT = e.vie < e.max * .25 ? .4 : .1; e.souffle = Math.min(100, e.souffle + 7 * dt); A.fatigue = 1 - e.souffle / 100;
    const duel = this.je === e && this.mode === 'jeu', b = V(); let vmax = e.S.vit; if (e.k === 'archer' && !duel && L > 4.5) return this.tirer(e, dt, d, L);
    if (duel) b.copy(P.pos).addScaledVector(d, -(e.S.dist + (A.busy() || L > 2 ? 0 : .05 + .07 * Math.sin(this.T * .9))));
    else { // il attend son tour, visible, de part et d'autre
      const base = this.cible && this.cible !== e ? Math.atan2(this.cible.A.pos.x - P.pos.x, this.cible.A.pos.z - P.pos.z) : P.yaw, cur = Math.atan2(-d.x, -d.z), rel = ecart(base, cur); const c = e.rang < 2 ? ARR[0] : ARR[1]; if (!e.ang || Math.random() < .002) e.ang = (Math.sign(rel) || 1) * c; if (e.cote) e.ang = e.cote * c; const y = base + e.ang + Math.sin(this.T * .5 + e.rang * 2) * .14, r = (this.mode === 'jeu' ? 2.7 : 3.3) + (e.rang % 3) * .28 + (e.S.lourd ? .3 : 0); b.copy(P.pos).addScaledVector(devant(y), r); if (L < 4.5) vmax = 1.5; }
    const f = V().copy(b).sub(A.pos).setY(0), q = f.length(), v = f.normalize().multiplyScalar(Math.min(vmax, q * (duel ? 5 : 2.4))); if (A.busy() && duel) v.multiplyScalar(L > e.S.dist + .5 ? .8 : .35);
    for (const o of this.E) if (o !== e && o.vivant && !o.poste) { const x = A.pos.x - o.A.pos.x, z = A.pos.z - o.A.pos.z, l = Math.hypot(x, z) || .01, m = 1.05; if (l < m) { v.x += x / l * (m - l) * 5; v.z += z / l * (m - l) * 5; } } if (!duel && L < 2.1) v.addScaledVector(d, -(2.1 - L) * 3); if (ia.ouvert > .3) v.multiplyScalar(.15);
    e.v.lerp(v, 1 - Math.exp(-6 * dt)); A.pos.addScaledVector(e.v, dt); this.M.pousser(A.pos, e.S.r); for (const o of this.objets) if (!o.casse) { const dx = A.pos.x - o.x, dz = A.pos.z - o.z, l = Math.hypot(dx, dz) || .01, r = o.r + e.S.r; if (l < r) { A.pos.x += dx / l * (r - l); A.pos.z += dz / l * (r - l); } } A.pos.y = lerp(A.pos.y, this.M.hauteur(A.pos.x, A.pos.z), 1 - Math.exp(-20 * dt));
    const vit = e.v.length(), cap = vit > 2.2 && L > 3.2 ? Math.atan2(e.v.x, e.v.z) : Math.atan2(d.x, d.z); A.yaw += ecart(A.yaw, cap) * (1 - Math.exp(-9 * dt)); A.cbT = L < 5.2 ? 1 : 0; A.arcT = 0; A.opp = L < 5 ? P : null;
    if (duel && L < e.S.dist + .45 && A.state === 'garde' && P.state === 'garde' && !A.busy() && ia.ouvert <= 0) { if (ia.file.length) this.coupSuivant(e); else { ia.attente -= dt; if (ia.attente <= 0) { this.choisir(e); ia.attente = rnd(...n.attente) * (e.souffle < 25 ? 1.5 : 1) * (e.boss && e.vie < e.max * .5 ? .7 : 1); } } }
  }
  /** Un corps projeté renverse les autres et casse ce qu'il touche. */
  bousculer(e, dt) { e.lance -= dt; const p = e.A.pos; for (const o of [...this.E]) if (o !== e && o.vivant && !o.poste && o.etat !== 'sol' && plat(o.A.pos, p) < .95) { this.reveiller(o); o.vie -= 12; this.io.son?.coup(1, 'corps'); this.R.impact(o.A.f.world('spine02'), .5, false); const d = V().copy(o.A.pos).sub(p).setY(0).normalize().lerp(e.dl, .5).normalize(); if (o.vie <= 0) this.vaincre(o, d, .4); else if (!o.S.lourd) this.projeter(o, d, .35); else o.A.react(V(0, 0, -1), 1, 'corps'); this.io.ecran('texte', { t: 'Renversé', c: 'or' }); } for (const o of this.objets) if (!o.casse && Math.hypot(o.x - p.x, o.z - p.z) < .9) this.casser(o, e.dl); }
  tirer(e, dt, d, L) {
    const A = e.A, P = this.P, ia = e.ia, n = this.niveau; e.v.multiplyScalar(Math.exp(-8 * dt)); A.cbT = 0; A.opp = P; A.yaw += ecart(A.yaw, Math.atan2(d.x, d.z)) * (1 - Math.exp(-5 * dt)); if (!e.poste) A.pos.y = this.M.hauteur(A.pos.x, A.pos.z); const c = P.f.world('spine01', V()), g = A.f.glove('L', V()), t = L / 25; c.y += .5 * 3.2 * t * t; const h = V().copy(c).sub(A.f.world('spine01', V())); A.visee.pitch = lerp(A.visee.pitch, Math.atan2(h.y, Math.hypot(h.x, h.z)), 1 - Math.exp(-6 * dt)); A.visee.yaw = 0; if (this.mode !== 'jeu' || L > 46) { A.arcT = 0; ia.arc = 0; return; }
    if (ia.arc > 0) { A.arcT = 1; ia.arc += dt; A.tension = clamp((ia.arc - .35) / .8, 0, 1); if (ia.arc > 1.75) { ia.arc = 0; ia.tir = rnd(...n.tirs); A.recul = 1; A.tension = 0; const dir = c.sub(g).normalize(); dir.x += rnd(-1, 1) * .004; this.F.tirer(g.addScaledVector(dir, .3), dir, 25, { g: 3.2, de: e }); this.io.son?.corde(.5, L); this.io.ecran('fleche', { e, t }); } }
    else { ia.tir -= dt; if (ia.tir < 1.2 && ia.tir > .6) A.arcT = 1; if (ia.tir <= 0) { ia.arc = .01; this.io.ecran('vise', { e }); } }
  }
  /** dt : temps réel. Renvoie le temps de jeu écoulé (ralenti, arrêt sur impact). */
  update(dtR) {
    let dt = dtR; if (this.gel > 0) { this.gel -= dtR; dt *= .06; } if (this.lentT > 0) { this.lentT -= dtR; dt *= this.lent; } this.T += dt; this.t += dt; const j = this.j, P = this.P, E = this.entree; if (this.mode === 'jeu') this.tJeu += dt;
    this.douleur = Math.max(0, (this.douleur || 0) - dtR * 1.7); const g = this.R.fx; { g.mal.value = Math.min(1, this.douleur + (this.mode === 'jeu' && j.vie < 25 ? .22 + .12 * Math.sin(this.T * 5) : 0)); g.rb.value = Math.max(0, this.douleur - .5) * 1.4; g.ko.value = lerp(g.ko.value, this.mode === 'compte' ? .8 : 0, 1 - Math.exp(-3 * dtR)); g.arc.value = lerp(g.arc.value, P.arcT * P.tension, 1 - Math.exp(-8 * dtR)); } P.f.u.uChoc.value = Math.max(0, P.f.u.uChoc.value - dt * 3);
    const L = this.actifs(); let pres = 1e9; for (const e of L) pres = Math.min(pres, plat(e.A.pos, P.pos) + (this.loin(e) ? 2.6 : 0)); /* un lanceur d'orbes ne retient pas le héros : on court vers lui ou on tire */ this.enCombat = this.mode === 'jeu' || this.mode === 'compte' || this.mode === 'reprise' ? pres < (this.enCombat ? 7.5 : 5.6) : false; this.jeton(); const sols = this.E.filter(e => e.vivant && e.etat === 'sol');
    let c = this.je && plat(this.je.A.pos, P.pos) < 5.5 ? this.je : null; const rang = e => plat(e.A.pos, P.pos) + (this.loin(e) ? 2.6 : 0); if (!c) for (const e of L) if (!c || rang(e) < rang(c)) c = e; if (!c && sols.length) { c = sols[0]; this.enCombat = plat(c.A.pos, P.pos) < 7; } this.cible = c; this.autour = L.filter(e => e !== c && plat(e.A.pos, P.pos) < 6).length; this.viseT = Math.max(0, (this.viseT || 0) - dt);
    // chacun de son côté : ceux qui attendent se répartissent à gauche et à droite
    if (c) { const base = Math.atan2(c.A.pos.x - P.pos.x, c.A.pos.z - P.pos.z), w = L.filter(e => e !== this.je && !this.loin(e)).map(e => [e, ecart(base, Math.atan2(e.A.pos.x - P.pos.x, e.A.pos.z - P.pos.z))]).sort((a, b) => a[1] - b[1]); const m = Math.floor(w.length / 2); w.forEach(([e], i) => { e.cote = w.length === 1 ? Math.sign(w[0][1]) || 1 : i < m ? -1 : 1; e.rang = i < m ? (m - 1 - i) * 2 : (i - m) * 2; if (w.length === 1) e.rang = 0; }); }
    P.coverT = this.mode === 'jeu' ? (E.filme ? 0 : E.garde) : 0; if (!E.filme) P.slipT.set((this.enCombat || this.mode !== 'jeu' ? E.x : 0) * .26, (this.enCombat ? E.bas : 0) * .30, 0); P.fatigue = 1 - j.souffle / 100; j.souffle = Math.min(100, j.souffle + (this.enCombat ? 11 : 26) * dt); if (this.T - j.comboT > 1.9 && j.combo) { j.combo = 0; this.io.ecran('combo', { n: 0 }); } this.recents = this.recents.filter(t => this.T - t < 3); this.mg.garder(dt);
    if (this.mode === 'jeu') { if (this.suite) { const s = this.suite; if (this.T - s.t > .30) this.suite = null; else if (!P.p || P.p.t >= P.p.wind + P.p.T.strike) this.frapper(...s.c); } if (this.onde > 0) { this.onde -= dt; if (this.onde <= .42 && P.state === 'victoire') this.eclater(); } }
    else if (this.mode === 'compte') { const s = Math.floor((this.t - 1.1) / 1); if (s > this.compte && s <= 10) { this.compte = s; this.io.ecran('compte', { s }); this.io.son?.compte(s); } if (j.chutes >= 3) { if (this.t > 2.8) { this.passer('perdu'); this.io.ecran('perdu', {}); } } else if (this.effort >= this.but && this.compte >= 2) this.relever(); else if (this.t > 12) { this.passer('perdu'); this.io.ecran('perdu', {}); } }
    else if (this.mode === 'reprise' && this.t > 1.6 && P.state === 'garde') { this.passer('jeu'); for (const e of this.E) if (e.ia) e.ia.attente = rnd(1, 1.8); this.io.ecran('reprise', {}); }
    this.bougerHeros(dt); for (const e of [...this.E]) this.bougerAdverse(e, dt); return dt;
  }
  /** Après les règles : squelettes, arcs et flèches. */
  animer(dt, cape) {
    const M = this.M, P = this.P, lum = (f, p) => { f.u.uSol.value = M.soleilEn(p.x, p.z); f.u.uAmb.value = Math.min(1.25, .34 + M.cielEn(p.x, p.z)) * (M.gens || 1); }; P.update(dt); lum(P.f, P.pos); this.arc.maj(P.tension > .05 && P.recul < .4); this.mg.maj(dt); cape?.maj(dt); for (const e of this.E) { e.A.update(dt); lum(e.f, e.A.pos); if (e.haut !== undefined) { e.f.u.uSol.value = 1; e.f.u.uAmb.value = 1; } e.arc?.maj(e.A.tension > .05); e.lames?.maj(dt, true); } this.F.maj(dt, (f, a, b) => this.toucheFleche(f, a, b));
  }
}
