// Le décor : géométrie cuite, matières en tableau de textures, végétation, eau, feux, et tout ce qu'il faut pour marcher dedans.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SOLEIL } from './rendu.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, C = THREE.ShaderChunk;
const COUCHES = 13, BASE = new URL('../modeles/', import.meta.url).href, rnd = (a, b) => a + Math.random() * (b - a);
const hasard = s => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

/** cuites : le décor garde ses ombres cuites, seuls les personnages passent dans la carte d'ombre (rendu direct). */
export const OMBRES = { cuites: false };
/** Ombre portée nette près du héros, ombre cuite au loin. `cuit` : expression GLSL de la visibilité du soleil. */
export const lumieresAvec = cuit => C.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/, m => `{ vec3 sc = vDirectionalShadowCoord[ i ].xyz * 2. - 1.; float loin = smoothstep( .82, .98, max( abs( sc.x ), abs( sc.y ) ) ); float net = 1.; if ( loin < 1. && receiveShadow ) net = ${m.match(/getShadow\([^;]*?\) : 1\.0/)[0].replace(' : 1.0', '').replace(/\s*$/, '')}; directLight.color *= ${OMBRES.cuites ? `mix( net, 1., loin ) * ${cuit}` : `mix( net, ${cuit}, loin )`}; }`);

