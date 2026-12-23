"""Les pièces de vêtement et d'équipement. Chaque fonction rend une liste de maillages prêts à fusionner, avec leurs repères de matière."""
import numpy as np, math
from mathutils import Vector
from mailles import *
from geo import ss, g, unit, win, tube, strands
import geo

LIN, TOILE, TUNIQUE, CAPE, CUIR, BOTTE, SEMELLE, LAITON, ACIER, ECHARPE, BOIS, PLUME, FOURRURE, BANDE, MAILLES = range(15)
def mat(ob, m, bord=None, long=None):
    """bord : distance au bord décoré (m) ; long : abscisse le long de ce bord (m)."""
    attr(ob, 'g_mat', float(m)); attr(ob, 'g_bord', 9. if bord is None else bord); attr(ob, 'g_long', 0. if long is None else long); return ob
def coudre(ob, ep=.0022): mod(ob, 'SOLIDIFY', thickness=ep, offset=-1, use_rim=True, use_rim_only=False); return ob
def seuil(ob, cible):
    n = sum(len(q.vertices) - 2 for q in ob.data.polygons)
    if n > cible: mod(ob, 'DECIMATE', ratio=cible / n)
    return ob
BRAS = [b + s for s in ('.L', '.R') for b in ['upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist'] + [f'finger{f}-{k}' for f in range(1, 6) for k in (1, 2, 3)]]
def bruit(p, f, seed=0):
    """Bruit doux : somme de sinus tournés, entre -1 et 1."""
    r = np.random.default_rng(seed); s = np.zeros(len(p))
    for k in range(7): d = unit(r.normal(size=3)); s += np.sin(p @ d * f * r.uniform(.6, 1.6) + r.uniform(0, 6.3))
    return s / 4.2

