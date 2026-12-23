// Gestes des personnages : marche, course, garde, coups, tir à l'arc, chutes. Repère local : regard vers +Z, gauche en +X.
import * as THREE from 'three';
import { euler, S2 } from './perso.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const sgn = s => s === 'L' ? 1 : -1, other = s => s === 'L' ? 'R' : 'L';

class Spring3 { constructor(k, c) { this.k = k; this.c = c; this.x = V(); this.v = V(); } push(a) { this.v.add(a); } step(dt) { const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { this.v.addScaledVector(this.x, -this.k * h).multiplyScalar(Math.exp(-this.c * h)); this.x.addScaledVector(this.v, h); } return this.x; } }

export const TYPES = { // durées en secondes ; dg = dégâts de base
  jab: { wind: .05, strike: .10, hold: .035, rec: .20, yaw: .34, step: .10, dg: 5 }, direct: { wind: .07, strike: .12, hold: .045, rec: .27, yaw: .95, step: .13, dg: 9 },
  crochet: { wind: .08, strike: .13, hold: .04, rec: .27, yaw: 1.0, step: .09, dg: 10 }, uppercut: { wind: .09, strike: .13, hold: .05, rec: .29, yaw: .72, step: .10, dg: 11 } };

export class Acteur {
  constructor(f, opt = {}) {
    this.f = f; this.lead = 'L'; this.t = Math.random() * 9; this.pos = V(); this.yaw = 0; this.opp = null; this.isPlayer = !!opt.player; this.bounce = opt.player ? .5 : 1; this.sol = opt.sol || (() => 0); this.lourd = opt.lourd || 0;
    this.head = new Spring3(210, 11); this.chest = new Spring3(150, 11); this.kick = new Spring3(90, 13); this.cover = 0; this.coverT = 0; this.slip = V(); this.slipT = V(); this.p = null; this.state = 'garde'; this.st = 0; this.track = null; this.tw = 0; this.fatigue = 0; this.blinkT = 1; this.swell = 0; this.stepPh = 0; this.vel = V(); this.last = V(); this.jaw = 0;
    this.eyeY = f.info.eye[1] - .075; this.A = this.blank(); this.B = this.blank(); this.D = this.blank(); this.dance = 0;
    this.cb = opt.combat ? 1 : 0; this.cbT = this.cb; this.ph = Math.random(); this.cad = 0; this.bras = 1; this.arc = 0; this.arcT = 0; this.tension = 0; this.visee = { pitch: 0, yaw: 0 }; this.recul = 0; this.vol = V(); this.air = 0; this.pas = 0; this.regard = null; this.solY = { L: 0, R: 0 };
  }
  blank() { return this.f.newPose(); }
  copyPose(o, a) { this.mixPose(o, a, a, 0); }
  mixPose(o, a, b, k) {
    o.hips.lerpVectors(a.hips, b.hips, k); for (const q of ['hipsQ', 'chestQ', 'headQ']) o[q].slerpQuaternions(a[q], b[q], k); o.jaw = lerp(a.jaw, b.jaw, k); o.back = o.back || { L: V(), R: V() }; o.footQ = o.footQ || { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
    for (const s of S2) { o.poing[s] = lerp(a.poing[s], b.poing[s], k); for (const v of ['hand', 'pole', 'foot', 'knee', 'back', 'shrug']) o[v][s].lerpVectors(a[v][s], b[v][s], k); o.footQ[s].slerpQuaternions(a.footQ[s], b.footQ[s], k); o.heel[s] = lerp(a.heel[s], b.heel[s], k); }
  }

  /** Garde : c'est la pose de base, tout le reste s'y ajoute. */
  stance(o) {
    const f = this.f, t = this.t, L = this.lead, R = other(L), g = sgn(L), H = f.H, bob = Math.sin(t * 5.2) * .5 + .5, br = Math.sin(t * (2.2 + this.fatigue * 1.6)), B = this.bounce, an = f.leg.L.ankle;
    const yaw = -g * .46, sx = Math.sin(t * 1.3) * .022 * B, dn = (this.isPlayer ? .075 : .155) + this.fatigue * .02 + this.cover * .02;
    o.hips.set(sx - g * .01, H - dn + bob * .016 * B, -.02 + Math.sin(t * 1.9) * .012 * B); o.hipsQ.copy(euler(.05, yaw * .9, sx * .5));
    o.chestQ.copy(euler((this.isPlayer ? .17 : .25) + br * .012 + this.fatigue * .07 + this.cover * .10, yaw + Math.sin(t * 1.3 + .6) * .035 * B, -sx * .8)); o.headQ.copy(euler(.17 + this.cover * .20 + br * .01, yaw * .16, Math.sin(t * 1.1) * .03 * B)); o.jaw = .015 + this.fatigue * .05 * (br * .5 + .5) + this.jaw;
    const y = this.eyeY - .02 * bob - (this.isPlayer ? 0 : .085), c = this.cover, low = this.fatigue * .05;
    o.hand[L].set(g * lerp(.175, .085, c), y - .185 - low + br * .006 + c * .10, lerp(.335, .215, c) + Math.sin(t * 2.6) * .014 * B); o.hand[R].set(-g * lerp(.150, .080, c), y - .190 - low - br * .005 + c * .11, lerp(.235, .205, c) + Math.sin(t * 2.6 + 1.7) * .012 * B);
    o.pole[L].set(g * .34, -1, -.12); o.pole[R].set(-g * .38, -1, -.10); o.back = o.back || { L: V(), R: V() }; o.back[L].set(g * .92, .1, .42); o.back[R].set(-g * .90, .1, .45);
    for (const s of S2) { o.shrug[s].set(0, .012 + .004 * br + c * .012, .012); o.poing[s] = 1; }
    // pieds : petits pas quand il se déplace
    const spd = Math.min(1, this.vel.length() * 1.6), ph = this.stepPh; o.footQ = o.footQ || { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
    const lf = Math.max(0, Math.sin(ph)) * spd, rf = Math.max(0, Math.sin(ph + Math.PI)) * spd; const swL = Math.cos(ph) * spd * .07, swR = Math.cos(ph + Math.PI) * spd * .07, vx = this.vel.x, vz = this.vel.z, vl = Math.hypot(vx, vz) + 1e-4;
    o.foot[L].set(g * .135 - swL * vx / vl, an + lf * .045, .235 - swL * vz / vl); o.foot[R].set(-g * .165 - swR * vx / vl, an + .035 + rf * .045, -.225 - swR * vz / vl); o.footQ[L].copy(euler(0, -g * .28, 0)); o.footQ[R].copy(euler(0, -g * .86, 0)); o.heel[L] = .03 + lf * .25; o.heel[R] = .30 + rf * .2; o.knee[L].set(-g * .22, .1, 1); o.knee[R].set(-g * .62, .1, .8);
    return o;
  }
  // ---- déplacement
  /** Debout, au calme. */
  calme(o) {
    const f = this.f, t = this.t, H = f.H, br = Math.sin(t * 1.7), an = f.leg.L.ankle, bal = Math.sin(t * .45); o.back = o.back || { L: V(), R: V() }; o.footQ = o.footQ || { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
    o.hips.set(bal * .018, H - .022 + br * .002, 0); o.hipsQ.copy(euler(.02, .10, bal * .02)); o.chestQ.copy(euler(.03 + br * .012, .02, -bal * .03)); o.headQ.copy(euler(.03, Math.sin(t * .31) * .22, 0)); o.jaw = 0;
    for (const s of S2) { const g = sgn(s); o.shrug[s].set(0, br * .004, 0); this.brasLibre(o, s, .02 + br * .01, .34, .16); o.foot[s].set(g * .125, an, s === 'L' ? .07 : -.05); o.footQ[s].copy(euler(0, g * .26, 0)); o.heel[s] = 0; o.knee[s].set(g * .25, 0, 1); o.poing[s] = .42; } return o;
  }
  /** Bras qui pend : a = angle de l'épaule vers l'avant, e = flexion du coude. */
  brasLibre(o, s, a, e, ecart = .14, dedans = 0) {
    const A = this.f.arm[s], g = sgn(s), sh = this.shoulderOf(o, s), q = o.chestQ, u = V(g * ecart, -Math.cos(a), Math.sin(a)).normalize(), w = V(g * ecart * .4 - g * dedans, -Math.cos(a + e), Math.sin(a + e)).normalize(), y = euler(0, 2 * Math.atan2(q.y, q.w) * .5, 0); u.applyQuaternion(y); w.applyQuaternion(y);
    o.hand[s].copy(sh).addScaledVector(u, A.L1).addScaledVector(w, A.L2); o.pole[s].copy(u).multiplyScalar(.6).add(V(g * .22, 0, -.5)); o.back[s].set(g, -.05, .25);
  }
  /** Cycle de marche ou de course. Le pied posé recule exactement à la vitesse du corps : il ne glisse pas. */
  marcher(o) {
    this.calme(o); const f = this.f, H = f.H, an = f.leg.L.ankle, k = H / .97, v = this.velS2, sp = Math.hypot(v.x, v.z), r = ss(2.5, 4.3, sp / k), w = ss(.08, .9, sp), dx = v.x / (sp + 1e-4), dz = v.z / (sp + 1e-4), ph = this.ph, T = this.duree || 1, D = lerp(.60, .36, r), h = Math.min(sp * T * D / 2, .62 * k), c2 = Math.cos(ph * TAU * 2), s1 = Math.sin(ph * TAU), c1 = Math.cos(ph * TAU), av = Math.max(-.4, dz);
    o.hips.set(s1 * -.018 * (1 - r) * w, H - (.030 + .045 * r) * k * w + lerp(-.014, .034, r) * c2 * w * (r > .5 ? -1 : 1) * (r > .5 ? -1 : 1), .02 * r); if (r > .5) o.hips.y = H - .062 * k - .030 * Math.cos((ph * 2 - .36) * TAU) * w;
    o.hipsQ.copy(euler((.03 + .10 * r) * w * av, .0 - c1 * (.09 + .10 * r) * w, s1 * -.035 * w)); o.chestQ.copy(euler((.045 + .15 * r) * w * av, c1 * (.10 + .15 * r) * w, s1 * .02 * w)); o.headQ.copy(euler(.03 + .02 * r, c1 * .02, 0)); o.hipsQ.premultiply(euler(0, dx * .35 * w, -dx * .06 * r)); o.chestQ.premultiply(euler(0, dx * .2 * w, -dx * .05 * r));
    for (const s of S2) {
      const g = sgn(s), q = ((ph + (s === 'L' ? 0 : .5)) % 1 + 1) % 1, F = o.foot[s]; let z, y = 0, heel = 0;
      if (q < D) { const u = q / D; z = h * (1 - 2 * u); heel = lerp(.75, .85, r) * Math.pow(ss(.55, 1, u), 1.4) - (1 - r) * .30 * ss(.16, 0, u); y = Math.max(0, Math.sin(Math.max(0, heel)) * .10); }
      else { const u = (q - D) / (1 - D), e = u * u * (3 - 2 * u); z = h * (2 * e - 1) + r * .07 * Math.sin(Math.PI * u); y = Math.sin(Math.PI * Math.pow(u, .8)) * lerp(.075, .15, r) + r * .30 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.25)), 2) * (1 - u) + .07 * (1 - ss(0, .3, u)); heel = lerp(lerp(.75, 1.15, r), -.28 * (1 - r), ss(.1, .85, u)) + r * .5 * Math.sin(Math.PI * Math.min(1, u * 1.3)); }
      const la = g * lerp(.095, .055, r), X = la + dx * z, Z = dz * z; F.set(lerp(F.x, X, w), an + y * k * w, lerp(F.z, Z, w)); o.heel[s] = heel * w * (dz >= -.2 ? 1 : .3); o.footQ[s].copy(euler(0, g * lerp(.26, .06, w) + dx * .35 * w, 0)); o.knee[s].set(g * lerp(.25, .05, w) + dx * .3, .05, 1);
      const b = -g * c1, amp = lerp(.44, .80, r) * this.bras * w; this.brasLibre(o, s, b * amp - .06 * r + .02, lerp(.34 + .16 * w + Math.max(0, b) * .30 * w, 1.50 + b * .18, r), lerp(.14, .20, r), .22 * r * Math.max(0, b)); o.poing[s] = lerp(.42, .80, r); o.shrug[s].set(0, .008 * r, b * .012 * w);
    }
    o.jaw = .05 * r; return o;
  }
  /** Tir à l'arc : profil gauche vers la cible, main droite à la joue. */
  tirer(o) {
    const f = this.f, v = this.visee, k = this.tension, q = euler(-v.pitch, v.yaw, 0), dir = V(0, 0, 1).applyQuaternion(q), br = Math.sin(this.t * 2.1) * .004, rc = this.recul; o.hipsQ.copy(euler(.02, v.yaw - .55, 0)); o.chestQ.copy(euler(-v.pitch * .15, v.yaw - 1.05, 0).premultiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -v.pitch * .55))); o.headQ.copy(euler(-v.pitch * .8, v.yaw - .10, .05)); o.hips.y -= .03;
    const sh = this.shoulderOf(o, 'L'), oeil = V(0, .055, .06).applyQuaternion(o.headQ).add(this.teteDe(o)), g = sh.clone().addScaledVector(dir, f.reach * .97).add(V(0, br, 0)); g.addScaledVector(dir, rc * .03); o.hand.L.copy(g); o.pole.L.set(.3, -.6, 0).applyQuaternion(q); o.back.L.set(.95, .1, .1).applyQuaternion(q); o.poing.L = .95;
    const joue = oeil.clone().add(V(-.055, -.115, .045).applyQuaternion(q)), pre = g.clone().addScaledVector(dir, -.24), m = pre.lerp(joue, k * (1 - rc)).addScaledVector(dir, -rc * .16); if (rc > .02) m.copy(joue).add(V(-.24, .03, -.24).applyQuaternion(q).multiplyScalar(rc)); o.hand.R.copy(m); o.pole.R.set(-.85, .30, -.5).applyQuaternion(q); o.back.R.set(-.9, .35, -.1).applyQuaternion(q); o.poing.R = lerp(.30, .95, 1 - rc); for (const s of S2) o.shrug[s].set(0, .01, 0); o.jaw = 0;
  }
  teteDe(o) { const b = this.f.b, up = V().copy(b.spine01.rp).sub(b.root.rp).applyQuaternion(new THREE.Quaternion().slerpQuaternions(o.hipsQ, o.chestQ, .6)).add(o.hips); return V().copy(b.head.rp).sub(b.spine01.rp).applyQuaternion(new THREE.Quaternion().slerpQuaternions(o.chestQ, o.headQ, .5)).add(up); }
  // ---- poses au sol
  buckle(o) { this.stance(o); const H = this.f.H; o.hips.set(.03, H - .20, -.10); o.chestQ.copy(euler(-.12, -.25, .12)); o.headQ.copy(euler(-.55, .1, .25)); for (const s of S2) { o.hand[s].set(sgn(s) * .30, H - .02, .16); o.pole[s].set(sgn(s) * .6, -.3, -1); o.back[s].set(sgn(s), 0, .2); } o.jaw = .22; return o; }
  lying(o) { this.stance(o); o.hips.set(0, .022, -.52); o.hipsQ.copy(euler(-1.50, .05, 0)); o.chestQ.copy(euler(-1.53, .10, .05)); o.headQ.copy(euler(-1.64, .42, 0)); const h = [[.68, .062, -1.02], [-.62, .062, -.74]]; S2.forEach((s, i) => { const g = sgn(s); o.hand[s].set(...h[i]); o.pole[s].set(g, .05, .2); o.back[s].set(0, 1, 0); o.shrug[s].set(0, 0, -.01); o.foot[s].set(g * .20, .075, i ? .28 : .20); o.footQ[s].copy(euler(i ? -1.05 : -.25, g * .35, 0)); o.heel[s] = 0; o.knee[s].set(g * .5, 1, .1); }); o.foot.L.y = this.f.leg.L.ankle; o.footQ.L.copy(euler(0, .3, 0)); o.jaw = .20; return o; }
  sit(o) { this.lying(o); o.hips.set(0, -.015, -.46); o.hipsQ.copy(euler(-.75, 0, 0)); o.chestQ.copy(euler(-.22, .1, 0)); o.headQ.copy(euler(.30, .1, .1)); S2.forEach((s, i) => { const g = sgn(s); o.hand[s].set(g * .36, .11, -.62); o.pole[s].set(g, .3, -.6); o.back[s].set(0, .4, 1); o.foot[s].set(g * .18, this.f.leg.L.ankle, .02 + i * .12); o.footQ[s].copy(euler(0, g * .2, 0)); o.knee[s].set(g * .3, 1, .5); }); o.jaw = .1; return o; }
  squat(o) { this.stance(o); o.hips.set(.02, .40, -.16); o.hipsQ.copy(euler(.55, -.3, 0)); o.chestQ.copy(euler(.85, -.2, 0)); o.headQ.copy(euler(.35, -.05, 0)); S2.forEach(s => { const g = sgn(s); o.hand[s].set(g * .24, .20, .36); o.pole[s].set(g, .1, -.4); o.back[s].set(g * .3, 0, 1); o.knee[s].set(g * .45, .2, 1); }); return o; }
  raise(o) { this.stance(o); const H = this.f.H, w = Math.sin(this.t * 5) * .04; o.hips.y = H - .02; o.chestQ.copy(euler(-.10, -.12, w * .5)); o.headQ.copy(euler(-.22, 0, w)); for (const s of S2) { const g = sgn(s); o.hand[s].set(g * (.34 + w), this.eyeY + .40 + w * g, .06); o.pole[s].set(g, .15, .1); o.back[s].set(g * .2, 0, -1); o.shrug[s].set(0, .03, 0); } o.jaw = .16; return o; }
  hang(o) { this.stance(o); const H = this.f.H; for (const s of S2) { const g = sgn(s); o.hand[s].set(g * .30, H + .06, .16); o.pole[s].set(g * .8, -.3, -1); o.back[s].set(g, 0, .3); } o.headQ.copy(euler(.05, 0, 0)); o.chestQ.copy(euler(.06, -.15, 0)); return o; }

  setState(s) { if (this.state === s) return; this.prev = this.blank(); this.copyPose(this.prev, this.f.pose); this.state = s; this.st = 0; this.p = null; this.thud = false; }

  /** Lance un coup. zone : tete | corps. tele = durée d'annonce (adversaire). */
  punch(side, type, zone, { tele = 0, power = 1, onContact = null, quick = false, lock = false } = {}) {
    const T = quick ? { ...TYPES[type], wind: .012, strike: .085 } : TYPES[type], from = this.p && this.p.side === side ? this.p.cur?.clone() : null;
    if (this.p && this.p.k > .04 && this.state === 'garde') { this.f0 = this.f0 || this.blank(); this.copyPose(this.f0, this.f.pose); this.f0T = 0; } // enchaînement : l'autre bras revient sans saut
    this.p = { side, type, zone, T, tele, power, onContact, lock, t: 0, from, cur: null, done: false, wind: tele ? tele : T.wind, k: 0 }; return this.p;
  }
  busy() { return !!this.p && this.p.t < this.p.wind + this.p.T.strike + this.p.T.hold + this.p.T.rec * .7; }
  /** Point visé, repère local, ramené au poignet. */
  aim(zone, side, type) {
    const g = sgn(side), o = this.opp, w = V(); if (!o) return V(-g * .02, this.eyeY - .06, .8);
    if (zone === 'tete') { o.f.headCenter(w); w.y -= .015; } else { o.f.world('spine02', w); w.y -= .015; }
    const l = this.f.group.worldToLocal(w), side_ = type === 'crochet' ? 1 : 0, up = type === 'uppercut' ? 1 : 0;
    if (zone === 'tete') { if (side_) l.add(V(g * (side === this.lead ? .14 : .21), -.05, -.10)); else if (up) l.add(V(g * .03, -.23, -.12)); else l.add(V(0, -.03, 0)); } else { if (side_) l.add(V(g * .27, -.02, -.10)); else if (up) l.add(V(g * .06, -.16, -.20)); else l.add(V(g * .03, -.02, -.06)); }
    if (o.cover > .5 && zone === 'tete') l.z -= .11; return l;
  }
  /** Épaule dans la pose en cours de calcul. */
  shoulderOf(o, s) {
    const b = this.f.b, up = V().copy(b.spine01.rp).sub(b.root.rp).applyQuaternion(new THREE.Quaternion().slerpQuaternions(o.hipsQ, o.chestQ, .6)).add(o.hips);
    return V().copy(b['upperarm01.' + s].rp).sub(b.spine01.rp).applyQuaternion(o.chestQ).add(up);
  }
  applyPunch(o, dt) {
    const p = this.p; if (!p) return; const T = p.T, s = p.side, g = sgn(s), O = other(s), lead = s === this.lead; p.t += dt; const G = o.hand[s].clone(); let t = p.t, wind = 0, k = 0, rec = 0;
    if (!p.base) p.base = p.from || G.clone();
    if (t < p.wind) { wind = p.tele ? ss(0, p.wind * .75, t) : ss(0, p.wind, t); } else if (t < p.wind + T.strike) { const u = (t - p.wind) / T.strike; k = Math.pow(u, 1.55); wind = 1 - u; } else if (t < p.wind + T.strike + T.hold) { k = 1; } else { const u = (t - p.wind - T.strike - T.hold) / T.rec; if (u >= 1) { this.p = null; return; } rec = 1; k = 1 - (1 - Math.pow(1 - u, 2.2)); }
    if (k > 0 && !rec && (!p.lock || !p.aim)) p.aim = this.aim(p.zone, s, p.type);
    if (!p.done && (p.k > .985 || t >= p.wind + T.strike + T.hold)) { // la pose affichée est arrivée au bout
      p.done = true; p.onContact && p.onContact(p); }
    const X = p.aim || this.aim(p.zone, s, p.type), wm = p.tele ? 1 : .45, hook = p.type === 'crochet', upc = p.type === 'uppercut', low = p.zone === 'corps' ? 1 : 0;
    // le corps d'abord : rotation, appuis, puis l'avance nécessaire pour toucher avec la bonne allonge
    const yaw = -g * T.yaw * (hook && lead ? .66 : 1) * k + g * (hook ? .42 : upc ? .30 : lead ? .16 : .24) * wind * (p.tele ? 1 : .5);
    o.hipsQ.premultiply(euler(0, yaw * .62, 0)); o.chestQ.premultiply(euler(0, yaw, 0)); o.chestQ.multiply(euler(k * (upc ? -.10 : .10) + low * k * .26 + wind * (upc ? .16 : .05), 0, -g * k * (hook ? .16 : .07) + g * wind * .07)); o.headQ.multiply(euler(k * .05, -g * k * .05, g * k * .10));
    o.hips.add(V(-g * k * .035 + g * wind * .03, -(upc ? .075 * wind - .035 * k : .022 * k + .02 * wind) - low * (.11 * Math.max(k, wind * .6)), -wind * .035));
    const sh = this.shoulderOf(o, s).add(V(0, .02, .05 * k)), straight = !hook && !upc, R = this.f.reach, L = R * (hook ? .80 : upc ? .76 : .97) + (straight ? .24 : 0), lat = Math.hypot(X.x - sh.x, X.y - sh.y), adv = clamp(X.z - sh.z - Math.sqrt(Math.max(.01, L * L - lat * lat)), -.10, .46);
    // coup droit : le poignet reste sur la ligne épaule-cible, le gant arrive dans l'axe
    const A = straight ? V().copy(sh).setZ(sh.z + adv).sub(X).setLength(.24).add(X) : X;
    o.hips.z += adv * k; o.hand[O].z += adv * k * .9; o.foot[this.lead].z += Math.max(0, adv) * k * .95; o.foot[other(this.lead)].z += Math.max(0, adv) * k * .45;
    if (!lead) { o.footQ[s].premultiply(euler(0, (g > 0 ? -1 : 1) * k * .62, 0)); o.heel[s] += k * .38; o.foot[s].y += k * .035; }
    // trajectoire du poing
    const W = G.clone().add(hook ? V(g * .13, -.05, -.07) : upc ? V(g * .05, -.27, -.06) : V(g * .02, -.015, -.10)), st = (rec ? G : p.base.clone().lerp(W, wm)), C = hook ? V(g * .56, A.y - .01, Math.max(.24, A.z * .62)) : upc ? V(g * .15, this.f.H + .10, A.z * .72) : st.clone().lerp(A, .5).add(V(g * .015, .012, 0));
    const c = clamp(k, 0, 1), a = (1 - c) * (1 - c), b = 2 * c * (1 - c), d = c * c, H = V().addScaledVector(st, a).addScaledVector(rec && !hook ? st.clone().lerp(A, .5) : C, b).addScaledVector(A, d); if (wind && !k) H.copy(G).lerp(W, wind * wm);
    o.hand[s].copy(H); p.cur = H.clone(); p.k = k;
    const mix = Math.max(k, wind * .4); if (hook) { o.pole[s].lerp(V(g, .10, -.45), Math.max(k, wind * .8)); o.back[s].lerp(V(g * .25, .9, .35), mix); } else if (upc) { o.pole[s].lerp(V(g * .35, -1, -.5), mix); o.back[s].lerp(V(g * .1, 0, 1), mix); } else { o.pole[s].lerp(V(g * .55, -.75, 0), k); o.back[s].lerp(V(-g * .12, 1, 0), ss(.15, .85, k)); }
    o.shrug[s].add(V(0, .010 * k, .022 * k)); o.hand[O].y += k * .012; o.hand[O].z -= k * .03;
  }

  /** Encaisse. dir : direction du coup en local (x, y, z). */
  react(dir, power, zone) {
    if (zone === 'tete') { this.head.push(V(dir.z * -7.5 - dir.y * 5, dir.x * 11, -dir.x * 5).multiplyScalar(power)); this.chest.push(V(dir.z * -2.6, dir.x * 3.6, -dir.x * 1.6).multiplyScalar(power)); this.jaw = Math.min(.22, .10 * power); }
    else { this.chest.push(V(4.2 - dir.z * -.4, dir.x * 2.4, -dir.x * 2.2).multiplyScalar(power)); this.head.push(V(3.2, 0, 0).multiplyScalar(power)); this.kick.push(V(0, -.55, 0).multiplyScalar(power)); }
    this.kick.push(V(dir.x * .35, 0, dir.z * .75).multiplyScalar(power));
  }
  blockHit(dir, power) { this.chest.push(V(-1.2, dir.x * 1.8, 0).multiplyScalar(power)); this.head.push(V(-1.3, dir.x * 1.2, 0).multiplyScalar(power)); this.kick.push(V(0, 0, dir.z * .5).multiplyScalar(power)); }

  update(dt) {
    this.t += dt; this.st += dt; const f = this.f, o = f.pose; this.cover = damp(this.cover, this.coverT, 13, dt); this.slip.lerp(this.slipT, 1 - Math.exp(-14 * dt)); this.jaw = damp(this.jaw, 0, 5, dt); this.cb = damp(this.cb, this.cbT, 7, dt); this.arc = damp(this.arc, this.arcT, 11, dt); this.recul = damp(this.recul, 0, 7, dt);
    if (this.vol.lengthSq() > 1e-4) { this.pos.addScaledVector(this.vol, dt); this.vol.multiplyScalar(Math.exp(-(this.state === 'chute' && this.st < .5 ? .9 : 6) * dt)); this.onGlisse && this.onGlisse(this); }
    const d = this._dv || (this._dv = V()); d.copy(this.pos).sub(this.last); d.y = 0; if (d.lengthSq() > 4) d.set(0, 0, 0); this.vel.copy(d).divideScalar(Math.max(dt, .001)).applyAxisAngle(V(0, 1, 0), -this.yaw); this.last.copy(this.pos); if (this.tapis) this.vel.set(0, 0, this.tapis); this.velS = (this.velS || V()).lerp(this.vel, 1 - Math.exp(-9 * dt)); this.velS2 = (this.velS2 || V()).lerp(this.vel, 1 - Math.exp(-14 * dt)); this.vel.copy(this.velS); this.stepPh += dt * (6 + this.vel.length() * 6);
    // cadence : la foulée s'allonge avec la vitesse ; à la caméra, le pas se cale sur les bras du joueur
    const sp = Math.hypot(this.velS2.x, this.velS2.z), kH = f.H / .97; let foul = lerp(1.05, 1.62, ss(.4, 2.2, sp / kH)); foul = lerp(foul, 3.05, ss(2.4, 5, sp / kH)) * kH; this.duree = sp > .05 ? clamp(foul / sp, .52, 1.9) : 1; const p0 = this.ph; if (sp > .05) this.ph += dt / this.duree; if (this.phJoueur != null && sp > .3) { let e = ((this.phJoueur - this.ph) % 1 + 1.5) % 1 - .5; this.ph += clamp(e, -.18, .18) * Math.min(1, 5 * dt); } if (sp > .5 && this.cb < .6 && this.onPas) { if (Math.floor(p0 * 2) !== Math.floor(this.ph * 2)) this.onPas(sp, Math.floor(this.ph * 2) % 2); } this.ph %= 1;
    const A = this.A, B = this.B, D = this.D, st = this.st;
    if (this.state === 'garde') {
      const w = this.cb; if (w < .995) this.marcher(D); if (w > .005) { this.stance(A); this.applyTrack(A, dt); this.applySlip(A); this.applyPunch(A, dt); const rap = ss(.8, 1.9, sp); if (rap > .01 && w > .995) this.marcher(D); if (rap > .01) for (const s of S2) { A.foot[s].lerp(D.foot[s], rap); A.footQ[s].slerp(D.footQ[s], rap); A.heel[s] = lerp(A.heel[s], D.heel[s], rap); A.knee[s].lerp(D.knee[s], rap); } }
      if (w <= .005) this.mixPose(A, D, D, 0); else if (w < .995) this.mixPose(A, D, A, ss(0, 1, w)); if (this.arc > .01) { this.mixPose(B, A, A, 0); this.tirer(B); this.mixPose(A, A, B, ss(0, 1, this.arc)); } this.applySprings(A, dt); this.finish(o, A, st, .28); if (this.f0T !== undefined && st > .28) this.enchainer(o, A, dt);
    } else if (this.state === 'chute') {
      const t0 = this.projete ? .10 : .24, t1 = this.projete ? .50 : .62; if (st < t0) this.mixPose(o, this.prev, this.buckle(A), ss(0, t0, st)); else { const u = clamp((st - t0) / t1, 0, 1), k = Math.pow(u, this.projete ? 1.3 : 2.1); this.mixPose(o, this.buckle(A), this.lying(B), k); o.hips.y = lerp(A.hips.y, B.hips.y, Math.pow(u, 2.6)) + (this.projete ? Math.sin(Math.PI * u) * this.projete * .55 : 0); if (this.projete && u < 1) { for (const s of S2) { o.hand[s].y += Math.sin(Math.PI * u) * (.3 + this.projete * .5); o.foot[s].y += Math.sin(Math.PI * u) * (.25 + this.projete * .6); o.hand[s].z += Math.sin(Math.PI * u) * .3; } }
        if (u >= 1) { if (!this.thud) { this.thud = true; this.onThud && this.onThud(this); } const b = st - t0 - t1, w = Math.exp(-b * 7) * Math.sin(b * 17); o.hips.y += Math.abs(w) * .05; o.chestQ.multiply(euler(w * .10, 0, 0)); o.headQ.multiply(euler(w * -.35, 0, 0)); for (const s of S2) o.hand[s].y += Math.abs(w) * .10; } } this.blinkF = st > .7 ? 1 : .4;
    } else if (this.state === 'releve') { const v = this.vite || 1, K = [[0, null], [.75 / v, this.sit], [1.5 / v, this.squat], [2.3 / v, this.stance]]; let i = K.findIndex(k => k[0] > st); if (i < 0) { this.setState('garde'); this.stance(A); this.mixPose(o, A, A, 0); } else { const a = i === 1 ? this.prev : K[i - 1][1].call(this, A), b = K[i][1].call(this, B); this.mixPose(o, a, b, ss(K[i - 1][0], K[i][0], st)); } this.blinkF = st < .4 ? .8 : 0; }
    else { const P = this.state === 'victoire' ? this.raise(A) : this.calme(A); if (this.isPlayer && this.track && this.state === 'victoire') this.applyTrack(A, dt); this.applySprings(A, dt); this.mixPose(o, this.prev, A, ss(0, .7, st)); if (st > .7) this.mixPose(o, A, A, 0); }
    // les pieds épousent le terrain et les marches
    const c = Math.cos(this.yaw), n = Math.sin(this.yaw), y0 = this.pos.y; let bas = 0; if (this.state !== 'chute') for (const s of S2) { const F = o.foot[s], e = this.sol(this.pos.x + F.x * c + F.z * n, this.pos.z - F.x * n + F.z * c) - y0, y = this.solY[s] = damp(this.solY[s], clamp(e, -.45, .45), 22, dt); F.y += y; bas = Math.min(bas, y); } this.bas = damp(this.bas || 0, bas, 12, dt); if (this.state !== 'chute') { o.hips.y += this.bas; for (const s of S2) o.hand[s].y += this.bas; }
    if (this.state !== 'chute' && this.state !== 'releve') this.blinkF = 0; this.blinkT -= dt; if (this.blinkT < -.13) this.blinkT = 1.4 + Math.random() * 3.6; f.blink = Math.max(this.blinkF || 0, this.blinkT < 0 ? Math.sin(-this.blinkT / .13 * Math.PI) : 0, clamp(this.head.v.length() * .035, 0, .8));
    f.vitLoc.copy(this.velS2).clampLength(0, 5.5); f.group.position.copy(this.pos); f.group.rotation.y = this.yaw; f.group.updateMatrixWorld(true); f.lookAt = this.opp ? this.opp.f.headCenter(this._la || (this._la = V())) : this.regard; f.solve(dt);
  }
  /** Envoie le personnage au sol. force > 0 : il décolle. */
  tomber(dir, force = 0) { this.setState('chute'); this.projete = force; this.arcT = 0; if (dir) this.vol.copy(dir).multiplyScalar(1.4 + force * 5.2); }
  enchainer(o, A, dt) {
    const F = this.f0, t = this.f0T += dt; if (t >= .22) { this.f0T = undefined; return; } this.mixPose(o, F, A, ss(0, .10, t));
    for (const s of S2) { const k = ss(0, this.p && this.p.side === s ? .06 : .22, t); for (const c of ['hand', 'pole', 'back', 'shrug']) if (F[c] && F[c][s] && F[c][s].isVector3) o[c][s].copy(F[c][s]).lerp(A[c][s], k); }
  }
  finish(o, A, st, d) { if (this.prev && st < d) this.mixPose(o, this.prev, A, ss(0, d, st)); else this.mixPose(o, A, A, 0); }
  applySlip(o) { const s = this.slip; if (this.track && this.tw > .5) return; o.hips.x += s.x * .55; o.hips.y -= s.y; o.chestQ.premultiply(euler(s.y * .55, 0, -s.x * .95)); o.headQ.premultiply(euler(s.y * .15, 0, -s.x * .55)); for (const k of S2) { o.hand[k].x += s.x * 1.02; o.hand[k].y -= s.y * 1.12 + Math.abs(s.x) * .12; o.hand[k].z += s.y * .12; } }
  applySprings(o, dt) { const h = this.head.step(dt), c = this.chest.step(dt), k = this.kick.step(dt); o.chestQ.premultiply(euler(clamp(c.x, -.6, .7), clamp(c.y, -.8, .8), clamp(c.z, -.5, .5))); o.headQ.premultiply(euler(clamp(c.x * .5 + h.x, -.85, .7), clamp(c.y * .5 + h.y, -1.1, 1.1), clamp(c.z * .4 + h.z, -.6, .6))); o.hips.add(V(k.x, Math.min(0, k.y), k.z)); const m = V(c.y * .16 + k.x, -Math.abs(c.x) * .10 + k.y, -Math.abs(c.x) * .06 + k.z); for (const s of S2) o.hand[s].add(m); }

  /** Gestes filmés : remplace bras, buste et tête par ceux du joueur. */
  applyTrack(o, dt) {
    const brut = this.track; this.tw = damp(this.tw, brut && brut.ok ? 1 : 0, brut && brut.ok ? 9 : 4, dt); if (!brut || this.tw < .01) { this.suivi = null; return; } const T = this.lisser(brut, dt), w = this.tw, f = this.f;
    o.hips.x = lerp(o.hips.x, T.x * .55, w); o.hips.y -= T.duck * w; const cq = euler(clamp(T.pitch + .06, -.35, .95) + T.duck * .4, clamp(T.yaw, -1.35, 1.35), clamp(T.roll, -.6, .6)); o.chestQ.slerp(cq, w); o.hipsQ.slerp(euler(T.duck * .35, clamp(T.yaw, -1.2, 1.2) * .6 - sgn(this.lead) * .16, 0), w); o.headQ.slerp(euler(clamp(T.hp, -.5, .6), clamp(T.hy, -.9, .9), clamp(T.hr, -.6, .6)), w);
    // la main du joueur, reportée aux longueurs de bras du personnage
    const b = f.b, up = V().copy(b.spine01.rp).sub(b.root.rp).applyQuaternion(new THREE.Quaternion().slerpQuaternions(o.hipsQ, o.chestQ, .6)).add(o.hips);
    for (const s of S2) { const a = T.arm[s]; if (!a) continue; const m = w * a.w, sh = V().copy(b['upperarm01.' + s].rp).sub(b.spine01.rp).applyQuaternion(o.chestQ).add(up), A = f.arm[s], el = sh.clone().addScaledVector(a.u, A.L1), wr = el.clone().addScaledVector(a.f, A.L2); this.clear(wr, o, up); o.hand[s].lerp(wr, m); o.pole[s].lerp(el.clone().sub(sh).addScaledVector(V(sgn(s) * .12, -.25, 0), .4), m); const ex = clamp((a.ext - .62) / .3, 0, 1); o.back[s].lerp(V(sgn(s) * (1 - ex * 1.1), ex, .35 * (1 - ex)), m); }
  }
  /** La caméra donne 15 à 30 poses par seconde, l'écran 60 : on glisse de l'une à l'autre. */
  lisser(T, dt) {
    const c = a => a && { u: V().copy(a.u), f: V().copy(a.f), w: a.w, ext: a.ext }, L = this.suivi || (this.suivi = { x: T.x, duck: T.duck, pitch: T.pitch, yaw: T.yaw, roll: T.roll, hp: T.hp, hy: T.hy, hr: T.hr, arm: { L: c(T.arm.L), R: c(T.arm.R) } }), k = 1 - Math.exp(-26 * dt); for (const n of ['x', 'duck', 'pitch', 'yaw', 'roll', 'hp', 'hy', 'hr']) L[n] += (T[n] - L[n]) * k;
    for (const s of S2) { const a = T.arm[s], b = L.arm[s]; if (!a) { L.arm[s] = null; continue; } if (!b) { L.arm[s] = c(a); continue; } for (const n of ['u', 'f']) { b[n].lerp(a[n], k); if (b[n].lengthSq() < .04) b[n].copy(a[n]); b[n].normalize(); } b.w += (a.w - b.w) * k; b.ext += (a.ext - b.ext) * k; } return L;
  }
  clear(p, o, up) { // le gant ne traverse ni la tête ni le torse
    const hd = V(0, this.f.info.eye[1] - .03, 0); hd.x = up.x + (o.chestQ.y * 0); const h = V(0, .28, .05).applyQuaternion(o.chestQ).add(up); const d = p.clone().sub(h), r = .205; if (d.lengthSq() < r * r) { if (d.z < .02) d.z = .02; d.setLength(r); p.copy(h).add(d); }
    const c = V(0, .02, -.01).applyQuaternion(o.chestQ).add(up), e = p.clone().sub(c); e.y *= .55; const R = .235; if (e.lengthSq() < R * R) { if (e.z < .05) e.z = .05; e.setLength(R); e.y /= .55; p.copy(c).add(e); }
  }
}
