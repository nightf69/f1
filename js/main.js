// Chef d'orchestre : chargement, menus, entrées (caméra, téléphone, clavier), boucle de jeu, affichage.
import * as THREE from 'three';
import { Rendu, QUALITE, ORDRE } from './rendu.js';
import { Monde } from './monde.js';
import { chargerModele, Perso } from './perso.js';
import { Acteur } from './anim.js';
import { Combat, NIVEAUX } from './combat.js';
import { Niveau, SCENES, QUETES, rangDe, terreDe } from './niveau.js';
import { DONS } from './pouvoirs.js';
import { Cadre, devant, droite, ecart } from './camera.js';
import { Cape } from './arc.js';
import { Son } from './son.js';
import { Detect } from './detect.js';
import { Reseau } from './reseau.js';
import { Camera, dessiner } from './pose.js';
import { Hote } from './lien.js';
import { Echauffement } from './echauffement.js';
import { Touches } from './touches.js';
import { Marques } from './marques.js';
import { Manette, deplacer } from './manette.js';
import { essai, deviner, Reglage } from './reglage.js';

const $ = id => document.getElementById(id), corps = document.body, params = new URLSearchParams(location.search), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const memo = { lire: k => { try { return localStorage.getItem('rodeur-' + k); } catch { return null; } }, ecrire: (k, v) => { try { localStorage.setItem('rodeur-' + k, v); } catch { } } };
const son = new Son(), T = new Touches(memo); let R, M, P, C, N, K, D, cape, marques, mode = 'clavier', cam, hote, ech, points = null, enPause = false, verrou = null, dernierPoint = 0, depart = 0, cine = 0;

const ou = () => corps.dataset.ecran, ecran = n => { if (ou() === n) return; corps.dataset.ecran = n; const f = pad && n === 'titre' ? $('b-manette') : document.querySelector(`#${n} button.grand:not([hidden]), #${n} button:not([hidden])`); if (f && n !== 'calibrage' && n !== 'jeu') f.focus({ preventScroll: true }); };
const fr = t => t.replace(/ ([:!?»])/g, '\u00a0$1'), relancer = (el, cl = 'va') => { el.classList.remove(cl); void el.offsetWidth; el.classList.add(cl); }, filme = () => mode !== 'clavier';
/** La manette et le clavier servent dans la même partie : pad dit lequel des deux a servi en dernier. */
const man = new Manette(); let pad = false; const lequel = l => filme() ? l[0] : pad && l[2] ? man.nommer(l[2]) : T.texte(l[1]);