# ------------------------------------------------------------------ linge
def manches(C, ouverture=.02, fin=.42, sub=2, cible=9000, m=LIN, debut=.0):
    """Manches bouffantes, serrées à l'avant-bras par le brassard. fin : où la manche entre dans le brassard."""
    out = []
    for sg, s in ((1, 'L'), (-1, 'R')):
        ob = C.piece('manche' + s, 'helper-tights'); w = poids(ob, [b + '.' + s for b in ('upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')]); tuer(ob, w < .28); mod(ob, 'SUBSURF', levels=sub, render_levels=sub)
        a, b, c = C.J['upperarm01.' + s][0], C.J['lowerarm01.' + s][0], C.J['wrist.' + s][0]; f = unit(c - b); L = np.linalg.norm(c - b); couper(ob, b + f * L * (fin + .12), f)
        p, n = co(ob), nr(ob); t = np.where((p - b) @ f > 0, 1 + ((p - b) @ f) / L, ((p - a) @ unit(b - a)) / np.linalg.norm(b - a)); gonfle = win(debut + .25, 1 + fin - .06, .16, t); adoucir(ob, .5, 2); p = co(ob) + n * (.006 + ouverture * gonfle)[:, None]; setco(ob, p)
        tissu(ob, [C.col], 1 - ss(0, .3, gonfle), n=26, grandir=.07, pli=.05); p, n = co(ob), nr(ob); setco(ob, p + n * (.0015 + .0025 * gonfle * bruit(p, 90, 3))[:, None]); habiller(ob, C.corps, 3); mat(ob, m); out.append(seuil(ob, cible // 2))
    return out
def braies(C, bas=.30, jeu=.010, cible=9000, m=TOILE, pli=.05, haut=.02):
    """Du bassin aux bottes. bas : part du mollet couverte."""
    ob = C.piece('braies', 'helper-tights'); tuer(ob, poids(ob, BRAS) > .2); mod(ob, 'SUBSURF', levels=2, render_levels=2); yk, ya = C.J['lowerleg01.L'][0][1], C.J['foot.L'][0][1]; h = C.taille + haut; couper(ob, (0, h, 0), (0, 1, 0)); couper(ob, (0, yk - (yk - ya) * bas, 0), (0, -1, 0))
    p, n = co(ob), nr(ob); crotch = C.J['upperleg01.L'][0][1] - .075; f = win(yk - (yk - ya) * bas + .03, h - .06, .04, p[:, 1]); ent = g(p[:, 1] - crotch, .05) * (np.abs(p[:, 0]) < .05); setco(ob, p + n * (.005 + jeu * f * (1 - .8 * ent))[:, None])
    tissu(ob, [C.col], 1 - ss(0, .4, f), n=26, grandir=.055, pli=pli); p, n = co(ob), nr(ob); setco(ob, p + n * (.0014 + .002 * f * bruit(p, 60, 5))[:, None]); habiller(ob, C.corps, 2); return [seuil(mat(ob, m), cible)]
def tronc(C, name, m, jeu=.012, bras=.42, col=.018, bas=0., cible=9000, grandir=.045, pli=.10, bord_bras=True, n=26):
    """Haut du corps : du cou à la taille, manches courtes. bras : part du bras couverte."""
    ob = C.piece(name, 'helper-tights'); tuer(ob, poids(ob, [b + s for s in ('.L', '.R') for b in ('lowerarm01', 'lowerarm02', 'wrist')]) > .15); mod(ob, 'SUBSURF', levels=2, render_levels=2); D = {}
    for s in 'LR': a, b = C.J['upperarm01.' + s][0], C.J['lowerarm01.' + s][0]; d = unit(b - a); couper(ob, a + (b - a) * bras, d, poids(ob, [k + s for k in ('shoulder01.', 'upperarm01.', 'upperarm02.')]) > .25); D[s] = (a, b, d)
    ny = C.J['neck01'][0][1] + col; couper(ob, (0, ny, C.J['neck01'][0][2]), (0, 1, .42)); couper(ob, (0, C.taille - .05 + bas, 0), (0, -1, 0)); p = C.pont(co(ob), C.taille - .02, C.J['spine01'][0][1] - .02, .8); setco(ob, p); p, nn = co(ob), nr(ob)
    e = [np.abs(np.linalg.norm(b - a) * bras - (p - a) @ d) + 9 * ((p[:, 0] * a[0] < 0) | (poids(ob, ['upperarm01.' + s, 'upperarm02.' + s, 'shoulder01.' + s]) < .1)) for s, (a, b, d) in D.items()]; bord = np.minimum(*e); cou = np.abs((p - [0, ny, C.J['neck01'][0][2]]) @ unit(np.array([0, 1, .42])))
    lib = ss(.01, .05, np.minimum(bord, cou)) * ss(C.taille - .005, C.taille + .05, p[:, 1]); setco(ob, p + nn * (.008 + jeu * lib)[:, None]); tissu(ob, [C.col], 1 - .9 * lib, n=n, grandir=grandir, pli=pli); adoucir(ob, .4, 1); habiller(ob, C.corps, 3)
    an = np.arctan2(p[:, 1] - D['L'][0][1], p[:, 2] - D['L'][0][2]); mat(ob, m, bord if bord_bras else None, an * .06); coudre(ob); return [seuil(ob, cible)]
def jupe(C, m, long=lambda a: .42 + .10 * np.abs(np.cos(a)) ** 3, fentes=(-90, 90), evase=.11, plis=13, amp=.013, haut=.012, jeu=.016, nu=144, nv=26, cible=9000, jambe=.80, seed=2, ouvre=.05, simul=True):
    """Basques de tunique : anneau à la taille, évasé, fendu aux angles donnés (degrés, 0 = devant)."""
    r, cz = C.hanches; y0 = C.taille + haut; rng = np.random.default_rng(seed); fentes = sorted(fentes); blocs = []; bords = [math.radians(f) for f in fentes]; n = max(1, len(bords)); obs = []
    for k in range(n):
        a0, a1 = (bords[k], bords[(k + 1) % n] + (2 * math.pi if k == n - 1 else 0)) if bords else (0, 2 * math.pi); N = max(12, int(nu * (a1 - a0) / (2 * math.pi))); a = np.linspace(a0, a1, N if bords else nu, endpoint=bool(bords)); t = np.linspace(0, 1, nv); A, T = np.meshgrid(a, t, indexing='ij'); L = long(A); Y = y0 - T * L
        hr = np.max(np.stack([r(y0 - q * L, A) for q in np.linspace(0, .5, 7)]), 0); R0 = r(Y, A); base = np.maximum(R0, hr * ss(0, .45, T) + R0 * (1 - ss(0, .45, T))); ph = rng.uniform(0, 6.3, 4); onde = .6 * np.sin(A * plis + ph[0]) + .4 * np.sin(A * (plis * 1.7) + ph[1] + 2 * T) + .3 * np.sin(A * 5 + ph[2]); R = base + jeu + evase * T ** 1.25 + amp * ss(.05, .8, T) * onde
        dA = 0 * A
        if bords: dA = ouvre * T ** 1.5 * (g((A - a0) * 2, 1) - g((a1 - A) * 2, 1))              # les pans s'écartent au bord des fentes
        P = np.stack([R * np.sin(A + dA), Y - .012 * T * onde * .3, cz + R * np.cos(A + dA)], -1); ob = grille('pan%d' % k, P, ferme=not bords); bas = (1 - T) * L; cote = np.minimum(A - a0, a1 - A) * R if bords else bas * 0 + 9; dist = np.minimum(bas, cote).ravel(); lg = np.where(bas < cote, A * R, Y).ravel()
        if simul: tissu(ob, [C.col], (1 - ss(.02, .30, T)).ravel(), n=22, grandir=.01, pli=.25, raideur=16)
        noms = ['root', 'spine05', 'upperleg01.L', 'upperleg02.L', 'upperleg01.R', 'upperleg02.R']; cen = ss(-.12, .12, np.sin(A)); j = jambe * ss(.08, .75, T); W = np.zeros((A.size, 6)); W[:, 2] = (j * cen * .5).ravel(); W[:, 3] = W[:, 2]; W[:, 4] = (j * (1 - cen) * .5).ravel(); W[:, 5] = W[:, 4]; sp = .5 * (1 - ss(0, .2, T)); W[:, 1] = ((1 - j) * sp).ravel(); W[:, 0] = ((1 - j) * (1 - sp)).ravel()
        ecrire_poids(ob, noms, W); mat(ob, m, dist, lg); attr(ob, '_LOOSE', (T ** 1.3).ravel()); coudre(ob, .0024); obs.append(seuil(ob, int(cible * (a1 - a0) / (2 * math.pi)) + 200))
    return obs

# ------------------------------------------------------------------ capuche et mantelet
def capuche(C, m=CAPE, levee=True, dos=.30, devant=.20, cote=.06, nu=128, nv=84, cible=15000, pointe=1., creux=.35, bec=0.):
    """Surface tendue entre l'ouverture du visage et l'ourlet du mantelet, par des boucles successives."""
    E, J = C.E, C.J; ex, ey, ez = E['l']; tete = co(C.corps)[poids(C.corps, ['head']) > .9]; top, der = tete[:, 1].max(), tete[:, 2].min(); men = C.menton; sh = J['upperarm01.L'][0]; nk = J['neck01'][0]; cl = J['clavicle.L'][0]; yf = C.devant(nk[1] - .03); oz = C.oreille
    # chaque boucle : haut, côté, bas, exposants de forme
    H = [((0, ey + .098, ez + .062 * pointe), (.081, ey - .030, ez - .012), (0, men - .032, ez - .036), 1.35),
         ((0, top + .022, ez + .005), (.101, ey - .030, ez - .050), (0, men - .046, ez - .046), 1.12),
         ((0, top + .030, ez - .085), (.113, ey - .040, oz - .012), (0, men - .062, ez - .054), 1.0),
         ((0, ey + .040, der - .030), (.107, ey - .085, oz - .045), (0, nk[1] + .035, nk[2] + .078), 1.0),
         ((0, ey - .085, der - .030), (.098, men - .055, nk[2] - .012), (0, nk[1] + .012, nk[2] + .092), 1.0),
         ((0, nk[1] + .030, nk[2] - .085), (.128, nk[1] - .002, nk[2] - .004), (0, nk[1] - .022, yf + .020), .95),
         ((0, sh[1] - .005, C.derriere(sh[1]) - .022), (.196, sh[1] + .030, sh[2]), (0, sh[1] - .050, C.devant(sh[1] - .05) + .018), .90),
         ((0, sh[1] - .115, C.derriere(sh[1] - .11) - .024), (.246, sh[1] - .010, sh[2]), (0, sh[1] - .115, C.devant(sh[1] - .115) + .020), .88),
         ((0, sh[1] - dos, C.derriere(sh[1] - .20) - .022), (.288, sh[1] - cote, sh[2]), (0, sh[1] - devant, C.devant(sh[1] - devant) + .016), .88)]
    th = np.linspace(0, 2 * math.pi, nu, endpoint=False); B_ = []
    for h, c, b, e in H:
        h, c, b = map(np.array, (h, c, b)); si, cs = np.sin(th), np.cos(th); x = c[0] * np.sign(si) * np.abs(si) ** e; k = np.clip(cs, 0, 1)[:, None]; l = np.clip(-cs, 0, 1)[:, None]; P = np.zeros((nu, 3)); P[:, 1:] = c[1:] + (h[1:] - c[1:]) * (1 - np.sqrt(np.clip(1 - k ** 2, 0, 1)) * 1 if False else k ** 1.15) + (b[1:] - c[1:]) * l ** 1.15; P[:, 0] = x; B_.append(P)
    t = np.linspace(0, 1, nv); P = catmull(np.array(B_), t).transpose(1, 0, 2); T = np.broadcast_to(t, (nu, nv)); TH = np.broadcast_to(th[:, None], (nu, nv))
    if bec: k_ = np.where(TH > np.pi, TH - 2 * np.pi, TH); f_ = np.exp(-(np.abs(k_) / .42) ** 1.5) * np.clip(1 - T / .24, 0, 1) ** 1.6; e_ = np.exp(-(np.abs(k_) / 1.1) ** 2) * np.clip(1 - T / .20, 0, 1); P = P + bec * (f_[..., None] * np.array([0, -.030, .052]) + e_[..., None] * np.array([0, -.004, .016]))
    ob = grille('capuche', P, ferme=True); p = co(ob); tt, a = T.ravel(), TH.ravel(); n = nr(ob)
    if (n * (p - [0, ey - .05, oz])).sum() < 0: n = -n
    # plis : tombée du tissu sur la nuque et les épaules
    epaule = ss(.52, .85, tt); pl = np.sin(a * 11 + .8 * np.sin(a * 3)) * .6 + np.sin(a * 17 + 1.3) * .4; p = p + n * (.0055 * epaule * pl * ss(1.02, .7, np.abs(np.cos(a)) * .3 + .6))[:, None]
    nuque = g(tt - .53, .07) * ss(-.3, .6, np.cos(a)); p = p + n * (.007 * nuque * np.sin(p[:, 1] * 240))[:, None]
    garde = p.copy(); bv = arbre(C.sur); p = dehors(p, bv, .006 + .003 * (1 - epaule)); setco(ob, p); adoucir(ob, .5, 3, ss(.02, .10, tt) * (1 - .3 * epaule)); p = dehors(co(ob), bv, .005); setco(ob, p); sens(ob)
    if (nr(ob) * (co(ob) - [0, ey - .05, oz])).sum() < 0: sel(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.flip_normals(); bpy.ops.object.mode_set(mode='OBJECT')
    libre = ss(.55, .92, tt); C.libre = libre; tissu(ob, [C.surcol], 1 - .93 * libre - .25 * g(tt - .5, .1), n=24, grandir=.02, pli=.18, raideur=14); adoucir(ob, .5, 5, ss(.45, .6, tt)); enveloppe(ob, bv, nu, nv, .008, it=2, masque=ss(.58, .70, T)); habiller(ob, C.corps, 5)
    # la capuche suit la tête, le mantelet suit les épaules
    p = co(ob); noms = [x.name for x in ob.vertex_groups]; R = np.zeros((len(p), len(noms)))
    for x in ob.data.vertices:
        for q in x.groups: R[x.index, q.group] = q.weight
    for nn in ('head', 'neck02'):
        if nn not in noms: noms.append(nn); R = np.c_[R, np.zeros(len(p))]
    hk = 1 - ss(.36, .58, tt); R *= (1 - hk)[:, None]; R[:, noms.index('head')] += hk; ecrire_poids(ob, noms, R)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]; Lm = np.stack([np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[i], axis=0), axis=1))] for i in range(nu)]); dbas = (Lm[:, -1:] - Lm).ravel(); dvis = Lm.ravel(); per = np.linalg.norm(p - [0, p[:, 1].mean(), p[:, 2].mean()], axis=1)
    bord = np.minimum(dbas, dvis); lg = np.where(dbas < dvis, a * .24, a * .11); mat(ob, m, bord, lg); attr(ob, '_LOOSE', .35 * ss(.8, 1, tt)); coudre(ob, .0032); return [seuil(ob, cible)]
