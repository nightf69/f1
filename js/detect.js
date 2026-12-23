// Du squelette filmé aux gestes du jeu : coups, garde, esquives, bras qui marchent ou courent, tir à l'arc.
// Aucune image ici : seulement les points du corps.
// Repère local : le joueur regarde la caméra, donc +Z ; sa gauche est en +X ; +Y monte.
import { Traits } from './traits.js';
import { CLASSES } from './reseau.js';
const N = { nez: 0, oeilG: 2, oeilD: 5, orG: 7, orD: 8, epG: 11, epD: 12, coG: 13, coD: 14, poG: 15, poD: 16, inG: 19, inD: 20, haG: 23, haD: 24 };
/** Points utiles, dans l'ordre d'envoi du téléphone. */
export const UTILES = [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mil = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const len = a => Math.hypot(a[0], a[1], a[2]), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k, unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Filtre « One Euro » : lisse à l'arrêt, suit sans retard quand ça va vite. */
class Euro {
  constructor(min = 1.6, beta = .9, d = 1.2) { this.min = min; this.beta = beta; this.dc = d; this.x = null; this.v = 0; }
  static a(fc, dt) { const r = 2 * Math.PI * fc * dt; return r / (r + 1); }
  f(x, dt) { if (this.x === null) { this.x = x; return x; } const v = (x - this.x) / dt; this.v += (v - this.v) * Euro.a(this.dc, dt); this.x += (x - this.x) * Euro.a(this.min + this.beta * Math.abs(this.v), dt); return this.x; }
}
const euro3 = (...a) => { const e = [0, 1, 2].map(() => new Euro(...a)); return (p, dt) => p.map((x, i) => e[i].f(x, dt)); };

export class Detect {
  /** on(evt, data) : 'coup' {side,type,zone,force}, 'bras' (les deux bras levés), 'pas', 'lache' (flèche partie). */
  constructor(on = () => {}, reseau = null) {
    this.reseau = reseau; this.traits = new Traits();
    this.on = on; this.track = { ok: false, x: 0, duck: 0, pitch: 0, yaw: 0, roll: 0, hp: 0, hy: 0, hr: 0, arm: { L: null, R: null } }; this.garde = 0; this.x = 0; this.bas = 0; this.sens = 1; this.seuil = { deux: .55, seul: .97, relache: .6, croise: .3 }; this.lead = 'L'; this.reset();
  }
  reset() { this.F = {}; this.traits.vider(); this.pr = { L: null, R: null }; this.libre = { L: true, R: true }; this.t = 0; this.n0 = null; this.der = { L: -9, R: -9 }; this.vu = 0; this.levesT = 0; this.gardeT = 0; this.presence = 0; this.marche = { v: 0, cad: 0, amp: 0, ph: 0, m: null, sg: 0, tz: -9, demi: .5, pic: 0, n: 0, lent: 0 }; this.recul = { actif: false, t: 0, non: 0 }; this.arc = { actif: false, t: 0, tension: 0, pitch: 0, cote: null, quitte: 0 }; this.vire = 0; }
  filtre(k, p, dt, ...a) { return (this.F[k] || (this.F[k] = euro3(...a)))(p, dt); }

  /** wl : points 3D en mètres ; lm : points dans l'image (0..1) ; asp : largeur / hauteur ; t : secondes. */
  lire(wl, lm, asp, t) {
    const dt = clamp(t - this.t, .008, .12); this.t = t; this.pas = lerp(this.pas || .033, dt, .08); const T = this.track; if (!wl || !lm) { this.presence = Math.max(0, this.presence - dt * 4); this.recul.actif = false; this.recul.t = 0; if (this.presence <= 0) { T.ok = false; this.marche.v = 0; this.arc.actif = false; } this.cadre = 'personne'; return; }
    const P = i => [wl[i].x, -wl[i].y, -wl[i].z], I = i => [lm[i].x * asp, lm[i].y], vis = i => lm[i].visibility ?? 1; const vuB = Math.min(vis(N.epG), vis(N.epD)), vuH = Math.min(vis(N.haG), vis(N.haD));
    if (vuB < .4) { this.recul.actif = false; this.recul.t = 0; this.presence = Math.max(0, this.presence - dt * 4); if (this.presence <= 0) T.ok = false; this.cadre = 'personne'; return; } this.presence = Math.min(1, this.presence + dt * 5);

    // ---- cadrage : échelle du corps dans l'image, position de repos
    const eG = I(N.epG), eD = I(N.epD), hG = I(N.haG), hD = I(N.haD), ms = [(eG[0] + eD[0]) / 2, (eG[1] + eD[1]) / 2], mh = [(hG[0] + hD[0]) / 2, (hG[1] + hD[1]) / 2], tor = Math.hypot(ms[0] - mh[0], ms[1] - mh[1]), lar = Math.hypot(eG[0] - eD[0], eG[1] - eD[1]), nz = I(N.nez), ec = Math.max(lar, vuH > .5 ? tor * .68 : 0);
    this.ech = this.ech ? lerp(this.ech, ec, 1 - Math.exp(-dt * (ec > this.ech ? 2.5 : .5))) : ec; const S = this.ech;
    this.cadre = nz[1] < .02 ? 'tete' : S > .36 ? 'pres' : S < .07 ? 'loin' : vuH < .45 && mh[1] > .98 ? 'hanches' : 'bon';
    const tete = [lerp(ms[0], nz[0], .8), lerp(ms[1], nz[1], .5)]; if (!this.n0) this.n0 = { x: tete[0], y: tete[1] }; const rx = (tete[0] - this.n0.x) / S, ry = (tete[1] - this.n0.y) / S;
    const calme = Math.abs(rx) < .28 && Math.abs(ry) < .22; this.n0.x += (tete[0] - this.n0.x) * (1 - Math.exp(-dt / (calme ? 1.1 : 3.2))); this.n0.y += (tete[1] - this.n0.y) * (1 - Math.exp(-dt / (ry < 0 ? .9 : calme ? 2 : 6)));
    const xy = this.filtre('xy', [rx, ry, 0], dt, 2.2, .9); this.x = clamp(xy[0] / .62, -1.3, 1.3); this.bas = clamp((xy[1] - .10) / .62, 0, 1.3);

    // ---- buste et tête
    const sG = P(N.epG), sD = P(N.epD), aG = P(N.haG), aD = P(N.haD), v = sub(sG, sD), yaw = Math.atan2(-v[2], v[0]), roll = Math.atan2(v[1], Math.hypot(v[0], v[2])), up = sub(mil(sG, sD), mil(aG, aD)), pitch = Math.atan2(up[2], up[1]);
    const oG = P(N.orG), oD = P(N.orD), nez = P(N.nez), oc = mil(oG, oD), ev = sub(oG, oD), hy = Math.atan2(-ev[2], ev[0]), hr = Math.atan2(ev[1], Math.hypot(ev[0], ev[2])), nd = sub(nez, oc), hp = Math.atan2(-nd[1], Math.hypot(nd[0], nd[2])) - .18;
    const a = this.filtre('buste', [yaw, pitch, roll], dt, 1.4, .8), h = this.filtre('tete', [hp, hy, hr], dt, 1.3, .7); T.yaw = a[0]; T.pitch = clamp(a[1] * .8, -.3, .8); T.roll = a[2]; T.hp = h[0] * .7; T.hy = h[1] * .8; T.hr = h[2]; T.x = clamp(rx, -1.2, 1.2) * .42; this.chuteU = clamp(ry, 0, 1.3) * .68; T.duck = clamp(ry - .08, 0, 1.3) * .36; T.ok = this.presence > .3;

    // ---- bras : la direction vient de l'image, la profondeur des longueurs connues (la caméra seule la lit mal)
    const tr = this.traits.ajouter(lm, asp, t), bras = {}; for (const [s, e, c, p] of [['L', N.epG, N.coG, N.poG], ['R', N.epD, N.coD, N.poD]]) {
      const g = s === 'L' ? 1 : -1, q = tr[s], zE = -(wl[c].z - wl[e].z), zW = -(wl[p].z - wl[c].z), vu = Math.min(vis(c), vis(p));
      const seg = (x, y, z, L, seuil) => { const d2 = x * x + y * y, m = Math.sqrt(Math.max(0, L * L - d2)); return [x, y, .35 * z / .5 + .65 * (z > seuil ? m : -m * .6)]; };
      const u = this.filtre('u' + s, seg(g * (q[2] - q[0]), q[3] - q[1], zE, .58, -.05), dt, 3, 1.4), f = this.filtre('f' + s, seg(g * (q[4] - q[2]), q[5] - q[3], zW, .52, -.12), dt, 3.4, 1.8), W = [u[0] + f[0], u[1] + f[1], u[2] + f[2]], ext = len(W) / 1.1;
      T.arm[s] = { u: vec(unit(u)), f: vec(unit(f)), ext, w: clamp((vu - .25) / .35, 0, 1) }; bras[s] = { q, ext, vu, ima: I(p), imc: I(c), ime: I(e) };
    }
    this.gestes(bras, nez, oc, dt, t, S, nz); this.marcher(bras, wl, dt, t, S); this.tirer(bras, dt, t, S, nz); this.coups(bras, t); this.bras = bras;
  }
  gestes(b, nez, oc, dt, t, S, nz) {
    // garde : les deux poings près du visage, dans l'image
    const pres = s => { const d = [b[s].ima[0] - nz[0], b[s].ima[1] - nz[1]]; return Math.abs(d[0]) < S * .82 && d[1] > -S * .55 && d[1] < S * .78 ? 1 : 0; }, g = pres('L') * pres('R') ; this.garde = lerp(this.garde, g, 1 - Math.exp(-dt * (g ? 16 : 11))); this.gardeT = g ? this.gardeT + dt : 0;
    const haut = s => b[s].ima[1] < nz[1] - S * .55 && b[s].imc[1] < b[s].ime[1]; this.levesT = haut('L') && haut('R') ? this.levesT + dt : 0; if (this.levesT > .55 && !this.leve) { this.leve = true; this.on('bras'); } if (!this.levesT) this.leve = false;
    this.reculer(b, dt);
  }
  /** Recul : les deux bras écartés du corps, mains sous les épaules. Tout se lit de face, là où la caméra voit bien.
      En marchant, les mains restent devant les cuisses ; en garde et à l'arc, une main au moins est au visage. */
  reculer(b, dt) {
    const R = this.recul, k = R.actif ? .8 : 1, ouvert = s => { const q = b[s].q, x = q[4] - q[0], y = q[5] - q[1]; return b[s].vu > .25 && x > .46 * k && q[2] - q[0] > .17 * k && x > q[2] - q[0] && y < .12 && x > -y * .48 * k; };
    R.leve = this.levesT ? .7 : Math.max(0, (R.leve || 0) - dt); /* bras qui redescendent après l'onde */ const oui = ouvert('L') && ouvert('R') && !this.arc.actif && !R.leve && this.garde < .5; R.t = oui ? R.t + dt : 0; R.non = oui ? 0 : R.non + dt; if (R.t > .22) R.actif = true; else if (R.non > .1) R.actif = false;
  }

  /** Bras qui balancent : l'un avance pendant que l'autre recule. La cadence donne la marche ou la course. */
  marcher(b, wl, dt, t, S) {
    const M = this.marche, h = (s, e, p) => (b[s].ime[1] - b[s].ima[1]) / S + -(wl[p].z - wl[e].z) * 1.3, bas = s => b[s].ima[1] > b[s].ime[1] - S * .12, vu = Math.min(b.L.vu, b.R.vu) > .3, m = h('L', N.epG, N.poG) - h('R', N.epD, N.poD);
    if (M.m === null) M.m = m; M.m += (m - M.m) * (1 - Math.exp(-dt / .6)); const x = m - M.m, libre = vu && bas('L') && bas('R') && this.garde < .45 && !this.arc.actif && !this.recul.actif; M.x = x; M.pic = Math.max(M.pic, Math.abs(x)); const seuil = clamp(M.amp * .22, .07, .16), sg = x > seuil ? 1 : x < -seuil ? -1 : 0;
    if (sg && sg !== M.sg) { const d = t - M.tz; if (M.sg) { if (d > .13 && d < 1.0 && M.pic > .15 && libre) { M.demi = M.n ? lerp(M.demi, d, .45) : d; M.amp = M.n ? lerp(M.amp, M.pic, .5) : M.pic; M.n++; this.on('pas', { n: M.n }); } else M.n = 0; } M.sg = sg; M.tz = t; M.pic = 0; M.ph = sg > 0 ? .25 : .75; }
    else M.ph0 = Math.min(.62, (t - M.tz) / Math.max(.2, M.demi) * .5);
    const actif = libre && M.n >= 1 && t - M.tz < Math.max(.5, M.demi * 1.6); if (!actif && t - M.tz > .9) M.n = 0; const plie = s => { const q = b[s].q, u = [q[2] - q[0], q[3] - q[1]], f = [q[4] - q[2], q[5] - q[3]]; return Math.hypot(...f) < .30 || f[1] > .05 ? 1 : 0; }; M.plie = lerp(M.plie || 0, (plie('L') + plie('R')) / 2, 1 - Math.exp(-dt * 3)); M.cad = actif ? 1 / M.demi : 0; const c = M.n < 2 ? Math.min(1.6, M.cad) : M.cad + M.plie * .35, but = !actif ? 0 : c < 2.35 ? clamp(.5 + c * 1.12, 1.4, 3) : clamp(3 + (c - 2.35) * 3.2, 3, 5.6); M.v += (but - M.v) * (1 - Math.exp(-dt * (but > M.v ? 5 : 9))); if (M.v < .05) M.v = 0; M.actif = actif;
    const l = Math.abs(this.x) > .2 ? this.x - Math.sign(this.x) * .2 : 0; this.vire += (l - this.vire) * (1 - Math.exp(-dt * 4));
  }
  get phase() { return (this.marche.ph + (this.marche.ph0 || 0)) % 1; }
  /** Arc : un bras tendu devant, l'autre main à la joue, les deux coudes à hauteur d'épaule (en garde ils pendent).
      La main qui quitte la joue lâche la flèche. dy, dx : ce que le bras a bougé depuis qu'il est en place, en radians. */
  tirer(b, dt, t, S, nz) {
    const A = this.arc, joue = s => Math.hypot(b[s].ima[0] - nz[0], (b[s].ima[1] - nz[1] - S * .1) * .9) / S, coude = s => (b[s].ime[1] - b[s].imc[1]) / S, droit = s => { const e = this.track.arm[s]; return e.u.x * e.f.x + e.u.y * e.f.y + e.u.z * e.f.z; }, haut = s => Math.asin(clamp((this.track.arm[s].u.y + this.track.arm[s].f.y) / 2, -1, 1)), lat = s => (b[s].ima[0] - (b.L.ime[0] + b.R.ime[0]) / 2) / S;
    const pose = s => { const o = s === 'L' ? 'R' : 'L'; return Math.min(b[s].vu, b[o].vu) > .2 && coude(o) > -.06 && coude(s) > (coude(o) > .12 ? -.54 : -.32) && joue(o) < .8 && b[o].ima[1] > nz[1] - S * .5 && b[s].ext > .5 && joue(s) - joue(o) + .6 * (droit(s) - droit(o)) > .04; };
    if (!A.actif) { const s = pose('L') ? 'L' : pose('R') ? 'R' : null; A.t = s && s === A.cote ? A.t + dt : Math.min(0, A.t + dt); A.cote = s; if (A.t > .20 && this.levesT < .1) Object.assign(A, { actif: true, tension: 0, quitte: 0, perdu: 0, dx: 0, dy: 0, y0: null, d0: t, c0: coude(s), base: joue(s === 'L' ? 'R' : 'L') - .8 * coude(s === 'L' ? 'R' : 'L') }); return; }
    const s = A.cote, o = s === 'L' ? 'R' : 'L', tendu = b[s].ext > .42 && coude(s) > Math.min(-.46, A.c0 - .14) && b[s].vu > .12, m = joue(o) - .8 * coude(o), vm = (m - (A.m ?? m)) / dt; A.m = m;
    if (tendu) { const y = haut(s), x = lat(s); if (t - A.d0 < .3 || A.y0 === null) { A.y0 = A.y0 === null ? y : lerp(A.y0, y, .25); A.x0 = A.x0 === null || t === A.d0 ? x : lerp(A.x0 ?? x, x, .25); } const k = 1 - Math.exp(-dt * 8); A.dy += ((y - A.y0) * .5 - A.dy) * k; A.dx += ((x - A.x0) * .55 - A.dx) * k; }
    A.vif = Math.max(vm, (A.vif || 0) - dt * 12); const loin = m > A.base + .2 && (A.vif > 1.2 || m > A.base + .5); if (!loin) A.base = lerp(A.base, m, 1 - Math.exp(-dt * 4));
    if (!tendu) { A.perdu += dt; if (A.perdu > .1) this.finArc(A.tension > .6, t); } else A.perdu = 0;
    if (!A.actif) return; if (loin) { A.quitte += dt; if (A.quitte > .028) this.finArc(A.tension > .2, t); } else { A.quitte = 0; A.tension = Math.min(1, A.tension + dt / .7); }
  }
  finArc(tire, t = 0) { const A = this.arc, k = A.tension; A.actif = false; A.t = -.3; A.cote = null; A.m = null; A.finT = t; if (tire) this.on('lache', { tension: k }); A.tension = 0; }

  /** Un coup est déclaré quand le réseau en est sûr, ou d'accord avec lui-même sur deux images. Caméra lente : seuils plus bas. */
  coups(b, t) {
    if (!this.reseau || this.traits.h.length < 3 || this.arc.actif || this.recul.t > .1 || (this.marche.actif && this.marche.n > 1) || t - (this.arc.finT || -9) < .35) return;
    for (const s of ['L', 'R']) {
      const p = this.reseau.lire(this.traits.vecteur(s)), av = this.pr[s]; this.pr[s] = p; if (b[s].vu < .25) continue; if (!this.libre[s]) { if (p[0] > this.seuil.relache && t - this.der[s] > .16) this.libre[s] = true; continue; }
      if (t - this.der[s] < .20 || this.levesT > .1) continue; let k = 0, v = 0; for (let i = 1; i < 5; i++) { const x = av ? (p[i] + av[i]) / 2 : p[i] / 2; if (x > v) { v = x; k = i; } } const q = this.seuil, lent = q.fixe ? 0 : clamp((this.pas - .042) / .024, 0, 1), deux = lerp(q.deux, .35, lent), seul = lerp(q.seul, .70, lent), o1 = t - this.der[s === 'L' ? 'R' : 'L'] < .34 ? q.croise : 0; let sur = v * this.sens > deux + o1 && p[k] > .5; if (!sur) for (let i = 1; i < 5; i++) if (p[i] * this.sens > seul + o1 * .5) { sur = true; k = i; } if (!sur) continue;
      const o = this.traits, c = o.h[o.h.length - 1][s], a = o.avant(s, .10), L = q => Math.hypot(q[2] - q[0], q[3] - q[1]) + Math.hypot(q[4] - q[2], q[5] - q[3]), vit = Math.hypot(c[4] - a[4], c[5] - a[5], 1.3 * (L(c) - L(a))) / .10, force = clamp(.62 + vit * .105, .7, 1.4), type = CLASSES[k]; this.der[s] = t; this.libre[s] = false; this.vit = vit;
      const zone = type === 'droit-corps' || (type === 'crochet' && c[5] - this.chuteU < -.14) ? 'corps' : 'tete'; this.on('coup', { side: s, type: type.startsWith('droit') ? (s === this.lead ? 'jab' : 'direct') : type, zone, force, vit });
    }
  }
}
const vec = a => ({ x: a[0], y: a[1], z: a[2], isV: true });