// ------------------------------------------------------------------ chargement
async function charger() {
  if (!document.createElement('canvas').getContext('webgl2')) { $('ch-texte').textContent = 'Ce navigateur ne sait pas afficher de 3D (WebGL 2). Essaie avec une version récente de Chrome, Edge ou Firefox.'; return; }
  let n = 0; const total = 17, pas = t => { n++; $('ch-barre').style.transform = `scaleX(${Math.min(1, n / total)})`; if (t) $('ch-texte').textContent = t; };
  try {
    await Promise.all([document.fonts.load('800 40px "Grenze Gotisch"'), document.fonts.load('600 40px Grenze')]).catch(() => { });
    carte = essai(); const force = params.get('qualite') || memo.lire('image'), auto = !QUALITE[force], su = memo.lire('auto'); qualite = auto ? QUALITE[su] ? su : deviner(carte) : force; const q = { ...QUALITE[qualite] }; R = new Rendu($('scene'), q); R.taille(innerWidth, innerHeight); M = new Monde(R);
    const [, reseau, ...l] = await Promise.all([M.charger(() => pas()), Reseau.charger('modeles/coups.json'), ...['heros', 'brigand', 'archer', 'colosse', 'chef'].map(n => chargerModele(n, { leger: n === 'heros' ? q.leger : q.sbires, aniso: q.simple ? 1 : q.direct ? 2 : 4 }).then(m => (pas(), m)))]), modeles = Object.fromEntries(l.map(m => [m.nom, m])); pas('Mise en place des personnages'); await new Promise(r => setTimeout(r, 20));
    P = new Acteur(new Perso(modeles.heros), { player: true, sol: (x, z) => M.hauteur(x, z) }); R.scene.add(P.f.group); const io = { son, ecran: evenement }; C = new Combat(R, M, P, modeles, io); N = new Niveau(R, M, C, io); K = new Cadre(R.camera, C, M); cape = new Cape(P, R.scene, M); D = new Detect(geste, reseau); marques = new Marques($('marques'), C, R.camera, q.direct ? 1 : 2);
    pas('Mise en lumière'); await new Promise(r => setTimeout(r, 20)); N.aller(0); C.animer(1 / 60); poser(); K.aller('titre', true); for (let i = 0; i < 4; i++) tour(1 / 60); await prechauffer(modeles); reglage = new Reglage(R, qualite, image);
    if (!carte.logiciel) { pas('Réglage de l’image pour ta carte graphique'); await new Promise(r => setTimeout(r, 30)); C.passer('jeu'); K.aller('jeu', true); P.yaw = K.yaw = Math.PI; for (let i = 0; i < 6; i++) tour(1 / 60); const ok = reglage.eprouver(), i = ORDRE.indexOf(qualite), autre = !ok ? ORDRE[i - 1] : reglage.mesure.plein < 3.2 && !su ? ORDRE[i + 1] : null, essais = +(session.lire('essais') || 0); poser(); K.aller('titre', true); for (let i = 0; i < 4; i++) tour(1 / 60);
      if (auto) { if (autre && essais < 3 && !('clavier' in corps.dataset)) { memo.ecrire('auto', autre); session.ecrire('essais', essais + 1); $('ch-texte').textContent = 'Réglage de l’image pour ta carte graphique'; location.reload(); return; } memo.ecrire('auto', autre && 'clavier' in corps.dataset ? autre : qualite); } session.ecrire('essais', 0); } else reglage.taille(.5);
    $('carte').hidden = !carte.logiciel; image(1 / 60); pas(); await new Promise(r => setTimeout(r, 60)); choixImage(); ecran('titre'); requestAnimationFrame(boucle);
  } catch (e) { console.error(e); $('ch-texte').textContent = 'Le chargement a échoué (' + (e.message || e) + '). Recharge la page.'; }
}
/** Dessine une fois tout ce que la partie montrera : matières compilées et textures envoyées avant de jouer, pas en plein combat. */
async function prechauffer(modeles) {
  const v = R.camera.getWorldDirection(new THREE.Vector3()), L = Object.values(modeles).map((m, i) => { const p = new Perso(m); p.group.position.copy(R.camera.position).addScaledVector(v, 4 + i * .6); p.group.position.y -= 1; R.scene.add(p.group); return p; }), vus = [];
  R.scene.traverse(o => { if (o.isMesh || o.isPoints) { vus.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); if (R.composer) R.renderer.setRenderTarget(R.composer.renderTarget1); try { await R.renderer.compileAsync(R.scene, R.camera); } catch { } R.renderer.setRenderTarget(null); const e = R.ech; R.ech = .25; R.taille(innerWidth, innerHeight); image(1 / 60); image(1 / 60); for (const [o, a, b] of vus) { o.visible = a; o.frustumCulled = b; } for (const p of L) p.group.removeFromParent(); R.ech = e; R.taille(innerWidth, innerHeight);
}
/** Le héros au repos à l'entrée du bois, sans personne autour : accueil et essais des gestes. */
function poser() { N.aller(0); C.vider(); C.passer('attente'); P.setState('repos'); P.pos.set(-1.7, 0, 100); P.pos.y = M.hauteur(-1.7, 100); P.last.copy(P.pos); P.yaw = Math.PI; }

// ------------------------------------------------------------------ boucle
const coin = { x: 0, z: 0, t: 0, t0: -9, fuite: 0, recul: false };
let t0 = 0, qualite = 'moyenne', temps = 0, carte = null, reglage = null, calcul = 0;
const session = { lire: k => { try { return sessionStorage.getItem('rodeur-' + k); } catch { return '9'; } }, ecrire: (k, v) => { try { sessionStorage.setItem('rodeur-' + k, v); } catch { } } };
function tour(dt) {
  if (enPause) return; const g = C.update(dt); if (C.mode !== 'attente') N.maj(g); else if (ou() === 'calibrage') imiter(dt); C.animer(g, cape); K.update(dt); M.maj(g, R.camera, P.pos); R.maj(g); if (!(cine > 0) || (cine -= dt) > 0) return; cine = 0; K.aller('jeu');
}
function image(dt) { R.suivre(P.pos); R.foyer = K.foyer; R.dessiner(dt); }
/** Le jeu garde sa vitesse même si l'image ne suit pas : une image longue compte pour plusieurs pas. */
function boucle(t) {
  requestAnimationFrame(boucle); const brut = (t - t0) / 1000; t0 = t; if (brut <= 0) return; const d0 = performance.now(), dt = Math.min(brut, .2), n = Math.ceil(dt / .034); temps += dt; manette(dt); entrees(dt); conseil(dt); for (let i = 0; i < n; i++) tour(dt / n); image(dt); if (ou() === 'jeu') { jauges(); ambiance(dt); marques.objectif = cine || passage ? null : N.vise; marques.dessiner(enPause ? 0 : dt, filme()); } son.ambiance(P.pos, M.inf.points.feux, M.nom); vues(t); calcul += (performance.now() - d0 - calcul) * .05; if (brut < 1) adapter(brut * 1000, t);
}
/** Ajuste la définition à ce que l'ordinateur tient vraiment. */
function adapter(ms, t) {
  reglage.suivre(ms, t); if (reglage.lent > 6 && qualite !== ORDRE[0]) { reglage.lent = 0; const suite = ORDRE[ORDRE.indexOf(qualite) - 1]; if (QUALITE[memo.lire('image')]) return; memo.ecrire('auto', suite); alerte('Ton PC peine. Image plus légère au prochain lancement, ou tout de suite dans le menu pause.', 7000); }
}
const NOMS = { legere: 'légère', basse: 'simple', moyenne: 'belle', haute: 'maximale' };
/** Une ligne lisible à l'écran, pour savoir ce qui freine. */
function mesures() {
  const d = R.renderer.domElement, i = reglage; return `Image ${NOMS[qualite]}, ${d.width} × ${d.height}, ${Math.round(i.fps)} par seconde (calcul ${calcul.toFixed(0)} ms, pires ${Math.round(i.pire)} ms). ` + (mode === 'pc' && cam?.ips ? `Caméra lue ${Math.round(cam.ips)} fois par seconde (${cam.sorte || '?'}, ${Math.round(cam.ms)} ms). ` : '') + `Carte : ${carte.nom || 'inconnue'}.`;
}
/** Menu pause : changer de qualité recharge la page, la partie reprend à la scène atteinte. */
function choixImage() {
  const v = memo.lire('image') || 'auto'; for (const x of document.querySelectorAll('input[name=image]')) { x.checked = x.value === v; x.onchange = () => { memo.ecrire('image', x.value); if (x.value === 'auto') memo.ecrire('auto', ''); session.ecrire('essais', 0); if (params.has('qualite')) { params.delete('qualite'); location.search = params; } else location.reload(); }; }
}

// ------------------------------------------------------------------ affichage pendant le jeu
const X = v => `scaleX(${clamp(v, 0, 1).toFixed(3)})`, hv = $('h-vie'), hv2 = hv.previousElementSibling, hs = $('h-souffle'), hj = document.querySelector('#h-jauge .p'), bc = $('cible'), cv = $('c-vie'), cv2 = cv.previousElementSibling, cn = $('c-nom'), hm = $('h-magie'), av = $('avance'); let cibleVue = null, avT = -1;
function jauges() {
  const j = C.j; hv2.style.transform = hv.style.transform = X(j.vie / j.max); hs.style.transform = X(j.souffle / 100); hj.style.strokeDashoffset = 100 - j.jauge; $('h-jauge').classList.toggle('plein', j.jauge >= 100); const mg = C.mg; $('moi').classList.toggle('magie-va', mg.jauge); if (mg.jauge) { hm.style.transform = X(mg.m / 100); hm.parentElement.classList.toggle('casse', mg.casse > 0 || mg.ouvert && mg.m < 25); }
  const b = C.boss, e = b && b.etat !== 'repos' && (b.vivant || b.t < 1.5) ? b : C.viseT > 0 ? C.vise : C.enCombat ? C.cible : null, va = !!e && C.mode !== 'perdu'; bc.classList.toggle('va', va); if (e) { if (e !== cibleVue) { cibleVue = e; cn.textContent = e.S.nom; bc.classList.toggle('chef', e.boss); cv2.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { cv2.style.transition = ''; })); } cv2.style.transform = cv.style.transform = X(e.vie / e.max); }
  if (al.startsWith('Jauge') && j.jauge < 100) alerte('', 1); av.classList.toggle('va', avT === 0 && !C.enCombat && C.vP < 1 && C.mode === 'jeu');
}
let calme = 0;
/** La musique suit ce qui se passe. */
function ambiance(dt) { if (avT > 0) avT = Math.max(0, avT - dt); if (C.mode === 'perdu' || C.mode === 'attente') return; const chef = C.boss?.vivant && C.boss.etat !== 'repos', actif = C.E.some(e => e.vivant && e.etat !== 'repos'); calme = actif ? 0 : calme + dt; if (N.etat === 'gagnee' && N.i === SCENES.length - 1) return; if (chef || cine) son.musique('chef'); else if (actif) son.musique('combat'); else if (calme > 3.5) son.musique('balade'); }
let al = '', alT = 0; function alerte(m, d = 5000) { $('h-alerte').textContent = al = m; clearTimeout(alT); alT = setTimeout(() => { $('h-alerte').textContent = al = ''; }, d); }
const mot = $('mot'), grand = $('grand'), dire = (t, d = 1.5, s = '') => { grand.textContent = t; if (s) { const x = document.createElement('small'); x.textContent = s; grand.append(x); } grand.style.setProperty('--d', d + 's'); relancer(grand); };
let lieuT = 0; function lieu(nom, aide = '', d = 7000) { $('l-nom').textContent = nom; $('l-aide').textContent = fr(aide); $('lieu').classList.add('va'); clearTimeout(lieuT); lieuT = setTimeout(() => $('lieu').classList.remove('va'), aide ? d : 3600); }
// [à la caméra, au clavier, à la manette si le texte change]
const AIDES = {
  marche: ['Balance les bras pour avancer, plie les coudes et accélère pour courir, penche-toi pour tourner.', '{avancer} pour avancer, {bas} pour reculer, {courir} pour courir, souris pour regarder autour. Échap montre toutes les touches.', 'Stick gauche pour avancer ou reculer, {RB} pour courir, stick droit pour regarder autour.'],
  bois: ['Frappe pour de vrai. Poings au visage pour parer, penche-toi pour esquiver.', '{jab} et {direct} frappent, {garde} pare, {gauche} et {droite} esquivent.', '{gauche} et {haut} frappent, {LB} pare, le stick gauche esquive.'],
  camp: ['Trois coups qui touchent, puis un crochet ou un uppercut : l’adversaire décolle. Arrive en courant et le premier coup le projette aussi.', 'Trois coups qui touchent, puis un crochet ({crochetG}, {crochetD}) ou un uppercut ({uppercutG}, {uppercutD}) : l’adversaire décolle. Arrive en courant et le premier coup le projette aussi.', 'Trois coups qui touchent, puis un crochet ({bas}) ou un uppercut ({droite}) : l’adversaire décolle. Arrive en courant et le premier coup le projette aussi.'],
  veilleurs: ['Trois pierres dorment au bord du sentier. Bats ceux qui les gardent, puis approche-toi.', 'Trois pierres dorment au bord du sentier. Bats ceux qui les gardent, puis approche-toi.'],
  'veilleurs-2': ['Le spectre lance des orbes : penche-toi pour les éviter. De près, il disparaît.', 'Le spectre lance des orbes : {gauche} ou {droite} pour les éviter. De près, il disparaît.', 'Le spectre lance des orbes : stick à gauche ou à droite pour les éviter. De près, il disparaît.'],
  cercle: ['Sa peau de pierre arrête les coups. Esquive les siens : il rougeoie, et là tu peux le blesser.', 'Sa peau de pierre arrête les coups. Esquive les siens : il rougeoie, et là tu peux le blesser.'],
  pont: ['Le colosse prépare ses coups longtemps. Esquive, puis frappe pendant qu’il est ouvert. Un crochet des lames touche aussi ses voisins.', 'Le colosse prépare ses coups longtemps. Esquive, puis frappe pendant qu’il est ouvert. Un crochet des lames ({crochetG}, {crochetD}) touche aussi ses voisins.', 'Le colosse prépare ses coups longtemps. Esquive, puis frappe pendant qu’il est ouvert. Un crochet des lames ({bas}) touche aussi ses voisins.'],
  porte: ['Deux archers sur le rempart. Un bras tendu, l’autre main à la joue, puis lâche. Trop près : écarte les deux bras, mains basses, tu recules.', 'Deux archers sur le rempart. Clic ou {arc} maintenu pour tendre l’arc, relâche pour tirer. Trop près : {bas} pour reculer.', 'Deux archers sur le rempart. {RT} maintenu pour tendre l’arc, stick droit pour viser, relâche pour tirer. Trop près : stick vers le bas pour reculer.'],
  necropole: ['Quatre sceaux rouges ferment la grille du fond. Les poings les brisent, les flèches aussi.', 'Quatre sceaux rouges ferment la grille du fond. Les coups les brisent, les flèches aussi.'],
  place: ['Poings au visage juste avant le coup : l’écu renvoie les flèches et les orbes à celui qui les a lancées.', '{garde} juste avant le coup : l’écu renvoie les flèches et les orbes à celui qui les a lancées.', '{LB} juste avant le coup : l’écu renvoie les flèches et les orbes à celui qui les a lancées.'],
  'cretes-1': ['Trois cristaux éteints flottent autour de la terrasse. Une flèche dans chacun les allume.', 'Trois cristaux éteints flottent autour de la terrasse. Une flèche dans chacun les allume.'],
  observatoire: ['Il lance ses orbes de loin. Ouvre l’écu au dernier moment, elles repartent vers lui.', 'Il lance ses orbes de loin. {garde} au dernier moment, elles repartent vers lui.', 'Il lance ses orbes de loin. {LB} au dernier moment, elles repartent vers lui.'],
  marches: ['Un coup droit donné de loin lance le trait de lumière.', '{jab} ou {direct}, sans personne à portée, lance le trait de lumière.', '{gauche} ou {haut}, sans personne à portée, lance le trait de lumière.'] };
