// Le parcours : scènes, vagues d'adversaires, tonneaux, vivres, herses et points de reprise.
import * as THREE from 'three';
import { Reperes, DONS } from './pouvoirs.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// id : nom de sauvegarde. terre : le lieu, « monde » sinon. z : ligne qui lance la scène. mur : limite tant qu'elle n'est pas gagnée. point : reprise [x, z].
// vagues : [sorte, x, z, options]. Une quête a des étapes à la place des vagues, et un don au bout.
export const SCENES = [
  { id: 'bois', nom: 'Le bois', z: 97, mur: 79, point: [-1.7, 100], vagues: [[['brigand', 2.1, 82.4, { alerte: 9.5 }], ['brigand', 4.9, 81.2, { alerte: 9.5 }]]] },
  { id: 'camp', nom: 'Le camp', z: 75, mur: 50, point: [4.8, 76.5], vagues: [[['brigand', 2.6, 60.6, { alerte: 9 }], ['brigand', -.9, 63.4, { alerte: 9 }], ['brigand', 5.4, 57.6, { alerte: 9 }]]] },
  { id: 'veilleurs', terre: 'anciens', quete: 'lames', nom: 'La forêt des Veilleurs', z: 64, point: [0, 67], etapes: [
    { but: 'pierre', i: 0, mur: 34, vague: [['brigand', -4.6, 46, { alerte: 10 }], ['brigand', -1.4, 45, { alerte: 10 }]] },
    { but: 'pierre', i: 1, mur: 17, point: [-3.4, 38.5], vague: [['lame', -.4, 27, { alerte: 11 }], ['archer', 1.4, 19.5, { alerte: 20 }]] },
    { but: 'pierre', i: 2, mur: 2, point: [-.2, 22], vague: [['spectre', 2.2, 5.6, { alerte: 17 }], ['brigand', 1.2, 12.6, { alerte: 11 }], ['brigand', 3.4, 11, { alerte: 11 }]] }] },
  { id: 'cercle', terre: 'anciens', quete: 'lames', nom: 'Le cercle de pierre', z: -7, point: [.9, 1.5], etapes: [
    { but: 'combat', texte: 'Bats le gardien', mur: -30.4, vague: [['gardien', 0, -25, { boss: true, alerte: 11.5, yaw: 0 }]] }, { but: 'autel', don: 'lames', mur: -31.6, point: [0, -13] }] },
  { id: 'pont', nom: 'Le pont', z: 47, mur: 19.5, point: [.6, 48.5], vagues: [[['colosse', 0, 27, { alerte: 11 }], ['brigand', -1.4, 22.5, { alerte: 16 }]], [['brigand', 1.3, 19, {}], ['brigand', -1.3, 18.4, {}]]] },
  { id: 'porte', nom: 'La porte', z: 25, mur: 13.2, point: [0, 27], herse: 0, vagues: [[['archer', -2.775, 10.9, { haut: 7.75 }], ['archer', 2.775, 10.9, { haut: 7.75 }]]] },
  { id: 'ruebasse', nom: 'La rue basse', z: 1.5, mur: -26, point: [0, 4.5], ferme: 0, vagues: [[['brigand', -4.2, -10.2, { alerte: 12 }], ['brigand', 2.4, -12.1, { alerte: 12 }]], [['brigand', -4.4, -17.4, {}], ['brigand', 1.6, -19.6, {}], ['archer', -1.6, -24, {}]]] },
  { id: 'ruehaute', nom: 'La rue haute', z: -29, mur: -49, point: [-.8, -27.5], vagues: [[['brigand', 3.6, -35.7, { alerte: 12 }], ['colosse', .6, -40, { alerte: 12 }], ['brigand', -2.4, -37.8, { alerte: 12 }]], [['lame', 4.4, -47.7, {}], ['brigand', -2, -45.8, {}]]] },
  { id: 'necropole', terre: 'crypte', quete: 'bouclier', nom: 'La nécropole', z: 31, point: [0, 36.2], herse: 0, etapes: [
    { but: 'sceaux', mur: -10.8, vague: [['lame', -1.4, 3, { alerte: 12 }], ['brigand', 1.6, 1.4, { alerte: 12 }]], suites: { 1: [['spectre', 2.4, -9, {}]], 2: [['lame', -1.2, -9.4, {}], ['brigand', 1.4, -9.6, {}]], 3: [['spectre', -5.6, -8.6, {}], ['spectre', 5.8, 9.6, {}]] } }] },
  { id: 'sanctuaire', terre: 'crypte', quete: 'bouclier', nom: 'Le sanctuaire', z: -20, point: [0, -15.4], ferme: 0, etapes: [
    { but: 'combat', texte: 'Bats les gardiens du sanctuaire', mur: -34.5, vague: [['lame', -2, -28.6, { alerte: 12 }], ['lame', 2, -28.6, { alerte: 12 }], ['spectre', -8.35, -26.2, { haut: 3.65 }]] },
    { but: 'combat', texte: 'Tiens bon', mur: -34.5, point: [0, -22], vague: [['colosse', 0, -33.6, {}], ['spectre', 8.35, -32.8, { haut: 3.65 }], ['spectre', -4.6, -33, {}]] }, { but: 'autel', don: 'bouclier', mur: -37.6, point: [0, -26] }] },
  { id: 'place', nom: 'La place', z: -54, mur: -83, point: [0, -52.5], vagues: [[['brigand', -4.5, -66, { alerte: 13 }], ['brigand', 4.6, -66.5, { alerte: 13 }], ['lame', 0, -63, { alerte: 13 }]], [['lame', -13, -61, {}], ['brigand', 13, -62, {}], ['archer', 8, -76, {}], ['spectre', -8, -77, {}]], [['colosse', 0, -78, {}], ['brigand', -11, -72, {}], ['spectre', 9, -74, {}]]] },
  { id: 'cretes', terre: 'cimes', quete: 'trait', nom: 'Les crêtes', z: 61.5, point: [-.1, 65.2], etapes: [
    { but: 'combat', texte: 'Passe le pont', mur: 9.4, vague: [['brigand', -1.8, 45, { alerte: 11 }], ['lame', -.4, 22, { alerte: 12 }], ['archer', .6, 13, { alerte: 26 }]] },
    { but: 'fanaux', mur: -11.2, point: [0, 12], vague: [['brigand', -3.6, -4.4, { alerte: 13 }], ['brigand', 3.6, -4.4, { alerte: 13 }]], suites: { 1: [['spectre', -6, -5.4, {}], ['lame', 5, -6, {}]], 2: [['colosse', 0, -9, {}], ['spectre', 6, 3, {}]] } }] },
  { id: 'observatoire', terre: 'cimes', quete: 'trait', nom: 'L’observatoire', z: -25.4, point: [0, -15], etapes: [
    { but: 'combat', texte: 'Bats le conjureur', mur: -44, vague: [['conjureur', 0, -41, { boss: true, alerte: 13, yaw: 0 }]] }, { but: 'autel', don: 'trait', mur: -45.8, point: [0, -30] }] },
  { id: 'marches', nom: 'Les marches', z: -84, mur: -98.4, point: [0, -83], herse: 1, vagues: [[['archer', -3.4, -97.4, {}], ['spectre', 3.4, -97.4, {}], ['lame', -1.5, -95, { alerte: 10 }], ['brigand', 1.5, -95, { alerte: 10 }]]] },
  { id: 'cour', nom: 'La cour', z: -106, mur: -131, point: [0, -104.5], ferme: 1, chef: true, vagues: [[['chef', 0, -120, { boss: true, alerte: 13, yaw: 0 }]]] } ];
