"""Les trois cartes des quêtes : la forêt des Veilleurs, la crypte et les cimes. Même méthode que monde.py, dont ce script reprend la géométrie.
   OUT=dossier python zones.py geo   NOM     -> OUT/NOM_raw.glb, NOM.npz, NOM.json, NOM.pkl
   OUT=dossier python zones.py cuire NOM     -> OUT/NOM_lum.webp, NOM_soleil.webp, NOM.bin (il faut bpy)
NOM : anciens, crypte ou cimes. OUT/deco doit contenir les matières et feuilles.webp (python zones.py deco les tire de modeles/).
Repère three.js : y en haut, on avance vers -z."""
import sys, os, math, json, pickle, numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
import monde as M
from monde import A, unit, ss, fbm, bruit, ID, COUCHES
OUT = os.environ['OUT']; UP = A(0, 1, 0); T1 = (1, 1, 1)
LM = (2048, 1024); XSOL = 512


# ================================================================== pièces communes
def colonne(x, y, z, r, h, teinte=T1, lm=1., rond=True, chapiteau=True, n=14):
    """Fût, base et chapiteau évasé."""
    G = M.G; b = A(x, y, z)
    G.boite(b + UP * .09, (r * 3.1, .18, r * 3.1), None, 'taille', teinte, sans='Y', lm=lm); G.cyl(b + UP * .18, b + UP * .36, r * 1.42, r * 1.05, n, 'taille', teinte, lm=lm)
    if chapiteau:
        G.cyl(b + UP * .36, b + UP * (h - .55), r, r * .90, n, 'taille', teinte, lm=lm, m=3); G.cyl(b + UP * (h - .62), b + UP * (h - .52), r * 1.12, r * 1.12, n, 'taille', teinte, lm=lm)
        G.cyl(b + UP * (h - .52), b + UP * (h - .16), r * .95, r * 1.65, n, 'taille', teinte, lm=lm); G.boite(b + UP * (h - .08), (r * 3.4, .16, r * 3.4), None, 'taille', teinte, lm=lm)
    else:  # colonne brisée
        G.cyl(b + UP * .36, b + UP * h, r, r * .93, n, 'taille', teinte, haut=True, lm=lm, m=3)
    if rond: G.ronds.append([x, z, r * 1.35, y + h])


