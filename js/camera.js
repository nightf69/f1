// La caméra de jeu : derrière le héros en marche, à l'épaule en combat, collée à la corde pour tirer.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
export const ecart = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const devant = (y, o = V()) => o.set(Math.sin(y), 0, Math.cos(y)), droite = (y, o = V()) => o.set(-Math.cos(y), 0, Math.sin(y));

export class Cadre {
  constructor(cam, C, M) { this.cam = cam; this.C = C; this.M = M; this.p = V(0, 2, 70); this.c = V(0, 1.3, 62); this.f = 46; this.t = 0; this.mode = 'titre'; this.yaw = Math.PI; this.pitch = 0; this.libre = 0; this.recul = 1; this.ec = 0; }
  aller(m, sec = false) { if (this.mode === m && !sec) return; this.mode = m; this.t = 0; this.sec = sec; this.cote = Math.random() < .5 ? -1 : 1; }
  /** Mouvement de souris, en radians. */
  tourner(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -.95, .85); this.libre = 1.6; }
  update(dt) {
    this.t += dt; const C = this.C, P = C.P, t = this.t, h = V().copy(P.pos), E = C.cible; let m = this.mode, p, c, f = 48, k = 8, kc = 10, mur = true; this.libre = Math.max(0, this.libre - dt);
    if (m === 'jeu') m = P.arcT > .5 ? 'arc' : C.enCombat ? 'combat' : 'marche'; const marche = clamp(C.vP / 5, 0, 1);
    if (m === 'marche') {
      if (!this.libre) { this.yaw += ecart(this.yaw, P.yaw) * (1 - Math.exp(-(C.entree.filme ? 2.6 : 1.1 + marche * 1.2) * dt * (Math.abs(C.vP) > .3 ? 1 : .15))); this.pitch = lerp(this.pitch, 0, 1 - Math.exp(-1.2 * dt)); }
      const d = devant(this.yaw), r = droite(this.yaw), L = 3.0 + marche * .55; p = h.clone().addScaledVector(d, -L * Math.cos(this.pitch * .9)).addScaledVector(r, .42); p.y += 1.78 - Math.sin(this.pitch) * L * .9; c = h.clone().addScaledVector(d, 2.6).addScaledVector(r, .30); c.y += 1.38 + this.pitch * 2.2; f = 50 + marche * 6; k = 9;
    } else if (m === 'combat') { // l'épaule droite, assez loin pour voir ceux qui tournent autour
      const y = E ? Math.atan2(E.A.pos.x - h.x, E.A.pos.z - h.z) : P.yaw; this.yaw += ecart(this.yaw, y) * (1 - Math.exp(-4.2 * dt)); this.pitch = lerp(this.pitch, 0, 1 - Math.exp(-3 * dt)); const d = devant(this.yaw), r = droite(this.yaw), n = Math.min(3, C.autour), hp = P.f.headCenter(V()), lx = (hp.x - h.x) * r.x + (hp.z - h.z) * r.z, dist = E ? Math.hypot(E.A.pos.x - h.x, E.A.pos.z - h.z) : 2; this.ec = lerp(this.ec, n, 1 - Math.exp(-1.5 * dt));
      p = h.clone().addScaledVector(d, -1.62 - .30 * this.ec).addScaledVector(r, 1.46 + .08 * this.ec + lx * .35); p.y += 1.92 + .08 * this.ec + (hp.y - h.y - 1.68) * .45; c = h.clone().addScaledVector(d, Math.min(3, dist)).addScaledVector(r, -.02 + lx * .12); c.y += E ? lerp(1.18, E.A.f.taille * .70, .6) : 1.2; f = 46 + this.ec * 2.2; const co = P.p ? P.p.k : 0; f -= co * 1.6; p.addScaledVector(d, co * .07); k = 7;
    } else if (m === 'arc') {
      const v = P.visee, y = P.yaw + v.yaw, d = devant(y), r = droite(y), cp = Math.cos(v.pitch), dir = V(d.x * cp, Math.sin(v.pitch), d.z * cp); this.yaw = y; this.pitch = v.pitch; const o = h.clone().addScaledVector(r, .68); o.y += 1.76; p = o.clone().addScaledVector(dir, -1.55 + P.tension * .25); c = o.clone().addScaledVector(dir, 12); f = lerp(48, 36, P.tension); k = 16; kc = 24;
    } else if (m === 'sol') { const B = C.corps || P, o = devant(B.yaw), d = droite(B.yaw).multiplyScalar(this.cote); p = B.pos.clone().addScaledVector(o, .7).add(d.multiplyScalar(2.1)); p.y += .75 + t * .05; c = B.pos.clone().addScaledVector(o, -.5); c.y += .35; f = 46; k = 5; }
    else if (m === 'chute') { const o = devant(P.yaw), d = droite(P.yaw); p = h.clone().addScaledVector(o, -2.0).addScaledVector(d, .7); p.y += .62; c = (E ? E.A.pos.clone() : h.clone().addScaledVector(o, 2)); c.y += 1.05; f = 54; k = 4; }
    else if (m === 'chef') { const B = C.boss?.A || P, o = devant(B.yaw), d = droite(B.yaw), u = clamp(t / 4, 0, 1); p = B.pos.clone().addScaledVector(o, lerp(3.4, 1.55, u)).addScaledVector(d, lerp(1.1, .35, u)); p.y += lerp(.7, 1.75, u); c = B.pos.clone(); c.y += lerp(1.5, 1.92, u); f = lerp(46, 34, u); k = 30; }
    else if (m === 'victoire') { const o = devant(P.yaw + .5 - t * .10), a = clamp(t / 5, 0, 1); p = h.clone().addScaledVector(o, lerp(2.5, 3.4, a)); p.y += lerp(1.35, 1.0, a); c = h.clone(); c.y += 1.35; f = 42; k = 3; }
    else if (m === 'don') { const y = P.yaw + (C.mg.montre === 'bouclier' ? 1.02 : .50) - t * .045, o = devant(y), d = droite(y); p = h.clone().addScaledVector(o, 3.5); p.y += 1.18; c = h.clone().addScaledVector(d, .95 * Math.min(1, this.cam.aspect / 1.6)); c.y += C.mg.montre === 'bouclier' ? 1.22 : 1.52; f = 44; k = 3; } // le texte est à gauche, le héros à droite
    else if (m === 'calibrage') { const o = devant(P.yaw), d = droite(P.yaw); p = h.clone().addScaledVector(o, 2.9).addScaledVector(d, -.9); p.y += 1.45; c = h.clone().addScaledVector(d, this.cam.aspect < 1 ? 0 : .20); c.y += this.cam.aspect < 1 ? .45 : .98; f = 44; k = 4; }
    else { const a = Math.sin(t * .11) * .10; const o = devant(P.yaw + .62 + a), d = droite(P.yaw + .62 + a); p = h.clone().addScaledVector(o, 2.55); p.y += 1.22; c = h.clone().addScaledVector(d, .92 * Math.min(1, this.cam.aspect / 1.6)); c.y += this.cam.aspect < 1 ? .62 : 1.30; f = 40; k = 3; }
    const as = this.cam.aspect; if (as < 1.3) f = Math.min(80, 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.3 / as) * 180 / Math.PI);
    // un mur derrière : la caméra se rapproche au lieu de le traverser
    const piv = h.clone(); piv.y += m === 'sol' || m === 'chute' ? .5 : 1.55; const D = V().copy(p).sub(piv), L = D.length(), n = Math.ceil(L / .14); let s = 1; for (let i = 1; i <= n; i++) { const q = i / n; if (this.M.plein(piv.x + D.x * q, piv.y + D.y * q, piv.z + D.z * q, .16)) { s = Math.max(.12, (i - 1.6) / n); break; } } this.recul = s < this.recul ? lerp(this.recul, s, 1 - Math.exp(-20 * dt)) : lerp(this.recul, s, 1 - Math.exp(-3 * dt)); if (m !== 'titre' && m !== 'chef') p.copy(piv).addScaledVector(D, Math.min(1, this.recul));
    if (this.sec) { this.sec = false; this.p.copy(p); this.c.copy(c); this.f = f; this.recul = s; } const e = 1 - Math.exp(-k * dt); this.p.lerp(p, e); this.c.lerp(c, 1 - Math.exp(-kc * dt)); this.f = lerp(this.f, f, 1 - Math.exp(-7 * dt)); const y0 = this.M.hauteur(this.p.x, this.p.z) + .22; if (this.p.y < y0) this.p.y = y0;
    const cam = this.cam; cam.position.copy(this.p); cam.lookAt(this.c); if (Math.abs(cam.fov - this.f) > .01) { cam.fov = this.f; cam.updateProjectionMatrix(); } this.foyer = m === 'arc' ? 30 : m === 'combat' ? (E ? E.A.pos.distanceTo(this.p) + 1.5 : 5) : m === 'marche' ? 14 : Math.max(1.5, this.c.distanceTo(this.p));
  }
}