def cacher(C, obs, dessus, marge=.022, loin=.06):
    """Retire ce qui se trouve sous une autre pièce : moins de triangles, et rien ne traverse en mouvement."""
    bv = arbre(dessus); q = co(dessus); e = aretes(dessus)
    for ob in obs:
        p, n = co(ob), nr(ob); m = np.zeros(len(p), bool)
        for i in range(len(p)):
            ok = 0
            for d in (n[i], unit(n[i] + [0, .5, 0]), unit(n[i] - [0, .5, 0]), unit(n[i] + [.5, 0, 0]), unit(n[i] - [.5, 0, 0])): h = bv.ray_cast(Vector(p[i] - n[i] * .012), Vector(d), loin); ok += h[0] is not None
            m[i] = ok == 5
        a = aretes(ob)
        for _ in range(3): k = m.copy(); k[a[:, 0]] &= m[a[:, 1]]; k[a[:, 1]] &= m[a[:, 0]]; m = k                # garde une marge sous le bord
        tuer(ob, m)
def masque(C, m=ECHARPE, cible=3200):
    """Foulard noué sur le bas du visage."""
    ey, ez = C.E['l'][1:]; men = C.menton; nk = C.J['neck01'][0]; oz = C.oreille; nu, nv = 96, 26; th = np.linspace(0, 2 * math.pi, nu, endpoint=False); T = np.linspace(0, 1, nv); P = np.zeros((nu, nv, 3)); bv = arbre(C.corps)
    for i, a in enumerate(th):
        f = max(0, math.cos(a)); haut = ey - .030 - .020 * (1 - f) ** 1.5 - .012 * (1 - abs(math.sin(a))) * (math.cos(a) < 0); bas = nk[1] + .010 - .040 * f
        for j, t in enumerate(T): y = haut + (bas - haut) * t; c = np.array([0, y, oz + (nk[2] - oz) * t]); d = np.array([math.sin(a), 0, math.cos(a)]); h = rayon(bv, c + d * .4, -d); q = h[0] if h else c + d * .06; P[i, j] = q + d * (.005 + .010 * ss(.45, 1, t) + .004 * math.sin(a * 9 + t * 5) * ss(.2, .7, t) + .003 * math.sin(t * 26 + a * 2) * ss(.4, .9, t))
    ob = grille('masque', P, ferme=True); adoucir(ob, .5, 3); setco(ob, dehors(co(ob), bv, .004)); sens(ob); habiller(ob, C.corps, 2); mat(ob, m, None); coudre(ob, .002); return [seuil(ob, cible)]
