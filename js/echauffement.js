// Avant de partir : cadrage, puis chaque geste une fois, pour vérifier que la caméra les lit.
const $ = id => document.getElementById(id);
const CADRE = { personne: ['Place-toi devant la caméra', 'Je dois te voir de la tête aux hanches.'], tete: ['Recule un peu', 'Ta tête sort de l’image.'], pres: ['Recule d’un pas', 'Tu es trop près pour que je voie tes bras.'], loin: ['Avance', 'Tu es trop loin, tes bras sont trop petits à l’image.'], hanches: ['Recule encore', 'Tes hanches doivent entrer dans l’image.'], bon: ['Parfait, ne bouge plus', ''] };
const NOMS = { jab: 'Direct du gauche', direct: 'Direct du droit', crochet: 'Crochet', uppercut: 'Uppercut' }, SAUT = ' Pour passer, lève les deux bras.';
// court : le nom sous la barre. dur : secondes à tenir. secours : ce qui s'affiche si le geste tarde à être lu.
const PAS = [
  { court: 'Cadrage' },
  { court: 'Marche', titre: 'Marche sur place', aide: 'Balance les bras le long du corps, l’un après l’autre. Le rôdeur marche avec toi.', secours: 'Balance plus grand, les mains loin devant puis loin derrière, sous les épaules.', dur: 1.6, lu: D => D.marche.actif && D.marche.v > .7 },
  { court: 'Course', titre: 'Cours', aide: 'Plie les coudes et accélère le balancement.', secours: 'Plus vite : environ trois balancements par seconde.', dur: 1.2, lu: D => D.marche.v > 2.7 },
  { court: 'Recul', titre: 'Recule', aide: 'Écarte les deux bras de chaque côté, mains basses, et tiens. Le rôdeur recule.', secours: 'Bras tendus sur les côtés, mains plus loin du corps, sous les épaules.', dur: 1, lu: D => D.recul.actif },
  { court: 'Garde', titre: 'Monte ta garde', aide: 'Les deux poings près du visage, les coudes bas.', secours: 'Rapproche encore les poings de tes joues.', dur: 1, lu: D => D.garde > .6 },
  { court: 'Coups', titre: 'Frappe quatre fois', aide: 'Des directs, des crochets, des uppercuts. Ramène la main à chaque fois.', secours: 'Pars de la garde et frappe franchement vers l’écran.' },
  { court: 'Arc', titre: 'Tire à l’arc', aide: 'Un bras tendu devant toi, l’autre main à la joue, coude haut. Puis écarte la main d’un coup sec.', secours: 'Lève le coude de la main qui tient la corde à hauteur d’épaule.' } ];
export class Echauffement {
  constructor(D, io) {
    this.D = D; this.io = io; this.n = 0; this.k = 0; this.t = performance.now(); this.passable = false; this.nb = 0; $('cal-passer').hidden = true; const z = $('cal-pas'); z.replaceChildren(); for (const p of PAS) { const d = document.createElement('div'); d.append(document.createElement('i'), p.court); z.append(d); }
  }
  get geste() { return PAS[this.n]?.court; }
  dire(e, t, a) { if (this._d === e + t + a) return; this._d = e + t + a; $('cal-etape').textContent = e; $('cal-titre').textContent = t; $('cal-aide').textContent = a.replace(/ ([:!?])/g, '\u00a0$1'); }
  marquer() { [...$('cal-pas').children].forEach((d, i) => { d.className = i < this.n ? 'fait' : i === this.n ? 'ici' : ''; }); }
  afficher() { this._d = ''; this.pret = true; this.dire('Cadrage', ...CADRE.personne); this.marquer(); }
  barre(k) { $('cal-barre').style.transform = `scaleX(${Math.min(1, k)})`; }
  suite() {
    this.n++; this.k = 0; this.depuis = 0; this.io.valider(); this.barre(0); this.passable = true; $('cal-passer').hidden = false; this.marquer(); if (this.n < PAS.length) return this.expliquer();
    this.fini = true; this.barre(1); this.dire('Prêt', 'En route', 'La forêt, puis le château.'); setTimeout(() => this.io.pret(), 1300);
  }
  expliquer() { const p = PAS[this.n]; this.dire(`Geste ${this.n} sur ${PAS.length - 1}`, p.titre, (this.depuis > 9 ? p.secours : p.aide) + SAUT); }
  suivre() {
    if (!this.pret || this.fini) return; const D = this.D, t = performance.now(), dt = Math.min(.1, (t - this.t) / 1000), p = PAS[this.n]; this.t = t;
    if (this.n === 0) { this.dire('Cadrage', ...(CADRE[D.cadre] || CADRE.personne)); this.k = D.cadre === 'bon' ? this.k + dt / 1.2 : Math.max(0, this.k - dt * 2); }
    else { this.depuis += dt; if (!(this.mot > t)) this.expliquer(); if (p.lu) this.k = p.lu(D) ? this.k + dt / p.dur : Math.max(0, this.k - dt * .7); else if (p.court === 'Coups') this.k = this.nb / 4; else this.k = D.arc.actif ? .25 + .6 * D.arc.tension : 0; }
    this.barre(this.k); if (this.k >= 1) this.suite();
  }
  coup(d) { if (this.geste !== 'Coups') return; this.nb++; this.depuis = 0; this.mot = performance.now() + 900; this.dire(`Geste ${this.n} sur ${PAS.length - 1}`, NOMS[d.type], d.zone === 'corps' ? 'Au corps.' : 'À la tête.'); this.io.lu(); }
  fleche() { if (this.geste === 'Arc') this.suite(); }
}
