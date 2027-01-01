// Les touches du clavier : liste des commandes, réglage par le joueur, noms des touches selon son clavier.
const FLECHES = { ArrowUp: ['↑', 'flèche haut'], ArrowDown: ['↓', 'flèche bas'], ArrowLeft: ['←', 'flèche gauche'], ArrowRight: ['→', 'flèche droite'] };
const NOMS = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj dr.', Enter: 'Entrée', Backspace: 'Retour arrière', Delete: 'Suppr', Insert: 'Inser', Home: 'Début', End: 'Fin', PageUp: 'Page haut', PageDown: 'Page bas', Tab: 'Tab', CapsLock: 'Verr. maj', NumpadEnter: 'Entrée pavé', NumpadAdd: '+ pavé', NumpadSubtract: '- pavé', NumpadMultiply: '* pavé', NumpadDivide: '/ pavé', NumpadDecimal: '. pavé' };
/** Prises par le navigateur ou le système : Ctrl+Z ou Alt+flèche feraient quitter ou abîmer la partie. */
const REFUS = /^(Control|Alt|Meta|OS|ContextMenu|F\d|PrintScreen|ScrollLock|Pause|NumLock|Audio|Media|Browser|Launch)/;
// id, nom affiché, touches d'origine (« =m » : la touche marquée M, où qu'elle soit sur le clavier)
export const COMMANDES = [
  ['Se déplacer', [['avancer', 'Avancer', 'ArrowUp', 'KeyW'], ['bas', 'Reculer, se baisser en combat', 'ArrowDown'], ['gauche', 'À gauche, esquiver', 'ArrowLeft', 'KeyA'], ['droite', 'À droite, esquiver', 'ArrowRight', 'KeyD'], ['recul', 'Reculer, même en combat', 'KeyS'], ['courir', 'Courir, frapper au corps', 'ShiftLeft', 'ShiftRight'], ['arc', 'Arc, maintenir', 'KeyR'], ['son', 'Couper le son', '=m']]],
  ['Se battre', [['jab', 'Direct gauche', 'KeyF'], ['direct', 'Direct droit', 'KeyJ'], ['crochetG', 'Crochet gauche', 'KeyD'], ['crochetD', 'Crochet droit', 'KeyK'], ['uppercutG', 'Uppercut gauche', 'KeyC'], ['uppercutD', 'Uppercut droit', 'KeyN'], ['garde', 'Garde, écu d’énergie', 'Space'], ['onde', 'Onde, jauge pleine', 'KeyE'], ['lames', 'Ranger, sortir les lames', 'KeyG']]] ];
const LISTE = COMMANDES.flatMap(g => g[1]), ORIGINE = Object.fromEntries(LISTE.map(([id, , ...k]) => [id, [k[0], k[1] || null]]));
const MARCHE = ['avancer', 'bas', 'gauche', 'droite', 'recul'], COUPS = ['jab', 'direct', 'crochetG', 'crochetD', 'uppercutG', 'uppercutD'];