def bandeau(C, m=ECHARPE, cible=2600):
    """Tissu serré sur le crâne, noué derrière."""
    ex, ey, ez = C.E['l']; oz = C.oreille; bv = arbre(C.corps); nu, nv = 96, 30; th = np.linspace(0, 2 * math.pi, nu, endpoint=False); ph = np.linspace(0, 1, nv); c = np.array([0, ey + .020, oz + .010]); P = np.zeros((nu, nv, 3))
    for i, a in enumerate(th):
        e0 = .30 - .28 * (1 - math.cos(a)) / 2 + .02 * math.sin(a * 3)
        for j, t in enumerate(ph): el = e0 + (math.pi / 2 - e0) * t; d = np.array([math.cos(el) * math.sin(a), math.sin(el), math.cos(el) * math.cos(a)]); h = rayon(bv, c + d * .5, -d); q = h[0] if h else c + d * .1; P[i, j] = q + d * (.0045 + .0018 * math.sin(a * 13 + t * 9) * (1 - t))
    ob = grille('bandeau', P, ferme=True); adoucir(ob, .4, 2); setco(ob, dehors(co(ob), bv, .0035)); sens(ob); ob.vertex_groups.new(name='head').add(range(nu * nv), 1, 'REPLACE'); mat(ob, m, np.tile(np.linspace(0, .12, nv), nu)); coudre(ob, .002); out = [seuil(ob, cible)]
    n = np.array([0, ey + .004, C.derriere_tete - .008]); bt = boite('noeud', n, (1, 0, 0), (0, 1, 0), (0, 0, 1), np.array([.016, .012, .010]), 'head', .4); out.append(mat(bt, m))
    for sx, l in ((-1, .15), (.6, .19)):
        k = 9; t = np.linspace(0, 1, k); A = n + np.stack([sx * (.010 + .03 * t), -.01 - l * t, -.012 - .035 * np.sin(t * 2.2)], 1); w = ruban('pan', A, np.tile([sx * .3, .1, -1.], (k, 1)), .03 + .012 * t, .0014, 'head'); mat(w, m); attr(w, '_LOOSE', np.repeat(t, 7)); out.append(w)
    return out

# ------------------------------------------------------------------ cuir
def anneau(C, name, y, h, m, jeu=.02, ep=.004, incline=0., nu=96, os_=None, bv=None):
    """Ceinture autour des hanches ou de la taille, posée sur ce qui est déjà cousu."""
    r, cz = C.hanches; a = np.linspace(0, 2 * math.pi, nu, endpoint=False); Y = y + incline * np.sin(a); R = np.maximum(r(np.full(nu, y), a), .6 * r(np.full(nu, y - h * .4), a) + .4 * r(np.full(nu, y + h * .4), a)) + jeu; sec = [(-1, 0), (-.95, .7), (-.6, 1), (0, 1.05), (.6, 1), (.95, .7), (1, 0)]; P = np.zeros((nu, 7, 3))
    for j, (u, e) in enumerate(sec): rr = R + ep * e; P[:, j] = np.stack([rr * np.sin(a), Y - u * h / 2, cz + rr * np.cos(a)], 1)
    ob = grille(name, P, ferme=True); sens(ob); mat(ob, m); L = a * R.mean(); attr(ob, 'g_u', np.repeat(L, 7)); attr(ob, 'g_v', np.tile([s[0] for s in sec], nu))
    if os_: ob.vertex_groups.new(name=os_).add(range(nu * 7), 1, 'REPLACE')
    else: habiller(ob, C.corps, 3)
    return ob, lambda ang: np.array([np.interp(ang % (2 * math.pi), a, R, period=2 * math.pi) * math.sin(ang), y + incline * math.sin(ang), cz + np.interp(ang % (2 * math.pi), a, R, period=2 * math.pi) * math.cos(ang)])
