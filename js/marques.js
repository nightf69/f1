// Repères dessinés par-dessus la 3D : qui attaque, d'où vient la flèche, où l'arc vise.
import * as THREE from 'three';
const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, ROUGE = '#e23a2c', OR = '#e0b04a', VELIN = '#e9dfc8', BLEU = '#7cc8f2', VIOLET = '#b58cf0', OMBRE = '#14100dcc';
export class Marques {
  constructor(el, C, cam, net = 2) { this.el = el; this.net = net; this.plein = true; this.x = el.getContext('2d'); this.C = C; this.cam = cam; this.v = new THREE.Vector3(); this.f = []; this.k = 0; this.taille(); }
  taille() { this.d = Math.min(this.net, devicePixelRatio || 1); this.w = innerWidth; this.h = innerHeight; this.el.width = this.w * this.d; this.el.height = this.h * this.d; this.u = clamp(Math.min(this.w * .0112, this.h * .0195), 9, 30); }
  fleche(e, t) { this.f.push({ e, t, t0: t }); }
  /** Place à l'écran, et bord à viser si le point est hors champ. */
  place(p) {
    const v = this.v.copy(p), c = this.cam; v.applyMatrix4(c.matrixWorldInverse); const dos = v.z > -.1; v.applyMatrix4(c.projectionMatrix); let x = v.x, y = v.y; if (dos) { x = -x; y = -y; } const dehors = dos || Math.abs(x) > .96 || Math.abs(y) > .94;
    if (dehors) { const m = Math.max(Math.abs(x) / .90, Math.abs(y) / .72, 1e-3); x /= m; y /= m; } return { x: (x * .5 + .5) * this.w, y: (.5 - y * .5) * this.h, dehors, a: Math.atan2(-y * this.h, x * this.w) };
  }
  losange(x, y, r, k, c) { const g = this.x; this.plein = true; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * .72, y); g.lineTo(x, y + r); g.lineTo(x - r * .72, y); g.closePath(); g.fillStyle = OMBRE; g.fill(); g.save(); g.clip(); g.fillStyle = c; g.fillRect(x - r, y + r - 2 * r * k, 2 * r, 2 * r * k); g.restore(); g.lineWidth = Math.max(1.5, r * .16); g.strokeStyle = c; g.stroke(); }
  pointe(p, r, c, plein = true) { const g = this.x; this.plein = true; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * .6, r * .75); g.lineTo(-r * .25, 0); g.lineTo(-r * .6, -r * .75); g.closePath(); g.fillStyle = plein ? c : OMBRE; g.fill(); g.lineWidth = Math.max(1.5, r * .12); g.strokeStyle = plein ? OMBRE : c; g.stroke(); g.restore(); }
  dessiner(dt, filme) {
    const g = this.x, C = this.C, P = C.P, u = this.u; if (this.plein) { g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); this.plein = false; } if (C.mode !== 'jeu') { this.f.length = 0; return; }
    for (const e of C.E) {
      if (!e.vivant || e.etat === 'repos') { e.menace = 0; e.visee = 0; continue; } e.menace = Math.max(0, (e.menace || 0) - dt); e.visee = Math.max(0, (e.visee || 0) - dt); if (!e.A.p && !e.menace) e.menace = 0; const h = e.f.headCenter(this.t || (this.t = new THREE.Vector3())), y = h.y; h.y += .34; const p = this.place(h); h.y = y;
      if (e.menace > 0 && e.A.p) { const k = 1 - e.menace / (e.menace0 || 1); p.dehors ? this.pointe(p, u * 2.4, ROUGE) : this.losange(p.x, p.y, u * 1.5, k, ROUGE); }
      else if (e.visee > 0) p.dehors ? this.pointe(p, u * 1.9, e.S.mage ? VIOLET : OR) : this.losange(p.x, p.y, u * 1.2, 1 - e.visee / (e.visee0 || 1.75), e.S.mage ? VIOLET : OR); else if (p.dehors && e.etat === 'actif' && e.A.pos.distanceTo(P.pos) < 24) this.pointe(p, u * 1.3, VELIN, false);
    }
    // objectif de la quête : où il est, et à combien de mètres
    const o = this.objectif; if (o && !C.enCombat && P.arcT < .5) { const c = o.vu || o, d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z); if (d > 3.2) { const p = this.place(this.o2 = (this.o2 || new THREE.Vector3()).set(c.x, c.y + (o.vu ? .9 : 1.9), c.z)); if (p.dehors) { p.y = Math.max(p.y, u * 11); this.pointe(p, u * 1.7, BLEU); } /* sous le texte de la quête, en haut à droite */ else { this.losange(p.x, p.y, u * .95, 1, BLEU); g.font = `600 ${u * 1.7}px Grenze, serif`; g.textAlign = 'center'; g.lineWidth = u * .35; g.strokeStyle = OMBRE; g.strokeText(`${Math.round(d)} m`, p.x, p.y + u * 3); g.fillStyle = VELIN; g.fillText(`${Math.round(d)} m`, p.x, p.y + u * 3); } } }
    // flèche en vol : un cercle se referme sur le tireur, puis il est trop tard
    for (const f of this.f) { f.t -= dt; if (f.t < -.05 || !f.e.f) { f.fin = true; continue; } const p = this.place(f.e.f.headCenter(new THREE.Vector3())); if (p.dehors) this.pointe(p, u * 2.4, ROUGE); this.plein = true; g.beginPath(); g.arc(p.x, p.y, u * (1.2 + 5 * Math.max(0, f.t / f.t0)), 0, TAU); g.lineWidth = u * .28; g.strokeStyle = ROUGE; g.stroke(); } this.f = this.f.filter(f => !f.fin);
    // visée
    this.k += ((P.arcT ? 1 : 0) - this.k) * (1 - Math.exp(-14 * dt)); if (this.k < .03) return; this.plein = true; const cx = this.w / 2, cy = this.h / 2, t = P.tension; if (P.arcT) C.viser(this.cam, filme ? .13 : C.entree.aimant || .035); else C.verrou = null; const v = C.verrou; let x = cx, y = cy; if (v) { const p = this.place(v.p); x = p.x; y = p.y; }
    this.mx = this.mx === undefined ? x : this.mx + (x - this.mx) * (1 - Math.exp(-20 * dt)); this.my = this.my === undefined ? y : this.my + (y - this.my) * (1 - Math.exp(-20 * dt)); const c = v ? (v.tete ? OR : ROUGE) : VELIN, r = u * (4.6 - 2.6 * t); g.globalAlpha = this.k; g.lineCap = 'round';
    for (const [w, s] of [[u * .5, OMBRE], [u * .24, c]]) { g.lineWidth = w; g.strokeStyle = s; for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; g.beginPath(); g.arc(this.mx, this.my, r, a - .38, a + .38); g.stroke(); } g.beginPath(); g.arc(this.mx, this.my, u * .12, 0, TAU); g.stroke(); } g.globalAlpha = 1;
  }
}
