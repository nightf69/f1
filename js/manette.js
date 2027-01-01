// La manette : lecture des sticks et des boutons, noms des touches selon la marque, vibrations, déplacement dans les menus.
// Le navigateur ne montre une manette qu'après l'appui sur un de ses boutons.
const NOMS = {
  xbox: { bas: 'A', droite: 'B', gauche: 'X', haut: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', select: 'Affichage', start: 'Menu' },
  playstation: { bas: 'Croix', droite: 'Rond', gauche: 'Carré', haut: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', select: 'Create', start: 'Options' },
  nintendo: { bas: 'B', droite: 'A', gauche: 'Y', haut: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', select: '-', start: '+' } };
const COMMUNS = { L3: 'Clic stick gauche', R3: 'Clic stick droit', cHaut: 'Flèche haut', cBas: 'Flèche bas', cGauche: 'Flèche gauche', cDroite: 'Flèche droite' };
// id, nom affiché, bouton d'origine. Les sticks, la pause et les menus ne changent pas.
export const ACTIONS = [
  ['Se déplacer', [['courir', 'Courir, frapper au corps', 'RB'], ['sprint', 'Courir sans tenir', 'L3'], ['recul', 'Reculer, même en combat', 'cBas'], ['recentrer', 'Caméra derrière le rôdeur', 'R3'], ['arc', 'Arc, maintenir puis relâcher', 'RT'], ['lames', 'Ranger, sortir les lames', 'cHaut']]],
  ['Se battre', [['jab', 'Direct gauche', 'gauche'], ['direct', 'Direct droit', 'haut'], ['crochet', 'Crochet', 'bas'], ['uppercut', 'Uppercut', 'droite'], ['garde', 'Garde, écu d’énergie', 'LB'], ['onde', 'Onde, jauge pleine', 'LT']]] ];
const LISTE = ACTIONS.flatMap(g => g[1]), origine = () => Object.fromEntries(LISTE.map(([id, , b]) => [id, b]));
const MARQUES = { xbox: '', playstation: ' PlayStation', nintendo: ' Nintendo' };
/** Rang des boutons dans la disposition « standard » des navigateurs. */
const RANG = { bas: 0, droite: 1, gauche: 2, haut: 3, LB: 4, RB: 5, LT: 6, RT: 7, select: 8, start: 9, L3: 10, R3: 11, cHaut: 12, cBas: 13, cGauche: 14, cDroite: 15 }, MORT = .18;
const sorteDe = id => /054c|playstation|dualshock|dualsense|^wireless controller/i.test(id) ? 'playstation' : /057e|nintendo|joy-con|pro controller/i.test(id) ? 'nintendo' : 'xbox';
/** Zone morte ronde, puis réponse de 0 à 1. */
const stick = (x = 0, y = 0) => { const l = Math.hypot(x, y); if (l < MORT) return { x: 0, y: 0, l: 0 }; const f = Math.min(1, (l - MORT) / (.95 - MORT)); return { x: x / l * f, y: y / l * f, l: f }; };

export class Manette {
  constructor(memo) {
    this.memo = memo; this.t = origine(); this.attente = null; this.vues = []; this.message = ''; try { const l = JSON.parse(memo.lire('boutons') || '{}'); for (const id in this.t) if (typeof l[id] === 'string' && l[id] in RANG && l[id] !== 'start') this.t[id] = l[id]; } catch { }
    this.i = -1; this.sorte = 'xbox'; this.vide(); this.avant = null; this.dir = ''; this.dirT = 0; this.calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
  }
  /** Commande tenue, commande qui vient de partir, avec les boutons choisis par le joueur. */
  tenue(id) { return !!this.b[this.t[id]]; }
  part(id) { return !!this.neuf[this.t[id]]; }
  vide() { this.la = false; this.inconnue = false; this.G = stick(); this.D = stick(); this.b = {}; this.neuf = {}; this.actif = false; }
  /** À appeler à chaque image. la : une manette répond. actif : on s'en sert en ce moment. neuf : boutons enfoncés à l'instant. */
  lire() {
    let l = []; try { l = [...navigator.getGamepads?.() || []].filter(p => p && p.connected); this.interdite = !navigator.getGamepads; } catch { this.interdite = true; }
    const bons = l.filter(p => p.mapping === 'standard'), sert = p => p.buttons.some(b => b.pressed); const p = bons.find(p => p.index === this.i && sert(p)) || bons.find(sert) || bons.find(p => p.index === this.i) || bons[0];
    if (!p) { this.vide(); this.inconnue = l.length > 0; this.i = -1; this.avant = null; return; }
    this.p = p; this.la = true; this.inconnue = false; this.sorte = sorteDe(p.id); this.G = stick(p.axes[0], p.axes[1]); this.D = stick(p.axes[2], p.axes[3]); this.b = {}; for (const k in RANG) { const b = p.buttons[RANG[k]]; this.b[k] = !!b && (b.pressed || b.value > (this.avant?.[k] ? .25 : .4)); }
    if (p.index !== this.i || !this.avant) { this.i = p.index; this.avant = this.b; this.neuf = {}; this.actif = sert(p); return; } // le premier appui sert à la découvrir, il ne déclenche rien
    this.neuf = {}; for (const k in RANG) this.neuf[k] = this.b[k] && !this.avant[k]; this.avant = this.b; this.actif = Object.values(this.b).some(Boolean) || this.G.l > .4 || this.D.l > .4;
  }
  /** Direction pour les menus, répétée tant qu'on tient. */
  fleche(dt) {
    const g = this.G, b = this.b, d = b.cHaut ? 'haut' : b.cBas ? 'bas' : b.cGauche ? 'gauche' : b.cDroite ? 'droite' : g.l < .55 ? '' : Math.abs(g.x) > Math.abs(g.y) ? g.x < 0 ? 'gauche' : 'droite' : g.y < 0 ? 'haut' : 'bas';
    if (d !== this.dir) { this.dir = d; this.dirT = .42; return d; } if (d && (this.dirT -= dt) < 0) { this.dirT = .13; return d; } return '';
  }
  nom(b) { return NOMS[this.sorte][b] || COMMUNS[b]; }
  /** Remplace {jab}, {garde}… par le nom du bouton sur cette manette. */
  nommer(t) { return t.replace(/\{(\w+)\}/g, (_, id) => this.nom(this.t[id])); }
  // ---------------------------------------------------------------- réglage
  /** Pendant le réglage, le bouton enfoncé va à la commande choisie ; celle qui l'avait prend l'ancien. */
  capter() {
    if (!this.attente) return false; const b = Object.keys(RANG).find(k => this.neuf[k]); if (!b) return true; if (b === 'start') { this.annuler(); return true; }
    const id = this.attente.id, avant = this.t[id], autre = LISTE.find(c => c[0] !== id && this.t[c[0]] === b); this.t[id] = b; if (autre) this.t[autre[0]] = avant; this.memo.ecrire('boutons', JSON.stringify(this.t)); this.message = autre ? `« ${autre[1]} » passe sur ${this.nom(avant)}.` : ''; this.attente = null; this.rendre(); return true;
  }
  annuler() { if (!this.attente) return; this.attente = null; this.message = ''; this.rendre(); }
  montrer(z) {
    this.vues.push(z); z.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.origine !== undefined) { this.t = origine(); this.memo.ecrire('boutons', JSON.stringify(this.t)); this.attente = null; this.message = 'Les boutons d’origine sont revenus.'; } else if (b.dataset.c) { this.attente = { id: b.dataset.c, vue: z }; this.message = ''; } else return; this.rendre(); }); this.rendre();
  }
  rendre() {
    const el = (n, c, t) => { const x = document.createElement(n); if (c) x.className = c; if (t) x.textContent = t; return x; };
    for (const z of this.vues) {
      const f = z.contains(document.activeElement) ? document.activeElement.dataset : null, a = this.attente?.vue === z ? LISTE.find(c => c[0] === this.attente.id) : null, grille = el('div', 'touches');
      for (const [titre, l] of ACTIONS) { const g = el('div'); g.append(el('h3', '', titre)); for (const [id, nom] of l) { const r = el('p'), c = el('span', 'cases'), b = el('button', a?.[0] === id ? 'ici' : '', a?.[0] === id ? '…' : this.nom(this.t[id])); b.type = 'button'; b.dataset.c = id; b.setAttribute('aria-label', `${nom} : ${this.nom(this.t[id])}, changer`); c.append(b); r.append(el('span', '', nom), c); g.append(r); } grille.append(g); }
      const m = el('p', 'dit' + (a || this.message ? ' va' : ''), a ? `« ${a[1]} » : appuie sur le bouton voulu. ${this.nom('start')} ou Échap annule.` : this.message || `Choisis un bouton pour le changer. Le stick gauche fait marcher et esquive, le droit regarde et vise, ${this.nom('start')} met en pause.`), o = el('button', 'lien', 'Boutons d’origine'), bas = el('div', 'pied'); m.setAttribute('role', 'status'); o.type = 'button'; o.dataset.origine = ''; bas.append(m, o); z.replaceChildren(grille, bas);
      if (f) z.querySelector(f.c ? `[data-c="${f.c}"]` : '[data-origine]')?.focus({ preventScroll: true });
    }
  }
  get marque() { return 'Manette' + MARQUES[this.sorte]; }
  vibrer(k) { if (this.calme || !this.la) return; k = Math.min(1, k); try { this.p.vibrationActuator?.playEffect?.('dual-rumble', { duration: 60 + 140 * k, strongMagnitude: k * .8, weakMagnitude: Math.min(1, k * 1.1) })?.catch?.(() => { }); } catch { } }
}

const cadre = e => (e.closest('label') || e).getBoundingClientRect();
/** Passe à l'élément voisin dans cette direction ; s'il n'y en a pas, fait défiler l'écran. */
export function deplacer(ecran, dir) {
  const L = [...ecran.querySelectorAll('button,select,input[type=radio]')].filter(e => !e.disabled && cadre(e).width), a = document.activeElement; if (!L.includes(a)) { (L.find(e => e.matches('.grand')) || L[0])?.focus(); return; }
  if (a.tagName === 'SELECT' && /gauche|droite/.test(dir)) { a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + (dir === 'droite' ? 1 : -1))); return; }
  const r = cadre(a), v = /haut|bas/.test(dir), s = /bas|droite/.test(dir) ? 1 : -1; let best = null, m = 1e9;
  for (const e of L) {
    if (e === a) continue; const q = cadre(e), dx = Math.max(q.left - r.right, r.left - q.right, 0), dy = Math.max(q.top - r.bottom, r.top - q.bottom, 0), sens = v ? (q.top + q.bottom - r.top - r.bottom) * s : (q.left + q.right - r.left - r.right) * s; if (sens <= 0 || (v ? dy <= 0 : dy > 0)) continue;
    const c = v ? dy * 3 + dx + Math.abs(q.left - r.left) * .1 : dx; if (c < m) { m = c; best = e; } }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); } else if (v) ecran.scrollBy(0, s * innerHeight * .25);
}