const aide = k => AIDES[k] ? lequel(AIDES[k]) : '';

function evenement(e, d) {
  switch (e) {
    case 'texte': mot.textContent = d.t; mot.className = d.c; relancer(mot); break;
    case 'combo': if (d.n > 1) { $('k-n').textContent = d.n; $('combo').classList.add('va'); relancer($('k-n'), 'bat'); } else $('combo').classList.remove('va'); break;
    case 'jauge': son.valider(); if (!jaugeDite) { jaugeDite = true; alerte(lequel(['Jauge pleine : lève les deux bras', 'Jauge pleine : touche {onde}', 'Jauge pleine : {LT}']), 6000); } break;
    case 'annonce': d.e.menace = d.e.menace0 = d.tele; break;
    case 'fleche': marques.fleche(d.e, d.t); break;
    case 'vise': d.e.visee = 1.75; break;
    case 'casse': N.casser(d.o, d.dir); break;
    case 'scene': avT = -1; if (d.s.chef) presenter('Le sénéchal', 'Il tient le château'); else if (C.boss?.etat === 'repos') { presenter(C.boss.S.nom, BOSS[C.boss.k]); lieu(d.s.nom, aide(d.s.id), 11000); } else { son.scene(); lieu(d.s.nom, aide(d.s.id)); } break;
    case 'libre': avT = 2.5; if (SCENES[d.i].id === 'porte') lieu(SCENES[d.i].nom, aide('porte'), 9000); break;
    case 'atteinte': memo.ecrire('scene', SCENES[d.i].id); break;
    case 'quete': $('quete').classList.toggle('va', !!d); if (d) { $('q-titre').textContent = d.titre; $('q-texte').textContent = fr(d.texte + (d.total ? ` : ${d.n} sur ${d.total}` : '')); relancer($('quete'), 'bat'); } break;
    case 'etape': { const k = SCENES[N.i].id + '-' + d.k; if (AIDES[k]) lieu(SCENES[N.i].nom, aide(k), 9000); avT = 1.5; break; }
    case 'appel': avT = -1; break;
    case 'sortie': avT = -1; lieu('Un passage s’ouvre', `Il mène vers ${SCENES[d.i].nom.replace(/^L/, 'l')}. Entre dans la lumière.`, 9000); break;
    case 'passage': passer(d.i); break;
    case 'don': recompenser(d); break;
    case 'renfort': lieu('Du renfort', 'Le sénéchal appelle sa garde.'); break;
    case 'chute': son.sourd(true); K.aller('chute'); $('combo').classList.remove('va'); $('effort').classList.toggle('va', !d.dernier); $('effort').querySelector('i').style.transform = 'scaleX(0)'; if (d.dernier) dire('À terre', 2.6); break;
    case 'compte': if (C.j.chutes < 3) dire(String(d.s), .95); break;
    case 'effort': $('effort').querySelector('i').style.transform = X(d.n / d.but); son.valider(); break;
    case 'releve': $('effort').classList.remove('va'); setTimeout(() => { if (C.mode === 'reprise') K.aller('jeu'); }, 700); break;
    case 'reprise': son.sourd(false); K.aller('jeu'); break;
    case 'perdu': $('effort').classList.remove('va'); son.sourd(false); son.musique('defaite'); $('p-texte').textContent = `${SCENES[N.i].nom} ${N.et ? 'reprend à la dernière étape' : 'reprend depuis le début'}, avec toute ta vie.`; liberer(); setTimeout(() => { if (C.mode === 'perdu') ecran('perdu'); }, 900); break;
    case 'gagne': gagner(); break;
  }
}
let jaugeDite = false;
const BOSS = { gardien: 'Il veille sur les lames', conjureur: 'Il garde le trait de lumière' };
function presenter(nom, quoi) { cine = 3.6; K.aller('chef', true); son.scene(); setTimeout(() => { if (cine > 0) dire(nom, 2.6, quoi); }, 500); }

