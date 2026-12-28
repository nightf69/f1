// Chaîne de rendu : ciel, soleil, brume, particules, flous et étalonnage.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const SOLEIL = V(-.60, .52, -.62).normalize(), COULEUR_SOLEIL = new THREE.Color(1, .80, .56);
/** direct : l'image va droit à l'écran, sans les passes de flou et de lueur. px : nombre de points calculés au plus. leger : modèles allégés. simple : matières du décor sans relief. */
export const QUALITE = {
  haute: { ombre: 4096, portee: 17, msaa: 4, dof: true, pr: 1.5, px: 2.9e6, tex: 1024, herbe: 52000, zone: 34, nuages: 5, foret: 95 },
  moyenne: { ombre: 2048, portee: 15, msaa: 4, dof: true, pr: 1, px: 2.1e6, tex: 512, herbe: 26000, zone: 28, nuages: 4, foret: 90, sbires: true },
  basse: { ombre: 1024, portee: 13, direct: true, pr: 1, px: 1.4e6, tex: 512, herbe: 10000, zone: 21, nuages: 3, foret: 80, sbires: true, leger: true },
  legere: { ombre: 1024, portee: 12, direct: true, pr: 1, px: 9.3e5, tex: 512, herbe: 4500, zone: 16, nuages: 2, foret: 70, sbires: true, leger: true, simple: true } };
/** L'air de chaque lieu. ciel : teinte du dôme et de la brume. nuit : étoiles, lune et aurore. ton : lumière reçue par les plantes. env : part du ciel dans l'éclairage des personnages. */
export const AMBIANCES = {
  monde: { soleil: [1, .80, .56], force: 5.2, dir: [-.60, .52, -.62], ciel: [1, 1, 1], brume: [1, 1, 1], densite: .0048, env: .95, nuit: 0, ton: [1, 1, 1], expo: 1.72 },
  anciens: { soleil: [1, .46, .26], force: 3.3, dir: [-.60, .52, -.62], ciel: [.46, .31, .50], brume: [.30, .27, .46], densite: .0125, env: .42, nuit: .45, ton: [.40, .38, .58], expo: 1.80, gens: 1.5 },
  crypte: { soleil: [.62, .80, 1], force: 5.6, dir: [-.26, .93, -.27], ciel: [.55, .75, 1], brume: [.060, .078, .11], densite: .014, env: .40, nuit: 0, ton: [.4, .5, .6], expo: 1.95, gens: 1.5, clos: 1 },
  cimes: { soleil: [.55, .72, 1], force: 2.1, dir: [-.60, .52, -.62], ciel: [.030, .055, .135], brume: [.050, .080, .165], densite: .0072, env: .24, nuit: 1, ton: [.2, .28, .45], expo: 1.95, flammes: 1, neige: 1, gens: 4.5 } };
export const ORDRE = ['legere', 'basse', 'moyenne', 'haute'];