export class Touches {
  constructor(memo) {
    this.memo = memo; this.t = structuredClone(ORIGINE); this.bas = {}; this.pris = {}; this.noms = {}; this.attente = null; this.vues = []; this.message = '';
    try { const l = JSON.parse(memo.lire('touches') || '{}'); for (const id in this.t) if (Array.isArray(l[id])) this.t[id] = [0, 1].map(i => typeof l[id][i] === 'string' ? l[id][i] : null); } catch { }
    try { this.noms = JSON.parse(memo.lire('clavier') || '{}') || {}; } catch { }
    if (/^fr(-FR|-BE)?$/i.test(navigator.language)) this.noms = { KeyA: 'Q', KeyQ: 'A', KeyW: 'Z', KeyZ: 'W', Semicolon: 'M', KeyM: ',', ...this.noms };
    try { navigator.keyboard?.getLayoutMap?.().then(m => { for (const [c, k] of m) this.noms[c] = k.toUpperCase(); this.rendre(); }).catch(() => { }); } catch { }
  }
  // ---------------------------------------------------------------- pendant le jeu
  /** Une touche s'enfonce. Renvoie les commandes qu'elle porte. */
  enfoncer(e) { const a = '=' + e.key.toLowerCase(); this.bas[e.code] = this.bas[a] = true; this.pris[e.code] = a; return this.portees(e); }
  lever(e) { this.bas[e.code] = false; if (this.pris[e.code]) this.bas[this.pris[e.code]] = false; }
  vider() { this.bas = {}; }
  portees(e) { const a = '=' + e.key.toLowerCase(); return LISTE.map(c => c[0]).filter(id => this.t[id].some(k => k && (k === e.code || k === a))); }
  /** D'origine, D sert à deux choses : aller à droite en marche, donner un crochet en combat. */
  double(k) { return COUPS.some(id => this.t[id].includes(k)) && MARCHE.some(id => this.t[id].includes(k)); }
  tenue(id, combat = false) { return this.t[id].some(k => k && this.bas[k] && !(combat && MARCHE.includes(id) && this.double(k))); }
  /** Retient ce qui est écrit sur la touche, pour afficher Z et non W sur un clavier français. */
  apprendre(e) { if (e.key.length !== 1 || e.key === ' ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || /^Numpad/.test(e.code) || !e.code) return; const n = e.key.toUpperCase(); if (this.noms[e.code] === n) return; this.noms[e.code] = n; this.memo.ecrire('clavier', JSON.stringify(this.noms)); if (!this.attente) this.rendre(); }
  // ---------------------------------------------------------------- noms
  nom(k, long = false) { if (!k) return ''; if (k[0] === '=') return k.slice(1).toUpperCase(); return FLECHES[k]?.[long ? 1 : 0] || NOMS[k] || this.noms[k] || k.replace(/^Key|^Digit/, '').replace(/^Numpad(\d)/, '$1 pavé'); }
  /** Première touche d'une commande, en toutes lettres. */
  dire(id) { const k = this.t[id]?.find(Boolean); return k ? this.nom(k, true) : '(aucune touche)'; }
  /** Remplace {garde}, {jab}… par les touches du joueur. */
  texte(t) { return t.replace(/(^|[.!?] )?\{(\w+)\}/g, (_, d, id) => { const n = this.dire(id); return d === undefined ? n : d + n[0].toUpperCase() + n.slice(1); }); }
  // ---------------------------------------------------------------- réglage
  /** Donne la touche e à la case i d'une commande. Si elle servait ailleurs, les deux commandes échangent. */
  donner(id, i, e) {
    const a = '=' + e.key.toLowerCase(), avant = this.t[id][i]; if (avant === e.code || avant === a) return ''; const perdu = [], echange = [];
    for (const [o, nom] of LISTE) for (const j of [0, 1]) { const k = this.t[o][j]; if (k && (k === e.code || k === a)) { this.t[o][j] = avant; if (o !== id) (avant ? echange : this.t[o].some(Boolean) ? [] : perdu).push(nom); } }
    this.t[id][i] = e.code; this.garder(); return perdu.length ? `« ${perdu[0]} » n’a plus de touche.` : echange.length ? `« ${echange[0]} » passe sur ${this.nom(avant, true)}.` : '';
  }
  garder() { this.memo.ecrire('touches', JSON.stringify(this.t)); }
  origine() { this.t = structuredClone(ORIGINE); this.garder(); this.attente = null; this.message = 'Les touches d’origine sont revenues.'; this.rendre(); }
  annuler() { if (!this.attente) return; this.attente = null; this.message = ''; this.rendre(); }
  /** Pendant le réglage, toutes les touches arrivent ici. Vrai si l'appui est consommé. */
  capter(e) {
    if (!this.attente) return false; e.preventDefault(); if (e.repeat) return true; if (e.code === 'Escape') { this.annuler(); return true; }
    if (!e.code || REFUS.test(e.code)) { this.message = 'Le navigateur garde cette touche pour lui. Choisis-en une autre.'; this.rendre(); return true; }
    this.apprendre(e); const { id, i, vue } = this.attente; this.attente = null; this.message = this.donner(id, i, e); this.rendre(); vue.querySelector(`[data-c="${id}"][data-i="${i}"]`)?.focus({ preventScroll: true }); return true;
  }
  /** Affiche la liste réglable dans un élément de la page. */
  montrer(z) { this.vues.push(z); z.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.origine !== undefined) return this.origine(); this.attente = { id: b.dataset.c, i: +b.dataset.i, vue: z }; this.message = ''; this.rendre(); }); this.rendre(z); }
  rendre(une) {
    const el = (n, c, t) => { const x = document.createElement(n); if (c) x.className = c; if (t) x.textContent = t; return x; };
    for (const z of une ? [une] : this.vues) {
      const grille = el('div', 'touches'); for (const [titre, l] of COMMANDES) {
        const g = el('div'); g.append(el('h3', '', titre)); for (const [id, nom] of l) {
          const r = el('p', this.t[id].some(Boolean) ? '' : 'vide'), c = el('span', 'cases'); for (const i of [0, 1]) { const k = this.t[id][i], ici = this.attente?.vue === z && this.attente.id === id && this.attente.i === i, b = el('button', ici ? 'ici' : k ? '' : 'libre', ici ? '…' : k ? this.nom(k) : '+'); b.type = 'button'; b.dataset.c = id; b.dataset.i = i; b.setAttribute('aria-label', `${nom} : ${k ? this.nom(k, true) + ', changer' : 'ajouter une touche'}`); c.append(b); } r.append(el('span', '', nom), c); g.append(r);
        } grille.append(g);
      }
      const a = this.attente?.vue === z ? LISTE.find(c => c[0] === this.attente.id)[1] : '', m = el('p', 'dit' + (a || this.message ? ' va' : ''), a ? (this.message ? this.message + ' ' : '') + `« ${a} » : appuie sur la touche voulue. Échap annule.` : this.message || 'Clique sur une touche pour la changer. La souris tourne la vue, le clic gauche maintenu tend l’arc, Échap met en pause.'); m.setAttribute('role', 'status');
      const o = el('button', 'lien', 'Touches d’origine'); o.type = 'button'; o.dataset.origine = ''; const bas = el('div', 'pied'); bas.append(m, o); z.replaceChildren(grille, bas);
    }
  }
}