// ------------------------------------------------------------------ passages et récompenses
let passage = false; const attendre = ms => new Promise(r => setTimeout(r, ms)), noir = (oui, nom = '') => { $('v-nom').textContent = nom; $('voile').classList.toggle('va', oui); };
/** Fondu au noir, chargement du lieu s'il manque, puis la scène. */
async function passer(i, reprise = false, sec = false) {
  if (passage) return; passage = true; noir(true, SCENES[i].nom); if (!sec) son.portail(); await attendre(sec ? 80 : 620);
  try { await M.ouvrir(terreDe(i)); } catch (e) { console.error(e); passage = false; noir(false); liberer(); erreur('Le lieu ne se charge pas', 'La connexion a lâché pendant le téléchargement. Ta partie est gardée.', () => { ecran('jeu'); passer(i, reprise, true); capturer(); }); return; }
  cine = 0; if (ou() !== 'jeu' && ou() !== 'pause') { passage = false; noir(false); return; } debuter(i, reprise); for (let k = 0; k < 3; k++) { const p = enPause; enPause = false; tour(1 / 60); enPause = p; image(1 / 60); await attendre(20); } await attendre(sec ? 60 : 260); passage = false; noir(false);
}
/** Le pouvoir gagné : le rôdeur le montre, le texte dit comment s'en servir. */
function recompenser({ don, i }) {
  const d = DONS[don]; cine = 60; avT = -1; $('lieu').classList.remove('va'); C.mg.montrer(don); P.yaw = 0; if (don !== 'bouclier') P.setState('victoire'); K.aller('don', true); son.don(); $('d-nom').textContent = d.nom; $('d-quoi').textContent = fr(d.quoi); $('d-geste').textContent = fr(lequel(d.geste));
  const vivant = () => N.etat === 'gagnee' && N.i === i - 1, pret = async ms => { for (let t = 0; t < ms; t += 100) { await attendre(100); if (enPause) t -= 100; } }; (async () => { await pret(500); if (vivant()) $('don').classList.add('va'); await pret(7600); $('don').classList.remove('va'); C.mg.montrer(null); if (vivant() && ou() === 'jeu') { P.setState('garde'); passer(i); } })();
}
/** Dans le menu pause : ce que le rôdeur sait faire, et où trouver le reste. */
function listerPouvoirs() {
  const z = $('pouvoirs'); z.replaceChildren(); for (const k in DONS) { const p = document.createElement('p'), b = document.createElement('b'), a = C.mg.dons[k], s = SCENES.find(s => s.etapes?.some(e => e.don === k)); b.textContent = DONS[k].nom; p.className = a ? '' : 'non'; p.append(b, fr(a ? `. ${lequel(DONS[k].geste)}` : `. ${QUETES[k]} se termine ici : ${s.nom.replace(/^L[ae’] ?/, m => m.toLowerCase())}.`)); z.append(p); }
}
function gagner() {
  avT = -1; memo.ecrire('scene', 'bois'); son.musique('victoire'); setTimeout(() => { if (ou() !== 'jeu') return; C.passer('attente'); P.setState('victoire'); K.aller('victoire'); }, 2600);
  const s = C.j.st, m = Math.floor(C.tJeu / 60), z = $('f-stats'), l = (a, b) => { for (const [t, k] of [[a, ''], [b, 'n']]) { const x = document.createElement('span'); x.textContent = t; x.className = k; z.append(x); } }; z.replaceChildren();
  $('f-quand').textContent = `${C.niveau.nom}, ${m} min ${String(Math.floor(C.tJeu % 60)).padStart(2, '0')} s${depart ? ', depuis ' + SCENES[depart].nom.toLowerCase() : ''}`; l('Adversaires battus', s.vaincus); l('Coups portés', s.lances ? `${s.touches} sur ${s.lances}` : 0); l('Plus longue série', s.combo); l('Contres', s.contres); if (s.renvois) l('Attaques renvoyées', s.renvois); if (s.traits) l('Traits lancés', s.traits); if (s.quetes) l('Pouvoirs gagnés', s.quetes); l('Coups esquivés', s.evites); l('Flèches au but', s.tires ? `${s.mouche} sur ${s.tires}` : 0); l('Chutes', s.chutes); setTimeout(() => { if (ou() === 'jeu' && C.mode === 'attente') { liberer(); ecran('fin'); } }, 6400);
}

