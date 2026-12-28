// Un personnage : chargement, matières, et solveur de pose (bras, jambes et doigts).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { lumieresAvec } from './monde.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const UP = V(0, 1, 0), RIGHT = V(1, 0, 0), FWD = V(0, 0, 1), ID = Q();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), _m = new THREE.Matrix4();
export const S2 = ['L', 'R'];

export const euler = (pitch, yaw, roll) => Q().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
/** Base orthonormée : axe principal, et une direction secondaire. */
function basis(out, axis, side) {
  _a.copy(axis).normalize(); _b.copy(side).addScaledVector(_a, -side.dot(_a));
  if (_b.lengthSq() < 1e-8) _b.set(_a.y, _a.z, _a.x).cross(_a);
  _b.normalize(); _c.crossVectors(_a, _b); return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
function swingTwist(q, axis, swing, twist) {
  const p = _d.set(q.x, q.y, q.z).dot(axis); twist.set(axis.x * p, axis.y * p, axis.z * p, q.w);
  if (twist.lengthSq() < 1e-9) twist.identity(); else twist.normalize();
  swing.copy(q).multiply(_q2.copy(twist).invert());
}

// ------------------------------------------------------------------ matières
const BASE = new URL('../modeles/', import.meta.url).href, PCH = THREE.ShaderChunk;
/** Commun à toutes les matières d'un personnage : ambiance du lieu, ombre lointaine, éclair d'impact, disparition. */
export function habiller(m, u, cle, { peau = false, tissu = false, poil = false } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); let v = s.vertexShader, f = s.fragmentShader;
    if (tissu) v = v.replace('#include <common>', '#include <common>\nattribute float _loose; uniform vec3 uSway; uniform float uTime;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { float L = _loose * _loose; float w = sin( position.x * 34. + uTime * 7. + position.y * 11. ) * .5 + sin( position.z * 41. - uTime * 5.3 ) * .5; transformed += uSway * L + normalize( vec3( position.x, 0., position.z ) + 1e-4 ) * w * L * length( uSway ) * .30; }`)
      // le tissu ample passe devant la jambe qu'il couvre, même quand la cuisse se lève
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 vw = normalize( - mvPosition.xyz ); float fc = smoothstep( .0, .3, dot( normalize( transformedNormal ), vw ) ) * min( 1., _loose * 4. ) * smoothstep( 1.14, 1.0, transformed.y ); vec4 pz = projectionMatrix * ( mvPosition + vec4( vw * .075 * fc, 0. ) ); gl_Position.z = pz.z / pz.w * gl_Position.w; }`);
    if (poil) { v = v.replace('#include <common>', '#include <common>\nattribute float _shade; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = _shade;'); f = f.replace('#include <common>', '#include <common>\nvarying float vS;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vS;'); }
    f = f.replace('#include <common>', '#include <common>\nuniform float uSol, uAmb, uChoc, uFondu, uPierre; uniform vec3 uSSS, uAura;\nfloat pierreH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }\nfloat pierreF( vec2 p ) { vec2 i = floor( p ), f = fract( p ); float a = 9., b = 9.; for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec2 g = vec2( x, y ); float d = length( g + vec2( pierreH( i + g ), pierreH( i + g + 17. ) ) - f ); if ( d < a ) { b = a; a = d; } else b = min( b, d ); } return b - a; }').replace('#include <lights_fragment_begin>', lumieresAvec('uSol')).replace('#include <lights_fragment_maps>', PCH.lights_fragment_maps + '\nirradiance *= uAmb; radiance *= min( 1., uAmb * 1.1 );')
      
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat fente = 0.;\n#ifdef USE_MAP\nif ( uPierre > 0. ) { vec2 q = vMapUv * 26.; float g = dot( diffuseColor.rgb, vec3( .3, .6, .1 ) ), m = pierreH( floor( vMapUv * 420. ) ); fente = 1. - smoothstep( .015, .085, pierreF( q ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .30, .315, .30 ) * ( .62 + sqrt( g ) * .75 + m * .16 ) * ( 1. - fente * .72 ), uPierre ); }\n#endif')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb += vec3( 1., .55, .28 ) * uChoc * ( .03 + pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.5 ) * .9 );\n{ float nv = saturate( dot( normal, normalize( vViewPosition ) ) ); gl_FragColor.rgb += uAura * ( pow( 1. - nv, 3. ) * 1.05 + .022 + fente * uPierre * 2.2 ); }')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( uFondu > 0. && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) < uFondu ) discard;');
    if (peau) f = f.replace('#include <lights_physical_pars_fragment>', PCH.lights_physical_pars_fragment.replace(/vec3 irradiance = dotNL \* directLight\.color;/, `vec3 irradiance = dotNL * directLight.color;
        float rawNL = dot( geometryNormal, directLight.direction ); vec3 wr = clamp( ( vec3( rawNL ) + uSSS ) / ( 1.0 + uSSS ), 0.0, 1.0 ); vec3 sss = max( wr * wr - vec3( dotNL ), 0.0 ) * directLight.color;`)
      .replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += sss * .85 * BRDF_Lambert( material.diffuseContribution );\n\treflectedLight.directDiffuse += irradiance *'));
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => cle; return m;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), texL = new THREE.TextureLoader(), POILS = { heros: 0x2a190e, brigand: 0x140d09, archer: 0x1b110a, colosse: 0x5a2410, chef: 0x6a0d0c };
/** Charge un modèle une fois ; `new Perso(modele)` en tire autant d'exemplaires qu'on veut. */
export async function chargerModele(nom, { aniso = 4, leger = false, pas = () => { } } = {}) {
  const T = (k, srgb) => texL.loadAsync(`${BASE}${nom}_${k}.webp`).then(t => { t.flipY = false; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; pas(); return t; });
  const [g, info, sc, so, sn, gc, go, gn, ey] = await Promise.all([loader.loadAsync(`${BASE}${nom}${leger ? '_leger' : ''}.glb`).then(x => (pas(), x)), fetch(`${BASE}${nom}.json`).then(r => r.json()), T('corps_col', 1), T('corps_orm'), T('corps_nor'), T('tenue_col', 1), T('tenue_orm'), T('tenue_nor'), T('oeil', 1)]);
  return { nom, scene: g.scene, info, t: { sc, so, sn, gc, go, gn, ey } };
}

export class Perso {
  constructor(M) {
    const t = M.t, scene = clone(M.scene); this.name = M.nom; this.info = M.info; this.group = new THREE.Group(); this.group.renderOrder = -1; this.group.add(scene);
    const u = this.u = { uTime: { value: 0 }, uSSS: { value: V(.42, .17, .11) }, uSway: { value: V() }, uSol: { value: 1 }, uAmb: { value: 1 }, uChoc: { value: 0 }, uFondu: { value: 0 }, uPierre: { value: 0 }, uAura: { value: V() } }, n2 = k => new THREE.Vector2(k, k), S = o => new THREE.MeshStandardMaterial(o);
    const peau = habiller(S({ map: t.sc, aoMap: t.so, roughnessMap: t.so, normalMap: t.sn, normalScale: n2(.8), metalness: 0, roughness: 1 }), u, 'peau', { peau: true });
    const tenue = habiller(S({ map: t.gc, aoMap: t.go, roughnessMap: t.go, metalnessMap: t.go, normalMap: t.gn, normalScale: n2(1), metalness: 1, roughness: 1, aoMapIntensity: .55, side: THREE.DoubleSide }), u, 'tenue', { tissu: true });
    const poils = habiller(S({ color: POILS[M.nom] ?? 0x1a100a, roughness: .75, side: THREE.DoubleSide }), u, 'poils', { poil: true }), oeil = habiller(S({ map: t.ey, roughness: .10 }), u, 'oeil');
    if (M.nom === 'chef') { tenue.envMapIntensity = .55; tenue.color.setHex(0xc4c2c0); }
    this.bones = {}; this.meshes = {}; this.mat = { peau, tenue, poils, oeil };
    scene.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh || o.isSkinnedMesh) { const n = o.name.replace(/[^a-z]/gi, '').toLowerCase(), k = n.startsWith('corps') ? 'peau' : n.startsWith('tenue') ? 'tenue' : n.startsWith('poils') ? 'poils' : 'oeil', a = o.geometry.attributes; for (const [x, y] of [['_LOOSE', '_loose'], ['_SHADE', '_shade']]) if (a[x] && !a[y]) o.geometry.setAttribute(y, a[x]); o.material = this.mat[k]; o.castShadow = k === 'peau' || k === 'tenue' || (k === 'poils' && M.nom !== 'heros'); o.receiveShadow = true; o.frustumCulled = false; this.meshes[k] = o; }
    });
    this.initRig(); if (M.info.doigts) this.doigts = S2.flatMap(s => Object.entries(M.info.doigts[s]).map(([b, ax]) => { const [, f, j] = b.match(/finger(\d)-(\d)/); return { k: b + '.' + s, s, ax: V(...ax).normalize(), a: M.info.poing[f][j - 1], f: +f }; }));
  }

  initRig() {
    const nm = n => n.replace(/[.\s]/g, ''), J = this.info.joints; this.J = {}; this.order = Object.keys(J); this.par = this.info.parent;
    this.group.updateMatrixWorld(true); const inv = this.group.matrixWorld.clone().invert();
    this.b = {};
    for (const k of this.order) {
      const bone = this.bones[k] || this.bones[nm(k)]; if (!bone) throw new Error('os absent : ' + k);
      const m = inv.clone().multiply(bone.matrixWorld), p = V(), q = Q(), s = V(); m.decompose(p, q, s);
      this.b[k] = { bone, rp: p, rq: q, D: Q(), p: p.clone(), par: this.par[k] }; this.J[k] = p;
    }
    const J2 = k => this.b[k].rp; this.arm = {}; this.leg = {};
    for (const s of S2) {
      const sh = J2('upperarm01.' + s), el = J2('lowerarm01.' + s), wr = J2('wrist.' + s), u = el.clone().sub(sh), f = wr.clone().sub(el);
      this.arm[s] = { u, f, L1: u.length(), L2: f.length(), hinge: u.clone().cross(f).normalize(), un: u.clone().normalize(), fn: f.clone().normalize(), back: V(...this.info.back[s]), sg: s === 'L' ? 1 : -1 };
      const hp = J2('upperleg01.' + s), kn = J2('lowerleg01.' + s), an = J2('foot.' + s), t = kn.clone().sub(hp), c = an.clone().sub(kn);
      this.leg[s] = { t, c, L1: t.length(), L2: c.length(), hinge: t.clone().cross(c).normalize(), tn: t.clone().normalize(), ankle: an.y, sg: s === 'L' ? 1 : -1 };
    }
    this.H = J2('root').y; this.taille = this.info.height; this.reach = this.arm.L.L1 + this.arm.L.L2;
    this.pose = this.newPose(); this.blink = 0; this.lookAt = null; this.swayV = V(); this.sway = V(); this.lastHip = V(); this.vitLoc = V();
  }
  newPose() {
    const p = { hips: V(0, this.H - .06, 0), hipsQ: Q(), chestQ: Q(), headQ: Q(), jaw: 0, shrug: { L: V(), R: V() }, hand: {}, pole: {}, roll: { L: 0, R: 0 }, poing: { L: .55, R: .55 }, foot: {}, footYaw: { L: 0, R: 0 }, heel: { L: 0, R: 0 }, knee: { L: V(0, 0, 1), R: V(0, 0, 1) } };
    for (const s of S2) { const sg = s === 'L' ? 1 : -1; p.hand[s] = V(sg * .15, this.H + .45, .3); p.pole[s] = V(sg * .4, -1, .1); p.foot[s] = V(sg * .18, this.leg[s].ankle, 0); }
    return p;
  }
  /** Position courante d'un os, repère du boxeur. */
  at(k) { return this.b[k].p; }
  world(k, out = V()) { return out.copy(this.b[k].p).applyMatrix4(this.group.matrixWorld); }
  /** Poing, repère monde. */
  glove(s, out = V()) { const w = this.b['wrist.' + s]; return out.copy(this.arm[s].fn).applyQuaternion(w.D).multiplyScalar(.09).add(w.p).applyMatrix4(this.group.matrixWorld); }
  headCenter(out = V()) { const h = this.b.head; return out.set(0, .075, .045).applyQuaternion(h.D).add(h.p).applyMatrix4(this.group.matrixWorld); }

  place(k) { const b = this.b[k], P = this.b[b.par]; b.p.copy(b.rp).sub(P.rp).applyQuaternion(P.D).add(P.p); return b; }

  solve(dt = .016) {
    const p = this.pose, b = this.b, root = b.root; root.p.copy(p.hips); root.D.copy(p.hipsQ);
    [['spine05', .12], ['spine04', .34], ['spine03', .56], ['spine02', .8], ['spine01', 1]].forEach(([k, w]) => this.place(k).D.slerpQuaternions(p.hipsQ, p.chestQ, w));
    [['neck01', .38], ['neck02', .72], ['head', 1]].forEach(([k, w]) => this.place(k).D.slerpQuaternions(p.chestQ, p.headQ, w));
    this.place('jaw').D.copy(p.headQ).multiply(_q.setFromAxisAngle(RIGHT, p.jaw));
    for (const s of S2) this.solveArm(s, p), this.solveLeg(s, p), this.solveEye(s, p);
    if (this.doigts) for (const d of this.doigts) { const x = this.place(d.k), k = p.poing[d.s] * (d.f === 2 && p.index?.[d.s] !== undefined ? p.index[d.s] : 1); x.D.copy(b[x.par].D).multiply(_q.setFromAxisAngle(d.ax, d.a * k)); }
    for (const k of this.order) { const x = b[k]; if (!x.par) { x.bone.quaternion.copy(x.D).multiply(x.rq); x.bone.position.copy(x.p); if (x.bone.parent !== this.group) this.toParent(x); } else { const P = b[x.par]; x.bone.quaternion.copy(_q.copy(P.D).multiply(P.rq).invert()).multiply(_q2.copy(x.D).multiply(x.rq)); } }
    // les pans suivent le bassin avec retard
    if (dt > 0) { const acc = _a.copy(root.p).sub(this.lastHip).divideScalar(Math.max(dt, .008)); this.lastHip.copy(root.p); acc.clampLength(0, 3.5); this.swayV.addScaledVector(_b.copy(acc).multiplyScalar(-.05).sub(this.sway).addScaledVector(this.vitLoc, -.013), 140 * dt).multiplyScalar(Math.exp(-7 * dt)); this.sway.addScaledVector(this.swayV, dt).clampLength(0, .07); this.u.uSway.value.copy(this.sway); }
    this.u.uTime.value += dt;
  }
  toParent(x) { // l'os racine peut avoir des parents intermédiaires neutres (armature)
    if (!x.off) { x.bone.parent.updateWorldMatrix(true, false); x.off = this.group.matrixWorld.clone().invert().multiply(x.bone.parent.matrixWorld).invert(); }
    _m.compose(x.p, _q.copy(x.D).multiply(x.rq), _a.set(1, 1, 1)).premultiply(x.off).decompose(x.bone.position, x.bone.quaternion, _b);
  }
  solveArm(s, p) {
    const A = this.arm[s], b = this.b, C = this.place('clavicle.' + s), chest = p.chestQ, sg = A.sg;
    // l'épaule avance et monte avec la main
    const sh0 = _e.copy(b['upperarm01.' + s].rp).sub(b.spine01.rp).applyQuaternion(chest).add(b.spine01.p), T = p.hand[s], loc = V().copy(T).sub(sh0).applyQuaternion(_q.copy(chest).invert());
    const ext = clamp(loc.length() / this.reach, 0, 1.15), fw = Math.max(0, loc.z / this.reach), upv = clamp(loc.y / this.reach + .1, 0, 1);
    const cdir = V().copy(b['upperarm01.' + s].rp).sub(b['clavicle.' + s].rp), len = cdir.length(), cn = cdir.clone().normalize();
    const aim = cdir.clone().add(_a.set(-sg * .02 * fw * ext, .055 * upv * upv + .012 * fw, .062 * fw * ext * ext)).add(p.shrug[s]).setLength(len).normalize();
    C.D.copy(chest).multiply(_q.setFromUnitVectors(cn, aim));
    const H = this.place('shoulder01.' + s), U1 = b['upperarm01.' + s]; H.D.copy(C.D); this.place('upperarm01.' + s);
    // deux os
    const S = U1.p, d = V().copy(T).sub(S); let D = clamp(d.length(), Math.abs(A.L1 - A.L2) + .06, (A.L1 + A.L2) * .995); d.normalize();
    const pole = V().copy(p.pole[s]).addScaledVector(d, -p.pole[s].dot(d)); if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0); pole.normalize();
    const ca = clamp((A.L1 * A.L1 + D * D - A.L2 * A.L2) / (2 * A.L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const u = d.clone().multiplyScalar(ca).addScaledVector(pole, sa), f = d.clone().multiplyScalar(D).addScaledVector(u, -A.L1).normalize();
    const hinge = V().crossVectors(u, f); if (hinge.lengthSq() < 1e-4) hinge.crossVectors(d, pole).negate(); hinge.normalize();
    const qr = basis(Q(), A.un, A.hinge), qu = basis(Q(), u, hinge).multiply(qr.invert()), qf = basis(Q(), f, hinge).multiply(basis(Q(), A.fn, A.hinge).invert());
    const rel = Q().copy(C.D).invert().multiply(qu), sw = Q(), tw = Q(); swingTwist(rel, A.un, sw, tw); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    H.D.copy(C.D).multiply(_q.slerpQuaternions(ID, sw, .30)); this.place('upperarm01.' + s).D.copy(C.D).multiply(sw).multiply(_q.slerpQuaternions(ID, tw, .45)); this.place('upperarm02.' + s).D.copy(qu);
    // poignet : le dos du gant vise p.back
    const F1 = this.place('lowerarm01.' + s), bk = _a.copy(A.back).applyQuaternion(qf), want = _b.copy(p.back?.[s] || UP).addScaledVector(f, -(p.back?.[s] || UP).dot(f)); let r = 0;
    if (want.lengthSq() > .01) { want.normalize(); bk.addScaledVector(f, -bk.dot(f)).normalize(); r = Math.atan2(_c.crossVectors(bk, want).dot(f), bk.dot(want)); }
    r = clamp(r, -1.75, 1.75); const S_ = this['r' + s] = this['r' + s] === undefined ? r : lerp(this['r' + s], r, .35);
    F1.D.copy(_q.setFromAxisAngle(f, S_ * .25)).multiply(qf); this.place('lowerarm02.' + s).D.copy(_q.setFromAxisAngle(f, S_ * .65)).multiply(qf); this.place('wrist.' + s).D.copy(_q.setFromAxisAngle(f, S_)).multiply(qf);
  }
  solveLeg(s, p) {
    const A = this.leg[s], b = this.b, h = this.place('upperleg01.' + s), T = p.foot[s], d = V().copy(T).sub(h.p), D = clamp(d.length(), .25, (A.L1 + A.L2) * .998); d.normalize();
    const pole = V().copy(p.knee[s]).addScaledVector(d, -p.knee[s].dot(d)).normalize(), ca = clamp((A.L1 * A.L1 + D * D - A.L2 * A.L2) / (2 * A.L1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const t = d.clone().multiplyScalar(ca).addScaledVector(pole, sa), c = d.clone().multiplyScalar(D).addScaledVector(t, -A.L1).normalize(), hinge = V().crossVectors(t, c); if (hinge.lengthSq() < 1e-4) hinge.crossVectors(d, pole).negate(); hinge.normalize();
    const qt = basis(Q(), t, hinge).multiply(basis(Q(), A.tn, A.hinge).invert()), qc = basis(Q(), c, hinge).multiply(basis(Q(), _d.copy(A.c).normalize().clone(), A.hinge).invert());
    const rel = Q().copy(b.root.D).invert().multiply(qt), sw = Q(), tw = Q(); swingTwist(rel, A.tn, sw, tw); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    h.D.copy(b.root.D).multiply(sw).multiply(_q.slerpQuaternions(ID, tw, .4)); this.place('upperleg02.' + s).D.copy(qt); this.place('lowerleg01.' + s).D.copy(qc);
    const yq = Q().setFromAxisAngle(UP, p.footYaw[s]), F = this.place('lowerleg02.' + s); F.D.copy(qc);
    const flat = p.footQ?.[s] || yq; this.place('foot.' + s).D.copy(flat).multiply(_q.setFromAxisAngle(RIGHT, p.heel[s])); this.place('toe1-1.' + s).D.copy(flat).multiply(_q.setFromAxisAngle(RIGHT, p.heel[s] * .15));
  }
  solveEye(s, p) {
    const e = this.place('eye.' + s); e.D.copy(p.headQ);
    if (this.lookAt) { const l = this.group.worldToLocal(_a.copy(this.lookAt)).sub(e.p).applyQuaternion(_q.copy(p.headQ).invert()).normalize(); const y = clamp(Math.atan2(l.x, l.z), -.5, .5), x = clamp(-Math.asin(clamp(l.y, -1, 1)), -.35, .35); e.D.multiply(_q.setFromEuler(new THREE.Euler(x, y, 0, 'YXZ'))); }
    this.place('orbicularis03.' + s).D.copy(p.headQ).multiply(_q.setFromAxisAngle(RIGHT, this.blink * .62)); this.place('orbicularis04.' + s).D.copy(p.headQ).multiply(_q.setFromAxisAngle(RIGHT, -this.blink * .16));
  }
}
