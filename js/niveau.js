// Le parcours : scènes, vagues d'adversaires, tonneaux, vivres, herses et points de reprise.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// z : ligne qui lance la scène. mur : limite tant qu'elle n'est pas gagnée. point : reprise [x, z]. vagues : [sorte, x, z, options].
export const SCENES = [
  { nom: 'Le bois', z: 97, mur: 79, point: [-1.7, 100], aide: 'marche', vagues: [[['brigand', 2.1, 82.4, { alerte: 9.5 }], ['brigand', 4.9, 81.2, { alerte: 9.5 }]]] },
  { nom: 'Le camp', z: 75, mur: 50, point: [4.8, 76.5], aide: 'enchainer', vagues: [[['brigand', 2.6, 60.6, { alerte: 9 }], ['brigand', -.9, 63.4, { alerte: 9 }], ['brigand', 5.4, 57.6, { alerte: 9 }]]] },
  { nom: 'Le pont', z: 47, mur: 19.5, point: [.6, 48.5], aide: 'colosse', vagues: [[['colosse', 0, 27, { alerte: 11 }], ['brigand', -1.4, 22.5, { alerte: 16 }]], [['brigand', 1.3, 19, {}], ['brigand', -1.3, 18.4, {}]]] },
  { nom: 'La porte', z: 25, mur: 13.2, point: [0, 27], herse: 0, aide: 'arc', vagues: [[['archer', -2.775, 10.9, { haut: 7.75 }], ['archer', 2.775, 10.9, { haut: 7.75 }]]] },
  { nom: 'La rue basse', z: 1.5, mur: -26, point: [0, 4.5], ferme: 0, vagues: [[['brigand', -4.2, -10.2, { alerte: 12 }], ['brigand', 2.4, -12.1, { alerte: 12 }]], [['brigand', -4.4, -17.4, {}], ['brigand', 1.6, -19.6, {}], ['archer', -1.6, -24, {}]]] },
  { nom: 'La rue haute', z: -29, mur: -49, point: [-.8, -27.5], vagues: [[['brigand', 3.6, -35.7, { alerte: 12 }], ['colosse', .6, -40, { alerte: 12 }], ['brigand', -2.4, -37.8, { alerte: 12 }]], [['brigand', 4.4, -47.7, {}], ['brigand', -2, -45.8, {}]]] },
  { nom: 'La place', z: -54, mur: -83, point: [0, -52.5], vagues: [[['brigand', -4.5, -66, { alerte: 13 }], ['brigand', 4.6, -66.5, { alerte: 13 }], ['brigand', 0, -63, { alerte: 13 }]], [['brigand', -13, -61, {}], ['brigand', 13, -62, {}], ['archer', 8, -76, {}], ['archer', -8, -77, {}]], [['colosse', 0, -78, {}], ['brigand', -11, -72, {}], ['brigand', 11, -72, {}]]] },
  { nom: 'Les marches', z: -84, mur: -98.4, point: [0, -83], herse: 1, vagues: [[['archer', -3.4, -97.4, {}], ['archer', 3.4, -97.4, {}], ['brigand', -1.5, -95, { alerte: 10 }], ['brigand', 1.5, -95, { alerte: 10 }]]] },
  { nom: 'La cour', z: -106, mur: -131, point: [0, -104.5], ferme: 1, chef: true, vagues: [[['chef', 0, -120, { boss: true, alerte: 13, yaw: 0 }]]] } ];
const OBJETS = [['t', -2.9, 90.2], ['t', -3.6, 89.5], ['c', 7.4, 87.2], ['t', 7.6, 60.2, 1], ['t', 8.3, 60.9], ['c', 7.5, 66.8], ['c', 8.4, 66.2, 1], ['t', -1.6, 57.2], ['t', 4.2, 47.4, 1], ['c', 3.5, 46.7], ['t', -4.4, 16.6, 1], ['c', -3.7, 16.1], ['t', 4.5, 16.2], ['t', 3.1, -3.4], ['c', 2.9, -6.6, 1], ['t', -5.2, -13.2], ['t', -5.4, -14.1, 1], ['c', 2.2, -22.4], ['t', -4.6, -28.6, 1], ['t', 3.4, -31.4], ['c', 4.2, -32.2], ['t', -2.6, -42, 1], ['c', 5.1, -45.2], ['t', -7.2, -54.4], ['c', -8, -54.9, 1], ['t', 8.4, -55.2], ['t', 9.2, -55.8], ['t', -12.8, -73.8, 1], ['c', 13, -75.4], ['t', 12.2, -74.8, 1], ['t', -6.6, -81.4], ['t', 6.8, -81.2, 1], ['c', -4.4, -88.6, 1], ['t', -12.6, -110.4, 1], ['c', -13.2, -111.4], ['t', 12.8, -110.2], ['t', 13.4, -111.3, 1], ['c', 12.9, -124.8, 1]];
const NE = 72;