// ------------------------------------------------------------------ entrées
const tenue = id => T.tenue(id, C.enCombat), axe = (a, b) => (tenue(a) ? 1 : 0) - (tenue(b) ? 1 : 0); let clic = false, arcK = null, recule = false, course = false;
const versEpaule = (e, y, c = e.f.world('spine02', new THREE.Vector3())) => { let p = 0; for (let i = 0; i < 3; i++) { const o = droite(y).multiplyScalar(.68).add(P.pos); o.y += 1.76; const v = c.clone().sub(o); y = Math.atan2(v.x, v.z); p = Math.atan2(v.y, Math.hypot(v.x, v.z)); } return { yaw: y, pitch: p }; };
/** Direction, vue depuis l'épaule du tireur, de l'adversaire le plus proche de l'axe donné. */
function cibler(yaw, large) {
  let best = null, bs = large; for (const e of C.cibles()) { if (!e.vivant || !e.f.group.visible) continue; const c = e.f.world('spine02', new THREE.Vector3()); const { yaw: y, pitch: p } = versEpaule(e, yaw, c), L = c.distanceTo(P.pos), s = Math.abs(ecart(yaw, y)) + L * .006 + (e.etat === 'sol' ? .3 : 0) + (e.poste && !C.ligne(e, P.pos.x, P.pos.z).libre ? .6 : 0); if (L < 46 && s < bs) { bs = s; best = { e, yaw: y, pitch: p }; } } return best;
}
/** Hausse la plus haute qu'il puisse viser, environ 70 degrés. */
const HAUSSE = 1.22, RECUL = -1.8;
/** Au début du tir : cible, et place où reculer si elle est trop haute ou masquée par le mur. */
const viserA = (c, y, p) => { const E = C.entree; E.but = c ? C.placeTir(c.e) : null; E.butT = 9; return { t: 0, e: c?.e, vu: E.but && { yaw: c.yaw, pitch: c.pitch }, yaw: c ? c.yaw : y, pitch: c ? c.pitch : p }; };
/** Pendant que le héros recule arc bandé, la visée reste sur sa cible : renvoie de combien elle a tourné. */
function suivreCible() {
  const a = arcK, v = a.vu; if (!v) return [0, 0]; if (!a.e.vivant) { C.entree.but = a.vu = null; return [0, 0]; } const c = versEpaule(a.e, v.yaw); a.vu = !C.entree.but && C.vP > -.05 ? null : c; return [ecart(v.yaw, c.yaw), c.pitch - v.pitch];
}
/** Deux archers au-dessus de la tête : on dit comment s'éloigner. */
let sousT = 0; function conseil(dt) {
  const dessous = C.E.some(e => e.vivant && e.poste && Math.atan2(e.A.pos.y - P.pos.y, Math.hypot(e.A.pos.x - P.pos.x, e.A.pos.z - P.pos.z)) > .92), haut = dessous && ou() === 'jeu' && C.mode === 'jeu' && !C.enCombat && !C.entree.arc && C.entree.v > -.2; if ((C.entree.arc || !dessous) && al.startsWith('Trop près des')) alerte('', 1); sousT = haut ? sousT + dt : Math.min(sousT, 0); if (sousT > 1.2) { sousT = -9; alerte(lequel(['Trop près des archers : écarte les deux bras, mains basses, pour reculer', 'Trop près des archers : {bas} pour reculer', 'Trop près des archers : stick vers le bas pour reculer']), 5000); }
}
function entrees(dt) {
  const E = C.entree; E.vue = filme() ? P.yaw : K.yaw; if (cine || passage || C.mode === 'attente' || ou() !== 'jeu') { E.v = E.garde = E.x = E.bas = 0; E.cap = null; E.arc = false; E.tension = 0; E.but = null; arcK = null; if (!filme() || !points) { P.track = null; P.phJoueur = null; } if (ou() !== 'calibrage') return; }
  if (!filme()) {
    E.filme = false; P.track = null; P.phJoueur = null; P.bras = 1; const m = pad && man.la ? man : null, G = m?.G, D2 = m?.D; E.aimant = m ? .06 : 0;
    const dx = axe('droite', 'gauche') + (G?.x || 0), dz = (tenue('avancer') ? 1 : 0) - (tenue('bas') || tenue('recul') ? 1 : 0) - (G?.y || 0) - (m?.b.cBas ? 1 : 0), cote = axe('gauche', 'droite'), tir = clic || tenue('arc') || !!m?.b.RT, tend = tir && C.arcPossible();
    if (tend && !arcK) { let c = cibler(K.yaw, .5); if (!c) { c = cibler(K.yaw, 1.4); if (c && !(c.e.poste && (c.pitch > .7 || !C.ligne(c.e, P.pos.x, P.pos.z).libre))) c = null; } arcK = viserA(c, K.yaw, 0); E.yaw = arcK.yaw; E.pitch = arcK.pitch; }
    if (tend) {
      arcK.t += dt; const [sy, sp] = suivreCible(); E.yaw += sy; E.pitch += sp; E.tension = Math.min(1, arcK.t / .8); E.yaw += cote * .8 * dt; E.pitch += axe('avancer', 'bas') * .5 * dt;
      if (m) { const k = lerp(1.9, 1.1, E.tension) * (C.verrou ? .5 : 1) * dt; /* plus lent quand la visée tient quelqu'un */ E.yaw -= (D2.x * D2.l + G.x * .4) * k; E.pitch -= (D2.y * D2.l + G.y * .4) * k * .8; } E.pitch = clamp(E.pitch, -.9, HAUSSE);
    } else { if (arcK && !tir) C.decocher(R.camera); if (!tir) arcK = null; if (m && !C.enCombat && D2.l) K.tourner(D2.x * D2.l * 2.9 * dt, D2.y * D2.l * 1.7 * dt); }
    E.arc = tend; E.garde = tenue('garde') || m?.b.LB ? 1 : 0;
    // au combat, le stick esquive franchement, d'un seul côté à la fois
    const sx = G && Math.abs(G.x) > .45 && Math.abs(G.x) > Math.abs(G.y) ? -Math.sign(G.x) : 0, sy2 = G && !sx && Math.abs(G.y) > .5 ? Math.sign(G.y) : 0; E.x = cote || sx;
    if (m?.neuf.L3) course = true; if (!m || G.l < .3) course = false;
    if (C.enCombat) { E.bas = tenue('bas') || sy2 > 0 ? 1 : 0; E.v = tenue('recul') || m?.b.cBas ? RECUL : tenue('avancer') || sy2 < 0 ? 1 : 0; E.cap = null; recule = false; }
    else {
      E.bas = 0; const l = Math.hypot(dx, dz), on = l > .05; recule = on && dz < 0 && (!G?.l || -dz > Math.abs(dx) * (recule ? .7 : 1.1)); const court = tenue('courir') || m?.b.RB || course, pas = G?.l ? lerp(1.2, 3, clamp(G.l * 1.15, 0, 1)) : 3;
      E.v = !on || E.garde ? 0 : recule ? RECUL : court ? 5.2 : pas; E.cap = !on ? null : recule ? K.yaw + Math.atan2(dx, -dz) : K.yaw - Math.atan2(dx, dz); /* en arrière, il garde les yeux devant lui */
    } return;
  }
  const vu = performance.now() - dernierPoint < 600 && D.track.ok, A = D.arc, Q = D.marche; E.filme = vu; E.garde = vu ? D.garde : 0; E.x = vu ? D.x : 0; E.bas = vu ? D.bas : 0; P.track = vu ? D.track : null; E.v = !vu ? 0 : D.recul.actif ? RECUL : Q.v; P.phJoueur = vu && Q.actif ? D.phase : null; P.bras = vu && Q.actif ? clamp(.55 + Q.amp * .8, .7, 1.3) : 1;
  // on tourne en se penchant ; droit, le chemin ramène vers l'avant
  const but = E.v < 0 ? Math.atan2(P.pos.x - N.chemin(P.pos.z + 5, P.pos.x), -5) : Math.atan2(N.chemin(P.pos.z - 5, P.pos.x) - P.pos.x, -5), vers = E.v < 0 ? null : N.cap(), l = D.vire, [cx, lx] = M.couloir(P.pos.z - 4), serre = .20 + .6 * clamp(Math.abs(P.pos.x - cx) - lx + .8, 0, 1); /* le passage se resserre devant : on se recentre plus vite */ E.cap = P.yaw + l * .24 + ecart(P.yaw, vers ?? but) * (vers === null ? serre : .5) * clamp(1 - Math.abs(l) * 3, 0, 1);
  // coincé contre un pilier ou un rocher : on se tourne vers le milieu du chemin le temps de le contourner
  const pas = Math.hypot(P.pos.x - coin.x, P.pos.z - coin.z); coin.x = P.pos.x; coin.z = P.pos.z; coin.t = E.v > .8 && !C.enCombat && pas < E.v * dt * .4 ? coin.t + dt : Math.max(0, coin.t - dt * 2); if (coin.t > .35 && coin.fuite <= 0) { coin.recul = coin.t0 > temps - 3; coin.t0 = temps; coin.t = 0; coin.fuite = coin.recul ? 1.5 : .7; } if ((coin.fuite -= dt) > 0) { const c = N.chemin(P.pos.z, P.pos.x) - P.pos.x; if (Math.abs(c) > .8) E.cap = Math.atan2(c, coin.recul ? 4 : -.8); }
  if (vu && A.actif && C.arcPossible()) {
    if (!arcK) { const y0 = C.cible && C.enCombat ? P.yaw : K.yaw; let c = cibler(y0, 1.3); if (!c) { c = cibler(y0, 5); if (c?.e.etat === 'repos') c = null; } /* personne devant : il se tourne vers celui qui reste */ arcK = viserA(c, K.yaw, .02); } const [sy, sp] = suivreCible(); arcK.yaw += sy; arcK.pitch += sp; let y = arcK.yaw + A.dx, p = clamp(arcK.pitch + A.dy, -.8, HAUSSE); const c = cibler(y, .24); if (c) { if (c.e.poste) p = Math.min(p, c.pitch + .08); /* au-dessus d'un archer posté il n'y a que le ciel : lever trop haut le bras ne fait pas manquer */ const k = clamp(1 - Math.hypot(ecart(y, c.yaw), p - c.pitch) / .20, 0, 1) * .85; y += ecart(y, c.yaw) * k; p = lerp(p, c.pitch, k); } E.arc = true; E.yaw = y; E.pitch = p; E.tension = A.tension;
  } else { E.arc = false; arcK = null; }
  if (ou() === 'jeu') { const m = performance.now() - dernierPoint > 1500 ? (mode === 'telephone' ? 'Le téléphone n’envoie plus rien' : 'La caméra ne répond plus') : !D.track.ok ? 'Je ne te vois plus' : D.cadre === 'pres' ? 'Tu es trop près de la caméra' : D.cadre === 'tete' ? 'Ta tête sort de l’image' : ''; if (m !== vuAl) { vuAl = m; $('h-alerte').textContent = m; } }
}
let vuAl = '';
/** Pendant les essais, le héros refait les gestes sur place. */
function imiter() { const Q = D.marche, vu = performance.now() - dernierPoint < 600 && D.track.ok; if (!vu) { P.tapis = 0; P.cbT = 0; return; } P.track = D.track; P.tapis = D.recul.actif ? RECUL : Q.actif ? Math.max(.01, Q.v) : .001; P.cbT = !Q.actif && !D.recul.actif && !D.arc.actif && (D.garde > .4 || temps - coupT < 1.4 || ech?.geste === 'Coups') ? 1 : 0; P.arcT = D.arc.actif ? 1 : 0; if (D.arc.actif) P.tension = D.arc.tension; P.visee.pitch = D.arc.dy; P.visee.yaw = 0; P.phJoueur = Q.actif ? D.phase : null; }
let coupT = -9;
function lirePoints(d) { points = d; dernierPoint = performance.now(); D.lire(d.wl, d.lm, d.asp, d.t); if (ou() === 'calibrage') ech?.suivre(); }
function geste(e, d) {
  const s = ou();
  if (e === 'coup') { if (s === 'calibrage') { coupT = temps; ech?.coup(d); if (ech?.n >= 3) P.punch(d.side, d.type, d.zone, { quick: true }); } else if (s === 'jeu' && !enPause) C.frapper(d.side, d.type, d.zone, d.force, true); }
  else if (e === 'pas') { if (C.mode === 'compte' && s === 'jeu') C.frapper('L', 'jab'); }
  else if (e === 'lache') { if (s === 'jeu' && !enPause) C.decocher(R.camera); else if (s === 'calibrage') { P.recul = 1; son.corde(d.tension); ech?.fleche(); } }
  else if (e === 'bras') { if (s === 'jeu' && !enPause) C.special(); else if (s === 'perdu') reprendre(); else if (s === 'fin') rejouer(); else if (s === 'calibrage' && ech?.passable && !ech.fini) commencer(); else if (s === 'pause') pause(false); }
}
const COUPS = { jab: ['L', 'jab'], direct: ['R', 'direct'], crochetG: ['L', 'crochet'], crochetD: ['R', 'crochet'], uppercutG: ['L', 'uppercut'], uppercutD: ['R', 'uppercut'] };
// ------------------------------------------------------------------ manette
let main = 'L', secousse = 0, manVue = '';
/** Boutons, menus et vibrations. Les sticks et les boutons tenus sont lus dans entrees(). */
function manette(dt) {
  const avait = man.la; man.lire(); if (man.actif && !pad) { pad = true; corps.classList.add('manette'); if (ou() === 'titre') $('b-manette').focus({ preventScroll: true }); } if (ou() === 'manette') montrerManette();
  if (avait && !man.la && pad) { pad = false; corps.classList.remove('manette'); if (ou() === 'jeu' && !filme()) { pause(true); $('p-manette').hidden = false; } } if (!man.la) return; if (man.la !== avait) $('p-manette').hidden = true;
  const s = ou(), n = man.neuf, k = R.shake || 0; if (pad && s === 'jeu' && !filme() && k > secousse + .08) man.vibrer(k); secousse = k;
  if (Object.values(n).some(Boolean) && !enPause) son.demarrer();
  if (s !== 'jeu') {
    const f = man.fleche(dt), z = $(s); if (f) deplacer(z, f); if (n.bas) { const a = document.activeElement; if (z.contains(a) && a.matches('button,input')) a.click(); else deplacer(z, 'bas'); } else if (n.start && s === 'pause') pause(false); else if (n.droite) { if (s === 'pause') pause(false); else if (['regles', 'telephone', 'calibrage', 'manette', 'erreur'].includes(s)) accueil(); } return;
  }
  if (n.start) return pause(true); if (filme()) return;
  for (const [b, type] of [['gauche', 'jab'], ['haut', 'direct'], ['bas', 'crochet'], ['droite', 'uppercut']]) if (n[b]) { main = type === 'jab' ? 'L' : type === 'direct' ? 'R' : main === 'L' ? 'R' : 'L'; C.frapper(main, type, man.b.RB && C.enCombat ? 'corps' : 'tete', 1, false); } // crochets et uppercuts changent de main tout seuls
  if (n.LT) C.special(); if (n.cHaut && C.mg.dons.lames) C.mg.rangees = !C.mg.rangees; if (n.R3 && !C.enCombat) { K.yaw = P.yaw; K.pitch = 0; }
}
const BOUTONS = [['Stick gauche', 'marcher, reculer, esquiver en combat'], ['Stick droit', 'regarder, viser'], ['{RB}', 'courir, ou frapper au corps'], ['{gauche}|{haut}', 'gauche, droite, trait de loin'], ['{bas}', 'crochet'], ['{droite}', 'uppercut'], ['{LB}', 'garde, puis écu d’énergie'], ['{LT}', 'onde, jauge pleine'], ['{RT}', 'maintenu : arc, relâché : tir'], ['Flèche bas', 'reculer, même en combat'], ['Flèche haut', 'ranger ou sortir les lames'], ['Clic stick gauche', 'courir'], ['Clic stick droit', 'caméra derrière le rôdeur'], ['{start}', 'pause']];
/** L'écran de la manette : ce que le navigateur voit, et les boutons sous leur vrai nom. */
function montrerManette() {
  const v = man.la + man.sorte + man.inconnue + man.interdite; if (v === manVue) return; manVue = v; $('m-etat').textContent = man.la ? man.marque + ' reconnue.' : man.interdite ? 'Cette page ou ce navigateur interdit la manette.' : man.inconnue ? 'Ce navigateur voit la manette mais ne connaît pas ses boutons. Essaie avec Chrome ou Edge.' : 'Branche la manette, en USB ou en Bluetooth, puis appuie sur un de ses boutons : le navigateur ne la voit qu’à ce moment-là.';
  listerBoutons($('m-touches')); $('m-jouer').hidden = !man.la; if (man.la) $('m-jouer').focus({ preventScroll: true });
}
function listerBoutons(z) {
  z.replaceChildren(...BOUTONS.map(([b, t]) => { const x = document.createElement('span'); for (const k of man.nommer(b).split('|')) { const q = document.createElement('kbd'); q.textContent = k; x.append(q); } x.append(' ' + t); return x; }));
}
const auClavier = () => { if (pad) { pad = false; corps.classList.remove('manette'); } }; for (const e of ['keydown', 'pointerdown']) addEventListener(e, auClavier, { capture: true });

