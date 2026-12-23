// L'arc, les flèches et la demi-cape du héros. Tout est construit ici, sans modèle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { habiller } from './perso.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const teinter = (g, c) => { const n = g.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

/** Flèche de 74 cm, pointe vers +Z, encoche à l'origine. */
export function formeFleche() {
  const L = .74, G = [teinter(new THREE.CylinderGeometry(.0042, .0042, L, 6).rotateX(Math.PI / 2).translate(0, 0, L / 2), 0x9c7a4c), teinter(new THREE.ConeGeometry(.011, .05, 4).rotateX(Math.PI / 2).translate(0, 0, L + .02), 0x8d9199)];
  for (let i = 0; i < 3; i++) { const s = new THREE.Shape(); s.moveTo(0, .02); s.lineTo(.022, .035); s.lineTo(.020, .10); s.lineTo(0, .13); G.push(teinter(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).rotateZ(i * 2.094 + .5), i ? 0xe4ddcc : 0xa81d16)); } return mergeGeometries(G);
}
let FL = null; const flecheG = () => FL || (FL = formeFleche()), matF = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide });

export class Arc {
  /** L'arc d'un personnage : dans le dos au repos, dans la main gauche au tir. */
  constructor(A, scene, { dos = true, couleur = 0x4a2a16 } = {}) {
    this.A = A; this.dos = dos; this.g = new THREE.Group(); scene.add(this.g); this.N = 30; this.M = 7; const n = (this.N + 1) * this.M, g = this.geo = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const c = new Float32Array(n * 3), k0 = new THREE.Color(couleur), k1 = new THREE.Color(0x14100d);
    for (let i = 0; i <= this.N; i++) for (let j = 0; j < this.M; j++) { const t = Math.abs(i / this.N * 2 - 1), k = t < .11 || t > .95 ? k1 : k0; c.set([k.r, k.g, k.b], (i * this.M + j) * 3); if (i < this.N) { const a = i * this.M + j, b = i * this.M + (j + 1) % this.M; I.push(a, b, a + this.M, b, b + this.M, a + this.M); } } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(I);
    this.bois = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, side: THREE.DoubleSide })); this.bois.castShadow = true; this.bois.frustumCulled = false; this.corde = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0018, .0018, 1, 4).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: .9 })); m.frustumCulled = false; return m; }); this.f = new THREE.Mesh(flecheG(), matF); this.f.castShadow = true; this.f.visible = false; this.g.add(this.bois, ...this.corde, this.f); this.k = -1; this.main = 0; this.courber(0);
  }
  bout(t, k) { const a = Math.abs(t); return [t * .66 * (1 - .09 * k), -.015 - .15 * a * a * (1 + 1.0 * k) + .075 * ss(.74, 1, a) * (1 - .3 * k)]; }
  courber(k) { if (Math.abs(k - this.k) < .004) return; this.k = k; const p = this.geo.attributes.position; for (let i = 0; i <= this.N; i++) { const t = i / this.N * 2 - 1, [y, z] = this.bout(t, k), r = lerp(.0145, .0065, Math.pow(Math.abs(t), .8)) * (Math.abs(t) < .11 ? 1.15 : 1); for (let j = 0; j < this.M; j++) { const a = j / this.M * Math.PI * 2; p.setXYZ(i * this.M + j, Math.cos(a) * r * 1.25, y, z + Math.sin(a) * r * .8); } } p.needsUpdate = true; this.geo.computeVertexNormals(); }
  maj(encoche = true) {
    const A = this.A, f = A.f, w = A.arc, enMain = w > .35; const g = this.g, q = this._q || (this._q = new THREE.Quaternion()), m = this._m || (this._m = new THREE.Matrix4()); let nock;
    if (enMain || !this.dos) {
      const G = f.glove('L', this._a || (this._a = V())), D = f.glove('R', this._b || (this._b = V())), z = V().copy(G).sub(D); if (w < .35) z.set(Math.sin(A.yaw), -.6, Math.cos(A.yaw)); const L = z.length(); z.normalize(); const up = V(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = V().crossVectors(up, z); m.makeBasis(x, up, z); g.quaternion.setFromRotationMatrix(m); g.position.copy(G).addScaledVector(z, .012); const k = clamp(A.tension, 0, 1) * (1 - A.recul) * w; this.courber(k); nock = w > .6 && A.tension > .02 && A.recul < .5 ? -Math.max(.17, L - .02) : null;
    } else { // rangé le long du carquois, corde vers l'intérieur
      if (!this._dq) { const [u, v] = f.info.carquois.map(a => V(...a)), y = v.clone().sub(u).normalize(), n = V(0, 0, -1); n.addScaledVector(y, -n.dot(y)).normalize(); const z = V().crossVectors(n, y); if (z.x > 0) z.negate(); this._dq = new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(V().crossVectors(y, z), y, z)); this._dp = u.lerp(v, .52).addScaledVector(z, .085).addScaledVector(n, .035).sub(f.b.spine02.rp); }
      const b = f.b.spine02, M4 = f.group.matrixWorld; g.quaternion.setFromRotationMatrix(M4).multiply(b.D).multiply(this._dq); g.position.copy(this._dp).applyQuaternion(b.D).add(b.p).applyMatrix4(M4); this.courber(0); nock = null;
    }
    const [y1, z1] = this.bout(1, this.k), zc = nock ?? z1; this.corde.forEach((c, i) => { const s = i ? -1 : 1; c.position.set(0, 0, zc); const dy = y1 * s, dz = z1 - zc, l = Math.hypot(dy, dz); c.scale.set(1, l, 1); c.rotation.set(Math.atan2(dz, dy), 0, 0); }); this.f.visible = nock !== null && encoche; if (nock !== null) this.f.position.set(.012, .012, nock);
  }
  retirer() { this.g.removeFromParent(); }
}

