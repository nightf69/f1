"""Les personnages : morphologie, peau, tenue, couleurs. Couleurs en linéaire."""
import mh, numpy as np
from mailles import *
from vetements import *
from geo import ss, g, unit, win, strands

def tous(v, l):
    for n, a in l: mh.add(v, n, a)
def deux(v, d, l):
    for s in 'lr':
        for n, a in l: mh.add(v, f'{d}/{s}-{n}', a)
visible = lambda ob, *r: sum(poids(ob, n) for n in r)
TETE = ['head', 'jaw', 'neck02', 'neck01', 'orbicularis03.L', 'orbicularis03.R', 'orbicularis04.L', 'orbicularis04.R', 'eye.L', 'eye.R']

# ================================================================== le héros
def corps_heros(v):
    mh.macro(v, muscle=.84, weight=.34, height=.60, ideal=1); deux(v, 'armslegs', [('upperarm-shoulder-muscle-incr', .35), ('lowerarm-muscle-incr', .3), ('hand-fingers-length-incr', .25)])
    tous(v, [('torso/torso-vshape-incr', .35), ('head/head-invertedtriangular', .35), ('head/head-oval', .35), ('chin/chin-width-decr', .35), ('chin/chin-prominent-incr', .25), ('nose/nose-width1-decr', .35), ('nose/nose-width2-decr', .3), ('nose/nose-width3-decr', .25), ('nose/nose-point-up', .15), ('neck/neck-scale-horiz-incr', .12)])
    deux(v, 'cheek', [('cheek-bones-incr', .55), ('cheek-volume-decr', .45)]); deux(v, 'eyes', [('eye-corner2-up', .55), ('eye-scale-incr', .22)]); deux(v, 'ears', [('ear-shape-pointed', 1.), ('ear-lobe-decr', .5)])
def tenue_heros(C):
    """Long manteau noir fendu, capuche à bec rouge passé, ceinture rouge, cuir sombre et acier."""
    J = C.J; sh = J['upperarm01.L'][0]; braies_ = braies(C, bas=.34, m=TOILE); C.col = C.union([C.corps] + braies_, 'colbas'); man = manches(C, .011, .40, m=LIN); tr = tronc(C, 'tunique', TUNIQUE, bras=.12, col=.012)
    ju = jupe(C, TUNIQUE, long=lambda a: .30 + .36 * ss(.0, .75, np.abs(np.angle(np.exp(1j * a))) / np.pi) + .10 * np.exp(-((np.abs(np.angle(np.exp(1j * a))) - 2.75) / .30) ** 2), fentes=(-100, 0, 100, 180), evase=.135, cible=11000, nv=32, ouvre=.09); C.jupe = arbre(C.union(ju, 'j'))
    C.sur = C.union([C.lisse] + tr + man, 'sur'); C.surcol = C.sur; cap = capuche(C, CAPE, dos=.30, devant=.15, cote=.080, bec=1.35, pointe=1.25); cacher(C, tr + man, cap[0]); hab = C.union([C.corps] + tr + man + cap, 'hab'); C.dessus = arbre(hab); cei = ceinture(C, h=.062, metal=ACIER) + epauliere(C, 'R', CUIR, 4, 1.14, ACIER)
    y = sh[1]; zb, zf = C.derriere(y - .1) - .06, C.devant(y - .1) + .06; ta = C.taille; bau, Q, N = sangle(C, [(-.115, y + .01, zb + .05), (-.138, y + .075, -.02), (-.112, y + .02, zf - .03), (-.06, y - .08, zf), (.00, y - .20, zf), (.10, ta + .10, zf - .02), (.165, ta + .035, .02)], .040); bau2, _, _ = sangle(C, [(-.115, y + .03, zb + .06), (-.06, y - .10, zb), (.02, y - .22, zb), (.10, ta + .10, zb + .02), (.165, ta + .035, .02)], .040)
    bau3, _, _ = sangle(C, [(-.03, y - .20, zb), (.04, y - .10, zb), (.10, y - .01, zb + .03), (.138, y + .075, -.02), (.118, y + .02, zf - .03), (.085, y - .06, zf), (.03, y - .19, zf), (-.08, ta + .09, zf - .02), (-.155, ta + .035, .02)], .026)
    boc = boucle(C, Q[27] + N[27] * .005, N[27], .025, .023, ACIER, 'spine02', (-.6, 1, 0)); car, ca, cb = carquois(C); bra = brassards(C, CUIR, ACIER, d0=.24, d1=1.06, larges=1.1); [couper(o, J['lowerarm01.' + k][0] * .70 + J['wrist.' + k][0] * .30, unit(J['wrist.' + k][0] - J['lowerarm01.' + k][0])) for o, k in zip(man, 'LR')]; bot = bottes(C, .84, metal=ACIER, sangles=3)
    fib = [mat(revolution('fibule', [(0, 0), (0, .017), (.35, .0185), (.7, .012), (1, .004)], np.array([0, C.J['neck01'][0][1] - .030, C.devant(C.J['neck01'][0][1] - .05) + .024]), np.array([0, C.J['neck01'][0][1] - .032, C.devant(C.J['neck01'][0][1] - .05) + .034]), 20, 'spine01'), ACIER)]
    C.extra = {'carquois': [list(map(float, ca)), list(map(float, cb))]}; oz = C.oreille
    def nu(C, x, b): t = visible(b, TETE); m = visible(b, [n + s for s in ('.L', '.R') for n in ['wrist'] + [f'finger{f}-{k}' for f in range(1, 6) for k in (1, 2, 3)]]); sous = (np.abs(x[:, 0]) > .066) & (x[:, 2] < oz + .024) & (x[:, 1] > C.menton - .01); return ((t > .5) & (x[:, 1] > J['neck01'][0][1] - .02) & ~sous & (x[:, 2] > oz - .035)) | (m > .12)
    return tr + ju + man + braies_ + cap + cei + [bau, bau2, bau3] + boc + car + bra + bot + fib, nu