export class Niveau {
  constructor(R, M, C, io) {
    this.R = R; this.M = M; this.C = C; this.io = io; const N = M.noeuds, r = { t: .34, c: .40 }; C.objets = this.objets = OBJETS.map(([k, x, z, don], i) => { const m = new THREE.Mesh(k === 't' ? N.tonneau : N.caisse, M.mObjet); m.castShadow = m.receiveShadow = true; const y = M.hauteur(x, z); m.position.set(x, y, z); m.rotation.y = i * 1.7; R.scene.add(m); return { k, x, y, z, m, r: r[k], don: !!don, casse: false }; });
    this.ec = new THREE.InstancedMesh(N.eclat, M.mObjet, NE); this.ec.frustumCulled = false; this.ec.castShadow = true; R.scene.add(this.ec); this.D = new THREE.Object3D(); this.el = Array.from({ length: NE }, () => ({ t: 99, p: V(0, -99, 0), v: V(), r: V(), w: V(), s: 1 })); this.ie = 0; this.vivres = Array.from({ length: 6 }, () => this.miche()); this.bougerEclats(0); this.i = 0; this.etat = 'libre';
  }
  /** Une miche de pain : de quoi reprendre des forces. */
  miche() {
    const g = new THREE.SphereGeometry(.17, 22, 14), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(0x9a5a24), b = new THREE.Color(0xe2bd80), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = Math.pow(Math.abs(Math.sin(x * 26)), 6) * Math.max(0, y / .17); p.setXYZ(i, x * 1.35, y * .72 - f * .012, z * .85); k.copy(a).lerp(b, clamp(f * .9 + (y < -.08 ? .5 : 0) + Math.random() * .08, 0, 1)); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 })), h = new THREE.Mesh(new THREE.RingGeometry(.30, .36, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, .45), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })), o = new THREE.Group(); m.castShadow = true; o.add(m, h); o.visible = false; this.R.scene.add(o); return { o, m, h, t: 0, on: false };
  }
  casser(o, dir) {
    o.m.visible = false; const y = o.y; this.R.poussiere(V(o.x, y + .4, o.z), 10, .5); for (let i = 0; i < 9; i++) { const e = this.el[this.ie = (this.ie + 1) % NE], a = i / 9 * 6.28; e.t = 0; e.p.set(o.x + Math.cos(a) * .24, y + rnd(.15, .85), o.z + Math.sin(a) * .24); e.v.set(Math.cos(a) * 1.3 + dir.x * rnd(1, 3.4), rnd(1.4, 3.6), Math.sin(a) * 1.3 + dir.z * rnd(1, 3.4)); e.r.set(rnd(0, 6), a, rnd(0, 6)); e.w.set(rnd(-9, 9), rnd(-5, 5), rnd(-9, 9)); e.s = rnd(.7, 1.15); }
    this.R.jet(V(o.x, y + .5, o.z), dir, 16, { v: 3, t: .013, c: [.42, .27, .14], vie: [.5, 1.1] }); if (o.don) { const v = this.vivres.find(v => !v.on) || this.vivres[0]; v.on = true; v.t = 0; v.o.visible = true; v.o.position.set(o.x, y, o.z); }
  }
  bougerEclats(dt) {
    const D = this.D; this.el.forEach((e, i) => { if (e.t < 7) { e.t += dt; const s = this.M.hauteur(e.p.x, e.p.z) + .05; if (e.p.y > s || e.v.y > 0) { e.v.y -= 9.8 * dt; e.p.addScaledVector(e.v, dt); e.r.addScaledVector(e.w, dt); if (e.p.y < s) { e.p.y = s; if (e.v.y < -1.2) { e.v.y *= -.32; e.v.x *= .5; e.v.z *= .5; e.w.multiplyScalar(.5); } else { e.v.set(0, 0, 0); e.r.x = Math.round(e.r.x / Math.PI) * Math.PI; e.r.z = Math.round(e.r.z / Math.PI) * Math.PI + Math.PI / 2; e.w.set(0, 0, 0); } } } } D.position.copy(e.p); D.rotation.set(e.r.x, e.r.y, e.r.z); D.scale.setScalar(e.t > 7 ? 0 : e.s * clamp((7 - e.t) * 1.5, 0, 1)); D.updateMatrix(); this.ec.setMatrixAt(i, D.matrix); }); this.ec.instanceMatrix.needsUpdate = true;
  }
  /** Chemin conseillé à cette profondeur : la caméra y ramène doucement le héros, et contourne la fontaine. */
  chemin(z, x = 1) { const c = this.M.couloir(z)[0]; return c + (x < 0 ? -1 : 1) * 4.6 * ss(-60, -64.5, z) * ss(-77, -72.5, z); }

  /** Place le héros au départ de la scène i, tout remis en état. */
  aller(i) {
    const C = this.C, s = SCENES[i], P = C.P; this.i = i; C.vider(); this.etat = 'attente'; this.vague = -1; this.chefDit = false; this.appel = false; P.pos.set(s.point[0], this.M.hauteur(...s.point), s.point[1]); P.last.copy(P.pos); P.vol.set(0, 0, 0); P.yaw = Math.PI; P.state = 'garde'; P.st = 9; P.prev = null; P.p = null; P.velS = P.velS2 = null; C.vP = 0; C.j.vie = 100; C.j.souffle = 100; C.j.chutes = 0; C.j.combo = 0; C.onde = 0; C.douleur = 0; C.lentT = 0; C.gel = 0;
    let h = 0; for (let k = 0; k < i; k++) if (SCENES[k].herse !== undefined) h = SCENES[k].herse + 1; this.M.baisserHerses(h); const z0 = s.point[1] + 8; for (const o of this.objets) if (o.z < z0) { o.casse = false; o.m.visible = true; } for (const v of this.vivres) { v.on = false; v.o.visible = false; } C.mur = s.mur; C.arriere = Math.min(108, s.point[1] + 6); C.passer('jeu'); this.preparer(); this.io.ecran('vie', {});
  }
  /** Les adversaires de la première vague sont déjà là quand le héros arrive. */
  preparer() { const s = SCENES[this.i]; if (!s) return; if (s.vagues[0].some(v => v[3].alerte)) this.vaguer(0); }
  vaguer(n) { const s = SCENES[this.i]; this.vague = n; for (const [k, x, z, o] of s.vagues[n]) { const e = this.C.entrer(k, x, z, { ...o, scene: this.i }); if (e?.boss) this.C.boss = e; } }
  maj(dt) {
    const C = this.C, P = C.P, s = SCENES[this.i], z = P.pos.z; this.bougerEclats(dt); for (const v of this.vivres) if (v.on) { v.t += dt; const d = Math.hypot(v.o.position.x - P.pos.x, v.o.position.z - P.pos.z); v.m.position.y = .42 + Math.sin(v.t * 2.4) * .06; v.m.rotation.y = v.t * .9; v.h.material.opacity = .45 + .3 * Math.sin(v.t * 3); if (v.t > .5 && d < 3.4 && !C.enCombat || d < 1.1) { v.o.position.lerp(P.pos, 1 - Math.exp(-(d < 1.1 ? 14 : 4) * dt)); if (d < .55 && C.mode === 'jeu') { v.on = false; v.o.visible = false; C.soigner(30); this.io.son?.manger(); this.io.ecran('texte', { t: 'Pain : +30', c: 'or' }); } } }
    if (!s || C.mode !== 'jeu') return;
    if (this.etat === 'attente' && z < s.z) { this.etat = 'lancee'; if (this.vague < 0) this.vaguer(0); C.arriere = Math.min(108, s.z + 7); if (s.ferme !== undefined) this.M.herse[s.ferme].but = 0; this.io.ecran('scene', { i: this.i, s }); }
    if (this.etat !== 'lancee') return; if (s.chef) this.chef(C.boss); if (C.restants(this.i)) { const cours = s.vagues.length > this.vague + 1 && C.restants(this.i) <= (this.i === 6 ? 0 : 0); if (!cours) return; }
    if (this.vague + 1 < s.vagues.length) { this.pause = (this.pause ?? .9) - dt; if (this.pause <= 0) { this.pause = undefined; this.vaguer(this.vague + 1); this.io.ecran('vague', { n: this.vague }); } return; }
    this.etat = 'gagnee'; if (s.herse !== undefined) { this.M.leverHerse(s.herse); this.io.son?.herse(); } C.j.chutes = 0; if (this.i === SCENES.length - 1) { this.io.ecran('gagne', {}); return; } this.i++; this.etat = 'attente'; this.vague = -1; C.mur = SCENES[this.i].mur; this.preparer(); C.soigner(20); this.io.ecran('libre', { i: this.i });
  }
  /** Le chef appelle du renfort à mi-vie. */
  chef(b) { if (!b || this.appel || !b.vivant || b.vie > b.max * .55) return; this.appel = true; for (const [k, x, z, o] of [['brigand', -9, -124, {}], ['brigand', 9, -124, {}], ['archer', -14.4, -135.6, { haut: 10.8 }], ['archer', 14.4, -135.6, { haut: 10.8 }]]) this.C.entrer(k, x, z, { ...o, scene: this.i }); this.io.ecran('renfort', {}); }
}