export const QUETES = { lames: 'La quête des lames', bouclier: 'La quête de l’écu', trait: 'La quête du trait' };
/** Pouvoirs gagnés avant la scène i. */
export const donsAvant = i => Object.fromEntries(SCENES.slice(0, i).flatMap(s => (s.etapes || []).filter(e => e.don).map(e => [e.don, true])));
export const rangDe = id => SCENES.findIndex(s => s.id === id), terreDe = i => SCENES[i]?.terre || 'monde';
const BUTS = { pierre: ['Réveille les pierres levées', 3], sceaux: ['Brise les sceaux', 4], fanaux: ['Allume les fanaux d’une flèche', 3], autel: ['Prends la relique sur l’autel', 0] };
// t : tonneau, c : caisse. 1 : du pain dedans.
const OBJETS = { monde: [['t', -2.9, 90.2], ['t', -3.6, 89.5], ['c', 7.4, 87.2], ['t', 7.6, 60.2, 1], ['t', 8.3, 60.9], ['c', 7.5, 66.8], ['c', 8.4, 66.2, 1], ['t', -1.6, 57.2], ['t', 4.2, 47.4, 1], ['c', 3.5, 46.7], ['t', -4.4, 16.6, 1], ['c', -3.7, 16.1], ['t', 4.5, 16.2], ['t', 3.1, -3.4], ['c', 2.9, -6.6, 1], ['t', -5.2, -13.2], ['t', -5.4, -14.1, 1], ['c', 2.2, -22.4], ['t', -4.6, -28.6, 1], ['t', 3.4, -31.4], ['c', 4.2, -32.2], ['t', -2.6, -42, 1], ['c', 5.1, -45.2], ['t', -7.2, -54.4], ['c', -8, -54.9, 1], ['t', 8.4, -55.2], ['t', 9.2, -55.8], ['t', -12.8, -73.8, 1], ['c', 13, -75.4], ['t', 12.2, -74.8, 1], ['t', -6.6, -81.4], ['t', 6.8, -81.2, 1], ['c', -4.4, -88.6, 1], ['t', -12.6, -110.4, 1], ['c', -13.2, -111.4], ['t', 12.8, -110.2], ['t', 13.4, -111.3, 1], ['c', 12.9, -124.8, 1]],
  anciens: [['t', 3.4, 58, 1], ['c', 3.7, 56.9], ['c', -7.0, 34.6], ['t', .9, 32.4, 1], ['t', -1.9, 14.4, 1], ['c', -2.2, 13.4], ['t', -9.2, -17.4, 1], ['c', 9.4, -20.2], ['t', 9.0, -21.3], ['t', -8.4, -28.0, 1]], crypte: [['t', 1.75, 25.6, 1], ['c', -7.0, 11.8], ['t', -7.1, 10.7, 1], ['c', 7.0, -10.2, 1], ['t', 6.7, -9.1], ['t', -7.7, -20.9, 1], ['c', 7.7, -20.8], ['t', 7.8, -39.4, 1], ['c', 7.2, -40.2]], cimes: [['t', 1.4, 55, 1], ['c', -4.9, 44.6], ['t', -7.9, -1.2], ['c', -8.4, -.1, 1], ['t', 8.4, -2.4], ['t', 8.3, -1.2, 1], ['t', -9.8, -34.4, 1], ['c', 10.0, -38.2], ['t', 9.9, -39.4, 1]] };