def boucle(C, p, n, w=.026, h=.024, m=LAITON, os_='spine05', haut=(0, 1, 0)):
    """Boucle rectangulaire arrondie et son ardillon."""
    n = unit(np.asarray(n, float)); u = unit(np.cross(haut, n)); v = np.cross(n, u); k = 28; a = np.arange(k + 1) * 2 * math.pi / k; q = [p + n * .004 + u * w * np.sign(math.cos(x)) * abs(math.cos(x)) ** .45 + v * h * np.sign(math.sin(x)) * abs(math.sin(x)) ** .45 for x in a]; V, F = tube(q, .0036, 7); o = maille('boucle', V, F, os_); V, F = tube([p + n * .007 - u * w * .95, p + n * .010, p + n * .006 + u * w * 1.02], .0024, 6); o2 = maille('ardillon', V, F, os_); return [mat(o, m), mat(o2, m)]
def sur_jupe(C, A, nn):
    """Écarte un pan d'étoffe pour qu'il tombe devant la jupe."""
    if getattr(C, 'jupe', None) is None: return A
    for i in range(len(A)):
        h = C.jupe.ray_cast(Vector(A[i] + nn * .3), Vector(-nn), .45)
        if h[0] is not None: A[i] = A[i] + nn * max(0, .010 - (A[i] - np.array(h[0])) @ nn)
    A[1:-1] = (A[:-2] + A[1:-1] * 2 + A[2:]) / 4 + nn * .004; return A
def ceinture(C, y=None, h=.052, m=CUIR, jeu=.024, sacoches=True, echarpe=ECHARPE, pans=True, metal=LAITON):
    y = C.taille + .006 if y is None else y; out = []
    if echarpe is not None:                                                      # large écharpe sous la ceinture, plis horizontaux
        r, cz = C.hanches; nu, nv = 120, 22; a = np.linspace(0, 2 * math.pi, nu, endpoint=False); t = np.linspace(-1, 1, nv); P = np.zeros((nu, nv, 3)); hh = h * 1.45
        for j, u in enumerate(t): Y = y - u * hh; R = np.maximum(r(np.full(nu, y), a), r(Y, a)) + jeu * .55 + .0065 * (1 - u * u) + .0036 * np.sin(u * 15 + 1.6 * np.sin(a * 2 + .4) + a * 1.0); P[:, j] = np.stack([R * np.sin(a), Y + .010 * np.sin(a + .6), cz + R * np.cos(a)], 1)
        ob = grille('echarpe', P, ferme=True); sens(ob); pardessus(ob, C.dessus, .005, .06); habiller(ob, C.corps, 2); mat(ob, echarpe); coudre(ob, .002); out.append(ob)
        if pans:                                                                 # nœud et pans sur la hanche gauche
            an = 1.15; c = np.array([(r(np.array([y - .03]), np.array([an]))[0] + jeu + .012) * math.sin(an), y - .035, cz + (r(np.array([y - .03]), np.array([an]))[0] + jeu + .012) * math.cos(an)]); nn = np.array([math.sin(an), 0, math.cos(an)]); out.append(mat(boite('noeud', c, unit(np.cross([0, 1, 0], nn)), (0, 1, 0), nn, np.array([.024, .020, .014]), 'root', .45), echarpe))
            for k, (dx, l, w0) in enumerate(((-.022, .34, .060), (.026, .27, .052))):
                q = 16; t = np.linspace(0, 1, q); tg = unit(np.cross([0, 1, 0], nn)); A = c + np.outer(dx * (.3 + t), tg) + np.outer(-l * t, [0, 1, 0]) + np.outer(.006 + .055 * t ** 1.2 + .006 * np.sin(t * 9 + k), nn); A = sur_jupe(C, A, nn); w = ruban('pan', A, np.tile(nn, (q, 1)) + np.outer(.35 * np.sin(t * 7 + k * 2), tg), w0 * (.7 + .5 * t), .0016); W = np.zeros((q * 7, 3)); j = np.repeat(.75 * ss(.1, .9, t), 7); W[:, 0] = 1 - j; W[:, 1] = W[:, 2] = j / 2; ecrire_poids(w, ['root', 'upperleg01.L', 'upperleg02.L'], W); mat(w, echarpe, np.repeat((1 - t) * l, 7)); attr(w, '_LOOSE', np.repeat(t ** 1.2, 7)); out.append(w)
    b, pt = anneau(C, 'ceinture', y, h, m, jeu + (.006 if echarpe is not None else 0)); out.append(b); p = pt(0); out += boucle(C, p + [0, 0, .004], (0, 0, 1), .034, .031, metal)
    if sacoches:
        for an, w in ((-1.25, .040), (-1.95, .034), (2.35, .036)):
            p = pt(an); n = np.array([math.sin(an), 0, math.cos(an)]); u = np.cross([0, 1, 0], n); c = p + n * .021 - np.array([0, .046, 0]); out.append(mat(boite('sacoche', c, u, (0, 1, 0), n, np.array([w, .040, .020]), 'root', .35), m)); out.append(mat(boite('rabat', c + np.array([0, .018, 0]) + n * .004, u, (0, 1, 0), n, np.array([w * 1.06, .024, .0205]), 'root', .3), m)); out.append(mat(boite('bouton', c + n * .0265 - np.array([0, .002, 0]), u, (0, 1, 0), n, np.array([.006, .006, .004]), 'root', .5), metal))
    return out