addEventListener('keydown', e => {
  if (T.capter(e)) return; T.apprendre(e); const s = ou(); if (e.code === 'Escape') { if (e.repeat) return; if (s === 'jeu') pause(true); else if (s === 'pause') pause(false); else if (['regles', 'telephone', 'calibrage', 'manette'].includes(s)) accueil(); return; }
  if (e.ctrlKey || e.metaKey) return; const l = T.portees(e), jeu = s === 'jeu' && !filme(); if (e.repeat) { if (jeu && l.length) e.preventDefault(); return; } if (l.includes('son')) { if (jeu) e.preventDefault(); muet(); return; }
  if (!jeu) return; T.enfoncer(e); if (l.length) e.preventDefault(); const c = l.find(id => COUPS[id]), marche = !C.enCombat && C.mode === 'jeu'; if (c && !(marche && T.double(e.code))) C.frapper(...COUPS[c], tenue('courir') && C.enCombat ? 'corps' : 'tete', 1, false); if (l.includes('onde')) C.special(); if (l.includes('lames') && C.mg.dons.lames) C.mg.rangees = !C.mg.rangees;
});
addEventListener('keyup', e => T.lever(e)); addEventListener('blur', () => { T.vider(); clic = false; }); addEventListener('pointerdown', e => { if (!e.target.closest?.('.reglage button')) T.annuler(); });
for (const z of document.querySelectorAll('.reglage')) T.montrer(z);
// souris : regarder autour, viser. Le pointeur est capturé pendant le jeu au clavier.
const tenu = () => document.pointerLockElement === $('scene'), capturer = () => { if (!filme() && !pad && !tenu()) try { $('scene').requestPointerLock()?.catch?.(() => { }); } catch { } }, liberer = () => { if (tenu()) document.exitPointerLock(); };
$('scene').addEventListener('pointerdown', e => { if (ou() !== 'jeu' || filme() || e.button) return; clic = true; capturer(); }); addEventListener('pointerup', e => { if (!e.button) clic = false; });
document.addEventListener('pointerlockchange', () => { if (!tenu() && ou() === 'jeu' && !filme() && C.mode !== 'attente' && C.mode !== 'perdu') pause(true); });
let souris = 0; addEventListener('pointermove', e => { if (ou() === 'jeu' && !filme() && (tenu() || clic)) { const x = clamp(e.movementX || 0, -160, 160), y = clamp(e.movementY || 0, -160, 160), E = C.entree; if (E.arc) { const k = lerp(.0022, .0014, E.tension); E.yaw -= x * k; E.pitch = clamp(E.pitch - y * k, -.9, HAUSSE); } else K.tourner(x * .0024, y * .0020); return; } corps.classList.add('souris'); clearTimeout(souris); souris = setTimeout(() => corps.classList.remove('souris'), 2200); });
document.addEventListener('visibilitychange', () => { if (document.hidden && ou() === 'jeu') pause(true); if (son.c && !enPause) document.hidden ? son.c.suspend() : son.c.resume(); });
// la musique d'accueil part au premier geste, que le navigateur attend avant tout son
son.musique('balade'); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (!enPause) son.demarrer(); }, { capture: true });