const NE = 72;

export class Niveau {
  constructor(R, M, C, io) {
    this.R = R; this.M = M; this.C = C; this.io = io; const N = M.noeuds, r = { t: .34, c: .40 }; this.tous = {}; this.garnir = nom => this.tous[nom] ||= OBJETS[nom].map(([k, x, z, don], i) => { const m = new THREE.Mesh(k === 't' ? N.tonneau : N.caisse, M.mObjet); m.castShadow = m.receiveShadow = true; const y = M.hauteur(x, z); m.position.set(x, y, z); m.rotation.y = i * 1.7; R.scene.add(m); return { k, x, y, z, m, r: r[k], don: !!don, casse: false }; }); C.objets = this.objets = this.garnir('monde'); this.Q = new Reperes(R); this.et = 0; this.faits = 0; this.vise = null; this.T = 0;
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

  /** Direction de l'objectif, pour le joueur filmé qui ne choisit pas son cap ; null : suivre le chemin. */
  cap() { const o = this.vise, C = this.C, p = C.P.pos; if (!o || C.enCombat) return null; const x = o.x - p.x, z = o.z - p.z, d = Math.hypot(x, z); return d > 10 && z < 0 || d < .3 ? null : Math.atan2(x, z); }

  // ---------------------------------------------------------------- scènes
  /** Place le héros au départ de la scène i, tout remis en état. reprise : après une défaite, il repart de l'étape atteinte. */
  aller(i, reprise = false) {
    const C = this.C, s = SCENES[i], P = C.P, et = reprise && s.etapes && this.i === i ? this.et : 0; this.i = i; this.M.aller(terreDe(i)); const M = this.M; for (const n in this.tous) for (const o of this.tous[n]) o.m.visible = n === M.nom && !o.casse; C.objets = this.objets = this.garnir(M.nom); C.vider(); C.buts = []; this.Q.vider(); this.vise = null; C.ruee = C.vers = null; C.elanT = -9; this.etat = 'attente'; this.vague = -1; this.appel = false; this.et = et; this.faits = 0; this.pause = undefined; this.attenteT = 0;
    const p = s.etapes?.[et].point || s.point; P.pos.set(p[0], M.hauteur(...p), p[1]); P.last.copy(P.pos); P.vol.set(0, 0, 0); P.yaw = Math.PI; P.state = 'garde'; P.st = 9; P.prev = null; P.p = null; P.velS = P.velS2 = null; P.opp = null; C.vP = 0; C.j.vie = 100; C.j.souffle = 100; C.j.chutes = 0; C.j.combo = 0; C.onde = 0; C.douleur = 0; C.lentT = 0; C.gel = 0; C.boss = null; C.mg.reset(); C.mg.donner(donsAvant(i));
    let h = 0; for (let k = 0; k < i; k++) if (terreDe(k) === M.nom && SCENES[k].herse !== undefined) h = SCENES[k].herse + 1; M.baisserHerses(h); const z0 = p[1] + 8; for (const o of this.objets) if (o.z < z0) { o.casse = false; o.m.visible = true; } for (const v of this.vivres) { v.on = false; v.o.visible = false; } C.mur = s.mur ?? s.etapes[et].mur; C.arriere = this.fond(p[1] + 6); C.passer('jeu'); this.prevoir(); if (et) { this.etat = 'lancee'; C.arriere = this.fond(Math.max(s.z, p[1]) + 7); this.etape(et); } else this.preparer(); this.io.ecran('vie', {});
  }
  /** Limite derrière le héros, sans sortir du lieu. */
  fond(z) { return Math.min(this.M.nom === 'monde' ? 108 : this.M.inf.bornes[1] - 1, z); }
  /** Fabrique les adversaires de la scène et télécharge le lieu suivant pendant que le joueur marche. */
  prevoir() {
    const s = SCENES[this.i], n = {}; if (!s) return; for (const l of s.vagues || s.etapes.flatMap(e => [e.vague || [], ...Object.values(e.suites || {})])) { const m = {}; for (const [k] of l) m[k] = (m[k] || 0) + 1; for (const k in m) n[k] = Math.max(n[k] || 0, m[k]); } if (s.chef) { n.lame = 2; n.spectre = 2; } this.C.prevoir(n); const t = SCENES[this.i + 1] && terreDe(this.i + 1); if (t && t !== this.M.nom && !this.M.terres[t]) this.M.lire(t).catch(() => { });
  }
  /** Les adversaires de la première vague sont déjà là quand le héros arrive. */
  preparer() { const s = SCENES[this.i], l = s?.vagues ? s.vagues[0] : s?.etapes[0].vague; if (s?.etapes) this.reperes(s.etapes[0]); if (l?.some(v => v[3].alerte)) this.vaguer(0); }
  vaguer(n) { const s = SCENES[this.i]; this.vague = n; this.lancer(s.vagues ? s.vagues[n] : s.etapes[this.et].vague); }
  lancer(l) { for (const [k, x, z, o] of l) { const e = this.C.entrer(k, x, z, { ...o, scene: this.i }); if (e?.boss) this.C.boss = e; } }
  maj(dt) {
    const C = this.C, P = C.P, s = SCENES[this.i], z = P.pos.z; this.T += dt; this.bougerEclats(dt); this.Q.maj(dt, this.R.camera); for (const v of this.vivres) if (v.on) { v.t += dt; const d = Math.hypot(v.o.position.x - P.pos.x, v.o.position.z - P.pos.z); v.m.position.y = .42 + Math.sin(v.t * 2.4) * .06; v.m.rotation.y = v.t * .9; v.h.material.opacity = .45 + .3 * Math.sin(v.t * 3); if (v.t > .5 && d < 3.4 && !C.enCombat || d < 1.1) { v.o.position.lerp(P.pos, 1 - Math.exp(-(d < 1.1 ? 14 : 4) * dt)); if (d < .55 && C.mode === 'jeu') { v.on = false; v.o.visible = false; C.soigner(30); this.io.son?.manger(); this.io.ecran('texte', { t: 'Pain : +30', c: 'or' }); } } }
    if (!s || C.mode !== 'jeu') return; if (this.etat === 'sortie') return this.sortir();
    if (this.etat === 'attente' && z < s.z) { this.etat = 'lancee'; C.arriere = this.fond(s.z + 7); if (s.ferme !== undefined) this.M.herse[s.ferme].but = 0; if (s.etapes) this.etape(0); else if (this.vague < 0) this.vaguer(0); this.io.ecran('scene', { i: this.i, s }); }
    if (this.etat !== 'lancee') return; if (s.etapes) return this.quete(dt, s.etapes[this.et]); if (s.chef) this.chef(C.boss); if (C.restants(this.i)) return;
    if (this.vague + 1 < s.vagues.length) { this.pause = (this.pause ?? .9) - dt; if (this.pause <= 0) { this.pause = undefined; this.vaguer(this.vague + 1); this.io.ecran('vague', { n: this.vague }); } return; }
    this.finir();
  }
  /** Scène gagnée : la suite est devant, ou derrière un passage si elle se joue ailleurs. */
  finir(don) {
    const C = this.C, s = SCENES[this.i], n = this.i + 1; this.etat = 'gagnee'; this.vise = null; C.buts = []; if (s.herse !== undefined) { this.M.leverHerse(s.herse); this.io.son?.herse(); } C.j.chutes = 0; if (n === SCENES.length) { this.io.ecran('gagne', {}); return; } C.soigner(20); this.io.ecran('atteinte', { i: n }); this.io.ecran('quete', null);
    if (don) { C.j.st.quetes++; this.io.ecran('don', { don, i: n }); return; }
    if (terreDe(n) !== this.M.nom) { this.etat = 'sortie'; const z = C.mur + 1.3, x = this.M.couloir(z)[0]; this.vise = { x, y: this.M.hauteur(x, z), z }; this.Q.montrer('portail', [x, this.vise.y, z]); this.io.son?.passage(); this.io.ecran('sortie', { i: n }); return; }
    this.i = n; this.etat = 'attente'; this.vague = -1; this.et = 0; this.faits = 0; const t = SCENES[n]; C.mur = t.mur ?? t.etapes[0].mur; this.prevoir(); this.preparer(); this.io.ecran('libre', { i: n });
  }
  sortir() { const v = this.vise, p = this.C.P.pos; if (Math.hypot(v.x - p.x, v.z - p.z) < 1.25 && !this.C.enCombat) { this.etat = 'passe'; this.io.ecran('passage', { i: this.i + 1 }); } }

  // ---------------------------------------------------------------- quêtes
  /** Pose dans le lieu ce que l'étape demande de toucher. */
  reperes(e) {
    const I = this.M.inf.points, Q = this.Q, C = this.C; if (e.but === 'pierre') Q.poserPierres(I.pierres, e.i); const s = SCENES[this.i], a = s.etapes.find(x => x.don); if (a) Q.poserRelique(a.don, I.autel); C.buts = [];
    const but = (p, r, opt, touche) => { const c = V(...p), b = { but: true, vivant: true, loin: true, etat: 'actif', poste: false, vie: 1, max: 1, r, p: c, S: { nom: '', dist: 1.4, lourd: 0 }, A: { pos: c }, f: { group: { visible: true }, headCenter: (o = V()) => o.copy(c), world: (k, o = V()) => o.copy(c) }, ...opt }; b.toucher = q => touche(b, q); C.buts.push(b); return b; };
    if (e.but === 'sceaux') { Q.poserSceaux(I.sceaux); I.sceaux.forEach((p, i) => but([p[0] + Math.sin(p[3]) * .1, p[1], p[2]], .62, { perche: false }, (b, q) => this.sceau(b, i, q))); } if (e.but === 'fanaux') { Q.poserFanaux(I.fanaux); I.fanaux.forEach((p, i) => but(p, 1.0, { perche: true, poste: true }, b => this.fanal(b, i))); }
  }
  etape(k) { const s = SCENES[this.i], e = s.etapes[k], C = this.C, deja = k === 0 && this.vague === 0; this.et = k; this.faits = e.but === 'pierre' ? e.i : 0; this.charge = 0; this.attenteT = 0; C.mur = e.mur; this.vise = null; this.Q.montrer('colonne', null); if (k || !this.Q.G.length && !C.buts.length) this.reperes(e); if (!deja && e.vague) { this.vague = 0; this.lancer(e.vague); } this.dire(); if (k) this.io.ecran('etape', { k, e }); }
  dire() { const s = SCENES[this.i], e = s.etapes[this.et], [t, n] = BUTS[e.but] || [e.texte, 0]; this.io.ecran('quete', { titre: QUETES[s.quete], texte: e.texte || t, n: this.faits, total: n }); }
  quete(dt, e) {
    const C = this.C, P = C.P.pos, I = this.M.inf.points, libre = !C.restants(this.i), pres = (p, d) => Math.hypot(p[0] - P.x, p[2] - P.z) < d;
    if (e.but === 'combat') { if (libre && (this.attenteT += dt) > .8) this.avancer(); return; }
    if (e.but === 'pierre') { const p = I.pierres[e.i]; if (!libre) return; if (!this.vise) { this.vise = { x: p[0], y: p[1], z: p[2] }; this.Q.montrer('colonne', [p[0], p[1], p[2]]); this.io.son?.appel(); this.io.ecran('appel', { e }); } const g = this.Q.G[e.i], ici = pres(p, 2.5); this.charge = clamp((this.charge || 0) + (ici ? dt / 1.5 : -dt), 0, 1); if (ici && !this.sonne) { this.sonne = true; this.io.son?.rune(); } if (!ici) this.sonne = false; g.k = this.charge;
      if (this.charge >= 1) { this.sonne = false; this.faits = e.i + 1; const c = V(p[0], p[1] + 1.5, p[2]); this.R.jet(c, V(0, .5, 0), 40, { v: 3.4, t: .02, c: [.7, 1.8, 2.8], g: -.6, vie: [.6, 1.6], a: 1, ouvert: .9 }); this.R.eclairer(c, [.35, .85, 1.5], 16, .8); this.io.son?.eveil(e.i); this.io.ecran('texte', { t: ['Première pierre', 'Deuxième pierre', 'Troisième pierre'][e.i], c: 'or' }); C.mg.m = 100; this.avancer(); } return; }
    if (e.but === 'autel') { const p = I.autel; if (!this.vise) { this.vise = { x: p[0], y: p[1], z: p[2] }; this.Q.montrer('colonne', [p[0], p[1] - .6, p[2]]); this.io.son?.appel(); } if (pres(p, 1.95)) { this.Q.poserRelique(null); this.Q.montrer('colonne', null); C.mg.donner({ ...C.mg.dons, [e.don]: true }); this.finir(e.don); } return; }
    // sceaux et fanaux : on montre le plus proche de ceux qui restent
    const r = C.buts.filter(b => b.vivant); if (r.length) { const n = r.reduce((a, b) => Math.hypot(a.p.x - P.x, a.p.z - P.z) < Math.hypot(b.p.x - P.x, b.p.z - P.z) ? a : b); this.vise = e.but === 'fanaux' ? { x: 0, y: 0, z: -2, vu: n.p } : n.p; } else { this.vise = null; if (libre && (this.attenteT += dt) > .8) this.avancer(); }
  }
  avancer() { const s = SCENES[this.i], k = this.et + 1; this.C.soigner(15); if (k < s.etapes.length) this.etape(k); else this.finir(); }
  sceau(b, i, q) {
    const S = this.Q.S[i], n = q === 'onde' ? 3 : q === 'coup' && this.C.mg.arme ? 2 : 1, dir = V(this.C.P.pos.x - b.p.x, .3, this.C.P.pos.z - b.p.z).normalize(); S.vies = Math.max(0, S.vies - n); S.choc = 1; this.R.impact(b.p, .8, false, [1.6, .45, .30]); this.R.jet(b.p, dir, 14, { v: 3, t: .016, c: [2.6, .7, .4], g: 3, vie: [.3, .8], a: 1, ouvert: .8 }); this.R.shake = Math.max(this.R.shake, .25); this.C.gel = Math.max(this.C.gel, .04); if (S.vies) { this.io.son?.sceau(3 - S.vies); return; }
    b.vivant = false; this.faits++; this.io.son?.sceauBrise(); this.R.shake = Math.max(this.R.shake, .7); this.R.jet(b.p, dir, 40, { v: 5, t: .02, c: [2.8, .8, .5], g: 4, vie: [.5, 1.2], a: 1, ouvert: .9 }); this.R.eclairer(b.p, [1.5, .4, .25], 16, .7); this.suivre('Sceau brisé');
  }
  fanal(b, i) { b.vivant = false; this.Q.F[i].but = 1; this.faits++; this.io.son?.fanal(); this.R.jet(b.p, V(0, 1, 0), 46, { v: 5, t: .035, c: [.8, 1.9, 3.2], g: 1, vie: [.6, 1.6], a: 1, ouvert: .8 }); this.R.eclairer(b.p, [.4, .8, 1.5], 18, 1.2); this.suivre('Fanal allumé'); }
  suivre(t) { const e = SCENES[this.i].etapes[this.et], l = e.suites?.[this.faits]; this.io.ecran('texte', { t, c: 'or' }); this.dire(); if (l) { this.lancer(l); this.io.ecran('vague', { n: this.faits }); } }

  /** Le chef appelle du renfort à mi-vie. */
  chef(b) { if (!b || this.appel || !b.vivant || b.vie > b.max * .55) return; this.appel = true; this.lancer([['lame', -9, -124, {}], ['spectre', 9, -124, {}], ['archer', -14.4, -135.6, { haut: 10.8 }], ['archer', 14.4, -135.6, { haut: 10.8 }]]); this.io.ecran('renfort', {}); }
}