def sangle(C, pts, larg, m=CUIR, ep=.004, n=70, jeu=.004, os_=None, ferme=False, lift=0.):
    """Courroie posée sur le vêtement : pts = points de passage approximatifs, projetés sur la surface."""
    t = np.linspace(0, 1, n); A = catmull(np.array(pts), t); bv = C.dessus; Q, N = [], []
    ye = C.J['upperarm01.L'][0][1]
    for x in A:                                                                  # visée depuis l'extérieur : la courroie passe sur la couche du dessus
        c = C.centre(min(x[1], ye - .06)); d = np.array([x[0] * .55, 0, x[2] - c[2]]); haut_ = float(ss(ye + .005, ye + .060, x[1])) * float(ss(.075, .03, abs(x[2] - c[2]))); d = unit(unit(d) * (1 - haut_) + np.array([0, 1, 0]) * haut_ + np.array([0, .25, 0]) * float(ss(ye - .05, ye + .03, x[1]))); h = bv.ray_cast(Vector(x + d * .16), Vector(-d), .4)
        if h[0] is None: h = bv.find_nearest(Vector(x))
        nn = np.array(h[1]); q = np.array(h[0]); nn = nn if nn @ d > 0 else -nn; Q.append(q); N.append(unit(nn + d * .6))
    Q, N = np.array(Q), np.array(N)
    for _ in range(6): Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4; N[1:-1] = unit(N[:-2] + 2 * N[1:-1] + N[2:])
    from scipy.ndimage import maximum_filter1d, gaussian_filter1d
    for _ in range(2):
        e = np.zeros(len(Q))
        for i_, (q, nn) in enumerate(zip(Q, N)):
            h = bv.ray_cast(Vector(q + nn * .06), Vector(-nn), .10)
            if h[0] is not None: e[i_] = max(0, jeu + lift - (q - np.array(h[0])) @ nn)
        Q = Q + N * gaussian_filter1d(maximum_filter1d(e, 5), 1.5)[:, None]
    w = ruban('sangle', Q, N, larg, ep, os_); mat(w, m)
    if not os_: habiller(w, C.corps, 4)
    return w, Q, N