const NF = 48;
export class Fleches {
  constructor(R, monde) {
    this.R = R; this.M = monde; this.m = new THREE.InstancedMesh(flecheG(), matF, NF); this.m.frustumCulled = false; this.m.castShadow = true; R.scene.add(this.m); this.L = Array.from({ length: NF }, () => ({ etat: 0, p: V(), v: V(), q: new THREE.Quaternion(), t: 0 })); this.i = 0; this.D = new THREE.Object3D();
    this.tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(.006, .001, 1, 5).rotateX(-Math.PI / 2).translate(0, 0, -.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.25, .9), transparent: true, opacity: .34, blending: THREE.AdditiveBlending, depthWrite: false }), NF); this.tr.frustumCulled = false; R.scene.add(this.tr); this.maj(0, () => null);
  }
  tirer(p, dir, vit, opt) { const f = this.L[this.i = (this.i + 1) % NF]; f.etat = 1; f.t = 0; f.p.copy(p); f.v.copy(dir).multiplyScalar(vit); f.o = opt; f.colle = null; f.q.setFromUnitVectors(V(0, 0, 1), dir.clone().normalize()); return f; }
  /** touche(f, a, b) : rend le personnage atteint entre deux points, ou null. */
  maj(dt, touche) {
    const D = this.D, a = this._a || (this._a = V()); this.L.forEach((f, i) => {
      if (f.etat === 1) {
        f.t += dt; a.copy(f.p); f.v.y -= (f.o.g ?? 3.2) * dt; f.p.addScaledVector(f.v, dt); f.q.setFromUnitVectors(V(0, 0, 1), V().copy(f.v).normalize()); const L = a.distanceTo(f.p), x = dt > 0 && touche(f, a, f.p);
        if (x) { if (x.os) { f.etat = 2; f.t = 0; f.colle = x.os; f.gr = x.gr; const inv = new THREE.Matrix4().copy(x.gr.matrixWorld).invert(); f.lp = x.p.clone().addScaledVector(V().copy(f.v).normalize(), -.52).applyMatrix4(inv).sub(x.os.p).applyQuaternion(x.os.D.clone().invert()); f.lq = x.os.D.clone().invert().multiply(new THREE.Quaternion().setFromRotationMatrix(inv)).multiply(f.q); } else f.etat = 0; }
        else if (dt > 0) { const n = Math.max(1, Math.ceil(L / .22)); for (let k = 1; k <= n; k++) { const p = V().lerpVectors(a, f.p, k / n); if (this.M.plein(p.x, p.y, p.z)) { f.etat = 2; f.t = 0; f.p.copy(p).addScaledVector(V().copy(f.v).normalize(), -.62); f.o.mur?.(p); break; } } if (f.t > 4) f.etat = 0; }
      } else if (f.etat === 2) { f.t += dt; if (f.colle) { f.p.copy(f.lp).applyQuaternion(f.colle.D).add(f.colle.p).applyMatrix4(f.gr.matrixWorld); f.q.setFromRotationMatrix(f.gr.matrixWorld).multiply(f.colle.D).multiply(f.lq); if (!f.gr.visible) f.etat = 0; } if (f.t > 14) f.etat = 0; }
      D.position.copy(f.p); D.quaternion.copy(f.q); D.scale.setScalar(f.etat ? 1 : 0); D.updateMatrix(); this.m.setMatrixAt(i, D.matrix); D.scale.set(1, 1, 1).multiplyScalar(f.etat === 1 ? 1 : 0); D.scale.z *= Math.min(2.6, f.t * 30); D.updateMatrix(); this.tr.setMatrixAt(i, D.matrix);
    }); this.m.instanceMatrix.needsUpdate = this.tr.instanceMatrix.needsUpdate = true;
  }
  vider() { for (const f of this.L) f.etat = 0; }
}