def poils_heros(C, rng, x, nx, tri):
    L = lambda P: np.full(len(P), .0045); yield strands(rng, x, nx, tri, C.beard, 2600, L, .00030, lambda P: np.c_[P[:, 0] * 2.5, np.full(len(P), -1.), np.full(len(P), .42)], lambda P: np.full(len(P), .55), 1, .30)

PERSOS = {
 'heros': dict(corps=corps_heros, tenue=tenue_heros, poils=poils_heros, elfe=.030, poings=False, tris=(20000, 76000), muscles=.6, iris=((.10, .30, .28), (.42, .50, .26)), sourcils=1100,
    peau=dict(base=(.520, .310, .212), dark=(.360, .190, .125), red=(.56, .220, .160), lip=(.40, .165, .130), hair=(.050, .028, .016), beard=.55, brow=.9, crane=1., taches=.35, rouge=.45, crasse=.12),
    couleurs={LIN: (.052, .050, .056), TOILE: (.058, .052, .050), TUNIQUE: (.036, .031, .030), CAPE: (.262, .098, .080), CUIR: (.062, .030, .017), BOTTE: (.046, .025, .015), SEMELLE: (.022, .016, .012), LAITON: (.62, .48, .26), ACIER: (.50, .51, .54), ECHARPE: (.300, .018, .016), BOIS: (.30, .20, .11), PLUME: (.72, .70, .62), 'plume2': (.30, .03, .02), 'broderie': (.62, .55, .42), 'fond': (.165, .014, .014), 'sale': .30, 'boue': .40}),
}

# ================================================================== les brigands
def corps_brigand(v):
    mh.macro(v, muscle=.86, weight=.46, height=.52, ideal=.7); deux(v, 'armslegs', [('lowerarm-muscle-incr', .5), ('upperarm-shoulder-muscle-incr', .4)]); tous(v, [('chin/chin-width-incr', .35), ('nose/nose-hump-incr', .6), ('nose/nose-width2-incr', .35), ('head/head-square', .3), ('head/head-age-incr', .45)]); deux(v, 'eyes', [('eye-bag-incr', .6), ('eye-scale-decr', .2)])
def nu_brigand(J, bras=True, haut=0.):
    mains = [n + s for s in ('.L', '.R') for n in (['wrist', 'lowerarm01', 'lowerarm02', 'upperarm01', 'upperarm02', 'shoulder01'] if bras else ['wrist'])]
    return lambda C, x, b: ((visible(b, TETE) > .5) & (x[:, 1] > J['neck01'][0][1] - .02)) | (visible(b, mains) > .30)
