// La magie dans les règles : énergie, écu, trait de lumière, et les adversaires qui s'en servent.
import * as THREE from 'three';
import { Lames, Ecu, Orbes } from './pouvoirs.js';
import { devant, ecart } from './camera.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), plat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), UP = V(0, 1, 0);
export const TRAIT = 20, AMI = [.35, .85, 1.5], ENNEMI = [1.0, .28, 1.25];

export class Magie {
  constructor(C) { this.C = C; this.dons = {}; this.lames = new Lames(C.P, C.R.scene); this.ecu = new Ecu(C.P, C.R.scene); this.O = new Orbes(C.R, C.M); this.rangees = false; this.reset(); this.donner({}); }
  reset() { this.m = 100; this.repos = 9; this.casse = 0; this.leve = this.baisse = -9; this.tient = -9; this.ouvert = false; this.O.vider(); }
  donner(d) { this.dons = { ...d }; this.lames.visible = !!d.lames; }
  /** Les lames sont en main : coups plus longs et plus forts. */
  get arme() { return !!this.dons.lames && this.lames.k > .75; }
  get jauge() { return !!(this.dons.bouclier || this.dons.trait); }
  user(n) { this.m = Math.max(0, this.m - n); this.repos = 0; }

  // ---------------------------------------------------------------- écu
  /** Un coup, une flèche ou une orbe arrive-t-il ? À la caméra, l'écu ne s'ouvre qu'à ce moment-là : garder les poings hauts ne coûte rien. */
  danger() { const C = this.C, p = C.P.pos; return C.E.some(e => e.vivant && e.A.p?.tele && !e.A.p.done && plat(e.A.pos, p) < 3.6) || this.O.L.some(o => o.on && !o.o.heros && !o.o.tenu && o.p.distanceTo(p) < 9) || C.F.L.some(f => f.etat === 1 && !f.o.heros && f.p.distanceTo(p) < 11); }
  garder(dt) {
    const C = this.C, E = C.entree, P = C.P, g = C.mode === 'jeu' && P.state === 'garde' && P.arcT < .5 && E.garde > .5 && !(P.p && P.p.k > .3); if (g && !this.g0) this.leve = C.T - this.baisse > .4 ? C.T : -9; if (!g && this.g0) this.baisse = C.T; this.g0 = g; this.casse = Math.max(0, this.casse - dt);
    let v = !!this.dons.bouclier && g && !this.casse && this.m > 0; if (v && E.filme) { if (this.danger()) this.tient = C.T + .35; v = C.T < this.tient || C.T - this.leve < .7; } if (v && !this.ouvert) C.io.son?.ecuOuvre(); this.ouvert = v;
    if (v) { this.user(13 * dt); if (this.m <= 0) this.briser(); } else { this.repos += dt; if (this.repos > 1.1) this.m = Math.min(100, this.m + 17 * dt); }
  }
  briser() { const C = this.C; this.casse = 2.6; this.ouvert = false; this.ecu.briser(); C.io.son?.ecuBrise(); C.R.shake = Math.max(C.R.shake, .6); C.io.ecran('texte', { t: 'Écu brisé', c: 'chaud' }); C.R.jet(this.ecu.o.position, devant(C.P.yaw), 26, { v: 3, t: .016, c: [.6, 1.3, 2.4], g: 5, vie: [.4, .9], a: 1, ouvert: .9 }); }
  /** Une attaque arrive au point p, dans la direction dir. Rend 0 si l'écu n'y peut rien, 1 s'il l'arrête, 2 s'il la renvoie. */
  bloquer(p, dir, cout) {
    const C = this.C; if (!this.ouvert || dir.x * Math.sin(C.P.yaw) + dir.z * Math.cos(C.P.yaw) > .25) return 0; const parfait = C.T - this.leve < (C.entree.filme ? .50 : .34); C.j.st.bloques++; this.ecu.impact(p, parfait ? 1.7 : 1); C.R.eclairer(this.ecu.o.position, AMI, parfait ? 14 : 7, .3);
    if (parfait) { this.leve = -9; this.m = Math.min(100, this.m + 14); C.charger(9); C.j.st.renvois++; C.io.son?.renvoi(); C.R.shake = Math.max(C.R.shake, .35); C.gel = Math.max(C.gel, .06); C.io.ecran('texte', { t: 'Renvoyé', c: 'or' }); return 2; }
    C.charger(3); C.io.son?.ecuPare(clamp(cout / 14, .4, 1.4)); C.R.shake = Math.max(C.R.shake, .25); this.user(cout); C.P.blockHit(dir.clone().applyAxisAngle(UP, -C.P.yaw), .7); if (this.m <= 0) this.briser(); return 1;
  }