export class Monde {
  constructor(R) { this.R = R; this.g = new THREE.Group(); R.scene.add(this.g); this.t = { value: 0 }; this.heros = { value: V(0, -99, 0) }; this.vent = { value: 1 }; OMBRES.cuites = !!R.q.direct; }
  async charger(pas = () => { }) {
    const q = this.R.q, B = BASE, img = u => fetch(B + u).then(r => { if (!r.ok) throw new Error(u); return r.blob(); }).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(i => (pas(), i)), tl = new THREE.TextureLoader();
    const [glb, inf, sol, lum, so, col, nor, orm, fe, ba] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(B + (q.leger ? 'monde_leger.glb' : 'monde.glb')).then(x => (pas(), x)), fetch(B + 'monde.json').then(r => r.json()), fetch(B + 'sol.bin').then(r => r.arrayBuffer()), img('lumiere.webp'), img('soleil.webp'), img(`decor_col_${q.tex}.webp`), img(`decor_nor_${q.tex}.webp`), img(`decor_orm_${q.tex}.webp`), tl.loadAsync(B + 'feuilles.webp'), tl.loadAsync(B + 'banniere.webp')]);
    this.inf = inf; const f = new Float32Array(sol), n = inf.sol.nx * inf.sol.nz; this.H = f.subarray(0, n); this.dens = f.subarray(n, 2 * n); this.boites = inf.boites.map(b => ({ ...b, c: b.c.slice(), cos: Math.cos(b.a), sin: Math.sin(b.a), R: Math.hypot(...b.t) })); this.ronds = inf.ronds.map(r => r.slice());
    this.matieres(col, nor, orm, q.tex); this.cartes(lum, so); for (const t of [fe, ba]) { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = q.simple ? 1 : q.direct ? 2 : 4; } this.feuilleT = fe; this.banT = ba;
    this.noeuds = {}; glb.scene.updateMatrixWorld(true); glb.scene.traverse(o => { if (!o.isMesh) return; const g = o.geometry; for (const [a, b] of [['uv1', 'lm'], ['color', 'teinte']]) if (g.attributes[a]) { g.setAttribute(b, g.attributes[a]); g.deleteAttribute(a); } g.applyMatrix4 && this.dequant(o); this.normales(g); this.noeuds[o.name] = g; });
    
    this.mDecor = this.matiere('decor'); this.mSol = this.matiere('sol'); this.mObjet = this.matiere('objet'); this.mPlante = this.matiere('plante');
    for (const k in this.noeuds) if (/^(decor|sol)/.test(k)) { const m = new THREE.Mesh(this.noeuds[k], k === 'sol' ? this.mSol : this.mDecor); m.receiveShadow = true; m.castShadow = k !== 'sol' && !q.direct; m.renderOrder = k === 'sol' ? -1 : -2; m.name = k; this.g.add(m); }
    pas(); this.vegetation(); this.herbe(); this.riviere(); this.feux(); this.etoffes(); this.herses();
  }
  /** Une normale nulle donne un point noir que les flous étalent : on la redresse. */
  normales(g) { const n = g.attributes.normal; if (!n) return; for (let i = 0; i < n.count; i++) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < .5) { n.setXYZ(i, 0, 1, 0); this.nulles = (this.nulles || 0) + 1; } }
  /** La compression range les positions dans la matrice du nœud : on les remet en mètres. */
  dequant(o) { const g = o.geometry, m = o.matrixWorld; if (m.equals(new THREE.Matrix4())) return; const a = g.attributes.position, p = new Float32Array(a.count * 3), v = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); p.set([v.x, v.y, v.z], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); }

  matieres(col, nor, orm, T) {
    const N = T * T * 4, A = new Uint8Array(N * COUCHES), B = new Uint8Array(N * COUCHES), c = document.createElement('canvas'); c.width = c.height = T; const x = c.getContext('2d', { willReadFrequently: true }), lire = (im, i) => { x.drawImage(im, 0, i * T, T, T, 0, 0, T, T); return x.getImageData(0, 0, T, T).data; };
    for (let i = 0; i < COUCHES; i++) { A.set(lire(col, i), i * N); const n = lire(nor, i), o = lire(orm, i), d = B.subarray(i * N, (i + 1) * N); for (let k = 0; k < N; k += 4) { d[k] = n[k]; d[k + 1] = n[k + 1]; d[k + 2] = o[k + 1]; d[k + 3] = o[k]; } }
    const tex = (d, s) => { const t = new THREE.DataArrayTexture(d, T, T, COUCHES); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (s) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = this.R.q.simple ? 2 : this.R.q.direct ? 4 : 8; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t; };
    this.tCol = { value: tex(A, 1) }; this.tNra = { value: tex(B) };
  }
  cartes(lum, so) {
    const w = lum.width, h = lum.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(lum, 0, 0); const a = x.getImageData(0, 0, w, h).data; x.drawImage(so, 0, 0, w, h); const b = x.getImageData(0, 0, w, h).data, d = new Uint8Array(a.length); for (let i = 0; i < d.length; i += 4) { d[i] = a[i]; d[i + 1] = a[i + 1]; d[i + 2] = a[i + 2]; d[i + 3] = b[i]; }
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.tLum = { value: t };
    // champ : hauteur, herbe, soleil, ciel tous les cinquante centimètres
    const S = this.inf.sol, L = this.inf.lumiere, W = L.sol - 4, H = L.h - 4, F = new Uint16Array(S.nx * S.nz * 4), G = this.G = new Float32Array(S.nx * S.nz * 2), hf = THREE.DataUtils.toHalfFloat, ix = X => X < -22 ? (X + 75) / 53 * 15 : X < -11 ? 15 + (X + 22) / 11 * 8 : X < 11 ? 23 + (X + 11) / 22 * 36 : X < 22 ? 59 + (X - 11) / 11 * 8 : 67 + (X - 22) / 53 * 15, k = w / L.l;
    for (let i = 0; i < S.nx; i++) for (let j = 0; j < S.nz; j++) { const X = S.x0 + i * S.pas, Z = S.z0 + j * S.pas, px = Math.round((2.5 + ix(X) / 82 * (W - 1)) * k), py = Math.round((2.5 + clamp((125 - Z) / 265, 0, 1) * (H - 1)) * h / L.h); let s = 0, l = 0, n = 0; for (const [u, v] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const o = (clamp(py + v, 0, h - 1) * w + clamp(px + u, 0, w - 1)) * 4; s += d[o + 3] / 255; const y = (d[o] * .3 + d[o + 1] * .55 + d[o + 2] * .15) / 255; l += y * y * 2.2; n++; } const o = j * S.nx + i, r = i * S.nz + j; G[o * 2] = s / n; G[o * 2 + 1] = l / n; F.set([hf(this.H[r]), hf(this.dens[r]), hf(s / n), hf(l / n)], o * 4); }
    const u = new THREE.DataTexture(F, S.nx, S.nz, THREE.RGBAFormat, THREE.HalfFloatType); u.magFilter = u.minFilter = THREE.LinearFilter; u.needsUpdate = true; this.tChamp = { value: u }; this.champ4 = { value: new THREE.Vector4(S.x0, S.z0, 1 / (S.pas * S.nx), 1 / (S.pas * S.nz)) };
  }
  uniformes() { return { tCol: this.tCol, tNra: this.tNra, tLum: this.tLum, tChamp: this.tChamp, champ4: this.champ4, uT: this.t, uHeros: this.heros }; }

  matiere(sorte) {
    if (sorte === 'plante' || sorte === 'herbe') return this.matierePlante(sorte);
    const simple = !!this.R.q.simple, m = simple ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ metalness: 0, roughness: 1, envMapIntensity: 1 }), U = this.uniformes(), sol = sorte === 'sol', lm = sorte !== 'objet';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 teinte; ${lm ? 'attribute vec2 lm; varying vec2 vL;' : ''} flat varying float vC; varying vec4 vT; varying vec2 vU; varying vec3 vP;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvU = uv; vT = teinte; vC = floor( teinte.a * 15. + .5 ); ${lm ? 'vL = lm;' : ''}`).replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvP = worldPosition.xyz;`);
      const ech = '{ vec2 U = vec2( vU.x, -vU.y ); base = texture( tCol, vec3( U, vC ) ).rgb * vT.rgb * 1.25; nra = texture( tNra, vec3( U, vC ) ); }';
      const splat = `{ vec2 M = vec2( vU.x, -vU.y ); vec3 w3 = vT.rgb; float gz = max( 0., 1. - w3.x - w3.y - w3.z ); vec4 w = vec4( w3, gz ); vec2 gx = dFdx( M ), gy = dFdy( M ); vec4 c0 = vec4( 0. ), c1 = c0, c2 = c0, c3 = c0, n0 = vec4( .5, .5, 1., 1. ), n1 = n0, n2 = n0, n3 = n0;
        vec2 Mr = mat2( .8, .6, -.6, .8 ) * M; float gros = texture( tNra, vec3( Mr * .043, 6. ) ).a * .6 + texture( tCol, vec3( M * .021, 7. ) ).g * 1.6;
        if ( w.x > .01 ) { c0 = textureGrad( tCol, vec3( M / 4., 6. ), gx / 4., gy / 4. ); n0 = textureGrad( tNra, vec3( M / 4., 6. ), gx / 4., gy / 4. ); }
        if ( w.y > .01 ) { c1 = textureGrad( tCol, vec3( M / 3., 0. ), gx / 3., gy / 3. ); n1 = textureGrad( tNra, vec3( M / 3., 0. ), gx / 3., gy / 3. ); }
        if ( w.z > .01 ) { c2 = textureGrad( tCol, vec3( M / 4., 8. ), gx / 4., gy / 4. ); n2 = textureGrad( tNra, vec3( M / 4., 8. ), gx / 4., gy / 4. ); }
        if ( w.w > .01 ) { c3 = textureGrad( tCol, vec3( M / 3., 7. ), gx / 3., gy / 3. ); n3 = textureGrad( tNra, vec3( M / 3., 7. ), gx / 3., gy / 3. ); float l = dot( c3.rgb, vec3( .3, .6, .1 ) ); c3.rgb = mix( vec3( l ), c3.rgb, .72 ) * vec3( 1.02, .92, .80 ); }
        vec4 h = w + vec4( n0.a, n1.a, n2.a, n3.a ) * .55 * step( .01, w ); float mx = max( max( h.x, h.y ), max( h.z, h.w ) ) - .16; h = max( h - mx, 0. ) * step( .01, w ); h /= dot( h, vec4( 1. ) );
        base = c0.rgb * h.x + c1.rgb * vec3( 1.10, 1.0, .86 ) * h.y + c2.rgb * h.z + c3.rgb * h.w; nra = n0 * h.x + n1 * h.y + n2 * h.z + n3 * h.w; base *= mix( .72, 1.18, smoothstep( .35, .95, gros ) ); }`;
      const plat = `{ vec2 M = vec2( vU.x, -vU.y ); vec3 w3 = vT.rgb; float gz = max( 0., 1. - w3.x - w3.y - w3.z ); vec4 w = vec4( w3, gz ); w *= w; w /= dot( w, vec4( 1. ) ); vec2 gx = dFdx( M ), gy = dFdy( M ); base = vec3( 0. ); float gros = texture( tCol, vec3( M * .021, 7. ) ).g * 1.6 + .5;
        if ( w.x > .02 ) base += w.x * textureGrad( tCol, vec3( M / 4., 6. ), gx / 4., gy / 4. ).rgb; if ( w.y > .02 ) base += w.y * vec3( 1.10, 1.0, .86 ) * textureGrad( tCol, vec3( M / 3., 0. ), gx / 3., gy / 3. ).rgb; if ( w.z > .02 ) base += w.z * textureGrad( tCol, vec3( M / 4., 8. ), gx / 4., gy / 4. ).rgb;
        if ( w.w > .02 ) { vec3 c = textureGrad( tCol, vec3( M / 3., 7. ), gx / 3., gy / 3. ).rgb; base += w.w * mix( vec3( dot( c, vec3( .3, .6, .1 ) ) ), c, .72 ) * vec3( 1.02, .92, .80 ); } base *= mix( .72, 1.18, smoothstep( .35, .95, gros ) ); nra = vec4( .5, .5, .9, .92 ); }`;
      const nu = '{ vec2 U = vec2( vU.x, -vU.y ); base = texture( tCol, vec3( U, vC ) ).rgb * vT.rgb * 1.25; nra = vec4( .5, .5, .8, texture( tNra, vec3( U, vC ) ).a ); }';
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tCol, tNra; uniform sampler2D tLum, tChamp; uniform vec4 champ4; ${lm ? 'varying vec2 vL;' : ''} flat varying float vC; varying vec4 vT; varying vec2 vU; varying vec3 vP; vec4 nra; vec4 cuit;`)
        .replace('#include <map_fragment>', `vec3 base; ${simple ? sol ? plat : nu : sol ? splat : ech} diffuseColor.rgb = base; ${lm ? 'cuit = texture( tLum, vL ); cuit.rgb = cuit.rgb * cuit.rgb * 2.2;' + ( sol ? ' cuit.rgb = max( cuit.rgb, vec3( .085, .095, .11 ) );' : '' ) : 'cuit = vec4( texture( tChamp, ( vP.xz - champ4.xy ) * champ4.zw ) ).aaab; cuit.rgb *= vec3( .92, 1., 1.06 );'}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( nra.b, .06, 1. );')
        .replace('#include <normal_fragment_maps>', simple ? '' : `{ vec3 n3_ = vec3( nra.xy * 2. - 1., 0. ); n3_.z = sqrt( max( 0., 1. - dot( n3_.xy, n3_.xy ) ) ); vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vU ), s1 = dFdy( vU ); vec3 a = cross( q1, normal ), b = cross( normal, q0 ); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max( dot( T, T ), dot( B, B ) ); float e = d == 0. ? 0. : inversesqrt( d ); normal = normalize( T * e * n3_.x + B * e * n3_.y + normal * n3_.z ); }`)
        .replace('#include <lights_fragment_begin>', lumieresAvec('cuit.a'))
        .replace('#include <lights_fragment_maps>', `irradiance += cuit.rgb * PI * 1.35 * ${lm ? '1.' : '( .55 + .45 * ( normal.y ) )'}; ${simple ? '' : 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * clamp( dot( cuit.rgb, vec3( .5 ) ), 0., 1. );'}`)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= nra.a; reflectedLight.indirectSpecular *= nra.a * nra.a; reflectedLight.directSpecular *= .6 + .4 * nra.a;');
    };
    m.customProgramCacheKey = () => 'monde-' + sorte; return m;
  }
  matierePlante(sorte) {
    const herbe = sorte === 'herbe', a2c = this.R.q.msaa > 0 || this.R.lisse, m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: herbe ? null : this.feuilleT, alphaTest: herbe ? 0 : .42, alphaToCoverage: !herbe && a2c }), U = this.uniformes();
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); const vp = herbe ? `attribute vec4 brin; varying float vH; varying float vA; uniform sampler2D tChamp; uniform vec4 champ4; uniform float uT; uniform vec3 uHeros;` : `attribute vec4 teinte; varying float vA; uniform float uT;`;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vp} varying vec3 vP;`);
      if (herbe) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( vec3( cos( brin.z ) * .5, 1., sin( brin.z ) * .5 ) );')
        .replace('#include <begin_vertex>', `const float Z = ${this.R.q.zone.toFixed(1)}; vec2 ct = uHeros.xz; vec2 o = mod( brin.xy * Z - ct, Z ) - Z * .5 + ct; vec4 ch = texture2D( tChamp, ( o - champ4.xy ) * champ4.zw ); float r = length( o - ct ) / ( Z * .5 ); float viv = ch.g * ( 1. - smoothstep( .72, 1., r ) ); float ok = step( brin.w, viv ) ;
          float ht = ( .16 + .30 * fract( brin.w * 17.3 ) ) * ( .45 + .55 * viv ) * ok; float k = position.y; float w = sin( o.x * .7 + uT * 1.9 ) * cos( o.y * .6 - uT * 1.3 ) + .4 * sin( uT * 5.1 + brin.z * 9. ); vec2 dh = o - uHeros.xz; float dd = length( dh ); vec2 pou = dh / max( dd, .05 ) * smoothstep( .75, .15, dd ) * .38;
          vec2 pen = vec2( cos( brin.z * 3.7 ), sin( brin.z * 3.7 ) ) * ( .10 + .16 * fract( brin.w * 31. ) ) + vec2( .06, .03 ) * w + pou; vec3 transformed = vec3( o.x, ch.r - .02, o.y ) + vec3( cos( brin.z ), 0., sin( brin.z ) ) * position.x * ( .9 + r * 1.6 ) * ok * 1.0; transformed.xz += pen * k * k * ( ht / .3 ); transformed.y += ht * k * ( 1. - .25 * dot( pou, pou ) * 6. ); vH = k; vA = fract( brin.w * 7.7 );`)
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvP = transformed;').replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4( transformed, 1. ); gl_Position = projectionMatrix * mvPosition;');
      else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = teinte.r * 1.25;').replace('#include <project_vertex>', `{ vec3 w = ( instanceMatrix * vec4( position, 1. ) ).xyz; float h = max( position.y, 0. ); vec3 dv = vec3( sin( w.x * .35 + uT * 1.1 ) * .6 + sin( w.z * 2.1 + uT * 2.9 ) * .28, sin( w.x * 1.7 + w.y + uT * 2.3 ) * .25, cos( w.z * .4 + uT * .9 ) * .5 ) * min( .012 * h + .03, .085 ); transformed += dv; }\n#include <project_vertex>`).replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvP = worldPosition.xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vA; ${herbe ? 'varying float vH;' : ''} varying vec3 vP; uniform sampler2D tChamp; uniform vec4 champ4; vec4 cuit;`)
        .replace('#include <map_fragment>', (herbe ? 'diffuseColor.rgb = mix( vec3( .050, .062, .020 ), mix( vec3( .165, .205, .055 ), vec3( .30, .27, .10 ), vA * vA ), vH * vH * .8 + vH * .2 );' : '#include <map_fragment>\nvec2 tz = vec2( textureSize( map, 0 ) ) * vMapUv; vec2 dx = dFdx( tz ), dy = dFdy( tz ); float niv = max( 0., .5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) ); diffuseColor.a *= 1. + niv * .28; { float l = dot( diffuseColor.rgb, vec3( .3, .6, .1 ) ); diffuseColor.rgb = mix( vec3( l ), diffuseColor.rgb, .86 ) * vA; }') + ' cuit = texture2D( tChamp, ( vP.xz - champ4.xy ) * champ4.zw );')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_lambert_pars_fragment>', C.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', `float dotNL = saturate( dot( geometryNormal, directLight.direction ) * .6 + .4 ) * .72 + pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3. ) * ${herbe ? '1.1 * vH' : '1.0'};`))
        .replace('#include <lights_fragment_begin>', lumieresAvec(herbe ? 'cuit.b' : 'clamp( .35 + vA * .4, 0., 1. )'))
        .replace('#include <lights_fragment_maps>', herbe ? 'irradiance += vec3( .62, .72, .86 ) * PI * ( .25 + cuit.a * .9 ) * ( .35 + .65 * vH );' : 'irradiance += mix( vec3( .34, .28, .20 ), vec3( .52, .64, .86 ), normal.y * .5 + .5 ) * PI * ( .30 + .62 * vA );');
    };
    m.customProgramCacheKey = () => 'plante-' + sorte + a2c; if (!herbe) { const d = this.ombrePlante = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.feuilleT, alphaTest: .45, side: THREE.DoubleSide }); d.onBeforeCompile = () => { }; } return m;
  }

  // ---------------------------------------------------------------- végétation
  vegetation() {
    const N = this.noeuds, v = this.inf.vegetation; this.lots = []; const q = this.R.q, loin = q.foret / 95, clair = g => q.leger ? this.eclaircir(g, .5) : g; const lot = (P, geos, portee, ombre) => { if (!P.length) return; const L = { portee: portee * loin, ombres: 0, vus: 0 }; const D = new THREE.Object3D(), M = P.map(a => { D.position.set(a[0], a[1], a[2]); D.rotation.set(0, a[3], 0); D.scale.setScalar(a[4]); D.updateMatrix(); return { m: D.matrix.clone(), x: a[0], z: a[2] }; }); const me = geos.map(([g, mt, om]) => { const k = new THREE.InstancedMesh(g, mt, M.length); k.frustumCulled = false; k.castShadow = ombre && !this.R.q.direct; k.receiveShadow = true; k.onBeforeShadow = () => { k.count = L.ombres; }; k.onAfterShadow = () => { k.count = L.vus; }; if (om) k.customDepthMaterial = om; k.count = 0; this.g.add(k); return k; }); L.M = M; L.me = me; this.lots.push(L); };
    for (let k = 0; k < 4; k++) lot(v.arbres.filter(a => a[5] === k), [[N['tronc' + k], this.mObjet], [clair(N['feuilles' + k]), this.mPlante, this.ombrePlante]], 95, true); lot(v.buissons, [[N.buisson, this.mPlante, this.ombrePlante]], 60, true); lot(v.fougeres, [[N.fougere, this.mPlante, this.ombrePlante]], 42, false); for (let k = 0; k < 3; k++) lot(v.rochers.filter(a => a[5] === k), [[N['rocher' + k], this.mObjet]], 80, true);
    this.triT = 0;
  }
  /** Retire une partie des touffes et agrandit les autres : même masse de feuillage, moitié moins de triangles. */
  eclaircir(g, part) {
    const I = g.index.array, p = g.attributes.position, n = p.count, r = new Int32Array(n).map((_, i) => i), tete = i => { while (r[i] !== i) i = r[i] = r[r[i]]; return i; }; for (let i = 0; i < I.length; i += 3) { const a = tete(I[i]); r[tete(I[i + 1])] = a; r[tete(I[i + 2])] = a; }
    const T = new Map(); for (let i = 0; i < n; i++) { const k = tete(i); T.has(k) || T.set(k, []); T.get(k).push(i); } const h = hasard(17), garde = new Set(), q = new Float32Array(p.array.length), k = Math.sqrt(1 / part) * .96; q.set(p.array); let c = 0, i = 0; for (const [t, l] of T) { c += part; if (c < 1 && !(i++ === 0)) continue; c %= 1; garde.add(t); let x = 0, y = 0, z = 0; for (const v of l) { x += p.getX(v); y += p.getY(v); z += p.getZ(v); } x /= l.length; y /= l.length; z /= l.length; for (const v of l) q.set([x + (p.getX(v) - x) * k, y + (p.getY(v) - y) * k, z + (p.getZ(v) - z) * k], v * 3); }
    const J = []; for (let i = 0; i < I.length; i += 3) if (garde.has(tete(I[i]))) J.push(I[i], I[i + 1], I[i + 2]); const o = g.clone(); o.setAttribute('position', new THREE.BufferAttribute(q, 3)); o.setIndex(J); return o;
  }
  /** Ne garde que les plantes devant la caméra. Celles qui portent ombre près du héros passent en tête : la carte d'ombre ne dessine qu'elles. */
  trier(cam) {
    const p = cam.position, d = cam.getWorldDirection(this._d || (this._d = V())), l = Math.hypot(d.x, d.z) || 1, fx = d.x / l, fz = d.z / l, q = this.R.q, [X, Y] = this.R.bL, H = this.heros.value, R = q.portee, reste = [];
    for (const L of this.lots) {
      let n = 0; reste.length = 0; for (const a of L.M) { const x = a.x - p.x, z = a.z - p.z, r = x * x + z * z; if (r > L.portee * L.portee) continue; if (!q.direct) { const hx = a.x - H.x, hz = a.z - H.z, u = hx * X.x + hz * X.z, v = hx * Y.x + hz * Y.z + 3 * Y.y; if (Math.abs(u) < R + 4 && Math.abs(v) < R + 6) { for (const m of L.me) m.setMatrixAt(n, a.m); n++; continue; } } if (r > 64 && x * fx + z * fz < Math.sqrt(r) * .42) continue; reste.push(a); }
      L.ombres = n; for (const a of reste) { for (const m of L.me) m.setMatrixAt(n, a.m); n++; } L.vus = n; for (const m of L.me) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
    }
  }
  herbe() {
    const n = this.R.q.herbe, g = new THREE.InstancedBufferGeometry(), w = .014; g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * .8, .5, 0, w * .8, .5, 0, 0, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(5).fill([0, 1, 0]).flat(), 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); const b = new Float32Array(n * 4), r = hasard(91); for (let i = 0; i < n; i++) b.set([r(), r(), r() * 6.283, r()], i * 4); g.setAttribute('brin', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    const m = this.herbeM = new THREE.Mesh(g, this.matiere('herbe')); m.frustumCulled = false; m.receiveShadow = true; this.g.add(m);
  }
  riviere() {
    const g = new THREE.PlaneGeometry(150, 15, 1, 1).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: `varying vec3 vP;\n#include <common>\n#include <fog_pars_vertex>\nvoid main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
      fragmentShader: `uniform float uT;varying vec3 vP;\n#include <common>\n#include <fog_pars_fragment>\nfloat h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        float H(vec2 p){return n2(p*vec2(.9,2.2)+vec2(-uT*1.1,0.))*.55+n2(p*vec2(2.3,4.7)+vec2(-uT*1.9,uT*.2))*.28+n2(p*vec2(6.,9.)+vec2(-uT*3.1,-uT*.3))*.14;}
        void main(){vec2 p=vP.xz;float e=.05,h=H(p);vec3 n=normalize(vec3(-(H(p+vec2(e,0.))-h)/e*.10,1.,-(H(p+vec2(0.,e))-h)/e*.10));vec3 v=normalize(cameraPosition-vP);vec3 r=reflect(-v,n);r.y=abs(r.y);float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);float bord=abs(vP.z-30.+sin(vP.x*.25)*.4)/6.2;float pr=smoothstep(1.05,.45,bord);
        vec3 fond=mix(vec3(.12,.10,.055),vec3(.018,.045,.040),pr);vec3 s=cielBase(r);float sp=pow(max(dot(r,${`vec3(${SOLEIL.toArray().map(x => x.toFixed(4)).join(',')})`}),0.),420.)*5.;float ec=smoothstep(.70,.86,H(p*vec2(1.3,1.6)+3.)+smoothstep(.75,1.05,bord)*.22);vec3 c=mix(fond*(.6+.6*n.x),s,f)+vec3(1.,.82,.58)*sp+vec3(.62,.60,.54)*ec*.30;gl_FragColor=vec4(c,mix(.45,.95,pr+f));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    m.uniforms.uT = this.t; const o = new THREE.Mesh(g, m); o.position.set(0, -2.62, 30); o.renderOrder = 1; this.g.add(o);
  }
  feux() {
    const F = this.inf.points.feux, g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); g.instanceCount = F.length; g.setAttribute('f', new THREE.InstancedBufferAttribute(new Float32Array(F.flat()), 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: this.t }, vertexShader: `attribute vec4 f;varying vec2 u;varying float k;void main(){u=uv;k=f.x*3.7+f.z;vec3 c=vec3(f.x,f.y+f.w*.36,f.z);vec3 v=normalize(cameraPosition-c);vec3 r=normalize(cross(vec3(0.,1.,0.),v));vec3 w=c+r*position.x*f.w*.62+vec3(0.,1.,0.)*position.y*f.w*1.05+v*.06;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform float uT;varying vec2 u;varying float k;float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 p=vec2((u.x-.5)*2.,u.y);float t=uT*2.6+k;float n=n2(vec2(p.x*2.2+k,p.y*2.4-t))*.6+n2(vec2(p.x*5.+k,p.y*5.-t*1.9))*.4;float x=p.x+(n-.5)*.9*p.y;float w=mix(.50,.04,pow(p.y,.9));float a=smoothstep(w,w*.15,abs(x))*smoothstep(1.,.45,p.y+n*.35)*smoothstep(0.,.09,p.y);vec3 c=mix(vec3(1.,.22,.03),vec3(1.,.72,.26),a*(1.1-p.y*.7));float hl=exp(-dot(vec2(p.x,(p.y-.3)*1.7),vec2(p.x,(p.y-.3)*1.7))*4.5)*.18*smoothstep(1.,.6,max(abs(p.x),abs(p.y-.5)*2.));gl_FragColor=vec4(c*a*(2.6+1.2*n)+vec3(1.,.42,.12)*hl,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; this.g.add(o);
    // fumée des cheminées
    const K = this.inf.points.cheminees, n = 7, a = []; for (const c of K) for (let i = 0; i < n; i++) a.push(c[0], c[1], c[2], i / n + (c[0] * 7 % 1)); const q = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); q.instanceCount = a.length / 4; q.setAttribute('f', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    const s = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.t }, vertexShader: `attribute vec4 f;uniform float uT;varying vec2 u;varying float a,k;void main(){float t=fract(f.w+uT*.045);k=f.w*31.+f.x;u=uv;a=smoothstep(0.,.12,t)*(1.-t)*(1.-t);vec3 c=f.xyz+vec3(t*t*7.+sin(t*7.+k)*.4,t*6.5,t*t*2.4);float s=.6+t*3.6;vec4 p=viewMatrix*vec4(c,1.);p.xy+=position.xy*s;gl_Position=projectionMatrix*p;}`, fragmentShader: `varying vec2 u;varying float a,k;uniform float uT;float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=u*2.-1.;float r=length(p);float n=n2(p*1.7+k+uT*.1)*.6+n2(p*4.+k)*.4;float d=smoothstep(1.,.1,r+(n-.5)*.9);gl_FragColor=vec4(mix(vec3(.55,.52,.52),vec3(1.05,.88,.72),n),d*a*.34);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); s.frustumCulled = false; s.renderOrder = 4; this.g.add(s);
  }
  etoffes() {
    const P = this.inf.points, U = this.uniformes(), mat = (tex, code, cle, coul) => { const m = new THREE.MeshStandardMaterial({ map: tex, color: coul ?? 0xffffff, roughness: .85, side: THREE.DoubleSide, envMapIntensity: .8 }); m.onBeforeCompile = s => { s.uniforms.uT = U.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code); }; m.customProgramCacheKey = () => cle; return m; }, D = new THREE.Object3D();
    const poser = (g, m, L, f, ombre = true) => { const k = new THREE.InstancedMesh(g, m, L.length); L.forEach((a, i) => { D.scale.set(1, 1, 1); D.rotation.set(0, 0, 0); f(a, i, k); D.updateMatrix(); k.setMatrixAt(i, D.matrix); }); k.castShadow = ombre && !this.R.q.direct; k.receiveShadow = true; k.frustumCulled = false; this.g.add(k); return k; };
    const im = this.banT.image, rap = im.height / im.width; poser(new THREE.PlaneGeometry(1, rap, 8, 18).translate(0, -rap / 2, 0), mat(this.banT, `{ float a = -position.y; float p = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z; transformed.z += ( .13 + sin( a * 3.2 - uT * 2.1 + p ) * .08 + sin( position.x * 5. + a * 2. - uT * 3.3 + p ) * .03 ) * a + .04; }`, 'ban'), P.bannieres, a => { D.position.set(a[0], a[1], a[2]); D.rotation.y = Math.atan2(a[3], a[5]); D.scale.setScalar(a[6]); });
    // flammes au sommet des tours
    const fg = new THREE.PlaneGeometry(2.6, 1, 14, 2).translate(1.3, 0, 0), fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setY(i, fp.getY(i) * (1 - fp.getX(i) / 2.6 * .85)); poser(fg, mat(null, `{ float a = position.x; float p = instanceMatrix[3].x; transformed.z += sin( a * 2.6 - uT * 5. + p ) * .16 * a; transformed.y += sin( a * 1.7 - uT * 3.7 + p ) * .10 * a; }`, 'fan', 0x8a1512), P.fanions, a => { D.position.set(a[0], a[1] - .45, a[2]); D.rotation.y = -.6; });
    // guirlandes tendues au-dessus de la rue
    const T = [], cord = []; for (const [x0, y0, z0, x1, y1, z1] of P.guirlandes) { const n = 22; let av; for (let i = 0; i <= n; i++) { const t = i / n, p = V(lerp(x0, x1, t), lerp(y0, y1, t) - .75 * 4 * t * (1 - t), lerp(z0, z1, t)); if (av) { cord.push([av, p]); T.push([av.clone().lerp(p, .5), Math.atan2(-(z1 - z0), x1 - x0), i]); } av = p; } }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute([-.17, 0, 0, .17, 0, 0, 0, -.36, 0], 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2)); tg.setIndex([0, 2, 1]); const cc = [0x8f1c18, 0xc9a24a, 0xd8cdb4, 0x2c4a63].map(c => new THREE.Color(c)); const tm = poser(tg, mat(null, '{ transformed.z += position.y * ( .25 * sin( uT * 2.7 + instanceMatrix[3].x * 2. + instanceMatrix[3].z ) + .1 ); }', 'gui'), T, (a, i, k) => { D.position.copy(a[0]); D.rotation.y = a[1]; k.setColorAt(i, cc[a[2] % 4]); });
    poser(new THREE.CylinderGeometry(.012, .012, 1, 4).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4a3a28 }), cord, a => { D.position.copy(a[0]).lerp(a[1], .5); D.lookAt(a[1]); D.scale.set(1, 1, a[0].distanceTo(a[1])); }, false);
    // jardinières fleuries aux fenêtres
    const r = hasard(5), fl = [], bu = [], cf = [0xc2331f, 0xe8c04a, 0xe9e2d4, 0xb0467a].map(c => new THREE.Color(c)); for (const f of P.fleurs) { const ax = f[3], az = f[5], dx = -az, dz = ax; for (let i = 0; i < 3; i++) bu.push([f[0] + ax * (i - 1) * .26, f[1] - .02, f[2] + az * (i - 1) * .26, r() * 6]); for (let i = 0; i < 13; i++) { const t = (r() - .5) * .95, o = (r() - .4) * .22; fl.push([f[0] + ax * t + dx * o, f[1] + .10 + r() * .16, f[2] + az * t + dz * o, r(), Math.round(f[6]) % 4]); } }
    poser(this.noeuds.buisson, this.mPlante, bu, a => { D.position.set(a[0], a[1], a[2]); D.rotation.y = a[3]; D.scale.setScalar(.26); }, false); poser(new THREE.IcosahedronGeometry(.036, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), fl, (a, i, k) => { D.position.set(a[0], a[1], a[2]); D.rotation.y = a[3] * 6; k.setColorAt(i, cf[a[4]]); }, false);
  }
  herses() { this.herse = this.inf.points.herse.map(h => { const m = new THREE.Mesh(this.noeuds.herse, this.mObjet); m.position.set(h[0], h[1], h[2]); m.receiveShadow = true; m.castShadow = !this.R.q.direct; this.g.add(m); const b = { c: [h[0], h[1], h[2]], t: [2.6, .25], a: 0, h: h[1] + 5.5, cos: 1, sin: 0, R: 2.7 }; this.boites.push(b); return { m, y0: h[1], b, k: 0, but: 0 }; }); }
  leverHerse(i) { this.herse[i].but = 1; }
  baisserHerses(depuis = 0) { this.herse.forEach((h, i) => { h.but = h.k = i < depuis ? 1 : 0; h.b.off = h.k > .9; h.m.position.y = h.y0 + h.k * 4.3; }); }

  // ---------------------------------------------------------------- sol et obstacles
  lireChamp(T, x, z, inv) { const S = this.inf.sol, u = clamp((x - S.x0) / S.pas, 0, S.nx - 1.001), v = clamp((z - S.z0) / S.pas, 0, S.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = inv || ((i, j) => T[i * S.nz + j]); return (f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b; }
  hauteur(x, z) { return this.lireChamp(this.H, x, z); }
  soleilEn(x, z) { const n = this.inf.sol.nx; return this.lireChamp(null, x, z, (i, j) => this.G[(j * n + i) * 2]); }
  cielEn(x, z) { const n = this.inf.sol.nx; return this.lireChamp(null, x, z, (i, j) => this.G[(j * n + i) * 2 + 1]); }
  couloir(z) { const c = this.inf.couloir, k = clamp(z - c.z0, 0, c.v.length - 1.001), i = Math.floor(k), f = k - i; return [lerp(c.v[i][0], c.v[i + 1][0], f), lerp(c.v[i][1], c.v[i + 1][1], f)]; }
  /** Sort le point p (rayon r) des obstacles. Renvoie vrai si quelque chose l'a arrêté. */
  pousser(p, r, bornes = true) {
    let t = false; for (const b of this.boites) { if (b.off || b.h < p.y + .35) continue; const dx = p.x - b.c[0], dz = p.z - b.c[2]; if (dx * dx + dz * dz > (b.R + r) * (b.R + r)) continue; const u = dx * b.cos - dz * b.sin, w = dx * b.sin + dz * b.cos, ex = b.t[0] + r - Math.abs(u), ez = b.t[1] + r - Math.abs(w); if (ex <= 0 || ez <= 0) continue; t = true; let a = 0, c = 0; if (ex < ez) a = ex * Math.sign(u || 1); else c = ez * Math.sign(w || 1); p.x += a * b.cos + c * b.sin; p.z += -a * b.sin + c * b.cos; }
    for (const o of this.ronds) { if (o.off || o[3] < p.y + .3) continue; const dx = p.x - o[0], dz = p.z - o[1], R = o[2] + r, d = dx * dx + dz * dz; if (d > R * R) continue; const l = Math.sqrt(d) || .01; t = true; p.x += dx / l * (R - l); p.z += dz / l * (R - l); }
    if (bornes) { const [c, w] = this.couloir(p.z), m = Math.max(.2, w - r); if (Math.abs(p.x - c) > m) { p.x = c + Math.sign(p.x - c) * m; t = true; } p.z = clamp(p.z, -132, 121); } return t;
  }
  /** Le point est-il dans la pierre, le bois ou la terre ? */
  plein(x, y, z, m = 0) {
    if (Math.abs(x) < 31.5 && y < this.hauteur(x, z) + m) return true; for (const b of this.boites) { if (b.off || y > b.h + m) continue; const dx = x - b.c[0], dz = z - b.c[2]; if (dx * dx + dz * dz > (b.R + m) * (b.R + m)) continue; if (Math.abs(dx * b.cos - dz * b.sin) < b.t[0] + m && Math.abs(dx * b.sin + dz * b.cos) < b.t[1] + m) return true; } for (const o of this.ronds) { if (o.off || y > o[3] + m) continue; const dx = x - o[0], dz = z - o[1]; if (dx * dx + dz * dz < (o[2] + m) * (o[2] + m)) return true; } return false;
  }
  maj(dt, cam, pos) {
    this.t.value += dt; this.heros.value.copy(pos); this.triT -= dt; if (this.triT <= 0) { this.triT = .15; this.trier(cam); } const near = pos.z > 15; this.herbeM.visible = near;
    for (const h of this.herse) if (h.k !== h.but) { h.k = clamp(h.k + Math.sign(h.but - h.k) * dt * .42, 0, 1); h.b.off = h.k > .55; h.m.position.y = h.y0 + h.k * 4.3 + (h.k < 1 ? Math.sin(h.k * 90) * .012 : 0); }
    this.braiseT = (this.braiseT || 0) - dt; if (this.braiseT < 0) { this.braiseT = .12; for (const f of this.inf.points.feux) if (Math.abs(f[2] - pos.z) < 22 && Math.random() < .35 * f[3]) this.R.jet(V(f[0], f[1] + .3 * f[3], f[2]), V(.2, 1, 0), 1, { v: 1.1, t: .011, c: [4, 1.5, .4], g: -.8, vie: [.8, 1.9], a: 1 }); }
  }
}