def bandelettes(C, s_, d0=.30, d1=1.02, larg=.030, tours=8.5, os0='lowerarm01.', os1='lowerarm02.', a_='lowerarm01.', b_='wrist.', m=BANDE):
    """Bande de tissu enroulée sur l'avant-bras."""
    a, b = C.J[a_ + s_][0], C.J[b_ + s_][0]; ax = unit(b - a); L = np.linalg.norm(b - a); dos = C.dos[s_]; dos = unit(dos - ax * (dos @ ax)); lat = np.cross(ax, dos); bv = arbre(C.corps); q, nn, T = [], [], np.linspace(d0, d1, int(26 * tours))
    for t in T: th = (t - d0) / (d1 - d0) * tours * 2 * math.pi; c = a + ax * L * t; d = math.cos(th) * dos + math.sin(th) * lat; h = rayon(bv, c, d); q.append((h[0] if h else c + d * .03) + d * (.0025 + .0012 * math.sin(th * .5))); nn.append(d + ax * .10)
    w = ruban('bande', q, nn, larg, .0022); k = np.repeat(ss(.45, .7, T), 7); p = np.repeat(ss(.93, 1.02, T), 7) * .8; ecrire_poids(w, [os0 + s_, os1 + s_, b_ + s_], np.stack([(1 - k), k * (1 - p), k * p], 1)); return mat(w, m)