def brassards(C, m=CUIR, metal=LAITON, d0=.36, d1=1.05, plaque=True, cible=5200, larges=1.):
    out = []
    for sg, s in ((1, 'L'), (-1, 'R')):
        a, b = C.J['lowerarm01.' + s][0], C.J['wrist.' + s][0]; ax = unit(b - a); L = np.linalg.norm(b - a); dos = C.dos[s]; lat = np.cross(ax, dos); bv = arbre(C.corps); nu, nv = 40, 26; P = np.zeros((nu, nv, 3)); T = np.linspace(d0, d1, nv); TH = np.linspace(0, 2 * math.pi, nu, endpoint=False)
        for i, th in enumerate(TH):
            for j, t in enumerate(T): c = a + ax * L * t; d = math.cos(th) * dos + math.sin(th) * lat; h = rayon(bv, c, d); r = min(np.linalg.norm(h[0] - c), .062) if h else .03; ev = .006 * ss(.86, 1.05, t) + .008 * ss(d0 + .10, d0, t); P[i, j] = c + d * (r * .5 + .5 * max(r, .026) + (.0075 + ev) * larges)
        ob = grille('brassard' + s, P, ferme=True); adoucir(ob, .4, 2); sens(ob); lg = np.tile(T * L, nu); mat(ob, m, np.minimum(lg - d0 * L, d1 * L - lg), np.repeat(TH * .035, nv)); W = np.zeros((nu * nv, 3)); k = np.tile(T, nu); W[:, 2] = .85 * ss(.93, 1.04, k); W[:, 1] = (1 - W[:, 2]) * ss(.45, .7, k); W[:, 0] = 1 - W[:, 1] - W[:, 2]; ecrire_poids(ob, ['lowerarm01.' + s, 'lowerarm02.' + s, 'wrist.' + s], W); coudre(ob, .003); out.append(seuil(ob, cible // 2)); bb = arbre(ob)
        for t in np.linspace(d0 + .12, .93, 3):                                    # sangles
            q = []; nn = []
            for th in np.linspace(0, 2 * math.pi, 33): c = a + ax * L * t; d = math.cos(th) * dos + math.sin(th) * lat; h = rayon(bb, c + d * .2, -d); q.append((h[0] if h else c + d * .05) + d * .0006); nn.append(d)
            w = ruban('sg', q, nn, .013, .0028, 'lowerarm02.' + s if t > .55 else 'lowerarm01.' + s); mat(w, m); attr(w, 'g_bord', 9.); out.append(w); h = q[16]; out += boucle(C, h + nn[16] * .001, nn[16], .0085, .0085, metal, 'lowerarm02.' + s if t > .55 else 'lowerarm01.' + s, ax)
        if plaque:                                                               # plaque en forme de feuille sur le dessus
            K = 15; u = np.linspace(0, 1, K); V, F = [], []; prof = np.sin(np.pi * u ** .8) ** .8 * .021
            for i, x in enumerate(u):
                t = d0 + .10 + (1.0 - d0 - .10) * x; c = a + ax * L * t
                for y in (-1, -.5, 0, .5, 1): th = y * prof[i] / .038; d = math.cos(th) * dos + math.sin(th) * lat; h = rayon(bb, c + d * .2, -d); q = h[0] if h else c + d * .045; V.append(q + d * (.0045 + .0055 * (1 - abs(y)) * (prof[i] > .001)))
            F = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(K - 1) for j in range(4)]; pl = maille('feuille', V, F); sens(pl)
            if (nr(pl) @ dos).mean() < 0: sel(pl); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.flip_normals(); bpy.ops.object.mode_set(mode='OBJECT')
            W = np.zeros((K * 5, 2)); k = np.repeat(ss(.3, .8, u), 5); W[:, 1] = k; W[:, 0] = 1 - k; ecrire_poids(pl, ['lowerarm01.' + s, 'lowerarm02.' + s], W); mat(pl, metal); coudre(pl, .003); out.append(pl)
    return out
def bottes(C, haut=.80, m=BOTTE, revers=True, cible=11000, sangles=2, metal=LAITON, larges=1., plis=1.):
    """Bottes hautes : tige souple, revers, semelle, sangles. haut : part du mollet couverte (0 cheville, 1 genou)."""
    out = []
    for sg, s in ((1, 'L'), (-1, 'R')):
        ank, kn = C.J['foot.' + s][0], C.J['lowerleg01.' + s][0]; topy = ank[1] + (kn[1] - ank[1]) * haut; b = C.piece('botte' + s, 'helper-tights'); x = co(b); tuer(b, (x[:, 0] * sg < .02) | (x[:, 1] > topy + .10)); mod(b, 'SUBSURF', levels=2, render_levels=2); couper(b, (0, topy, 0), (0, 1, 0))
        x = co(b); toe = ss(ank[2] + .055, ank[2] + .09, x[:, 2]); adoucir(b, .6, 14, toe); adoucir(b, .5, 3); x, n = co(b), nr(b); tige = ss(ank[1] + .03, ank[1] + .10, x[:, 1]); pl = ss(ank[1] + .02, ank[1] + .07, x[:, 1]) * ss(topy - .06, topy - .16, x[:, 1]); an = np.arctan2(x[:, 0] - ank[0], x[:, 2] - ank[2])
        x = x + n * ((.006 + .004 * toe + .007 * tige) * larges + plis * pl * (.0038 * np.sin(x[:, 1] * 118 + 1.6 * np.sin(an * 2) + sg) + .002 * np.sin(x[:, 1] * 210 + an * 3)))[:, None]; x[:, 1] = np.maximum(x[:, 1], .014); setco(b, x); habiller(b, C.corps, 1); mat(b, m, np.abs(topy - x[:, 1])); bv = arbre(b); fx = x[x[:, 1] < .06][:, [0, 2]]; H = []
        for k in np.arange(56) * 2 * math.pi / 56: d = np.array([math.cos(k), math.sin(k)]); H.append(fx[np.argmax(fx @ d)] + d * .0055)
        H = np.array(H)
        for _ in range(3): H = (np.roll(H, 1, 0) + H * 2 + np.roll(H, -1, 0)) / 4
        cx = H.mean(0); V, F = [], []; tal = ss(ank[2] - .005, ank[2] - .025, H[:, 1])
        for yy, k in ((0, .97), (.003, 1), (.017, 1), (.024, .985), (.026, .93)): r = cx + (H - cx) * k; lift = .004 * ss(ank[2] + .11, ank[2] + .17, H[:, 1]) + (.006 * (1 - tal) if yy < .002 else 0); V += [(r[i, 0], yy + lift[i], r[i, 1]) for i in range(56)]
        for k in range(4):
            for i in range(56): a0, b0 = k * 56 + i, k * 56 + (i + 1) % 56; F.append((a0, a0 + 56, b0 + 56, b0))
        F.append(list(range(56))); so = maille('semelle' + s, V, F); sens(so); tw = ss(ank[2] + .075, ank[2] + .115, np.array(V)[:, 2]); ecrire_poids(so, ['foot.' + s, 'toe1-1.' + s], np.c_[1 - tw, tw]); mat(so, SEMELLE); out.append(so)
        c = np.array([kn[0] * .5 + ank[0] * .5, 0, kn[2] * .5 + ank[2] * .5])
        def tour(y, d):
            q, nn = [], []; cc = np.array([np.interp(y, [ank[1], kn[1]], [ank[0], kn[0]]), y, np.interp(y, [ank[1], kn[1]], [ank[2], kn[2]])])
            for th in np.linspace(0, 2 * math.pi, 37): u = np.array([math.sin(th), 0, math.cos(th)]); h = rayon(bv, cc + u * .3, -u); q.append((h[0] if h else cc + u * .06) + u * d); nn.append(u)
            return np.array(q), np.array(nn)
        for k in range(sangles): y = ank[1] + .055 + k * (topy - ank[1] - .15) / max(1, sangles - 1); q, nn = tour(y, .001); w = ruban('sb', q, nn, .017, .003, 'lowerleg02.' + s if k == 0 else 'lowerleg01.' + s); mat(w, CUIR); out.append(w); i = 9 if sg > 0 else 27; out += boucle(C, q[i], nn[i], .011, .011, metal, 'lowerleg02.' + s if k == 0 else 'lowerleg01.' + s)
        if revers:
            nvr = 9; P = np.zeros((36, nvr, 3)); prof = [(0, .0005), (.004, .006), (.002, .011), (-.012, .012), (-.026, .013), (-.040, .0145), (-.050, .016), (-.054, .014), (-.052, .010)]
            for j, (dy, d) in enumerate(prof): q, nn = tour(topy - .006 + min(dy, 0), 0); P[:, j] = (q + nn * d + np.array([0, max(dy, 0) + .006, 0]))[:-1]; P[:, j, 1] += .006 * np.sin(np.linspace(0, 2 * math.pi, 37)[:-1] * 2 + 1) * (j > 3)
            r = grille('revers' + s, P, ferme=True); sens(r); ecrire_poids(r, ['lowerleg01.' + s], np.ones((36 * nvr, 1))); mat(r, CUIR, np.tile([9, 9, 9, .03, .02, .012, .004, 0, 0], 36), np.repeat(np.linspace(0, .36, 36), nvr)); out.append(r)
        coudre(b, .003); out.append(seuil(b, cible // 2))
    return out
def carquois(C, m=CUIR, metal=LAITON, fleches=9, os_='spine02', c=None, d=None):
    """Carquois en travers du dos, avec ses flèches."""
    s = C.J['spine01'][0]; c = np.array([-.075, s[1] + .02, C.derriere(s[1] + .02) - .085]) if c is None else np.asarray(c); d = unit(np.array([-.50, 1, -.10]) if d is None else np.asarray(d, float)); a, b = c - d * .34, c + d * .16; ref = (0, 0, 1); out = []
    corps = revolution('carquois', [(0, .030), (.02, .037), (.08, .041), (.5, .046), (.92, .052), (.97, .055), (1.0, .055), (1.0, .046), (.9, .044)], a, b, 28, os_, (1, .82), ref); L = np.linalg.norm(b - a); p = co(corps); t = (p - a) @ d; mat(corps, m, np.minimum(np.abs(t - L * .97), 9), np.arctan2((p - a) @ unit(np.cross(d, ref)), (p - a) @ np.cross(unit(np.cross(d, ref)), d)) * .05); out.append(corps)
    for t0 in (.06, .34, .80): out.append(mat(revolution('cercle', [(-.012, .0), (-.012, np.interp(t0, [0, 1], [.040, .055]) ), (.012, np.interp(t0, [0, 1], [.040, .055])), (.012, 0)], a + d * L * t0, a + d * (L * t0 + 1), 28, os_, (1, .82), ref), metal if t0 != .34 else CUIR))
    rng = np.random.default_rng(4); sx = unit(np.cross(d, ref)); sy = np.cross(sx, d)
    for i in range(fleches):
        u = rng.uniform(0, 6.28); r = .030 * math.sqrt(rng.random()); q = b + sx * r * math.cos(u) + sy * r * math.sin(u) * .8; dd = unit(d + sx * rng.normal(0, .05) + sy * rng.normal(0, .05)); h = rng.uniform(.15, .22); V, F = tube([q - dd * .10, q + dd * h * .5, q + dd * h], .0032, 6); out.append(mat(maille('fut', V, F, os_), BOIS)); r0 = rng.uniform(0, 6.28); out.append(mat(revolution('encoche', [(0, .0042), (1, .0042)], q + dd * (h - .004), q + dd * (h + .010), 8, os_), ECHARPE))
        for k in range(3):
            w = r0 + k * 2.094; o = sx * math.cos(w) + sy * math.sin(w); L_ = .070; pr = [(0, .002), (.12, .010), (.55, .0125), (.9, .0105), (1, .003)]; V = []; F = []
            for x, hh in pr: V += [q + dd * (h - .012 - L_ * (1 - x)) + o * .003, q + dd * (h - .012 - L_ * (1 - x) + (.004 if x > .5 else 0)) + o * (.003 + hh)]
            F = [(2 * z, 2 * z + 1, 2 * z + 3, 2 * z + 2) for z in range(4)]; f = maille('plume', V, F, os_); attr(f, 'g_u', np.repeat([x for x, _ in pr], 2)); out.append(mat(f, PLUME))
    return out, a, b
def meches(C, n=9, seed=5, long=(.20, .30), larg=.011, coul=1.):
    """Mèches longues qui sortent de la capuche et tombent sur la poitrine. Rend un maillage de rubans fins."""
    rng = np.random.default_rng(seed); ex, ey, ez = C.E['l']; bv = C.dessus; V, F, N, S = [], [], [], []
    for sg in (1, -1):
        for i in range(n * 15):
            u = rng.random(); a = np.array([sg * (.056 + .014 * u + rng.normal(0, .003)), ey + .040 - .035 * u + rng.normal(0, .006), ez + .008 - .036 * u]); L = rng.uniform(*long); k = 14; q = [a]; d = unit(np.array([sg * .30, -.75, .30 - .25 * u])); ph = rng.uniform(0, 6.3)
            for j in range(1, k):
                t = j / k; d = unit(d + np.array([sg * (-.10 + .02 * u) * (t < .5), -.22, .05 * (t < .3)]) * .8); x = q[-1] + d * (L / k); x = x + np.array([.0016 * math.sin(ph + t * 9), 0, .0016 * math.cos(ph + t * 7)]); h = bv.find_nearest(Vector(x)); nn = np.array(h[1]); s = (x - np.array(h[0])) @ nn
                if s < .006 and h[3] < .05: x = x + nn * (.006 + rng.random() * .004 - s)
                q.append(x)
            q = np.array(q); T = unit(np.gradient(q, axis=0)); o = len(V); sh = rng.uniform(.65, 1.35) * coul; w0 = larg * (rng.uniform(.07, .19) if i > n * 2 else rng.uniform(.6, 1.0)); sh *= .72 if i <= n * 2 else 1; tw = rng.uniform(-.6, .6)
            for j in range(k):
                nn = unit(np.array([sg * .45, .1, 1.]) + np.array([tw, 0, 0])); si = unit(np.cross(T[j], nn)); w = w0 * (1 - (j / (k - 1)) ** 2 * .92); V += [q[j] - si * w, q[j] + si * w]; N += [unit(nn - si * .4), unit(nn + si * .4)]; S += [sh, sh]
            F += [(o + 2 * j, o + 2 * j + 1, o + 2 * j + 3) for j in range(k - 1)] + [(o + 2 * j, o + 2 * j + 3, o + 2 * j + 2) for j in range(k - 1)]
    return np.array(V), np.array(N), np.array(F), np.array(S)