  // ---------------------------------------------------------------- trait de lumière
  /** Personne à portée de poing et quelqu'un devant : rend la cible du trait, sinon null. */
  cible(type) {
    const C = this.C, P = C.P; if (!this.dons.trait || this.m < TRAIT || !/jab|direct/.test(type)) return null; let b = null, s = 1e9; const y = C.enCombat && C.cible ? P.yaw : C.entree.vue ?? P.yaw;
    for (const e of C.cibles()) { const L = plat(e.A.pos, P.pos); if (e.vivant && !e.but && e.etat === 'actif' && !e.poste && L < 3) return null; if (L > 24 || L < 1.8 || e.etat === 'sol') continue; const a = Math.abs(ecart(y, Math.atan2(e.A.pos.x - P.pos.x, e.A.pos.z - P.pos.z))); if (a > .85) continue; const n = a * 2 + L * .06 + (e.etat === 'repos' ? .6 : 0) + (e.but ? .8 : 0); if (n < s && this.voit(P.pos, e)) { s = n; b = e; } } return b;
  }
  voit(p, e) { const a = V(p.x, p.y + 1.45, p.z), c = e.f.world('spine02', V()), n = Math.ceil(a.distanceTo(c) / .45); for (let i = 2; i < n - 1; i++) { const q = V().lerpVectors(a, c, i / n); if (this.C.M.plein(q.x, q.y, q.z)) return false; } return true; }
  tirer(side, e) {
    const C = this.C; if (this.m < TRAIT) return; this.user(TRAIT); const g = C.P.f.glove(side, V()), c = e.f.world('spine02', V()); C.j.st.traits++; this.O.lancer(g, c.sub(g), 24, { heros: true, dg: 21, vir: 3.2, vise: () => e.f.world('spine02', V()), r: .27, c: AMI }); C.io.son?.trait(); C.R.jet(g, devant(C.P.yaw), 10, { v: 3, t: .014, c: [.7, 1.6, 2.8], g: 0, vie: [.15, .4], a: 1 }); C.R.eclairer(g, AMI, 9, .22); C.R.shake = Math.max(C.R.shake, .18);
  }
  touche(o, a, b) {
    const C = this.C, P = C.P, ab = V().copy(b).sub(a), L2 = ab.lengthSq() || 1, pres = c => V().copy(a).addScaledVector(ab, clamp(V().copy(c).sub(a).dot(ab) / L2, 0, 1)), dir = V().copy(o.v).normalize();
    if (o.o.heros) {
      for (const e of C.E) { if (!e.vivant || !e.f.group.visible) continue; const h = e.f.headCenter(V()), c = e.f.world('spine02', V()), g = e.S.lourd ? 1.25 : 1, tete = pres(h).distanceTo(h) < .30 * g; if (!tete && pres(c).distanceTo(c) > .46 * g) continue; this.O.eclat(o.p, o.c, 18); C.blesser(e, o.o.dg * (tete ? 1.3 : 1), dir, pres(c), { tete, sorte: 'trait' }); return true; }
      for (const t of C.buts) if (t.vivant && pres(t.p).distanceTo(t.p) < t.r) { this.O.eclat(o.p, o.c, 18); t.toucher('trait'); return true; } for (const k of C.objets) if (!k.casse && Math.hypot(o.p.x - k.x, o.p.z - k.z) < .45 && Math.abs(o.p.y - k.y - .45) < .7) { this.O.eclat(o.p, o.c); C.casser(k, dir); return true; } return false;
    }
    const c = P.f.world('spine01', V()), E = C.entree; if (o.passe || C.mode !== 'jeu' || P.state !== 'garde') return false;
    if (this.ouvert) { const q = pres(this.ecu.o.position); if (q.distanceTo(this.ecu.o.position) < .62) { const k = this.bloquer(q, dir, 13), d = o.o.de; if (k === 2 && d?.vivant) { o.o = { heros: true, dg: 34, vir: 6, vise: () => d.f.world('spine02', V()) }; o.v.copy(d.f.world('spine02', V())).sub(o.p).setLength(19); o.c = AMI; o.t = 0; return false; } if (k) { this.O.eclat(o.p, o.c); return true; } } }
    const p = pres(c); if (p.distanceTo(c) > .52) return false; if (Math.abs(E.x) > .45 || E.bas > .45 || (C.vP > 3.8 && !E.filme)) { o.passe = true; C.eviter(5); return false; }
    const garde = E.garde > .5; this.O.eclat(o.p, o.c, 20); C.encaisser(C.niveau.fleche * (o.o.fort || 1.25) * (garde ? .35 : 1), dir, p, 'tete', garde, .9); return true;
  }