// ------------------------------------------------------------------ ciel et brume partagés par toutes les matières
const S3 = `vec3(${SOLEIL.x.toFixed(4)},${SOLEIL.y.toFixed(4)},${SOLEIL.z.toFixed(4)})`;
export const GLSL_CIEL = `
vec3 cielBase(vec3 d){ float h=max(d.y,0.); float s=max(dot(normalize(vec3(d.x,max(d.y,.02),d.z)),${S3}),0.);
  vec3 z=vec3(.115,.245,.52), m=vec3(.36,.50,.70), b=vec3(.86,.72,.56); vec3 c=mix(b,m,smoothstep(0.,.20,h)); c=mix(c,z,smoothstep(.12,.75,h));
  c+=vec3(1.,.62,.30)*(pow(s,5.)*.34*(1.-smoothstep(0.,.8,h)*.5)+pow(s,40.)*.45); return c; }`;
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vBr;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vBr = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vBr;\n${GLSL_CIEL}\n#endif`;
// La brume se mélange avant la courbe de lumière : rendu direct et rendu par passes donnent alors la même image.
THREE.ShaderChunk.fog_fragment = '';
THREE.ShaderChunk.tonemapping_fragment = `#ifdef USE_FOG
 { float D = length( vBr ); vec3 d = vBr / max( D, 1e-3 ); float y0 = cameraPosition.y + 3., y1 = y0 + vBr.y; float hm = clamp( exp( -max( min( y0, y1 ), 0. ) * .045 ), .12, 1. );
   float f = 1. - exp( -pow( D * fogDensity * hm, 1.35 ) ); gl_FragColor.rgb = mix( gl_FragColor.rgb, cielBase( vec3( d.x, abs( d.y ) * .35, d.z ) ) * fogColor, f ); }
#endif
${THREE.ShaderChunk.tonemapping_fragment}`;
// Rendu direct : courbe AgX et étalonnage faits dans la matière, sortie déjà en sRGB.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = max( 1.055 * pow( AgXToneMapping( color ), vec3( .41667 ) ) - .055, 0. ); float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = max( mix( vec3( l ), c, 1.12 ), 0. ); c = mix( c, c * c * ( 3. - 2. * c ), .40 );
  #ifdef OPAQUE
    c += vec3( .012, .004, -.012 ) * l + vec3( -.004, .0, .010 ) * ( 1. - l );
  #endif
  return c; }`);
const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

export class Rendu {
  constructor(canvas, q) {
    this.q = q; const o = { alpha: false, depth: true, stencil: false, antialias: !!q.direct && !q.simple, powerPreference: 'high-performance' }, context = canvas.getContext('webgl2', o); this.lisse = !!q.direct && !!context.getContextAttributes().antialias; const r = this.renderer = new THREE.WebGLRenderer({ canvas, context, ...o }); this.fx = { mal: { value: 0 }, rb: { value: 0 }, ko: { value: 0 }, arc: { value: 0 } };
    this.sortie(); r.toneMappingExposure = 1.72; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0xffffff, .0048); this.camera = new THREE.PerspectiveCamera(48, 16 / 9, .08, 420); this.shake = 0; this.time = 0; this.foyer = 6;
    this.ciel(); this.lumieres(); this.particules(); this.voile();
  }
  sortie() { const r = this.renderer, d = this.q.direct; r.outputColorSpace = d ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace; r.toneMapping = d ? THREE.CustomToneMapping : THREE.AgXToneMapping; }
  /** Rendu direct : bords sombres et voile rouge des coups reçus, posés en dernier. */
  voile() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { mal: this.fx.mal, arc: this.fx.arc }, vertexShader: 'varying vec2 d;void main(){d=position.xy*.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float mal,arc;varying vec2 d;void main(){float v=smoothstep(.98,.25,length(d*vec2(1.,.86))),m=clamp(mal*(1.-v)*.95+mal*.10,0.,1.);gl_FragColor=vec4(vec3(.33,.012,.018)*m,1.-mix(.62-arc*.25,1.,v)*(1.-m));}' });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const o = this.voileM = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 99; o.visible = !!this.q.direct; this.scene.add(o);
  }
  ciel() {
    const g = new THREE.SphereGeometry(380, 40, 24), m = this.cielM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, teinte: { value: V(1, 1, 1) }, nuit: { value: 0 } }, defines: { OCT: this.q.nuages },
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform float t,nuit;uniform vec3 teinte;varying vec3 d;${GLSL_CIEL}
        float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<OCT;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
        float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
        vec3 etoiles(vec3 v){vec3 q=v*110.,i=floor(q);float k=h3(i);vec3 o=vec3(h3(i+7.),h3(i+13.),h3(i+19.))*.6+.2;float r=length(fract(q)-o);return mix(vec3(.65,.78,1.),vec3(1.,.90,.74),h3(i+3.))*step(.955,k)*smoothstep(.20,.0,r)*(.5+5.*pow(h3(i+5.),6.))*(.75+.25*sin(t*2.6+k*900.));}
        void main(){vec3 v=normalize(d);vec3 c=cielBase(v)*teinte;float s=max(dot(v,${S3}),0.);
          if(v.y>.015){vec2 p=v.xz/(v.y+.16)*1.25+vec2(t*.004,t*.002);float w=fb(p*.8+3.);float n=fb(p+w*.9);float a=smoothstep(.47,.74,n)*smoothstep(.015,.16,v.y);float e=fb(p+w*.9-${S3}.xz*.16);float l=clamp((n-e)*2.6+.55,0.,1.);
            vec3 cl=mix(vec3(.42,.44,.54),vec3(1.32,1.10,.86),l)+vec3(1.,.55,.22)*pow(s,7.)*.9*(1.-a*.6);c=mix(c,cl*teinte,a*mix(.86,.62,step(.9,nuit)));if(nuit>.01&&v.y>.03){c+=etoiles(v)*nuit*(1.-a*.9)*smoothstep(.03,.30,v.y);}
            if(nuit>.9){float x=atan(v.x,-v.z);for(int i=0;i<2;i++){float f=float(i),b=.20+f*.13+.10*n2(vec2(x*1.6+t*.03+f*5.,f))+.05*sin(x*3.+f*2.+t*.05),h=v.y-b,r=n2(vec2(x*14.+t*.22,f*7.+t*.05))*.6+n2(vec2(x*41.-t*.3,f*3.))*.4;c+=mix(vec3(.10,.95,.55),vec3(.35,.25,1.),clamp(h*3.2,0.,1.))*smoothstep(-.02,.015,h)*exp(-max(h,0.)*9.)*(.25+r)*smoothstep(.30,.85,n2(vec2(x*1.1-t*.04,3.+f*4.)))*.17;}}}
          c+=nuit>.9?vec3(.72,.86,1.)*(smoothstep(.99885,.99915,s)*2.6*(.72+.4*n2(v.xy*90.))+pow(s,500.)*.5+pow(s,40.)*.09):teinte*vec3(1.,.86,.62)*(smoothstep(.99955,.99985,s)*22.+pow(s,900.)*3.5+pow(s,90.)*.35);gl_FragColor=vec4(c,1.);${FIN}}` });
    const o = this.dome = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; this.scene.add(o); // après le reste : seul le ciel visible est calculé
    this.envs = {}; this.dir = SOLEIL.clone(); this.scene.environment = this.environnement([1, 1, 1]); this.scene.environmentIntensity = .95;
  }
  /** Éclairage d'ambiance tiré du même ciel, une fois par teinte. */
  environnement(k) {
    return this.envs[k] ||= (() => {
      const s = new THREE.Scene(), b = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { teinte: { value: V(...k) } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 teinte;varying vec3 d;${GLSL_CIEL} void main(){vec3 v=normalize(d);float s=max(dot(v,${S3}),0.);vec3 c=cielBase(v)*1.05;c+=vec3(1.,.72,.40)*pow(s,24.)*2.2;c=mix(vec3(.30,.235,.165),c,smoothstep(-.10,.05,v.y));gl_FragColor=vec4(c*teinte,1.);}` })); s.add(b);
      const p = new THREE.PMREMGenerator(this.renderer), t = p.fromScene(s, .02).texture; p.dispose(); return t; })();
  }
  /** Passe à l'air d'un autre lieu. */
  ambiancer(a) {
    this.air = a; this.dir.set(...a.dir).normalize(); this.repere(); this.soleil.color.setRGB(...a.soleil); this.soleil.intensity = a.force; this.scene.fog.color.setRGB(...a.brume); this.scene.fog.density = a.densite; const m = Math.max(...a.ciel); this.scene.environment = this.environnement(a.ciel.map(x => +(x / m).toFixed(3))); this.scene.environmentIntensity = a.env; const u = this.cielM.uniforms; u.teinte.value.set(...a.ciel); u.nuit.value = a.nuit; this.renderer.toneMappingExposure = a.expo;
  }
  lumieres() {
    const l = this.soleil = new THREE.DirectionalLight(COULEUR_SOLEIL, 5.2), p = this.q.portee, c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(this.q.ombre, this.q.ombre); c.left = c.bottom = -p; c.right = c.top = p; c.near = 1; c.far = 110; l.shadow.bias = -.0006; l.shadow.normalBias = .03; l.shadow.radius = 2.2; this.scene.add(l, l.target);
    this.repere(); this.zoneOmbre = { value: V() }; const m = this.lueur = this.q.direct ? null : new THREE.PointLight(0x8fd0ff, 0, 9, 1.6); if (m) this.scene.add(m); // une seule lampe pour la magie, allumée au besoin
  }
  repere() { const z = this.dir.clone(), x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); this.bL = [x, y, z]; }
  /** Éclaire autour d'un point pendant un court instant. */
  eclairer(p, c, force, duree = .35) { const l = this.lueur; if (!l || force < l.intensity) return; l.position.copy(p); l.color.setRGB(...c); l.intensity = this.lueurF = force; this.lueurD = duree; }
  /** La zone d'ombre nette suit le héros, calée sur ses propres pixels pour ne pas trembler. */
  suivre(c) {
    const [x, y, z] = this.bL, pas = 2 * this.q.portee / this.q.ombre, a = Math.round(c.dot(x) / pas) * pas, b = Math.round(c.dot(y) / pas) * pas, d = c.dot(z), t = this.soleil.target.position.copy(x).multiplyScalar(a).addScaledVector(y, b).addScaledVector(z, d); this.soleil.position.copy(t).addScaledVector(z, 60); this.zoneOmbre.value.copy(t); this.soleil.target.updateMatrixWorld();
  }
  particules() {
    const N = this.NP = 700, g = new THREE.BufferGeometry(); this.pp = new Float32Array(N * 3); this.pv = new Float32Array(N * 3); this.pl = new Float32Array(N); this.pm = new Float32Array(N); this.pt = new Float32Array(N * 4); this.pg = new Float32Array(N); this.pi = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('l', new THREE.BufferAttribute(this.pl, 1)); g.setAttribute('c', new THREE.BufferAttribute(this.pt, 4)); this.pa = new Float32Array(N); g.setAttribute('a', new THREE.BufferAttribute(this.pa, 1));
    this.parts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.NormalBlending, uniforms: { H: { value: 900 } }, vertexShader: 'attribute float l,a;attribute vec4 c;uniform float H;varying float v;varying vec3 k;varying float d;void main(){v=l*a;d=step(.05,c.w);k=c.rgb;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=l>0.?abs(c.w)*(d>.5?1.6-l*.6:1.)*H/-p.z:0.;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float v,d;varying vec3 k;void main(){float r=length(gl_PointCoord*2.-1.);float a=d>.5?pow(max(1.-r,0.),1.6)*.55:smoothstep(1.,.3,r);gl_FragColor=vec4(k,a*v);' + FIN + '}' })); this.parts.frustumCulled = false; this.parts.renderOrder = 6; this.scene.add(this.parts);
    const mk = f => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color(1, .8, .5) }, a: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*p;}', fragmentShader: f })); m.frustumCulled = false; m.visible = false; m.renderOrder = 8; this.scene.add(m); return m; };
    this.eclats = Array.from({ length: 4 }, () => mk('uniform float k,a;uniform vec3 c;varying vec2 u;void main(){float r=length(u),t=atan(u.y,u.x)+a;float s=pow(abs(sin(t*3.5))*.6+abs(sin(t*6.+1.))*.4,6.);float R=1.-k;float ring=exp(-pow((r-R*.75)*14.,2.))*k;float core=exp(-r*r*(18.+R*30.))*k*1.6;gl_FragColor=vec4(c*(core+ring*.35+s*exp(-r*5.)*k*.9)*(1.-smoothstep(.8,1.,r)),1.);' + FIN + '}')); this.iE = 0;
    // onde du coup spécial, couchée au sol
    this.onde = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k;varying vec2 u;void main(){float r=length(u);float a=exp(-pow((r-.86)*13.,2.))+exp(-pow((r-.6)*5.,2.))*.25;gl_FragColor=vec4(vec3(1.,.72,.34)*a*k*2.4*(1.-smoothstep(.95,1.,r)),1.);' + FIN + '}' })); this.onde.visible = false; this.scene.add(this.onde);
  }
  /** sorte : sang-froid du jeu, pas de sang : sueur, poussière, éclats de bois, braises. */
  jet(p, dir, n, { v = 3, t = .012, c = [.9, .95, 1], g = 8.5, vie = [.35, .8], flou = false, a = .85, ouvert = .35 } = {}) { for (let i = 0; i < n; i++) { const k = this.pi = (this.pi + 1) % this.NP; this.pp.set([p.x + rnd(-1, 1) * (flou ? .12 : .02), p.y + rnd(-1, 1) * (flou ? .06 : .02), p.z + rnd(-1, 1) * (flou ? .12 : .02)], k * 3); this.pv.set([dir.x * v * rnd(.3, 1.1) + rnd(-1, 1) * v * ouvert, dir.y * v * rnd(.3, 1) + rnd(-.3, .9) * v * ouvert, dir.z * v * rnd(.3, 1.1) + rnd(-1, 1) * v * ouvert], k * 3); this.pm[k] = rnd(...vie); this.pl[k] = 1; this.pg[k] = g; this.pa[k] = a; const q = rnd(.8, 1.15); this.pt.set([c[0] * q, c[1] * q, c[2] * q, (flou ? 1 : -1) * t * rnd(.5, 1.5) * 1], k * 4); } }
  poussiere(p, n = 14, t = .5) { this.jet(p, V(0, .35, 0), n, { v: 1.3, t, c: [.62, .54, .42], g: -.15, vie: [.6, 1.3], flou: true, a: .5, ouvert: .8 }); }
  impact(p, force, pare, coul) { const h = this.eclats[this.iE = (this.iE + 1) % 4], u = h.material.uniforms; h.position.copy(p); h.scale.setScalar(.27 + force * .42); u.k.value = pare ? .3 : .6; u.c.value.setRGB(...(coul || (pare ? [.55, .72, 1] : [1, .82, .55]))); u.a.value = rnd(6); h.visible = true; }
  lancerOnde(p) { this.onde.position.copy(p); this.onde.position.y += .06; this.onde.visible = true; this.ondeT = 0; }

  composer_(w, h) {
    const q = this.q, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: q.dof ? new THREE.DepthTexture(w, h) : null }), c = this.composer = new EffectComposer(this.renderer, rt); c.addPass(new RenderPass(this.scene, this.camera));
    if (q.dof) { this.dof = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tD: { value: null }, n: { value: .08 }, f: { value: 420 }, foc: { value: 8 }, asp: { value: w / h }, fort: { value: .5 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse,tD;uniform float n,f,foc,asp,fort;varying vec2 u;float Z(vec2 p){float d=texture2D(tD,p).r;return n*f/(f-d*(f-n));}float C(float z){return clamp((z-foc)/z*1.15,0.,1.)*fort;}
        void main(){float z=Z(u),c=C(z);vec4 b=texture2D(tDiffuse,u);if(c<.04){gl_FragColor=b;return;}vec3 s=b.rgb;float w=1.;float R=.0062*c,J=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));for(int i=1;i<20;i++){float r=sqrt((float(i)-.5+J)/20.),a=float(i)*2.39996+J*6.2832;vec2 o=vec2(cos(a),sin(a)*asp)*r*R;float k=C(Z(u+o));float g=smoothstep(.0,.2,k);vec3 q=min(texture2D(tDiffuse,u+o).rgb,vec3(4.));s+=q*g;w+=g;}gl_FragColor=vec4(s/w,1.);}` })); c.addPass(this.dof); }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), .30, .62, 1.05); c.addPass(this.bloom); c.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, mal: { value: 0 }, rb: { value: 0 }, ko: { value: 0 }, arc: { value: 0 }, sol: { value: new THREE.Vector3(.5, .5, 0) }, asp: { value: w / h } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float t,mal,rb,ko,arc,asp;uniform vec3 sol;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        void main(){vec2 d=u-.5;vec3 c=vec3(0.);if(rb>.01){for(int i=0;i<8;i++){c+=texture2D(tDiffuse,u-d*rb*float(i)*.011).rgb;}c/=8.;}else c=texture2D(tDiffuse,u).rgb;
        if(sol.z>.01){vec2 v=(sol.xy-u)*.055;vec3 g=vec3(0.);vec2 q=u+v*h(u*713.+fract(t));for(int i=0;i<14;i++){vec3 x=texture2D(tDiffuse,clamp(q,.002,.998)).rgb;g+=max(x-.72,0.)*(1.-float(i)/14.);q+=v;}c+=g*vec3(1.,.80,.52)*.17*sol.z;}
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12*(1.-ko*.75));c=mix(c,c*c*(3.-2.*c),.40);c+=vec3(.012,.004,-.012)*l+vec3(-.004,.0,.010)*(1.-l);float v=smoothstep(.98,.25,length(d*vec2(1.,.86)));c*=mix(.62-arc*.25,1.,v);c=mix(c,vec3(.55,.02,.03)*(.35+l),mal*(1.-v)*.95+mal*.10);c+=(h(u*911.+fract(t))-.5)*.018;gl_FragColor=vec4(c,1.);}` }); for (const k in this.fx) this.grade.uniforms[k] = this.fx[k]; c.addPass(this.grade);
  }
  taille(w, h) {
    const r = this.renderer, pr = Math.min(devicePixelRatio || 1, this.q.pr, Math.sqrt(this.q.px / (w * h))) * (this.ech || 1), W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)); r.setPixelRatio(1); r.setSize(W, H, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.parts.material.uniforms.H.value = H * .95; if (this.q.direct) return; if (!this.composer) this.composer_(W, H); else { this.composer.setPixelRatio(1); this.composer.setSize(W, H); } if (this.dof) this.dof.uniforms.asp.value = w / h;
  }
  maj(dt) {
    if (this.lueur?.intensity > 0) this.lueur.intensity = Math.max(0, this.lueur.intensity - this.lueurF * dt / this.lueurD); this.time += dt; this.cielM.uniforms.t.value = this.time;
    for (let i = 0; i < this.NP; i++) if (this.pl[i] > 0) { this.pl[i] -= dt / this.pm[i]; this.pv[i * 3 + 1] -= this.pg[i] * dt; const f = this.pt[i * 4 + 3] > 0 ? Math.exp(-2.2 * dt) : 1; for (let k = 0; k < 3; k++) { this.pv[i * 3 + k] *= f; this.pp[i * 3 + k] += this.pv[i * 3 + k] * dt; } if (this.pl[i] < 0) this.pl[i] = 0; } const a = this.parts.geometry.attributes; a.position.needsUpdate = a.l.needsUpdate = a.c.needsUpdate = a.a.needsUpdate = true;
    for (const h of this.eclats) if (h.visible) { const k = h.material.uniforms.k; k.value -= dt * 4.4; if (k.value <= 0) h.visible = false; }
    if (this.onde.visible) { this.ondeT += dt; const u = this.ondeT / .55; this.onde.scale.setScalar(.4 + 5.2 * Math.pow(u, .6)); this.onde.material.uniforms.k.value = Math.max(0, 1 - u); if (u >= 1) this.onde.visible = false; }
  }
  dessiner(dt) {
    const g = this.grade?.uniforms, c = this.camera; this.shake *= Math.exp(-dt * 7.5); if (this.shake > .002) { const s = this.shake; c.position.x += rnd(-1, 1) * s * .035; c.position.y += rnd(-1, 1) * s * .035; c.rotateZ(rnd(-1, 1) * s * .012); } c.updateMatrixWorld(); this.dome.position.copy(c.position); this.dome.updateMatrixWorld();
    const r = this.renderer; r.info.reset(); if (this.q.direct) { r.render(this.scene, c); return; } g.t.value = this.time % 100;
    const s = this._s || (this._s = V()); s.copy(this.dir).multiplyScalar(300).add(c.position).project(c); const f = c.getWorldDirection(this._d || (this._d = V())).dot(this.dir), dans = Math.max(0, 1 - Math.max(Math.abs(s.x), Math.abs(s.y)) * .55); g.sol.value.set(s.x * .5 + .5, s.y * .5 + .5, f > 0 && this.q.dof && this.air.force > 3 ? dans : 0);
    if (this.dof) { this.dof.uniforms.tD.value = this.composer.readBuffer.depthTexture || this.composer.renderTarget2.depthTexture; this.dof.uniforms.foc.value = this.foyer; this.dof.uniforms.f.value = c.far; } this.composer.render(dt);
  }
}