def ogive(a, b, fleche, l=.34, e=.30, teinte=T1, n=7, lm=1., part=1., couche='taille'):
    """Arc brisé entre deux naissances a et b. part < 1 : l'arc est tombé avant la clef."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); x = d / L; w = L / 2; R = w * 1.45; tm = math.acos(1 - w / R); k = fleche / (R * math.sin(tm)); nn = unit(np.cross(x, UP))
    for o, sg, p in ((a, 1, 1.), (b, -1, part)):
        q = [o + x * sg * R * (1 - math.cos(t)) + UP * R * math.sin(t) * k for t in np.linspace(0, tm * p, max(3, int(n * p)))]
        for u, v in zip(q, q[1:]): M.G.poutre(u - (v - u) * .04, v + (v - u) * .04, l, e, nn, 'taille' if couche == 'taille' else couche, teinte, sans='xX', lm=lm)


def pave_rond(c, r, h, teinte=T1, couche='taille', n=40, bord=True, trou=0., ech=1.):
    """Disque de pierre posé à la hauteur h, avec sa contremarche."""
    c = np.asarray(c, float); th = np.linspace(0, 2 * math.pi, n + 1); rs = np.linspace(trou, r, max(3, int((r - trou) / 1.4) + 2)); P = np.array([[c + A(math.cos(t) * q, h, math.sin(t) * q) for q in rs[::-1]] for t in th]); m = M.METRE[couche] * ech
    M.G.grille(P, couche, teinte, uv=np.stack([P[..., 0], -P[..., 2]], -1) / m, lisse=True, inv=True)
    if bord: M.G.cyl(c + UP * (h - .5), c + UP * h, r, r, n, 'taille', tuple(.88 * t for t in teinte))


def bloc(c, t, a=0., inc=0., couche='pierre', teinte=T1, lm=1.):
    """Pierre tombée, tournée de a autour de la verticale et penchée."""
    ca, sa, ci, si = math.cos(a), math.sin(a), math.cos(inc), math.sin(inc); R = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]]) @ np.array([[1, 0, 0], [0, ci, -si], [0, si, ci]]); M.G.boite(c, t, R, couche, teinte, lm=lm)


def menhir(x, y, z, a, h=2.9, l=1.05, seed=0, teinte=(.80, .84, .86)):
    """Pierre levée : une dalle irrégulière qui s'affine vers le haut. La face gravée regarde l'angle a."""
    R = np.random.default_rng(seed); f = A(math.sin(a), 0, math.cos(a)); r = np.cross(UP, f); th = np.linspace(0, 2 * math.pi, 17); ys = np.r_[np.linspace(-.35, h * .93, 8), h, h * 1.015]; P = np.zeros((len(th), len(ys), 3))
    for j, v in enumerate(ys):
        k = np.clip(v / h, 0, 1); w = l / 2 * (1 - .26 * k ** 1.6) * (1 if j < 8 else .55 if j == 8 else .02); d = .24 * (1 - .22 * k) * (1 if j < 8 else .55 if j == 8 else .02)
        for i, t in enumerate(th): c, s = math.cos(t), math.sin(t); u = np.sign(c) * abs(c) ** .55 * w; q = np.sign(s) * abs(s) ** .55 * d; b = .05 * (bruit(v * 1.7 + seed * 3, t * 1.3 + 4) - .5); P[i, j] = A(x, y + v, z) + r * (u * (1 + b)) + f * (q * (1 + b)) + r * .10 * k * (R.random() * .1 - .05)
    M.G.grille(P, 'roche', teinte, lisse=True, inv=True, ech=.6); M.G.ronds.append([x, z, l * .62, y + h]); M.G.points.setdefault('pierres', []).append([x, y, z, a, h, l])


def autel(x, y, z):
    """Autel de pierre : la récompense de la quête flotte au-dessus."""
    G = M.G; G.boite((x, y + .10, z), (1.75, .20, 1.15), None, 'taille', (.95, .95, .95), sans='Y'); G.boite((x, y + .55, z), (1.25, .72, .72), None, 'taille', (.86, .86, .88)); [G.cyl((x + a * .60, y + .20, z + b * .34), (x + a * .60, y + .92, z + b * .34), .10, .08, 8, 'taille', (1, 1, 1)) for a in (-1, 1) for b in (-1, 1)]
    G.boite((x, y + .98, z), (1.6, .14, 1.0), None, 'taille', (1.05, 1.05, 1.05)); G.points['autel'] = [x, y + 1.05, z]; G.ronds.append([x, z, .82, y + 1.1])


def degres(x0, x1, z0, z1, y0, y1, n, teinte=T1):
    """Marches de z0 (bas, y0) à z1 (haut, y1)."""
    he, pr = (y1 - y0) / n, (z1 - z0) / n
    for i in range(n):
        z, y = z0 + i * pr, y0 + i * he
        for a, b in zip(np.linspace(x0, x1, 4), np.linspace(x0, x1, 4)[1:]):
            p, q = (a, b) if pr < 0 else (b, a); M.G.quad((p, y, z), (q, y, z), (q, y + he, z), (p, y + he, z), 'taille', tuple(.84 * t for t in teinte)); M.G.quad((p, y + he, z), (q, y + he, z), (q, y + he, z + pr), (p, y + he, z + pr), 'taille', teinte)


def pan(o, r, u, W, H, couche, teinte=T1, lm=1., pas=3.2, ech=1.):
    """Grand mur découpé en panneaux réguliers : la lumière cuite reste fine."""
    o, r, u = (np.asarray(k, float) for k in (o, r, u)); nw, nh = max(1, round(W / pas)), max(1, round(H / pas)); m = M.METRE[couche] * ech; dec = M.rng.random(2) * 7
    for i in range(nw):
        for j in range(nh):
            a, b, c, d = W * i / nw, W * (i + 1) / nw, H * j / nh, H * (j + 1) / nh; M.G.quad(o + r * a + u * c, o + r * b + u * c, o + r * b + u * d, o + r * a + u * d, couche, teinte, uv=np.array([[[a, c], [a, d]], [[b, c], [b, d]]]) / m + dec, lm=lm)


# ================================================================== la forêt des Veilleurs
class Anciens:
    nom, z0, z1 = 'anciens', -75, 85
    soleil = unit(A(-.60, .52, -.62)); ciel = ((.95, .55, .55, 1), (.26, .28, .62, 1)); force_ciel = .85; coul_soleil = (1, .55, .36); herbe = True
    CL, RC = A(0, 0, -22), 14.
    px = staticmethod(lambda z: 3.6 * np.sin((np.asarray(z, float) - 60) / 12.) * ss(-4, 10, z) * ss(66, 52, z))
    def dist(s, x, z): p = np.hypot(np.abs(x - s.px(z)), np.maximum(0, -24 - z)) ; c = np.hypot(x - s.CL[0], z - s.CL[2]) - (s.RC - 1.2); return np.minimum(p, np.maximum(c, 0))
    def sol(s, x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); d = s.dist(x, z); return 10.5 * ss(7, 32, d) + 3.6 * (fbm(x, z, .06) - .3) * ss(5, 20, d) + .5 * (fbm(x, z, .35, 3) - .5) * ss(1.5, 6, d) - .10 * ss(2.4, 1.2, d) * ss(-6, 0, z) + 1.5 * ss(4, 34, z) + 7 * ss(66, 80, z)
    def marche(s, x, z):
        h = s.sol(x, z); r = np.hypot(x, z - s.CL[2]); h = np.where(r < 9.4, np.maximum(h, .10), h); q = np.hypot(x, z + 32.4)
        for R_, y in ((3.6, .26), (3.0, .44), (2.4, .62)): h = np.where(q < R_, np.maximum(h, y), h)
        return h
    def couloir(s, z):
        if z < -5: return [0., max(2.4, math.sqrt(max(0, 13.2 ** 2 - (z + 22) ** 2)))] if z > -35.4 else [0., 2.2]
        return [float(s.px(z)), 5.4 if z > 6 else 3.2]
    def monter(s):
        G = M.G; R = np.random.default_rng(9); y = lambda x, z: float(s.sol(x, z)); px = lambda z: float(s.px(z)); mousse = (.78, .90, .76); clair = (.98, 1.0, 1.02)
        # entrée : deux colonnes et leur arc brisé, puis une autre porte à moitié tombée
        G.zone = 0
        for z, part, h in ((56, 1., 4.2), (28, .55, 3.8), (3, 1., 4.4)):
            c = px(z); a, b = A(c - 2.9, y(c - 2.9, z) - .1, z), A(c + 2.9, y(c + 2.9, z) - .1, z); hh = max(a[1], b[1]) + h
            for q, k in ((a, 1), (b, part)): colonne(q[0], q[1], z, .30, (hh - q[1]) if k == 1 else (hh - q[1]) * .62, clair, chapiteau=k == 1)
            if part == 1: ogive((a[0], hh, z), (b[0], hh, z), 2.7, teinte=clair, n=9); ogive((a[0] - .02, hh + .32, z), (b[0] + .02, hh + .32, z), 2.85, l=.14, e=.42, teinte=(1.1, 1.06, .92), n=9)
            else: ogive((a[0], hh, z), (b[0], hh, z), 2.7, teinte=clair, n=9, part=.0001); [bloc((c + 1.2 + k * .8, y(c + 1.2 + k * .8, z + 1.4 + k * .5) + .16, z + 1.4 + k * .5), (.75, .34, .34), k * 1.9, .2, 'taille', clair) for k in range(3)]
        # les trois pierres levées, de part et d'autre du chemin
        for i, (z, sg) in enumerate(((41, 1), (24, -1), (10, 1))): x = px(z) + sg * 3.5; menhir(x, y(x, z), z, -sg * .80, 2.9 + .2 * i, seed=i + 1); [bloc((x + a, y(x + a, z + b) + .10, z + b), (.55, .32, .42), a * 3 + i, .15, 'roche', mousse) for a, b in ((.9 * sg, .9), (1.1 * sg, -.7), (.2 * sg, -1.2))]
        # murets et pierres tombées
        for z, sg, n in ((48, -1, 4), (34, 1, 5), (17, 1, 3), (14, -1, 4)):
            for k in range(n): x = px(z - k * 1.1) + sg * (4.9 + .2 * math.sin(k * 2)); zz = z - k * 1.1; bloc((x, y(x, zz) + .25, zz), (.62, .72 - .14 * (k % 3), 1.05), .05 * k, .04 * (k % 2), 'pierre', mousse); G.ronds.append([x, zz, .55, y(x, zz) + .6])
        # la clairière : dallage, anneau de colonnes, gradins, autel
        G.zone = 1; c = s.CL; pave_rond(c, 9.4, .10, clair, 'taille', 48, trou=3.1); pave_rond(c, 3.1, .10, (.74, .78, .84), 'paves', 48, bord=False, trou=.01); [G.cyl(c + UP * .105, c + UP * .125, r, r - .14, 48, 'taille', (1.15, 1.05, .78)) for r in (3.2, 6.2)]
        for R_, h in ((3.6, .26), (3.0, .44), (2.4, .62)): pave_rond((0, 0, -32.4), R_, h, clair, 'taille', 36)
        autel(0, .62, -32.4); an = [k * math.pi / 8 for k in range(16)]; H = 5.2; P = {}
        for k, a in enumerate(an):
            x, z = 11.4 * math.sin(a), -22 + 11.4 * math.cos(a)
            if k == 0: continue                                                        # l'entrée
            bas = k in (3, 6, 13); colonne(x, y(x, z) - .1, z, .27, H if not bas else 1.4 + .7 * (k % 3), clair, chapiteau=not bas); P[k] = None if bas else A(x, y(x, z) - .1 + H, z)
        for k in range(1, 15):
            a, b = P.get(k), P.get(k + 1)
            if a is not None and b is not None: ogive(a, b, 1.9, teinte=clair, n=7); ogive(a + UP * .30, b + UP * .30, 2.0, l=.12, e=.40, teinte=(1.12, 1.06, .90), n=7)
        for a, r, k in ((.9, 9.8, 1), (2.6, 10.2, 2), (4.9, 10.0, 3)): x, z = r * math.sin(a), -22 + r * math.cos(a); G.cyl((x, .30, z), (x + 1.5 * math.cos(k * 2), .32, z + 1.5 * math.sin(k * 2)), .27, .25, 12, 'taille', clair, haut=True); G.ronds.append([x, z, .5, .6])
        for sg in (-1, 1): M.brasero((sg * 3.9, .10, -30.6)); M.brasero((sg * 2.7, y(sg * 2.7, -9), -9))
        # derrière l'autel, la porte par où l'on repart
        a, b = A(-1.7, .2, -36.2), A(1.7, .2, -36.2); [colonne(q[0], 0, -36.2, .30, 3.6, clair) for q in (a, b)]; ogive((-1.7, 3.6, -36.2), (1.7, 3.6, -36.2), 2.0, teinte=clair, n=9); G.points['passage'] = [0, 0, -36.4]
    def terrain(s):
        xs = np.r_[np.linspace(-75, -22, 14)[:-1], np.linspace(-22, 22, 56), np.linspace(22, 75, 14)[1:]]; zs = np.linspace(s.z1, s.z0, 161); X, Z = np.meshgrid(xs, zs, indexing='ij'); Y = s.sol(X, Z); r = np.hypot(X, Z + 22); Y = Y - np.where((r < 8.6) | (np.hypot(X, Z + 32.4) < 2.8), .35, 0); d = s.dist(X, Z) + 1.2 * (fbm(X, Z, .5, 3) - .5); gz, gx = np.gradient(Y, axis=1) / np.gradient(Z, axis=1), np.gradient(Y, axis=0) / np.gradient(X, axis=0); ro = ss(.72, 1.1, np.hypot(gx, gz) + .3 * (fbm(X, Z, .4, 3) - .5)); te = np.maximum(ss(2.7, 1.5, d) * ss(-8, -2, Z), ss(.62, .72, fbm(X, Z, .12)) * .6 * (1 - ro)); pa = ss(1.7, .9, d) * ss(.40, .58, fbm(X, Z, .5, 2)) * .8 * ss(-8, -2, Z); te = te * (1 - pa)
        return np.stack([X, Y, Z], -1), np.stack([te, pa, ro], -1)
    def densite(s, X, Z):
        d = s.dist(X, Z) + 1.2 * (fbm(X, Z, .5, 3) - .5); r = np.hypot(X, Z + 22); return ss(1.7, 3.2, d + 9 * (Z < -6)) * (1 - ss(.60, .70, fbm(X, Z, .12)) * .8) * (r > 9.8) * (np.hypot(X, Z + 32.4) > 4)
    def semer(s):
        R = np.random.default_rng(31); ar, bu, fo, ro = [], [], [], []; loin = lambda x, z, L, d: all((x - a[0]) ** 2 + (z - a[2]) ** 2 > d * d for a in L)
        for _ in range(9000):
            z, x = R.uniform(-68, 80), R.uniform(-58, 58); d = float(s.dist(x, z));
            if d < 5.6 or (z < -8 and d < 1.6) or len(ar) >= 165 or not loin(x, z, ar, 3.6 if d < 18 else 5.4): continue
            g = d < 16 and R.random() < .4; k = 3 if fbm(x, z, .05) > .55 else int(R.integers(3)); ar.append([x, float(s.sol(x, z)) - .12, z, R.random() * 6.28, R.uniform(1.35, 1.8) if g and k < 3 else R.uniform(.85, 1.35), k])
        for _ in range(5000):
            z = R.uniform(-45, 70); a = R.random() * 6.28; q = R.random(); x = float(s.px(z)) + R.choice([-1, 1]) * (2.9 + R.exponential(5)) if z > -6 else R.choice([-1, 1]) * R.uniform(3, 26); d = float(s.dist(x, z)); r = math.hypot(x, z + 22)
            if d < 2.6 and z > -6 or r < 10.4 or math.hypot(x, z + 34) < 5 or abs(x) > 40: continue
            h = float(s.sol(x, z))
            if q < .5 and len(fo) < 380 and loin(x, z, fo, .75): fo.append([x, h - .04, z, a, R.uniform(.8, 1.6)])
            elif q < .66 and len(bu) < 70 and d > 4.6 and r > 13 and loin(x, z, bu, 2.2): bu.append([x, h - .1, z, a, R.uniform(.8, 1.5)])
            elif q < .76 and len(ro) < 60 and d > 4.2 and r > 12.6 and loin(x, z, ro, 2.4): ro.append([x, h - .05, z, a, R.uniform(.4, 1.7), int(R.integers(3))])
        for a in ar:
            if s.dist(a[0], a[2]) < 12: M.G.ronds.append([a[0], a[2], .42 * a[4], a[1] + 6])
        for r in ro:
            if r[4] > .55: M.G.ronds.append([r[0], r[2], r[4] * .85, r[1] + r[4] * .5])
        return dict(arbres=ar, buissons=bu, fougeres=fo, rochers=ro)


# ================================================================== la crypte
class Crypte:
    nom, z0, z1 = 'crypte', -50, 46
    soleil = unit(A(-.26, .93, -.27)); ciel = ((.55, .70, 1.0, 1), (.50, .68, 1.0, 1)); force_ciel = 1.3; coul_soleil = (.72, .86, 1.); herbe = False; force_feux = 34.
    px = staticmethod(lambda z: 0 * np.asarray(z, float))
    def sol(s, x, z): return 0 * np.asarray(x, float) + np.where(np.asarray(z, float) > 31.5, 3 * np.clip((np.asarray(z, float) - 31.5) / 6, 0, 1), 0)
    def marche(s, x, z):
        z = np.asarray(z, float); k = np.clip((z - 31.5) / 6, 0, 1); h = 3 * np.where((k > 0) & (k < 1), np.ceil(k * 16) / 16, k) + 0 * np.asarray(x, float); q = np.hypot(x, z + 38.4)
        for R_, y in ((3.3, .18), (2.7, .36), (2.1, .54)): h = np.where(q < R_, np.maximum(h, y), h)
        return h
    def couloir(s, z):
        if z > 14.4: return [0., 2.3]
        if z > -11.6: return [0., 7.9]
        if z > -13.4: return [0., 1.75]
        if z > -19.4: return [0., 2.3]
        return [0., 8.9 if z > -36 else max(1.8, 8.9 * math.sqrt(max(0, 1 - ((z + 36) / 7.6) ** 2)))]
    def voute(s, l, z0, z1, h, y0=0., y1=0., teinte=(.86, .88, .92), murs=True):
        """Couloir voûté en berceau brisé, demi-largeur l, de z0 à z1 (z1 < z0)."""
        G = M.G; n = max(1, round((z0 - z1) / 3)); th = np.linspace(0, 1, 6); R = l * 1.45; tm = math.acos(1 - l / R); fl = l * 1.25; k = fl / (R * math.sin(tm)); arc = [(-l + R * (1 - math.cos(t * tm)), h + R * math.sin(t * tm) * k) for t in th]; arc += [(-a, b) for a, b in arc[::-1][1:]]
        for i in range(n):
            a, b = z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n; ya, yb = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
            if murs: G.quad((-l, ya, a), (-l, yb, b), (-l, yb + h, b), (-l, ya + h, a), 'pierre', teinte); G.quad((l, yb, b), (l, ya, a), (l, ya + h, a), (l, yb + h, b), 'pierre', teinte)
            for (u, v), (u2, v2) in zip(arc, arc[1:]): G.quad((u, ya + v, a), (u, yb + v, b), (u2, yb + v2, b), (u2, ya + v2, a), 'pierre', tuple(.92 * t for t in teinte), lm=.7)
            if i: ogive((-l + .06, ya + h - .02, a), (l - .06, ya + h - .02, a), fl - .10, l=.30, e=.34, teinte=(1, 1, 1.02), n=6); [G.boite((sg * (l - .10), ya + h / 2, a), (.26, h, .40), None, 'taille', (.95, .95, .98), sans='yY') for sg in (-1, 1)]; [G.boites.append(dict(c=[sg * (l - .08), ya, a], t=[.13, .20], a=0, h=ya + h)) for sg in (-1, 1)]
    def sarcophage(s, x, z, a=0., ouvert=False):
        G = M.G; c, q = math.cos(a), math.sin(a); R = np.array([[c, 0, q], [0, 1, 0], [-q, 0, c]]); G.boite((x, .10, z), (1.25, .20, 2.45), R, 'taille', (.8, .8, .84), sans='Y'); G.boite((x, .52, z), (.98, .66, 2.15), R, 'taille', (.72, .72, .76)); G.boite(A(x, .93, z) + (R @ A(.35, .02, .2) if ouvert else 0), (1.14, .18, 2.32), R if not ouvert else R @ np.array([[.97, 0, .24], [0, 1, 0], [-.24, 0, .97]]), 'taille', (.92, .92, .95)); G.boites.append(dict(c=[x, 0, z], t=[.6, 1.2], a=a, h=1.0))
    def monter(s):
        G = M.G; te = (.84, .86, .90); cl = (1, 1, 1.02); G.zone = 0
        # l'escalier d'entrée et la galerie
        degres(-2.4, 2.4, 31.5, 37.5, 0, 3, 16, cl); [G.quad((sg * 2.4, 0, 31.5), (sg * 2.4, 0, 37.5), (sg * 2.4, 3, 37.5), (sg * 2.4, 0.01, 31.5), 'pierre', te, inv=sg < 0) for sg in ()]
        G.quad((-2.4, 3, 41.5), (2.4, 3, 41.5), (2.4, 3, 37.5), (-2.4, 3, 37.5), 'paves', te); s.voute(2.4, 41.5, 37.5, 2.5, 3, 3); s.voute(2.4, 37.5, 31.5, 2.5, 3, 0); s.voute(2.4, 31.5, 14, 2.5)
        G.mur((2.4, 3, 41.5), (-1, 0, 0), 4.8, 6.2, [(1.5, 3.3, 0., 2.5, 'porte', (.5, .45, .4))], 'pierre', te); [pan((-2.4, 0, b), (1, 0, 0), (0, 0, -1), 4.8, 3.5, 'paves', te) for b in np.arange(31.5, 14.1, -3.5)]
        for z, sg in ((29, 1), (23, -1), (17, 1)): M.torche((sg * 2.36, 2.0, z), (-sg, 0, 0))
        for sg in (-1, 1): M.torche((sg * 2.36, 5.0, 39.4), (-sg, 0, 0))
        # la nécropole : trois nefs, plafond crevé
        G.zone = 1; W, H = 8., 6.6; [pan((-W, 0, 14 - 26 * i / 8), (1, 0, 0), (0, 0, -1), 16, 26 / 8, 'paves', te) for i in range(8)]
        pan((-W, 0, 14), (0, 0, -1), UP, 26, H, 'pierre', te); pan((W, 0, -12), (0, 0, 1), UP, 26, H, 'pierre', te)
        for z, sg in ((14, -1), (-12, 1)): o = lambda u, v: (sg * u, v, z); lar = 2.4; pan(o(-W, 0), (sg, 0, 0), UP, W - lar, H, 'pierre', te); pan(o(lar, 0), (sg, 0, 0), UP, W - lar, H, 'pierre', te); pan(o(-lar, 5.6), (sg, 0, 0), UP, 2 * lar, H - 5.6, 'pierre', te); [G.quad(o(q * lar, 2.5) if q < 0 else o(0, 5.5), o(0, 5.5) if q < 0 else o(q * lar, 2.5), o(q * lar if q > 0 else 0, 5.62), o(0 if q > 0 else q * lar, 5.62), 'pierre', te) for q in (-1, 1)] if 0 else [G.quad(*[o(a, b) for a, b in ((-lar, 2.5), (-lar * .55, 4.45), (-lar * .55, 5.62), (-lar, 5.62))], 'pierre', te), G.quad(*[o(a, b) for a, b in ((-lar * .55, 4.45), (0, 5.5), (0, 5.62), (-lar * .55, 5.62))], 'pierre', te), G.quad(*[o(a, b) for a, b in ((0, 5.5), (lar * .55, 4.45), (lar * .55, 5.62), (0, 5.62))], 'pierre', te), G.quad(*[o(a, b) for a, b in ((lar * .55, 4.45), (lar, 2.5), (lar, 5.62), (lar * .55, 5.62))], 'pierre', te)]; ogive(o(-lar, 2.5), o(lar, 2.5), 3.05, l=.40, e=.5, teinte=cl, n=8); [G.boite((q * (lar + .02), 1.25, z), (.36, 2.5, .55), None, 'taille', cl, sans='yY') for q in (-1, 1)]
        trous = [(-3.4, -.6, 8.6, 5.4), (1.2, 4.4, 1.6, -1.6), (-4.2, -1.4, -5.2, -8.4)]; s.plafond(-W, W, 14, -12, H, trous, te)
        for z in (9.5, 4., -1.5, -7.): [colonne(sg * 4.4, 0, z, .46, 4.0, cl) for sg in (-1, 1)]; ogive((-4.4, 4., z), (4.4, 4., z), 2.45, l=.42, e=.46, teinte=cl, n=8); [ogive((sg * 4.4, 4., z), (sg * 8., 4., z), 1.9, l=.36, e=.40, teinte=cl, n=5) for sg in (-1, 1)]
        for a, b in ((14, 9.5), (9.5, 4.), (4., -1.5), (-1.5, -7.), (-7., -12)): [ogive((sg * 4.4, 4., a), (sg * 4.4, 4., b), 2.1, l=.36, e=.42, teinte=cl, n=6) for sg in (-1, 1)]
        for x, z, a, o in ((-6.7, 11, 0, 0), (6.7, 6.6, .06, 1), (-6.7, 1, 0, 0), (6.7, -4, 0, 0), (-6.7, -10, -.08, 1)): s.sarcophage(x, z, a, o)
        R = np.random.default_rng(4)
        for x0, x1, a, b in trous:                                                  # éboulis sous les trous
            for _ in range(9): x, z = R.uniform(x0, x1), R.uniform(b, a); t = R.uniform(.16, .5); bloc((x, t * .3, z), (t * 1.4, t * .8, t), R.random() * 6, R.uniform(-.3, .3), 'pierre', te, lm=.6)
            G.points.setdefault('rais', []).append([(x0 + x1) / 2, H + .4, (a + b) / 2, abs(x1 - x0) / 2, abs(a - b) / 2])
        for sg, z in ((1, 12.2), (-1, 6.8), (1, 1.2), (-1, -4.2)): M.torche((sg * 7.95, 2.5, z), (-sg, 0, 0))
        for x, z, a in ((-4.4, 9.5, 0), (4.4, 4., 0), (-4.4, -1.5, 0), (4.4, -7., 0)): G.points.setdefault('sceaux', []).append([x - math.copysign(.64, x), 1.55, z, -math.copysign(math.pi / 2, x)])
        # la grille, puis le sanctuaire
        G.zone = 2; G.points['herse'] = [[0, 0, -12.6, 0]]; s.voute(2.4, -12, -19, 2.5); [pan((-2.4, 0, b), (1, 0, 0), (0, 0, -1), 4.8, 3.5, 'paves', te) for b in (-12, -15.5)]; G.boites += [dict(c=[sg * 2.15, 0, -12.6], t=[.35, .4], a=0, h=5) for sg in (-1, 1)]; [G.boite((sg * 2.12, 2.2, -12.6), (.56, 4.4, .5), None, 'taille', cl, sans='yY') for sg in (-1, 1)]
        W, H = 9., 8.2; th = np.linspace(0, math.pi, 13); aps = [A(W * math.cos(t), 0, -36 - 7.8 * math.sin(t)) for t in th]; [pan((-W, 0, -19 - 17 * i / 5), (1, 0, 0), (0, 0, -1), 18, 17 / 5, 'paves', te) for i in range(5)]; G.grille(np.array([[A(0, 0, -36) + (q - A(0, 0, -36)) * k for k in (1, .66, .33, .02)] for q in aps]), 'paves', te, uv=np.array([[[(q[0] * k) / 3, (36 - (-36 + (q[2] + 36) * k)) / 3] for k in (1, .66, .33, .02)] for q in aps]), lisse=True, inv=False)
        pan((-W, 0, -19), (0, 0, -1), UP, 17, H, 'pierre', te); pan((W, 0, -36), (0, 0, 1), UP, 17, H, 'pierre', te); [G.quad(b, a, a + UP * H, b + UP * H, 'pierre', te) for a, b in zip(aps, aps[1:])]
        lar = 2.4; o = lambda u, v: (-u, v, -19); pan(o(-W, 0), (-1, 0, 0), UP, W - lar, H, 'pierre', te) if 0 else None; pan((-W, 0, -19), (1, 0, 0), UP, W - lar, H, 'pierre', te) if 0 else None
        for x0 in (-W, lar): G.quad((x0 + W - lar, 0, -19), (x0, 0, -19), (x0, H, -19), (x0 + W - lar, H, -19), 'pierre', te)
        for a, b in (((-lar, 2.5), (-lar * .55, 4.45)), ((-lar * .55, 4.45), (0, 5.5)), ((0, 5.5), (lar * .55, 4.45)), ((lar * .55, 4.45), (lar, 2.5))): G.quad((b[0], b[1], -19), (a[0], a[1], -19), (a[0], H, -19), (b[0], H, -19), 'pierre', te)
        ogive((-lar, 2.5, -19.05), (lar, 2.5, -19.05), 3.05, l=.40, e=.5, teinte=cl, n=8); s.plafond(-W, W, -19, -44, H, [(-1.7, 1.7, -36.2, -39.6)], te); G.points['rais'].append([0, H + .4, -37.9, 1.7, 1.7])
        for z in (-23., -29.5, -36.): [colonne(sg * 7.6, 0, z, .42, 5.2, cl) for sg in (-1, 1)]; ogive((-7.6, 5.2, z), (7.6, 5.2, z), 2.8, l=.44, e=.48, teinte=cl, n=10)
        for a, b in ((-19, -23.), (-23., -29.5), (-29.5, -36.)): [ogive((sg * 7.6, 5.2, a), (sg * 7.6, 5.2, b), 2.0, l=.34, e=.40, teinte=cl, n=6) for sg in (-1, 1)]
        for R_, h in ((3.3, .18), (2.7, .36), (2.1, .54)): pave_rond((0, 0, -38.4), R_, h, cl, 'taille', 32)
        autel(0, .54, -38.4); G.points['balcons'] = []
        for sg in (-1, 1):
            for z in (-26.2, -32.8): G.boite((sg * 8.35, 3.5, z), (1.5, .30, 3.0), None, 'taille', cl); [G.boite((sg * 8.6, 3.15, z + q), (.9, .45, .3), None, 'taille', cl) for q in (-1, 1)]; G.boite((sg * 7.66, 3.95, z), (.14, .62, 3.0), None, 'taille', (.9, .9, .94)); G.points['balcons'].append([sg * 8.35, 3.65, z])
        for sg in (-1, 1): M.brasero((sg * 3.9, 0, -36.2)); M.brasero((sg * 5.6, 0, -21.2))
        # la porte du fond, derrière l'autel
        G.points['passage'] = [0, 0, -42.6]; [colonne(sg * 1.5, 0, -42.75, .26, 3.0, cl) for sg in (-1, 1)]; ogive((-1.5, 3.0, -42.75), (1.5, 3.0, -42.75), 1.8, teinte=cl, n=8)
    def plafond(s, x0, x1, z0, z1, h, trous, te):
        """Plafond plat percé : on voit le jour, et il tombe en rais dans la salle."""
        G = M.G; X = sorted({x0, x1, *[a for t in trous for a in t[:2]]}); X = sorted({*X, *[x0 + (x1 - x0) * k / 5 for k in range(6)]}); Z = sorted({z0, z1, *[a for t in trous for a in t[2:]]}); Z = sorted({*Z, *[z1 + (z0 - z1) * k / 7 for k in range(8)]})
        for a, b in zip(X, X[1:]):
            for c, d in zip(Z, Z[1:]):
                if b - a < .02 or d - c < .02 or any(t[0] <= a + 1e-6 and t[1] >= b - 1e-6 and t[3] <= c + 1e-6 and t[2] >= d - 1e-6 for t in trous): continue
                P = [(a, h, c), (b, h, c), (b, h, d), (a, h, d)]; G.quad(*P, 'pierre', tuple(.85 * t for t in te), uv=np.array([[[p[0], p[2]] for p in (P[0], P[3])], [[p[0], p[2]] for p in (P[1], P[2])]]) / 3, lm=.6); G.quad((a, h + .7, d), (b, h + .7, d), (b, h + .7, c), (a, h + .7, c), 'pierre', te, lm=.1)
        for a, b, c, d in trous: G.quad((a, h, c), (a, h, d), (a, h + .7, d), (a, h + .7, c), 'pierre', te); G.quad((b, h, d), (b, h, c), (b, h + .7, c), (b, h + .7, d), 'pierre', te); G.quad((a, h, d), (b, h, d), (b, h + .7, d), (a, h + .7, d), 'pierre', te); G.quad((b, h, c), (a, h, c), (a, h + .7, c), (b, h + .7, c), 'pierre', te)
    def terrain(s): return None
    def densite(s, X, Z): return 0 * X
    def semer(s): return dict(arbres=[], buissons=[], fougeres=[], rochers=[])


# ================================================================== les cimes
class Cimes:
    nom, z0, z1 = 'cimes', -90, 90
    soleil = unit(A(-.60, .52, -.62)); ciel = ((.30, .42, .80, 1), (.10, .16, .42, 1)); force_ciel = .9; coul_soleil = (.70, .82, 1.); herbe = False; force_feux = 20.
    CF, CO = (0., -2.), (0., -38.)                                                 # terrasse des fanaux, observatoire
    px = staticmethod(lambda z: 2.6 * np.sin((np.asarray(z, float) - 62) / 8.) * ss(32, 40, z) * ss(66, 58, z))
    def crete(s, x, z): return 1.6 * ss(38, 58, z) + .25 * (fbm(x, z, .3, 3) - .5)
    def sol(s, x, z):
        """Une arête étroite entre deux vides, un pont, puis des pitons."""
        x, z = np.asarray(x, float), np.asarray(z, float); d = np.abs(x - s.px(z)); n = fbm(x, z, .09); bas = -46 + 26 * fbm(x, z, .035); a = ss(3.6 + 2 * n, 13 + 9 * n, d + 9 * ss(33.5, 30.5, z)); h = s.crete(x, z) * (1 - a) + bas * a + 9 * ss(2, 9, x - s.px(z) - 3) * ss(15, 9, x - s.px(z)) * ss(36, 42, z) * ss(60, 50, z) * n
        for (cx, cz), R_, y in ((s.CF, 11.2, 0.), (s.CO, 14.6, 3.)): q = np.hypot(x - cx, z - cz) + 2.2 * (n - .5); k = ss(R_, R_ + 10, q); h = np.maximum(h, (y - .25) * (1 - k) + bas * k)
        return np.where(z > 66, np.maximum(h, 14 * ss(66, 76, z) * (.6 + .8 * n)), h)
    tab = staticmethod(lambda z: .45 * np.sin(np.pi * np.clip((np.asarray(z, float) - 8.) / 26, 0, 1)))
    def marche(s, x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); h = s.sol(x, z); h = np.where((np.abs(x) < 2.6) & (z > 8) & (z < 34), np.maximum(np.where(z > 31, h, -9), s.tab(z)), h); h = np.where(np.hypot(x - s.CF[0], z - s.CF[1]) < 11, 0., h); h = np.where(np.hypot(x - s.CO[0], z - s.CO[1]) < 14.2, 3., h)
        k = np.clip((-12.2 - z) / 11.6, 0, 1); h = np.where((np.abs(x) < 2.9) & (z < -12.2) & (z > -23.8), 3 * np.ceil(k * 18) / 18, h); q = np.hypot(x, z + 46.6)
        for R_, y in ((3.3, 3.18), (2.7, 3.36), (2.1, 3.54)): h = np.where(q < R_, np.maximum(h, y), h)
        return h
    def couloir(s, z):
        if z > 34: return [float(s.px(z)), 3.3]
        if z > 8.6: return [0., 2.3]
        if z > -12.4: return [0., max(2.4, math.sqrt(max(0, 10.4 ** 2 - (z + 2) ** 2)))]
        if z > -24.2: return [0., 2.5]
        return [0., max(1.9, math.sqrt(max(0, 13.5 ** 2 - (z + 38) ** 2)))]
    def monter(s):
        G = M.G; cl = (.92, .97, 1.08); neige = (1.02, 1.08, 1.2); or_ = (1.2, .92, .42); R = np.random.default_rng(12); y = lambda x, z: float(s.sol(x, z)); G.zone = 0
        for z in (62, 49, 36.5): c = float(s.px(z)); [colonne(c + sg * 2.7, y(c, z) - .4, z, .26, 4.2, cl) for sg in (-1, 1)]; ogive((c - 2.7, y(c, z) + 3.8, z), (c + 2.7, y(c, z) + 3.8, z), 2.4, teinte=cl, n=9)
        for sg in (-1, 1):
            for z in np.arange(58, 38, -2.6): x = float(s.px(z)) + sg * 3.3; G.boite((x, y(x, z) + .25, z), (.30, 1.0, .30), None, 'taille', cl, sans='Y'); G.boite((x, y(x, z) + .80, z), (.42, .12, .42), None, 'taille', neige)
        # le pont : une seule travée au-dessus des nuages
        Z = np.linspace(8, 34, 27); W = 2.4; P = np.array([[A(x, float(s.tab(z)), z) for z in Z[::-1]] for x in np.linspace(-W, W, 5)]); G.grille(P, 'paves', cl, lisse=True); yb = lambda z: -9 + 8.4 * math.sqrt(max(0, 1 - ((z - 21) / 13.4) ** 2))
        for sg in (-1, 1):
            for a, b in zip(Z, Z[1:]):
                y0, y1 = float(s.tab(a)), float(s.tab(b)); x = sg * (W + .16); I = [A(x - sg * .16, y0, a), A(x - sg * .16, y1, b)]; I = [I[0], I[1], I[1] + UP * .62, I[0] + UP * .62]; I = I if sg > 0 else [I[1], I[0], I[3], I[2]]; G.quad(*I, 'pierre', cl); O = [A(x + sg * .16, yb(b), b), A(x + sg * .16, yb(a), a), A(x + sg * .16, y0 + .62, a), A(x + sg * .16, y1 + .62, b)]; O = O if sg > 0 else [O[1], O[0], O[3], O[2]]; G.quad(*O, 'pierre', cl); G.poutre(A(x, y0 + .68, a), A(x, y1 + .68, b), .44, .14, UP, 'taille', neige)
            for z in (8.2, 21, 33.8): G.boite((sg * (W + .2), .9 + float(s.tab(z)), z), (.6, 1.9, .6), None, 'taille', cl, sans='Y'); G.cyl((sg * (W + .2), 1.85 + float(s.tab(z)), z), (sg * (W + .2), 2.4 + float(s.tab(z)), z), .34, .02, 4, 'taille', neige)
        [G.quad(A(W + .32, yb(b), b), A(-W - .32, yb(b), b), A(-W - .32, yb(a), a), A(W + .32, yb(a), a), 'pierre', (.7, .74, .84), lm=.4) for a, b in zip(Z, Z[1:])]
        # la terrasse des fanaux : trois aiguilles dans le vide portent chacune un cristal
        G.zone = 1; pave_rond((0, 0, -2), 11, 0., cl, 'taille', 48, trou=.01); [G.cyl(A(0, .005, -2), A(0, .03, -2), r, r - .16, 48, 'taille', or_) for r in (4., 8.6)]
        for k in range(24):
            a = 2 * math.pi * k / 24; x, z = 10.7 * math.sin(a), -2 + 10.7 * math.cos(a)
            if abs(x) < 3.2: continue
            G.boite((x, .42, z), (2.5, .84, .34), np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]), 'taille', cl, sans='Y'); G.boite((x, .90, z), (2.6, .13, .50), np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]), 'taille', neige)
        for x, z, h in ((-17., -6., 5.6), (16.5, 3.5, 6.6), (14., -16., 8.6)): G.cyl((x, -34, z), (x, h - 1.2, z), 2.6, .75, 14, 'roche', cl, m=5); G.cyl((x, h - 1.2, z), (x, h - .5, z), .7, 1.1, 14, 'taille', cl); G.cyl((x, h - .5, z), (x, h - .3, z), 1.1, 1.1, 14, 'taille', neige, haut=True); [G.boite((x + .82 * math.cos(q), h + .25, z + .82 * math.sin(q)), (.16, 1.2, .16), None, 'taille', cl) for q in (.8, 2.4, 3.9, 5.5)]; G.points.setdefault('fanaux', []).append([x, h + .75, z])
        for a in (.8, 2.3, 3.98, 5.48): M.brasero((9.2 * math.sin(a), 0, -2 + 9.2 * math.cos(a)))
        # l'escalier et l'observatoire
        degres(-2.9, 2.9, -12.2, -23.8, 0, 3, 18, cl)
        for sg in (-1, 1): G.poutre((sg * 3.2, -.35, -11.9), (sg * 3.2, 2.65, -23.9), 2.2, .55, A(1, 0, 0), 'pierre', cl); G.poutre((sg * 3.2, .78, -11.9), (sg * 3.2, 3.78, -23.9), .70, .14, UP, 'taille', neige)
        G.zone = 2; pave_rond((0, 0, -38), 14.2, 3., cl, 'taille', 56, trou=3.4); pave_rond((0, 0, -38), 3.4, 3., (.66, .74, .95), 'paves', 48, bord=False, trou=.01); [G.cyl(A(0, 3.005, -38), A(0, 3.03, -38), r, r - .16, 56, 'taille', or_) for r in (3.5, 7.4, 11.6)]
        for k in range(12): a = 2 * math.pi * k / 12; d = A(math.sin(a), 0, math.cos(a)); G.poutre(A(0, 3.012, -38) + d * 3.5, A(0, 3.012, -38) + d * 11.5, .07, .03, UP, 'taille', or_, lm=.6)
        P = {}; H = 5.8
        for k in range(18):
            a = 2 * math.pi * k / 18; x, z = 13.1 * math.sin(a), -38 + 13.1 * math.cos(a)
            if k in (0,): continue
            bas = k in (4, 11, 15); colonne(x, 2.8, z, .30, H if not bas else 1.3 + (k % 3) * .5, cl, chapiteau=not bas); P[k] = None if bas else A(x, 2.8 + H, z)
        for k in range(1, 17):
            a, b = P.get(k), P.get(k + 1)
            if a is not None and b is not None: ogive(a, b, 1.9, teinte=cl, n=7); ogive(a + UP * .32, b + UP * .32, 2.0, l=.14, e=.44, teinte=neige, n=7)
        for R_, h in ((3.3, 3.18), (2.7, 3.36), (2.1, 3.54)): pave_rond((0, 0, -46.6), R_, h, cl, 'taille', 32)
        autel(0, 3.54, -46.6)
        for r, ax in ((3.3, A(1, .25, .1)), (2.9, A(.1, .4, 1)), (2.5, A(.8, 1, .3))):  # la sphère des astres, au-dessus de l'autel
            ax = unit(ax); u = unit(np.cross(ax, A(0, 1, .3))); v = np.cross(ax, u); q = [A(0, 9.2, -46.6) + r * (u * math.cos(t) + v * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 29)]; [G.poutre(a, b, .16, .07, unit((a + b) / 2 - A(0, 9.2, -46.6)), 'taille', or_, sans='xX', lm=.5) for a, b in zip(q, q[1:])]
        for a in (.62, 5.66, 2.2, 4.08): M.brasero((10.4 * math.sin(a), 3., -38 + 10.4 * math.cos(a)))
        G.points['passage'] = [0, 3., -50.4]
        # les sommets autour
        G.zone = 3; n = 60; th = np.linspace(0, 2 * math.pi, n + 1); rs = np.array([88, 104, 122, 140, 165]); P = np.zeros((n + 1, 5, 3))
        for i, t in enumerate(th):
            u = t % (2 * math.pi); hh = 8 + 44 * (.5 + .5 * math.sin(3 * u + 1)) * (.35 + .9 * float(bruit(4 + 3 * math.cos(u), 4 + 3 * math.sin(u), 1.7))) + 20 * float(bruit(9 + 6 * math.cos(u), 9 + 6 * math.sin(u), 2.3))
            for j, r in enumerate(rs): k = (0, .42, 1., .55, 0)[j]; P[i, j] = A(r * math.sin(t) * (1 + .05 * math.sin(7 * u)), -45 + (hh + 45) * k * (1 + .12 * (float(bruit(j * 3 + 7 * math.cos(u), 7 * math.sin(u) + 9, 2)) - .5)), -10 + r * math.cos(t))
        G.grille(P[:, :3][:, ::-1], 'enduit', (.80, .90, 1.12), lisse=True, ech=9, lm=.02)
    def terrain(s):
        xs = np.r_[np.linspace(-75, -24, 14)[:-1], np.linspace(-24, 24, 61), np.linspace(24, 75, 14)[1:]]; zs = np.linspace(s.z1, s.z0, 181); X, Z = np.meshgrid(xs, zs, indexing='ij'); Y = s.sol(X, Z); Y = Y - np.where((np.abs(X) < 3.4) & (Z > -25) & (Z < -11), 1.2, 0); Y = np.where((np.abs(X) < 3) & (Z < 34.5) & (Z > 7), np.minimum(Y, s.tab(Z) - .4), Y); gz, gx = np.gradient(Y, axis=1) / np.gradient(Z, axis=1), np.gradient(Y, axis=0) / np.gradient(X, axis=0); ro = ss(.75, 1.5, np.hypot(gx, gz) + .5 * (fbm(X, Z, .4, 3) - .5)); pa = ss(1.9, 1.0, np.abs(X - s.px(Z)) + 1.4 * (fbm(X, Z, .6, 2) - .5)) * ss(33, 36, Z) * ss(.36, .55, fbm(X, Z, .7, 2)); pa = pa * (1 - ro)
        return np.stack([X, Y, Z], -1), np.stack([0 * ro, pa, ro], -1)
    def densite(s, X, Z): return 0 * X
    def semer(s):
        R = np.random.default_rng(8); ro = []
        for _ in range(900):
            z = R.uniform(36, 66); x = float(s.px(z)) + R.choice([-1, 1]) * R.uniform(3.9, 8)
            if len(ro) < 34 and all((x - a[0]) ** 2 + (z - a[2]) ** 2 > 3 for a in ro): ro.append([x, float(s.sol(x, z)) - .1, z, R.random() * 6.28, R.uniform(.5, 1.5), int(R.integers(3))])
        return dict(arbres=[], buissons=[], fougeres=[], rochers=ro)


ZONES = {c.nom: c for c in (Anciens, Crypte, Cimes)}


# ================================================================== écriture
def ecrire(nom):
    Z_ = ZONES[nom](); M.G = M.Monde(); M.rng = np.random.default_rng(42); M.LM = LM; M.XSOL = XSOL if nom != 'crypte' else 0; Z_.monter(); G = M.G; t = Z_.terrain(); v = Z_.semer(); so = None
    if t is not None: G.zone = 9; G.grille(t[0], 'herbe', lisse=True, uv=np.stack([t[0][..., 0], -t[0][..., 2]], -1), mel=t[1]); so = len(G.P) - 1
    L = G.P; R = M.ranger(L[:so] if so is not None else L)
    if so is not None: R[so] = (2, 2, XSOL - 4, LM[1] - 4, False)
    P, N, U, U1, C, F, Z = M.assembler(L, R); print(nom, len(L), 'panneaux', len(F), 'triangles'); np.savez(f'{OUT}/{nom}.npz', P=P, N=N, U1=U1, C=C, F=F, R=np.array([[*R[i]] for i in range(len(L))])); no = []
    for z in sorted(set(Z.astype(int))):
        f = F[Z == z]; q, r = np.unique(f, return_inverse=True); c = C[q]; no.append(('sol' if z == 9 else f'decor{z}', dict(POSITION=P[q], NORMAL=N[q], TEXCOORD_0=U[q], TEXCOORD_1=U1[q], COLOR_0=c if z == 9 else np.clip(c / A(1.25, 1.25, 1.25, 15), 0, 1)), r.reshape(-1, 3)))
    M.glb(f'{OUT}/{nom}_raw.glb', no); x = np.arange(-32, 32.01, .5); z = np.arange(Z_.z0, Z_.z1 + .01, .5); X, Zg = np.meshgrid(x, z, indexing='ij'); pickle.dump(dict(v=v, X=X, Z=Zg, H=Z_.marche(X, Zg), he=Z_.densite(X, Zg), feux=G.points.get('feux', [])), open(f'{OUT}/{nom}.pkl', 'wb')); arr = lambda o: [arr(k) for k in o] if isinstance(o, (list, tuple)) else round(float(o), 3)
    pts = dict(feux=[], fanions=[], bannieres=[], herse=[], fleurs=[], cheminees=[], guirlandes=[]) | G.points
    json.dump(dict(sol=dict(x0=-32, z0=Z_.z0, pas=.5, nx=len(x), nz=len(z)), champ=1, bornes=[Z_.z0 + 6, Z_.z1 - 6], couloir=dict(z0=Z_.z0, v=arr([Z_.couloir(q) for q in np.arange(Z_.z0, Z_.z1 + 1)])), boites=[dict(c=arr([*b['c']]), t=arr(b['t']), a=round(b['a'], 4), h=round(float(b['h']), 2)) for b in G.boites], ronds=arr(G.ronds), points={k: arr(q) for k, q in pts.items()}, vegetation={k: arr(q) for k, q in v.items()}, soleil=arr(Z_.soleil.tolist()), lumiere=dict(l=LM[0], h=LM[1], sol=M.XSOL)), open(f'{OUT}/{nom}.json', 'w'), separators=(',', ':')); print({k: len(q) for k, q in v.items()}, len(G.boites), 'boites', len(G.ronds), 'ronds')


# ================================================================== lumière
def cuire(nom):
    """Cuit le ciel, les feux et la visibilité du soleil sur le décor, puis la même chose à un mètre du sol pour éclairer les personnages."""
    import bpy; from mathutils import Vector; from PIL import Image; from scipy.ndimage import gaussian_filter
    Z_ = ZONES[nom](); DECO = OUT + '/deco/'; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; D = np.load(f'{OUT}/{nom}.npz'); K = pickle.load(open(f'{OUT}/{nom}.pkl', 'rb')); B = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
    moy = {i: (np.asarray(Image.open(f'{DECO}{n}_col.webp').convert('RGB').resize((4, 4)), float).mean((0, 1)) / 255) ** 2.2 for i, n in enumerate(COUCHES)}
    def mesh(n, V, F): m = bpy.data.meshes.new(n); m.vertices.add(len(V)); m.vertices.foreach_set('co', B(V).astype(np.float32).ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 3); m.update(calc_edges=True); o = bpy.data.objects.new(n, m); sc.collection.objects.link(o); return o
    def matiere(n, c=None): m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; b.inputs[0].default_value = (*(c or (.5, .5, .5)), 1); return m
    P, F, C = D['P'], D['F'], D['C']; ob = mesh('decor', P, F); c = np.array([moy[i] for i in range(len(COUCHES))])[C[:, 3].astype(int)] * C[:, :3]; g = C[:, 3] == ID['herbe']; w = C[g][:, :3]; h = np.broadcast_to(A(.62, .68, .78) if nom == 'cimes' else moy[ID['herbe']] * A(.8, .8, .7), w.shape); h = h * (1 - w[:, :1]) + moy[ID['terre']] * w[:, :1]; h = h * (1 - w[:, 1:2]) + moy[ID['paves']] * w[:, 1:2]; c[g] = h * (1 - w[:, 2:]) + moy[ID['roche']] * w[:, 2:]
    a = ob.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.clip(c, 0, .9), np.ones(len(c))].astype(np.float32).ravel()); uv = ob.data.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', D['U1'][F.ravel()].astype(np.float32).ravel()); m = matiere('decor'); at = m.node_tree.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'; m.node_tree.links.new(at.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs[0]); ob.data.materials.append(m); ob.data.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); ob.data.normals_split_custom_set_from_vertices([tuple(k) for k in B(D['N'])])
    # la nappe qui mesure la lumière reçue par les personnages ; elle ne fait d'ombre à personne
    X, Z, H = K['X'], K['Z'], K['H']; nx, nz = X.shape; V = np.stack([X, H + 1.0, Z], -1).reshape(-1, 3); k = (np.arange(nx - 1)[:, None] * nz + np.arange(nz - 1)).ravel(); q = np.concatenate([np.stack([k, k + 1, k + nz + 1], 1), np.stack([k, k + nz + 1, k + nz], 1)]); na = mesh('nappe', V, q); uv = na.data.uv_layers.new(name='UVMap'); I, J = np.meshgrid(np.arange(nx), np.arange(nz), indexing='ij'); W = np.stack([(I + .5) / nx, (J + .5) / nz], -1).reshape(-1, 2); uv.data.foreach_set('uv', W[q.ravel()].astype(np.float32).ravel()); mn = matiere('nappe'); na.data.materials.append(mn)
    for x in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(na, 'visible_' + x, False)
    if K['v']['arbres'] or K['v']['rochers']:
        mf = matiere('f', (.055, .075, .018)); n2 = mf.node_tree; ti = n2.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(DECO + 'feuilles.webp'); n2.links.new(ti.outputs['Alpha'], n2.nodes['Principled BSDF'].inputs['Alpha']); mt, mr = matiere('t', (.05, .038, .028)), matiere('r', (.13, .125, .105)); base = {}
        for i, (s_, H_, k_) in enumerate(((11, 10., 'chene'), (12, 8.6, 'chene'), (13, 9.4, 'chene'), (14, 11.5, 'sapin'))): t = M.arbre(s_, H_, k_); v_, n_, uu, f = t['tronc']; a_ = mesh('tr', v_, f); a_.data.materials.append(mt); v_, n_, uu, f, _ = t['feuilles']; b_ = mesh('fe', v_, f); b_.data.materials.append(mf); l = b_.data.uv_layers.new(name='UVMap'); u = uu[f.ravel()].copy(); u[:, 1] = 1 - u[:, 1]; l.data.foreach_set('uv', u.astype(np.float32).ravel()); base[i] = (a_, b_)
        ro = [mesh('r', r[0], r[3]) for r in (M.rocher(30 + i) for i in range(3))]; [o.data.materials.append(mr) for o in ro]
        def poser(o, x, y, z, a, e): c = bpy.data.objects.new('i', o.data); sc.collection.objects.link(c); c.location = (x, -z, y); c.rotation_euler = (0, 0, a); c.scale = (e, e, e)
        for x, y, z, a, e, k_ in K['v']['arbres']: [poser(o, x, y, z, a, e) for o in base[int(k_)]]
        for x, y, z, a, e, k_ in K['v']['rochers']: poser(ro[int(k_)], x, y, z, a, e)
        for o in [*ro, *[o for l in base.values() for o in l]]: o.hide_render = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; g = nt.nodes.new('ShaderNodeTexCoord'); se = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(g.outputs['Generated'], se.inputs[0]); nt.links.new(se.outputs['Z'], r.inputs[0]); r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = Z_.ciel; r.color_ramp.elements[1].position = .55; nt.links.new(r.outputs[0], bg.inputs[0])
    so = bpy.data.lights.new('s', 'SUN'); so.angle = .02; os_ = bpy.data.objects.new('s', so); sc.collection.objects.link(os_); d = Z_.soleil; d = A(d[0], -d[2], d[1]); os_.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); lf = []
    for x, y, z, k_ in K['feux']: l = bpy.data.lights.new('f', 'POINT'); l.energy = getattr(Z_, 'force_feux', 14.) * k_ * 4; l.color = dict(crypte=(1, .60, .32), anciens=(1, .50, .20), cimes=(.45, .75, 1.))[nom]; l.shadow_soft_size = .18; o = bpy.data.objects.new('f', l); sc.collection.objects.link(o); o.location = (x, -z, y + .15); lf.append(o)
    portes = []
    if nom == 'crypte':  # le jour n'entre que par les trous de la voûte : un toit opaque au-dessus de tout, et une nappe de ciel dans chaque trou
        T_ = json.load(open(f'{OUT}/{nom}.json'))['points']['rais']; dx, dz = -Z_.soleil[0] / Z_.soleil[1], -Z_.soleil[2] / Z_.soleil[1]; h = 9.4; tr = []
        for x, y, z, a_, b_ in T_: u, v = -dx * (h - y), -dz * (h - y); tr.append((min(x - a_, x - a_ + u) - .1, max(x + a_, x + a_ + u) + .1, min(z - b_, z - b_ + v) - .1, max(z + b_, z + b_ + v) + .1))
        X_ = sorted({-60, 60, *[k for t in tr for k in t[:2]]}); Z__ = sorted({-90, 90, *[k for t in tr for k in t[2:]]}); V_, F_ = [], []
        for a_, b_ in zip(X_, X_[1:]):
            for c_, d_ in zip(Z__, Z__[1:]):
                if any(t[0] <= a_ + 1e-6 and t[1] >= b_ - 1e-6 and t[2] <= c_ + 1e-6 and t[3] >= d_ - 1e-6 for t in tr): continue
                n_ = len(V_); V_ += [(a_, h, c_), (b_, h, c_), (b_, h, d_), (a_, h, d_)]; F_ += [(n_, n_ + 1, n_ + 2), (n_, n_ + 2, n_ + 3)]
        to = mesh('toit', np.array(V_, float), np.array(F_)); to.data.materials.append(matiere('noir', (0, 0, 0)))
        for x, y, z, a_, b_ in T_: l = bpy.data.lights.new('p', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = 2 * a_, 2 * b_; l.energy = 4.2 * math.pi * 4 * a_ * b_; l.color = Z_.ciel[0][:3]; o = bpy.data.objects.new('p', l); sc.collection.objects.link(o); o.location = (x, -z, y + .28); portes.append(o)
    sc.render.bake.margin = 0; sc.cycles.diffuse_bounces = 4; sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 12; sc.cycles.sample_clamp_indirect = 3; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('TH', 4))
    def passe(o, mat, taille, sorte, n, filtre=None):
        im = bpy.data.images.new('b', *taille, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; nd = mat.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; mat.node_tree.nodes.active = nd; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = n
        if sorte == 'NORMAL': sc.render.bake.normal_space = 'OBJECT'; bpy.ops.object.bake(type='NORMAL')
        else: bpy.ops.object.bake(type='DIFFUSE', pass_filter=filtre)
        a = np.empty(taille[0] * taille[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(taille[1], taille[0], 4)[..., :3].copy()
    q = int(os.environ.get('SPP', 48)); T = {}
    for o, mat, ta, cle, k_ in ((ob, m, LM, 'decor', 1), (na, mn, (nx, nz), 'nappe', 4)):
        bg.inputs[1].default_value = 0 if portes else Z_.force_ciel; [setattr(l, 'hide_render', False) for l in portes]; so.energy = 3.; so.color = Z_.coul_soleil; os_.hide_render = False; [setattr(l, 'hide_render', False) for l in lf]; ind = passe(o, mat, ta, 'D', q * k_, {'INDIRECT'}); os_.hide_render = True; dire = passe(o, mat, ta, 'D', q * k_, {'DIRECT'}); bg.inputs[1].default_value = 0; os_.hide_render = False; so.color = (1, 1, 1); so.energy = 5.; [setattr(l, 'hide_render', True) for l in lf + portes]; sol = passe(o, mat, ta, 'D', 12, {'DIRECT'}); T[cle] = ind + dire, sol, passe(o, mat, ta, 'NORMAL', 1); print(nom, cle, 'cuit', flush=True)
    def vis(sol, no): nl = np.clip(M.unit(no * 2 - 1) @ d.astype(np.float32), 0, 1); v = np.clip(sol[..., 0] / (5 / math.pi * np.maximum(nl, .06)), 0, 1); v[nl < .02] = 0; return v
    irr, sol, no = T['decor']; v = vis(sol, no); S = np.zeros((LM[1], LM[0], 4), np.float32); print('irradiance', np.percentile(irr, [5, 50, 95, 99.5]))
    for x, y, w_, h_, _ in D['R'].astype(int):
        k_ = np.concatenate([irr[y:y + h_, x:x + w_], v[y:y + h_, x:x + w_, None]], -1)
        if min(w_, h_) > 2: k_ = np.stack([gaussian_filter(k_[..., i], 1.0 if i < 3 else .6, mode='nearest') for i in range(4)], -1)
        S[max(0, y - 2):y + h_ + 2, max(0, x - 2):x + w_ + 2] = np.pad(k_, ((min(2, y), 2), (min(2, x), 2), (0, 0)), 'edge')[:LM[1] - max(0, y - 2), :LM[0] - max(0, x - 2)]
    a = np.clip(S[..., :3] / 2.2, 0, 1) ** .5; Image.fromarray((a * 255 + .5).astype(np.uint8)).save(f'{OUT}/{nom}_lum.webp', quality=88, method=6); Image.fromarray((np.clip(S[..., 3], 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{nom}_soleil.webp', quality=70, method=6)
    irr, sol, no = T['nappe']; lu = gaussian_filter(irr @ A(.3, .55, .15), 1.2); vs = np.clip(sol[..., 0] / (5 / math.pi * d[2]), 0, 1); print('nappe', np.percentile(lu, [5, 50, 95])); np.concatenate([k_.astype(np.float32).ravel() for k_ in (K['H'], K['he'], vs.T, lu.T)]).tofile(f'{OUT}/{nom}.bin')


def deco():
    """Tire de modeles/ les matières réduites dont la cuisson a besoin."""
    from PIL import Image
    os.makedirs(OUT + '/deco', exist_ok=True); im = Image.open(ICI + '/../modeles/decor_col_512.webp').convert('RGB'); [im.crop((0, 512 * i, 512, 512 * i + 512)).save(f'{OUT}/deco/{n}_col.webp') for i, n in enumerate(COUCHES)]; Image.open(ICI + '/../modeles/feuilles.webp').save(f'{OUT}/deco/feuilles.webp')


if __name__ == '__main__': deco() if sys.argv[1] == 'deco' else {'geo': ecrire, 'cuire': cuire}[sys.argv[1]](sys.argv[2])