def epauliere(C, s, m=CUIR, couches=3, r=1., metal=LAITON, clous=True):
    """Plaques qui se recouvrent sur l'épaule."""
    a, b = C.J['upperarm01.' + s][0], C.J['lowerarm01.' + s][0]; sg = 1 if s == 'L' else -1; ax = unit(b - a); up = unit(np.array([sg * .35, 1, 0]) - ax * (np.array([sg * .35, 1, 0]) @ ax)); fr = np.cross(ax, up); fr = fr if fr[2] > 0 else -fr; out = []; bv = C.dessus
    for k in range(couches):
        nu, nv = 21, 9; P = np.zeros((nu, nv, 3)); t0 = -.10 + .075 * k; R = (.082 - .004 * k) * r
        for i, u in enumerate(np.linspace(-1, 1, nu)):
            for j, w in enumerate(np.linspace(0, 1, nv)): th = u * 1.35; c = a + ax * (t0 + .095 * w - .02 * u * u) ; d = math.cos(th) * up + math.sin(th) * fr; rr = R * (.80 + .24 * math.sin(math.pi * (.18 + .55 * w))) * (1 if k else .72 + .28 * ss(0, .5, w)); h = bv.ray_cast(Vector(c + d * .25), Vector(-d)); q = np.linalg.norm(np.array(h[0]) - c) + .006 if h[0] is not None else 0; P[i, j] = c + d * max(rr, min(q, rr * 1.25))
        ob = grille('epauliere', P); sens(ob)
        if (nr(ob) @ up).mean() < 0: sel(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.flip_normals(); bpy.ops.object.mode_set(mode='OBJECT')
        w = np.tile(np.linspace(0, .095, nv), nu); mat(ob, m, .095 - w, np.repeat(np.linspace(-.12, .12, nu), nv)); f = min(1, .35 + .3 * k); ecrire_poids(ob, ['shoulder01.' + s, 'upperarm01.' + s], np.tile([1 - f, f], (nu * nv, 1))); coudre(ob, .004); out.append(ob)
        if clous:
            for i in (2, 6, 10, 14, 18): q = P[i, nv - 2]; d = unit(q - (a + ax * ((q - a) @ ax))); o = revolution('clou', [(0, .0055), (.5, .0045), (1, .001)], q, q + d * .006, 8); ecrire_poids(o, ['shoulder01.' + s, 'upperarm01.' + s], np.tile([1 - f, f], (24, 1))); out.append(mat(o, metal))
    return out
def tenue_brigand(C, capuchon=False):
    J = C.J; b = braies(C, bas=.55, jeu=.016, cible=5200, pli=.05); C.col = C.union([C.corps] + b); gil = tronc(C, 'gilet', CUIR, jeu=.010, bras=.10, col=-.012, cible=5200, grandir=.02, pli=1.2, n=16); ju = jupe(C, CUIR, long=lambda a: .20 + .05 * np.abs(np.sin(a * 4)), fentes=(-150, -90, -30, 30, 90, 150), evase=.045, plis=6, amp=.004, cible=2600, nv=14, ouvre=.03, simul=False, jambe=.7)
    C.sur = C.union([C.lisse] + gil, 'sur'); C.surcol = C.sur
    if capuchon: tete = capuche(C, CAPE, dos=.22, devant=.14, cote=.085, cible=6500, nu=96, nv=60, pointe=.7); cacher(C, gil, tete[0])
    else: tete = bandeau(C) + masque(C)
    C.dessus = arbre(C.union([C.corps] + gil + tete, 'hab')); cei = ceinture(C, h=.044, jeu=.018, echarpe=ECHARPE, pans=True, metal=ACIER); y = J['upperarm01.L'][0][1]; zb, zf = C.derriere(y - .1) - .05, C.devant(y - .1) + .05; san, Q, N = sangle(C, [(.115, y + .06, 0), (.09, y - .06, zf), (.0, y - .20, zf), (-.13, C.taille + .06, zf - .04)], .030); san2, _, _ = sangle(C, [(.115, y + .06, 0), (.08, y - .06, zb), (.0, y - .22, zb), (-.13, C.taille + .06, zb + .04)], .030)
    poi = [bandelettes(C, s) for s in 'LR'] ; ep = epauliere(C, 'R', CUIR, 3, metal=ACIER); bot = bottes(C, .62, revers=False, cible=5600, sangles=2, metal=ACIER); car = []
    if capuchon: car = carquois(C, fleches=6)[0]; ep = []
    return gil + ju + b + tete + cei + [san, san2] + boucle(C, Q[24] + N[24] * .005, N[24], .018, .017, ACIER, 'spine02', (.6, 1, 0)) + poi + ep + bot + car, nu_brigand(J)
PEAU_B = dict(base=(.400, .222, .142), dark=(.250, .120, .075), red=(.46, .150, .100), lip=(.32, .125, .100), hair=(.035, .020, .012), beard=.65, brow=1., crane=.85, taches=1., rouge=.8, crasse=.55)
CB = {LIN: (.36, .31, .23), TOILE: (.090, .072, .055), TUNIQUE: (.10, .06, .03), CAPE: (.070, .050, .034), CUIR: (.085, .042, .022), BOTTE: (.045, .026, .016), SEMELLE: (.025, .018, .012), LAITON: (.50, .36, .16), ACIER: (.42, .42, .42), ECHARPE: (.25, .032, .022), BOIS: (.30, .20, .11), PLUME: (.12, .11, .10), 'plume2': (.35, .33, .30), BANDE: (.40, .34, .25), FOURRURE: (.11, .070, .042), MAILLES: (.45, .45, .46), 'galon': False, 'sale': .75, 'boue': .8, 'rouille': .8, 'patine': .8, 'broderie': (.30, .20, .08)}

# ================================================================== le colosse
def corps_colosse(v):
    mh.macro(v, muscle=1, weight=.80, height=.78, ideal=.25); deux(v, 'armslegs', [('upperarm-muscle-incr', 1.), ('upperarm-shoulder-muscle-incr', 1.1), ('lowerarm-muscle-incr', 1.1), ('lowerleg-muscle-incr', .5), ('hand-scale-incr', .5)])
    tous(v, [('torso/torso-muscle-dorsi-incr', 1.), ('torso/torso-muscle-pectoral-incr', .7), ('torso/torso-scale-horiz-incr', .45), ('neck/neck-scale-horiz-incr', 1.), ('neck/neck-scale-depth-incr', .8), ('chin/chin-width-incr', .9), ('head/head-square', .7), ('nose/nose-scale-horiz-incr', .5), ('head/head-scale-horiz-decr', .15), ('head/head-scale-vert-decr', .15)])
def tenue_colosse(C):
    J = C.J; b = braies(C, bas=.62, jeu=.020, cible=5600); C.col = C.union([C.corps] + b); C.dessus = arbre(C.corps); ju = jupe(C, FOURRURE, long=lambda a: .17 + .035 * np.sin(a * 9), fentes=(), evase=.05, plis=11, amp=.007, cible=3200, nv=14, simul=False, jambe=.7, jeu=.020); cei = ceinture(C, h=.100, jeu=.022, echarpe=None, sacoches=False, metal=ACIER); y = J['upperarm01.L'][0][1]; zb, zf = C.derriere(y - .1) - .06, C.devant(y - .1) + .06; san = []
    yo = y - .13; co_ = np.array([0, yo, C.devant(yo) + .016])
    for sg in (1, -1):
        for P in ([(sg * .02, yo + .02, zf), (sg * .08, y + .02, zf - .03), (sg * .125, y + .085, -.01), (sg * .09, y + .0, zb + .02), (sg * .02, y - .14, zb)], [(sg * .02, yo - .02, zf), (sg * .13, yo - .10, zf - .02), (sg * .24, yo - .14, .0), (sg * .13, yo - .06, zb), (sg * .02, y - .14, zb)]): san.append(sangle(C, P, .042, ep=.006)[0])
    a = np.linspace(0, 2 * math.pi, 30); V, F = geo.tube([co_ + np.array([.050 * math.cos(t), .050 * math.sin(t), .006]) for t in a], .008, 8); rg = mat(maille('anneau', V, F, 'spine02'), ACIER)
    bot = bottes(C, .60, revers=False, cible=5600, sangles=2, metal=ACIER); poi = [bandelettes(C, s, larg=.036, tours=7.5) for s in 'LR']; ep = epauliere(C, 'L', ACIER, 4, 1.38, ACIER); pic = []
    for k, th in enumerate((-.7, 0, .7)): a_, b_ = J['upperarm01.L'][0], J['lowerarm01.L'][0]; ax = unit(b_ - a_); up = unit(np.array([.35, 1, 0]) - ax * (np.array([.35, 1, 0]) @ ax)); fr = np.cross(ax, up); d = math.cos(th) * up + math.sin(th) * fr; q = a_ + ax * .02 + d * .108; pic.append(mat(revolution('pic', [(0, .017), (.12, .016), (1, .001)], q, q + (d + .15 * -ax) * .075, 12, 'shoulder01.L'), ACIER))
    jm = lambda C, x, b: x[:, 1] > C.taille - .06
    return ju + b + cei + san + [rg] + bot + poi + ep + pic, jm
def poils_colosse(C, rng, x, nx, tri):
    L = lambda P: np.interp(C.ly - P[:, 1], [-.03, .005, .045], [.010, .030, .075]); yield strands(rng, x, nx, tri, C.beard, 5200, L, .0010, lambda P: np.c_[P[:, 0] * 2.5, np.full(len(P), -1.), np.full(len(P), .42)], lambda P: np.full(len(P), .50), 2, .30)

# ================================================================== le chef
def corps_chef(v):
    mh.macro(v, muscle=.95, weight=.50, height=.80, ideal=.9); deux(v, 'armslegs', [('upperarm-shoulder-muscle-incr', .6), ('lowerarm-muscle-incr', .5)]); tous(v, [('chin/chin-width-incr', .4), ('neck/neck-scale-horiz-incr', .5), ('nose/nose-greek-incr', .5), ('head/head-age-incr', .4)])
def coque(C, name, group, garde, m, d, lisser=10, sub=2, cible=4000, forme=None):
    """Plaque rigide tirée du corps : région gardée, gonflée, lissée."""
    ob = C.piece(name, group); mod(ob, 'SUBSURF', levels=sub, render_levels=sub); tuer(ob, ~garde(ob, co(ob))); adoucir(ob, .6, lisser); p, n = co(ob), nr(ob); setco(ob, p + n * d); adoucir(ob, .5, 4)
    if forme: setco(ob, forme(co(ob), nr(ob)))
    habiller(ob, C.corps, 6); mat(ob, m); coudre(ob, .005); return seuil(ob, cible)
def tenue_chef(C):
    J = C.J; b = braies(C, bas=.30, cible=4200); C.col = C.union([C.corps] + b); man = manches(C, .008, .30, cible=4200, m=MAILLES)
    for o in man: p = co(o); attr(o, 'g_bord', p[:, 1]); attr(o, 'g_long', np.arctan2(p[:, 2] - J['upperarm01.L'][0][2], np.abs(p[:, 0]) * .6 + p[:, 1] * .8 - 1.3) * .055)
    y = J['upperarm01.L'][0][1]; ta = C.taille; mail = tronc(C, 'cotte', MAILLES, jeu=.006, bras=.10, col=.03, cible=5000, grandir=.02, n=14); p = co(mail[0]); attr(mail[0], 'g_bord', p[:, 1]); attr(mail[0], 'g_long', np.arctan2(p[:, 0], p[:, 2]) * .15)
    ju = jupe(C, MAILLES, long=lambda a: .34 + 0 * a, fentes=(0, 180), evase=.07, plis=11, amp=.008, cible=4200, nv=18, ouvre=.05); [attr(o, 'g_long', lire(o, 'g_long') * 0 + np.arctan2(co(o)[:, 0], co(o)[:, 2]) * .2) or attr(o, 'g_bord', co(o)[:, 1]) for o in ju]; tab = jupe(C, CAPE, long=lambda a: .30 + .32 * np.clip(np.cos(a * 2), 0, 1) ** .5, fentes=(-28, 28, 152, -152), evase=.10, plis=8, amp=.008, cible=3400, nv=18, jeu=.052, simul=False); tab = [o for o in tab if abs(np.arctan2(co(o)[:, 0].mean(), co(o)[:, 2].mean())) < .4 or abs(np.arctan2(co(o)[:, 0].mean(), co(o)[:, 2].mean())) > 2.7]
    def torse(ob, p): lim = ta - .012 - .018 * np.cos(np.arctan2(p[:, 0], p[:, 2])); return (poids(ob, BRAS + ['neck01', 'neck02', 'neck03', 'head', 'shoulder01.L', 'shoulder01.R']) < .30) & (p[:, 1] > lim) & (p[:, 1] < y + .035) & (np.abs(p[:, 0]) < J['upperarm01.L'][0][0] - .012)
    def bombe(p, n): r = ss(ta, y - .12, p[:, 1]) * ss(y + .05, y - .10, p[:, 1]) * ss(.2, .8, n[:, 2]); ar = np.exp(-(p[:, 0] / .010) ** 2) * ss(.3, .8, n[:, 2]); return p + n * (.016 * r + .007 * ar)[:, None]
    cu = coque(C, 'cuirasse', 'helper-tights', torse, ACIER, .017, 14, cible=6000, forme=bombe); setco(cu, C.pont(co(cu), ta, y - .02, .5)); C.dessus = arbre(C.union([C.corps, cu] + mail + man, 'hab')); cacher(C, mail, cu)
    ep = epauliere(C, 'L', ACIER, 4, 1.30, LAITON) + epauliere(C, 'R', ACIER, 4, 1.30, LAITON); cei = ceinture(C, h=.048, jeu=.036, echarpe=ECHARPE, pans=False, sacoches=False, metal=LAITON); bra = brassards(C, ACIER, LAITON, d0=.16, d1=1.10, larges=1.25); bot = bottes(C, .86, m=ACIER, revers=False, sangles=0, cible=7000, larges=1.25, plis=0)
    # heaume : calotte, garde-nuque, visière en T, cimier
    ex, ey, ez = C.E['l']; oz = C.oreille; bv = arbre(C.lisse); nu, nv = 72, 40; c = np.array([0, ey + .010, oz + .012]); P = np.zeros((nu, nv, 3)); th = np.linspace(-math.pi, math.pi, nu, endpoint=False); men = C.menton
    for i, a in enumerate(th):
        for j, t in enumerate(np.linspace(0, 1, nv)):
            el = math.pi / 2 - t * (math.pi / 2 + .16)
            if t > .62: k = (t - .62) / .38; yb = men - .030 if abs(a) < 1.9 else men - .050; d = np.array([math.sin(a), 0, math.cos(a)]); yy = c[1] + .02 + (yb - c[1] - .02) * k; r = np.array([.103, .137 if abs(a) < 1.57 else .118]); rr = 1 / math.sqrt((d[0] / r[0]) ** 2 + (d[2] / r[1]) ** 2); P[i, j] = np.array([0, yy, c[2]]) + d * rr * (1 + .03 * k - .10 * k * k * (abs(a) < 1.2))
            else: k = t / .62; el = math.pi / 2 * (1 - k); P[i, j] = np.array([0, c[1] + .02 + .135 * math.sin(el) ** .9, c[2]]) + np.array([math.sin(a) * .103, 0, math.cos(a) * (.137 if abs(a) < 1.57 else .118)]) * math.cos(el) ** .85
            P[i, j] += np.array([0, 0, .010 * math.exp(-(a / .10) ** 2) * ss(.2, .6, t)])
    h = grille('heaume', P, ferme=True); sens(h); mod(h, 'SUBSURF', levels=1, render_levels=1); q = co(h); av = q[:, 2] > c[2]; fente = (av & (np.abs(q[:, 1] - ey - .002) < .0095) & (np.abs(q[:, 0]) < .078) & (np.abs(q[:, 0]) > .008)) | (av & (np.abs(q[:, 0]) < .0085) & (q[:, 1] < ey - .028) & (q[:, 1] > men - .012)); tuer(h, fente); h.vertex_groups.new(name='head').add(range(len(h.data.vertices)), 1, 'REPLACE'); mat(h, ACIER); coudre(h, .004); cim = []
    k = 26; t = np.linspace(0, 1, k); arc = np.stack([0 * t, c[1] + .02 + .150 * np.sin(math.pi * (.10 + .86 * t)) ** .9, c[2] + .148 * np.cos(math.pi * (.10 + .86 * t))], 1)
    for s_, hh, ep_, mm in ((0, .012, .010, LAITON), (.010, .075, .012, PLUME)):
        d = unit(arc - c); H = hh * (np.sin(math.pi * np.clip(t * .92 + .08, 0, 1)) ** .6); V = []; F = []
        for i in range(k): V += [arc[i] + d[i] * s_ + [-ep_ / 2, 0, 0], arc[i] + d[i] * s_ + [ep_ / 2, 0, 0], arc[i] + d[i] * (s_ + H[i]) + [ep_ * .7, 0, -.02 * (mm == PLUME)], arc[i] + d[i] * (s_ + H[i]) + [-ep_ * .7, 0, -.02 * (mm == PLUME)]]
        for i in range(k - 1): o = 4 * i; F += [(o + a, o + (a + 1) % 4, o + 4 + (a + 1) % 4, o + 4 + a) for a in range(4)]
        cr = maille('cimier', V, F, 'head'); sens(cr); attr(cr, 'g_u', np.repeat(t * 3, 4)); cim.append(mat(cr, mm))
    fr = mat(maille('bandeau', *geo.tube([np.array([.106 * math.sin(a), ey + .030, c[2] + math.cos(a) * (.141 if abs(a) < 1.57 else .122) + .010 * math.exp(-(a / .1) ** 2)]) for a in np.linspace(-math.pi, math.pi, 60)], .0052, 7), 'head'), LAITON)
    return [cu] + mail + ju + tab + man + b + ep + cei + bra + bot + [h, fr] + cim, lambda C, x, b: (visible(b, TETE) > .5) & (x[:, 1] < ey + .045) & (x[:, 2] > oz) | (visible(b, ['wrist.L', 'wrist.R']) > .4)
P0 = lambda **k: {**PEAU_B, **k}
PERSOS.update({
 'brigand': dict(tris=(9000, 15000), corps=corps_brigand, tenue=tenue_brigand, muscles=.75, iris=((.13, .065, .03), (.26, .13, .05)), sourcils=500, peau=PEAU_B, couleurs=CB),
 'archer': dict(tris=(9000, 17000), corps=corps_brigand, tenue=lambda C: tenue_brigand(C, True), muscles=.6, iris=((.13, .065, .03), (.26, .13, .05)), sourcils=500, peau=PEAU_B, couleurs={**CB, CAPE: (.062, .034, .028), CUIR: (.070, .040, .026)}),
 'colosse': dict(tris=(13000, 14000), corps=corps_colosse, tenue=tenue_colosse, poils=poils_colosse, muscles=.9, iris=((.20, .33, .40), (.45, .42, .30)), sourcils=600, peau=P0(base=(.440, .240, .160), hair=(.10, .040, .015), beard=.8, crane=.25, crasse=.45), couleurs={**CB, TOILE: (.060, .055, .060), 'rouille': .6}),
 'chef': dict(tris=(4500, 24000), corps=corps_chef, tenue=tenue_chef, muscles=.5, iris=((.13, .065, .03), (.26, .13, .05)), sourcils=500, peau=P0(hair=(.02, .015, .012)), couleurs={**CB, TOILE: (.040, .036, .040), CAPE: (.200, .016, .018), ACIER: (.50, .51, .54), LAITON: (.72, .46, .16), ECHARPE: (.05, .04, .04), PLUME: (.30, .018, .018), 'plume2': (.16, .01, .012), 'galon': True, 'fond': (.06, .01, .01), 'broderie': (.62, .42, .13), 'sale': .3, 'boue': .4, 'rouille': .25, CUIR: (.050, .026, .016)}),
})