// ------------------------------------------------------------------ demi-cape
function tissuCape() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const x = c.getContext('2d'), w = 256, h = 384; x.fillStyle = '#4a0f10'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,170,150'},${Math.random() * .05})`; x.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 5); }
  x.strokeStyle = '#b89550'; x.lineWidth = 3; x.strokeRect(9, -20, w - 18, h + 9); x.lineWidth = 1.5; x.strokeRect(24, -20, w - 48, h - 6); x.lineWidth = 2; for (let i = 0; i < 26; i++) { const y = 8 + i * 13.4; for (const X of [16.5, w - 16.5]) { x.beginPath(); x.moveTo(X, y - 5); x.lineTo(X + 4.5, y); x.lineTo(X, y + 5); x.lineTo(X - 4.5, y); x.closePath(); x.stroke(); } } for (let i = 0; i < 17; i++) { const X = 24 + i * 13; x.beginPath(); x.moveTo(X, h - 24); x.lineTo(X + 4.5, h - 19); x.lineTo(X, h - 14); x.lineTo(X - 4.5, h - 19); x.closePath(); x.stroke(); }
  const g = x.createLinearGradient(0, h * .6, 0, h); g.addColorStop(0, 'rgba(40,28,18,0)'); g.addColorStop(1, 'rgba(40,28,18,.42)'); x.fillStyle = g; x.fillRect(0, 0, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export class Cape {
  /** Étoffe simulée : une grille de points reliés, accrochée à l'épaule gauche. */
  constructor(A, scene, monde) {
    this.A = A; this.M = monde; const nx = this.nx = 11, ny = this.ny = 13, n = nx * ny; this.p = Array.from({ length: n }, () => V()); this.q = this.p.map(() => V()); this.lg = .80; this.frais = true; const g = this.g = new THREE.BufferGeometry(), I = [], U = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { U.push(i / (nx - 1), 1 - j / (ny - 1)); if (i < nx - 1 && j < ny - 1) { const a = j * nx + i; I.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); } } g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.MeshStandardMaterial({ map: tissuCape(), roughness: .88, side: THREE.DoubleSide }); habiller(m, A.f.u, 'cape'); const o = this.o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scene.add(o);
    // ligne d'attache, posée sur la pèlerine : de la clavicule au milieu du dos, par-dessus l'épaule
    const c = [[.150, 1.578, .030], [.205, 1.570, -.012], [.222, 1.556, -.066], [.190, 1.556, -.118], [.130, 1.560, -.150], [.070, 1.560, -.168], [.015, 1.556, -.176]], cv = new THREE.CatmullRomCurve3(c.map(a => V(...a))); this.att = Array.from({ length: nx }, (_, i) => cv.getPointAt(i / (nx - 1))); this.lar = Array.from({ length: nx - 1 }, (_, i) => this.att[i].distanceTo(this.att[i + 1]));
  }
  ancre(i, out) { const f = this.A.f, b = f.b.spine01, s = f.b['shoulder01.L'], a = this.att[i], w = clamp((a.x - .12) / .12, 0, 1) * .5, x = V().copy(a).sub(b.rp).applyQuaternion(b.D).add(b.p), y = V().copy(a).sub(s.rp).applyQuaternion(s.D).add(s.p); return out.copy(x).lerp(y, w).applyMatrix4(f.group.matrixWorld); }
  carquois() { const f = this.A.f, b = f.b.spine02; return [...f.info.carquois.map(a => V(...a).sub(b.rp).applyQuaternion(b.D).add(b.p).applyMatrix4(f.group.matrixWorld)), .078]; }
  maj(dt) {
    if (!(dt > 0)) return; const { nx, ny, p, q } = this, f = this.A.f, dy = this.lg / (ny - 1), a = V(), d = V(), W = k => f.world(k, V()); const an = Array.from({ length: nx }, (_, i) => this.ancre(i, V())); const saut = this.frais || an[5].distanceTo(p[5]) > 1.2;
    if (saut) { this.frais = false; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p[k].copy(an[i]); p[k].y -= j * dy; q[k].copy(p[k]); } }
    // l'étoffe suit en partie le mouvement du buste : elle flotte sans partir à l'horizontale quand il pivote
    { const b = f.b.spine01, m = this._m || (this._m = new THREE.Matrix4()), o = this._o || (this._o = new THREE.Matrix4()); m.compose(V().copy(b.rp).applyQuaternion(b.D).negate().add(b.p), b.D, V(1, 1, 1)).premultiply(f.group.matrixWorld); if (!saut && this._av) { o.copy(this._av).invert().premultiply(m); for (let k = nx; k < p.length; k++) { const w = .80 - .34 * Math.floor(k / nx) / ny; a.copy(p[k]).applyMatrix4(o).sub(p[k]).multiplyScalar(w); p[k].add(a); q[k].add(a); } } this._av = (this._av || new THREE.Matrix4()).copy(m); }
    const caps = [[W('root').add(V(0, -.05, 0)), W('spine01'), .195], [W('upperarm01.L'), W('lowerarm01.L'), .092], [W('lowerarm01.L'), W('wrist.L'), .066], [W('upperleg01.L'), W('lowerleg01.L'), .135], [W('upperleg01.R'), W('lowerleg01.R'), .125], this.carquois()].map(([u, v, r]) => { const e = v.clone().sub(u); return [u, e, e.lengthSq(), r]; }), n = dt > .02 ? 3 : 2, h = Math.min(dt, .05) / n, t = performance.now() / 1000, dos = V(-Math.sin(this.A.yaw), 0, -Math.cos(this.A.yaw)), sol = this.M.hauteur(this.A.pos.x, this.A.pos.z);
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < nx; i++) { p[i].copy(q[i]).lerp(an[i], (s + 1) / n); }
      for (let k = nx; k < p.length; k++) { d.copy(p[k]).sub(q[k]).multiplyScalar(Math.exp(-2.6 * h)); if (d.lengthSq() > .0016) d.setLength(.04); q[k].copy(p[k]); p[k].add(d); p[k].y -= 9.2 * h * h; const w = .8 + .8 * Math.sin(t * 1.7 + k * .13) + .5 * Math.sin(t * 4.3 + k * .4); p[k].x += .22 * w * h * h; p[k].z += .16 * w * h * h; p[k].addScaledVector(dos, .7 * h * h); }
      for (let it = 0; it < 4; it++) {
        for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, u = p[k - nx]; d.copy(p[k]).sub(u); const l = d.length() || 1e-5, e = (l - dy) / l; if (j === 1) p[k].addScaledVector(d, -e); else { p[k].addScaledVector(d, -e * .55); u.addScaledVector(d, e * .45); } }
        for (let j = 1; j < ny; j++) { const el = 1 + .55 * j / ny; for (let i = 0; i < nx - 1; i++) { const u = p[j * nx + i], v = p[j * nx + i + 1]; d.copy(v).sub(u); const l = d.length() || 1e-5, L = this.lar[i] * el; if (l > L || l < L * .55) { const e = (l - (l > L ? L : L * .55)) / l * .5; u.addScaledVector(d, e); v.addScaledVector(d, -e); } } }
      }
      for (let k = nx; k < p.length; k++) { for (const [u, e, l2, r] of caps) { a.copy(p[k]).sub(u); const tt = clamp(a.dot(e) / l2, 0, 1); a.addScaledVector(e, -tt); const l = a.length(); if (l < r && l > 1e-4) p[k].addScaledVector(a, (r - l) / l); } if (p[k].y < sol + .03) p[k].y = sol + .03; }
    }
    for (let i = 0; i < nx; i++) q[i].copy(an[i]); const P = this.g.attributes.position; for (let k = 0; k < p.length; k++) P.setXYZ(k, p[k].x, p[k].y, p[k].z); P.needsUpdate = true; this.g.computeVertexNormals();
  }
}