// ------------------------------------------------------------------ vignettes caméra
const pip = $('pip'), pipX = pip.getContext('2d'), cal = $('cal-vue'), calX = cal.getContext('2d'); let vT = 0;
function vues(t) { if (t - vT < 32 || !filme()) return; vT = t; const s = ou(), v = mode === 'pc' ? $('video') : null, vieux = performance.now() - dernierPoint > 700; if (s === 'calibrage') { dessiner(calX, cal.width, cal.height, v, vieux ? null : points); $('cal-info').textContent = mode === 'pc' ? (cam?.ips ? `${Math.round(cam.ips)} lectures par seconde${cam.ips < 14 && ech?.n ? '. C’est peu : ferme les autres onglets, ou passe par le téléphone.' : ''}` : 'Démarrage de la lecture du corps') : 'Points reçus du téléphone'; } else if (s === 'jeu') dessiner(pipX, pip.width, pip.height, v, vieux ? null : points); }

// ------------------------------------------------------------------ parcours
const niveau = () => document.querySelector('input[name=niveau]:checked').value;
async function veiller() { try { verrou = await navigator.wakeLock?.request('screen'); } catch { } }
/** Lance la partie à la scène choisie. */
function commencer(i) {
  ech = null; memo.ecrire('niveau', niveau()); P.tapis = 0; P.track = null; corps.classList.toggle('filme', filme()); enPause = false; hote?.dire('jeu'); C.niveau = NIVEAUX[niveau()]; C.reset(); jaugeDite = false; const s = params.get('scene'); depart = typeof i === 'number' ? i : s ? Math.max(0, /^\d+$/.test(s) ? Math.min(+s, SCENES.length - 1) : rangDe(s)) : Math.max(0, rangDe($('t-scenes').value)); veiller(); entrerScene(depart); capturer();
}
/** Entre dans une scène. Le premier passage dans un lieu demande un téléchargement : l'écran reste noir pendant ce temps. */
function entrerScene(i, reprise = false) { ecran('jeu'); if (M.terres[terreDe(i)]) debuter(i, reprise); else passer(i, reprise, true); }
function debuter(i, reprise) { cine = 0; calme = 9; avT = -1; cibleVue = null; vuAl = ''; $('h-alerte').textContent = ''; for (const k of ['effort', 'combo', 'quete', 'don']) $(k).classList.remove('va'); grand.classList.remove('va'); C.mg.montrer(null); N.aller(i, reprise); K.yaw = P.yaw; K.pitch = 0; K.libre = 0; K.aller('jeu', true); son.sourd(false); son.musique('balade'); const s = SCENES[i]; lieu(s.nom, i ? aide(s.id) : aide('marche'), 9000); }
/** Dernière scène atteinte. Les parties d'avant les quêtes gardaient un numéro. */
const sauvee = () => { const v = memo.lire('scene') || ''; return Math.max(0, rangDe(/^\d+$/.test(v) ? ['bois', 'camp', 'pont', 'porte', 'ruebasse', 'ruehaute', 'place', 'marches', 'cour'][+v] : v)); };
function reprendre() { son.valider(); entrerScene(N.i, true); capturer(); }
function rejouer() { son.valider(); commencer(0); }
function accueil() { liberer(); enPause = false; cine = 0; C.mg.montrer(null); for (const k of ['quete', 'don']) $(k).classList.remove('va'); son.c?.resume(); son.musique('balade'); son.sourd(false); ech = null; cam?.fermer(); hote?.fermer(); hote = null; points = null; P.track = null; P.tapis = 0; P.phJoueur = null; mode = 'clavier'; corps.classList.remove('filme'); poser(); K.aller('titre', true); departs(); ecran('titre'); verrou?.release?.().catch(() => { }); verrou = null; }
function departs() {
  const z = $('t-scenes'); if (!z.options.length) { let g = null, n = null; for (const s of SCENES) { const t = s.quete ? QUETES[s.quete] : 'Vers le château'; if (t !== n) { g = document.createElement('optgroup'); g.label = n = t; z.append(g); } g.append(new Option(s.nom, s.id)); } } z.value = SCENES[sauvee()].id;
}
function pause(oui) { if (oui === enPause) return; enPause = oui; T.vider(); T.message = ''; T.attente = null; T.rendre(); if (oui) { $('p-manette').hidden = true; $('mesures').textContent = mesures(); listerPouvoirs(); listerBoutons($('pause-manette')); } ecran(oui ? 'pause' : 'jeu'); if (oui) liberer(); else capturer(); clic = false; if (son.c) oui ? son.c.suspend() : son.c.resume(); }
function erreur(titre, texte, encore) { $('e-titre').textContent = titre; $('e-texte').textContent = texte; $('e-encore').onclick = encore; ecran('erreur'); }
const CAUSES = { NotAllowedError: ['La caméra est bloquée', 'Le navigateur a refusé l’accès. Clique sur l’icône de caméra ou de cadenas dans la barre d’adresse, autorise la caméra, puis réessaie.'], NotFoundError: ['Aucune caméra trouvée', 'Branche une webcam, ou joue avec le téléphone comme caméra.'], NotReadableError: ['La caméra est déjà prise', 'Une autre application l’utilise (visioconférence, enregistrement). Ferme-la, puis réessaie.'] };
let cameras = [], iCam = -1;
async function jouerPC(id) {
  son.demarrer(); mode = 'pc'; D.reset(); calibrer(); $('cal-titre').textContent = 'Ouverture de la caméra'; $('cal-aide').textContent = 'Le navigateur te demande l’autorisation.';
  try { cam = cam || new Camera($('video'), lirePoints); cam.essais = params.get('lecture') ? [params.get('lecture').split('-')] : R.q.direct ? [['CPU', 'lite'], ['GPU', 'lite']] : null; await cam.ouvrir({ id: id || memo.lire('camera') || undefined }); if (mode !== 'pc') return cam.fermer(); cameras = await Camera.liste(); $('cal-camera').hidden = cameras.length < 2; const act = cam.flux.getVideoTracks()[0]?.getSettings?.().deviceId; iCam = cameras.findIndex(c => c.deviceId === act); $('cal-titre').textContent = 'Préparation de la lecture du corps'; $('cal-aide').textContent = 'Quelques secondes la première fois.'; await cam.demarrer(params.get('lecteur') || 'full'); if (mode === 'pc') ech?.afficher(); }
  catch (e) { console.error(e); cam?.fermer(); if (mode !== 'pc') return; const c = CAUSES[e.name] || (e.message === 'camera-absente' ? ['Caméra indisponible ici', 'Ce navigateur ne donne pas accès à la caméra. Il faut une adresse en https et un navigateur récent.'] : ['La lecture du corps n’a pas démarré', String(e.message || e)]); erreur(...c, () => jouerPC(id)); }
}
async function jouerTel() {
  son.demarrer(); mode = 'telephone'; D.reset(); ecran('telephone'); $('tel-etat').textContent = 'Ouverture de la liaison'; hote?.fermer();
  hote = new Hote(async (e, d) => {
    if (e === 'ouvert') { $('tel-code').textContent = d; const u = new URL('telephone.html', location.href); u.search = ''; u.searchParams.set('c', d); if (params.get('relais')) u.searchParams.set('relais', params.get('relais')); window.adresseTel = u.href; const { default: qr } = await import('../vendor/qrcode.mjs'), q = qr(0, 'M'); q.addData(u.href); q.make(); $('tel-qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); $('tel-etat').textContent = 'En attente du téléphone'; }
    else if (e === 'relie') { $('tel-etat').textContent = 'Téléphone relié'; son.valider(); if (ou() === 'telephone') { calibrer(); ech.afficher(); } } else if (e === 'points') lirePoints(d);
    else if (e === 'perdu') { if (ou() === 'calibrage') ecran('telephone'); $('tel-etat').textContent = 'Téléphone déconnecté, il va réessayer'; } else if (e === 'erreur' && ou() === 'telephone') $('tel-etat').textContent = d + ' Vérifie la connexion, ou joue avec la caméra du PC.';
  }); hote.ouvrir();
}
function calibrer() { son.musique('balade'); poser(); P.setState('garde'); ecran('calibrage'); K.aller('calibrage'); ech = new Echauffement(D, { pret: () => { if (ou() === 'calibrage') commencer(); }, valider: () => { son.valider(); hote?.dire('bip'); }, lu: () => son.souffle(1) }); }

if (!('clavier' in corps.dataset)) { $('b-pc').onclick = () => jouerPC(); $('b-tel').onclick = jouerTel; } $('b-clavier').onclick = () => { son.demarrer(); mode = 'clavier'; commencer(); }; $('b-manette').onclick = $('r-manette').onclick = () => { manVue = ''; ecran('manette'); montrerManette(); }; $('m-jouer').onclick = () => { son.demarrer(); mode = 'clavier'; pad = man.la; corps.classList.toggle('manette', pad); commencer(); }; $('b-regles').onclick = () => ecran('regles'); $('b-rejouer').onclick = rejouer; $('b-reprise').onclick = reprendre; $('cal-passer').onclick = () => commencer(); $('b-reprendre').onclick = () => pause(false); $('b-pause').onclick = () => pause(true);
$('cal-camera').onclick = () => { iCam = (iCam + 1) % cameras.length; memo.ecrire('camera', cameras[iCam].deviceId); jouerPC(cameras[iCam].deviceId); };
const texteSon = () => { $('b-son').textContent = son.muet ? 'Remettre le son' : 'Couper le son'; $('b-musique').textContent = son.sansMusique ? 'Remettre la musique' : 'Couper la musique'; $('b-muet').classList.toggle('non', son.muet); $('b-muet').title = son.muet ? 'Remettre le son' : 'Couper le son'; $('b-muet').setAttribute('aria-pressed', son.muet); };
const muet = () => { son.couper(!son.muet); texteSon(); }; $('b-son').onclick = $('b-muet').onclick = muet; $('b-musique').onclick = () => { son.couperMusique(!son.sansMusique); memo.ecrire('musique', son.sansMusique ? 'non' : 'oui'); texteSon(); }; if (memo.lire('musique') === 'non') son.couperMusique(true); texteSon();
$('b-plein').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => { }); };
document.querySelectorAll('[data-retour],[data-accueil]').forEach(b => b.onclick = accueil); { const v = memo.lire('niveau'), r = v && document.querySelector(`input[name=niveau][value="${v}"]`); if (r) r.checked = true; } departs();
let rT = 0; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { R?.taille(innerWidth, innerHeight); marques?.taille(); }, 120); });
window.rodeur = { get C() { return C; }, get D() { return D; }, get P() { return P; }, get R() { return R; }, get K() { return K; }, get M() { return M; }, get N() { return N; }, get cam() { return cam; }, get passage() { return passage; }, get cine() { return cine; }, set cine(v) { cine = v; }, passer, SCENES, get mode() { return mode; }, get son() { return son; }, get ech() { return ech; }, man, get pad() { return pad; }, tour, image, entrees, lirePoints, evenement, THREE, T };
charger();