  // ---------------------------------------------------------------- spectres et conjureur
  /** Disparaît, et reparaît en (x, z), ou à bonne distance du héros. */
  sauter(e, r = [6.4, 8.6]) {
    if (e.saut) return; const C = this.C, M = C.M, P = C.P, y0 = Math.atan2(e.A.pos.x - P.pos.x, e.A.pos.z - P.pos.z); let b = null, m = -1; for (let i = 0; i < 16; i++) { const y = y0 + (i % 2 ? -1 : 1) * i * .38, d = rnd(...r), x = P.pos.x + Math.sin(y) * d, z = P.pos.z + Math.cos(y) * d, [c, w] = M.couloir(z); if (Math.abs(x - c) > w - .6 || z < C.mur + 1 || z > C.arriere - .3 || M.plein(x, M.hauteur(x, z) + 1, z, .45) || Math.abs(M.hauteur(x, z) - P.pos.y) > 1.6) continue; const n = Math.min(d, 9) - i * .12 + Math.random(); if (n > m) { m = n; b = { x, z }; } }
    e.ia.saut = rnd(4.5, 6.5); if (!b) return; e.saut = { ...b, t: 0, ici: true }; e.A.p = null; e.ia.file = []; C.io.son?.disparait(plat(e.A.pos, P.pos)); this.fumee(e);
  }
  fumee(e) { this.C.R.jet(e.A.f.world('spine02', V()), V(0, .3, 0), 18, { v: 1.8, t: .03, c: (e.S.aura || ENNEMI).map(x => x * 1.4), g: -1, vie: [.3, .8], a: .8, ouvert: .9 }); }
  /** Rend vrai tant que le saut dure. */
  sautant(e, dt) {
    const s = e.saut; if (!s) return false; s.t += dt; const u = e.f.u.uFondu, A = e.A; if (s.ici) { u.value = Math.min(1, s.t / .16); if (s.t > .2) { s.ici = false; s.t = 0; A.pos.set(s.x, this.C.M.hauteur(s.x, s.z), s.z); A.last.copy(A.pos); A.vol.set(0, 0, 0); A.velS = A.velS2 = null; e.v.set(0, 0, 0); A.yaw = Math.atan2(this.C.P.pos.x - s.x, this.C.P.pos.z - s.z); A.update(.001); this.fumee(e); } } else { u.value = Math.max(0, 1 - s.t / .24); if (s.t > .24) { e.saut = null; e.ia.tir = Math.max(e.ia.tir, .7); } } return true;
  }
  /** L'orbe grossit dans la main pendant l'annonce, puis part. n : orbes lancées d'affilée. */
  incanter(e, n = 1) {
    const C = this.C, A = e.A, tele = (n > 1 ? .95 : .85) * e.S.tele * lerp(1.15, .85, clamp((C.niveau.combos - 1) / 2, 0, 1)), c = e.S.orbe || ENNEMI; const orbe = this.O.lancer(A.f.glove('R', V()), V(0, 0, 1), .01, { tenu: o => { if (!e.vivant || e.etat !== 'actif' || e.saut || !A.p) return false; A.f.glove('R', o.p); o.p.y += .17; o.r = .06 + .24 * Math.min(1, o.t / tele); return true; }, c });
    e.visee = e.visee0 = tele; C.io.son?.incante(tele, plat(A.pos, C.P.pos)); A.punch('R', 'direct', 'tete', { tele, lock: true, onContact: () => { orbe.on = false; if (!e.vivant || C.mode !== 'jeu') return; for (let i = 0; i < n; i++) e.ia.salve.push(i * .26); } });
  }
  envoyer(e) { const C = this.C, g = e.A.f.glove('R', V()), c = C.P.f.world('spine01', V()), v = 10.5 + C.niveau.combos * 1.2, L = c.distanceTo(g); g.y += .1; this.O.lancer(g, c.sub(g), v, { de: e, vir: .9 + C.niveau.combos * .35, vise: () => C.P.f.world('spine01', V()), r: .30, c: e.S.orbe || ENNEMI }); C.io.son?.orbe(L); C.io.ecran('fleche', { e, t: Math.max(.05, (L - .7) / v) }); }
  /** Conduite d'un lanceur d'orbes. */
  conjurer(e, dt, d, L) {
    const C = this.C, A = e.A, P = C.P, ia = e.ia, M = C.M; if (this.sautant(e, dt)) return; for (let i = ia.salve.length - 1; i >= 0; i--) if ((ia.salve[i] -= dt) <= 0) { ia.salve.splice(i, 1); this.envoyer(e); }
    ia.ouvert = Math.max(0, ia.ouvert - dt); ia.esquive = Math.max(0, ia.esquive - dt); ia.couvre = Math.max(0, ia.couvre - dt); A.slipT.set(0, 0, 0); A.coverT = 0; ia.saut = (ia.saut ?? 1.5) - dt; A.cbT = 1; A.arcT = 0; A.opp = P; A.yaw += ecart(A.yaw, Math.atan2(d.x, d.z)) * (1 - Math.exp(-7 * dt));
    if (!e.poste) { // il recule quand on approche, et glisse de côté le reste du temps
      e.der = e.der || (Math.random() < .5 ? -1 : 1); const v = V(-d.z, 0, d.x).multiplyScalar(e.der * .8).addScaledVector(d, L > 9.5 ? 1.8 : L < 5.5 ? -1.5 : 0); if (A.busy() || ia.ouvert > .2) v.multiplyScalar(.1); e.v.lerp(v, 1 - Math.exp(-5 * dt)); A.pos.addScaledVector(e.v, dt); if (M.pousser(A.pos, e.S.r)) e.der = -e.der; A.pos.z = clamp(A.pos.z, C.mur, C.arriere); A.pos.y = lerp(A.pos.y, M.hauteur(A.pos.x, A.pos.z), 1 - Math.exp(-20 * dt)); if (C.mode === 'jeu' && L < 2.7 && ia.saut <= 0 && ia.ouvert <= 0) return this.sauter(e); }
    if (C.mode !== 'jeu' || L > (e.poste ? 18 : 34)) return; if (!A.busy() && ia.ouvert <= 0) { ia.tir -= dt; if (ia.tir <= 0) { if (!this.voit(A.pos, C.but0)) { ia.tir = .5; return; } ia.tir = rnd(...C.niveau.tirs) * (e.boss ? .62 : .9); this.incanter(e, e.boss ? e.vie < e.max * .5 ? 3 : 2 : 1); e.lances = (e.lances || 0) + 1; } }
  }
  /** Le conjureur : des volées de loin, puis le corps à corps, tour à tour. Rend vrai quand il est au loin. */
  phase(e, dt) {
    const C = this.C; if (e.loin === undefined) { e.loin = true; e.lances = 0; e.vie0 = e.vie; } if (C.mode !== 'jeu') return e.loin; if (e.loin) { if (e.lances >= 3 && !e.saut && !e.A.busy() && !e.ia.salve.length) { e.loin = false; e.phaseT = 0; e.vie0 = e.vie; e.ia.saut = 0; this.sauter(e, [2.2, 2.9]); } } else if ((e.phaseT += dt) > 11 || (e.vie0 - e.vie > e.max * .20 && e.ia.ouvert <= 0)) if (!e.A.busy() && e.etat === 'actif') { e.loin = true; e.lances = 0; e.ia.saut = 0; this.sauter(e); }
    return e.loin;
  }

  /** Cinématique de récompense : lames levées, écu ouvert ou orbe au-dessus de la tête. */
  montrer(don) { this.montre = don; if (don === 'trait') this.O.lancer(this.C.P.pos, V(0, 1, 0), .01, { tenu: o => { if (this.montre !== 'trait') return false; const f = this.C.P.f; o.p.copy(f.glove('L', V())).lerp(f.glove('R', V()), .5); o.p.y += .22; o.r = Math.min(.40, o.t * .3); return true; }, c: AMI }); }
  maj(dt) { const C = this.C, P = C.P; if (this.montre === 'bouclier') C.poingT = .5; const v = !this.rangees && P.arcT < .5 && P.state !== 'repos' && (P.cbT > .5 || P.state === 'victoire') && C.mode !== 'attente'; this.lames.maj(dt, v); this.ecu.maj(dt, this.ouvert || this.montre === 'bouclier', this.montre ? 1 : this.m / 100); this.O.maj(dt, (o, a, b) => this.touche(o, a, b)); }
}
