// La manette : lecture des sticks et des boutons, noms des touches selon la marque, vibrations, déplacement dans les menus.
// Le navigateur ne montre une manette qu'après l'appui sur un de ses boutons.
const NOMS = {
  xbox: { bas: 'A', droite: 'B', gauche: 'X', haut: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', start: 'Menu' },
  playstation: { bas: 'Croix', droite: 'Rond', gauche: 'Carré', haut: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', start: 'Options' },
  nintendo: { bas: 'B', droite: 'A', gauche: 'Y', haut: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', start: '+' } };
const MARQUES = { xbox: '', playstation: ' PlayStation', nintendo: ' Nintendo' };
/** Rang des boutons dans la disposition « standard » des navigateurs. */
const RANG = { bas: 0, droite: 1, gauche: 2, haut: 3, LB: 4, RB: 5, LT: 6, RT: 7, start: 9, L3: 10, R3: 11, cHaut: 12, cBas: 13, cGauche: 14, cDroite: 15 }, MORT = .18;
const sorteDe = id => /054c|playstation|dualshock|dualsense|^wireless controller/i.test(id) ? 'playstation' : /057e|nintendo|joy-con|pro controller/i.test(id) ? 'nintendo' : 'xbox';
/** Zone morte ronde, puis réponse de 0 à 1. */
const stick = (x = 0, y = 0) => { const l = Math.hypot(x, y); if (l < MORT) return { x: 0, y: 0, l: 0 }; const f = Math.min(1, (l - MORT) / (.95 - MORT)); return { x: x / l * f, y: y / l * f, l: f }; };

export class Manette {
  constructor() { this.i = -1; this.sorte = 'xbox'; this.vide(); this.avant = null; this.dir = ''; this.dirT = 0; this.calme = matchMedia('(prefers-reduced-motion:reduce)').matches; }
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
  /** Remplace {bas}, {LB}… par le nom écrit sur cette manette. */
  nommer(t) { return t.replace(/\{(\w+)\}/g, (_, k) => NOMS[this.sorte][k]); }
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
