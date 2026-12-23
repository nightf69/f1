"""Le décor : forêt, pont, porte, grand-rue, place et château. Géométrie, cartes de lumière et plan du niveau.
   python monde.py geo      -> OUT/monde_raw.glb, OUT/monde.npz, OUT/monde.json, OUT/sol.bin
   python monde.py cuire K  -> OUT/lum_K.npy   (K : ciel, rebond, soleil, normale)
   python monde.py lumiere  -> OUT/lumiere.webp
Repère three.js : y en haut, on avance vers -z."""
import sys, os, math, json, struct, numpy as np
OUT = os.environ['OUT']; DECO = OUT + '/deco/'
COUCHES = ['paves', 'pierre', 'enduit', 'bois', 'planches', 'tuiles', 'terre', 'herbe', 'roche', 'ecorce', 'toile', 'verre', 'taille']; ID = {n: i for i, n in enumerate(COUCHES)}
METRE = dict(paves=3, pierre=3, enduit=3, bois=2, planches=2, tuiles=2, terre=4, herbe=3, roche=4, ecorce=1.4, toile=1.5, verre=1, taille=2)
A = lambda *p: np.array(p, float); unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
SOLEIL = unit(A(-.60, .52, -.62)); LM = (4096, 2048); XSOL = 1024
rng = np.random.default_rng(42)
_g = np.random.default_rng(1).random((64, 64))
def bruit(x, z, f=1.):
    x, z = np.asarray(x, float) * f, np.asarray(z, float) * f; i, j = np.floor(x).astype(int), np.floor(z).astype(int); u, v = x - i, z - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); q = lambda a, b: _g[a % 64, b % 64]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v
fbm = lambda x, z, f, o=4: sum(bruit(x + 17 * k, z - 9 * k, f * 2 ** k) * .5 ** k for k in range(o)) / sum(.5 ** k for k in range(o))

# ================================================================== le plan
px = lambda z: 5.2 * np.sin((np.asarray(z, float) - 45) / 15.) * ss(44, 60, z) * ss(112, 92, z) + 1.7 * np.sin((np.asarray(z, float) + 4) / 9.5) * ss(2, -8, z) * ss(-52, -42, z)
RAV = lambda z: ss(20.5, 25, z) * ss(40.5, 36, z)                      # le ravin
MARCHES = (-87., -98.5, 2.4); VILLE = 15.
def sol(x, z):
    """Hauteur du terrain."""
    x, z = np.asarray(x, float), np.asarray(z, float); d = np.abs(x - px(z)); bois_ = ss(VILLE, VILLE + 8, z); col = 8.5 * ss(9, 34, d) + 3.2 * (fbm(x, z, .06) - .3) * ss(5, 22, d) + .5 * (fbm(x, z, .35, 3) - .5) * ss(1.5, 6, d) - .10 * ss(2.4, 1.2, d); h = bois_ * (col + .30 * np.sin(z / 7.) * ss(42, 52, z)); h = h * (1 - .72 * RAV(z)) - 4.3 * RAV(z) * (1 + .25 * (fbm(x, z, .25, 3) - .5)); fond = ss(105, 122, z) * ss(4, 0, 0 * z); h = h + 7 * ss(102, 118, z)
    a, b, m = MARCHES; mont = m * ss(0, 1, 0) + m * np.clip((a - z) / (a - b), 0, 1); return h + mont
def marche(x, z):
    """Hauteur où l'on pose le pied : le terrain, le tablier du pont, les marches."""
    h = sol(x, z); pont = (np.abs(x) < 3.4) & (z > 18.5) & (z < 42.5); h = np.where(pont, np.maximum(h, tablier(z)), h); a, b, m = MARCHES; k = np.clip((a - z) / (a - b), 0, 1); n = 15; e = np.where((k > 0) & (k < 1), m * np.ceil(k * n) / n, h); return np.where((z < a) & (z > b), e, h)
tablier = lambda z: .10 + .75 * np.sin(np.pi * np.clip((np.asarray(z, float) - 18.5) / 24, 0, 1)) ** 1.0

# ================================================================== géométrie par panneaux
class Monde:
    def __init__(s): s.P = []; s.boites = []; s.ronds = []; s.points = {}; s.zone = 0
    def grille(s, P, couche, teinte=(1, 1, 1), lisse=False, uv=None, lm=1., tourne=False, inv=False, dec=None, ech=1., mel=None):
        P = np.asarray(P, float)
        if inv: P = P[::-1]
        nu, nv = P.shape[:2]; lu = np.linalg.norm(np.diff(P, axis=0), axis=-1); lv = np.linalg.norm(np.diff(P, axis=1), axis=-1); W, H = lu.sum(0).max(), lv.sum(1).max()
        if uv is None:
            c = np.concatenate([np.zeros((1, nv)), np.cumsum(lu, 0)]); d = np.concatenate([np.zeros((nu, 1)), np.cumsum(lv, 1)], 1); cu = c * (c.max(0).max() / np.maximum(c[-1:], 1e-6)) if lisse else c; m = METRE[couche] * ech
            if nu == 2 and nv == 2 and not lisse: a, b, e = P[0, 0], P[1, 0], P[0, 1]; ux = unit(b - a) if np.linalg.norm(b - a) > 1e-6 else unit(P[1, 1] - P[0, 1]); n_ = np.cross(ux, e - a); vx = unit(np.cross(n_, ux)); cu, d = (P - a) @ ux, (P - a) @ vx
            dec = rng.random(2) * 7 if dec is None else dec; uv = np.stack([cu / m, d / m], -1)
            if tourne: uv = uv[..., ::-1]
            uv = uv + dec
        if lisse: du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); fer = np.linalg.norm(P[0] - P[-1], axis=-1).max() < 1e-6; du[0] = du[-1] = (P[1] - P[-2]) / 2 if fer else du[0]; N = np.cross(du, dv); bad = np.linalg.norm(N, axis=-1) < 1e-9; N = unit(N); N[bad] = N[~bad].mean(0) if (~bad).any() else [0, 1, 0]
        else: n = np.cross(P[-1, 0] - P[0, 0], P[0, -1] - P[0, 0]) + np.cross(P[-1, -1] - P[0, -1], P[-1, -1] - P[-1, 0]) * .5; N = np.broadcast_to(unit(n), P.shape)
        s.P.append(dict(P=P, N=N, uv=uv, c=ID[couche], t=np.broadcast_to(np.asarray(teinte, float), P.shape), W=max(W, .02), H=max(H, .02), lm=lm, z=s.zone, mel=mel))
    def quad(s, a, b, c, d, couche, teinte=(1, 1, 1), **k): s.grille(np.array([[a, d], [b, c]]), couche, teinte, **k)
    def boite(s, c, t, R=None, couche='bois', teinte=(1, 1, 1), sans='', lm=1., tourne=False, ech=1.):
        R = np.eye(3) if R is None else R; X, Y, Z = R[:, 0] * t[0] / 2, R[:, 1] * t[1] / 2, R[:, 2] * t[2] / 2; c = np.asarray(c, float); long = int(np.argmax(t)); dec = rng.random(2) * 7
        for nom, n, u, v, iu, iv in (('x', X, -Z, Y, 2, 1), ('X', -X, Z, Y, 2, 1), ('y', Y, X, -Z, 0, 2), ('Y', -Y, X, Z, 0, 2), ('z', Z, X, Y, 0, 1), ('Z', -Z, -X, Y, 0, 1)):
            if nom in sans: continue
            s.quad(c + n - u - v, c + n + u - v, c + n + u + v, c + n - u + v, couche, teinte, lm=lm, tourne=(iv == long) if couche in ('bois', 'planches') else tourne, dec=dec, ech=ech)
    def poutre(s, a, b, l=.2, e=.12, n=None, couche='bois', teinte=(1, 1, 1), sans='', lm=1., ech=1.):
        """Poutre de a à b, largeur l, épaisseur e dans la direction n."""
        a, b = np.asarray(a, float), np.asarray(b, float); x = unit(b - a); n = A(0, 0, 1) if n is None else np.asarray(n, float); z = unit(n - x * (n @ x)); y = np.cross(z, x); s.boite((a + b) / 2, (np.linalg.norm(b - a), l, e), np.stack([x, y, z], 1), couche, teinte, sans, lm, ech=ech)
    def cyl(s, a, b, r0, r1=None, n=14, couche='pierre', teinte=(1, 1, 1), haut=False, lm=1., m=2, ech=1., angle=2 * math.pi, dep=0.):
        r1 = r0 if r1 is None else r1; a, b = np.asarray(a, float), np.asarray(b, float); x = unit(b - a); u = unit(np.cross(A(0, 0, 1) if abs(x[2]) < .9 else A(1, 0, 0), x)); w = np.cross(x, u); th = dep + np.linspace(0, angle, n + 1); t = np.linspace(0, 1, m); D = np.cos(th)[:, None] * u + np.sin(th)[:, None] * w; P = a + (b - a) * t[None, :, None] + D[:, None] * (r0 + (r1 - r0) * t)[None, :, None]; s.grille(P, couche, teinte, lisse=True, lm=lm, ech=ech)
        if haut: Q = np.stack([b + D * r1, np.broadcast_to(b, D.shape)], 1); s.grille(Q, couche, teinte, lm=lm * .5, ech=ech)
    def mur(s, o, r, W, H, ouv=(), couche='enduit', teinte=(1, 1, 1), n=None, prof=.24, lm=1., cadre=None, ech=1.):
        """Mur percé. o : coin bas gauche vu de face, r : vers la droite, ouv : (u0, u1, v0, v1, genre, teinte)."""
        o, r = np.asarray(o, float), np.asarray(r, float); up = A(0, 1, 0); n = np.cross(r, up) if n is None else n; dec = rng.random(2) * 7; us = sorted({0., W, *[q for w in ouv for q in w[:2]]}); vs = sorted({0., H, *[q for w in ouv for q in w[2:4]]}); m = METRE[couche] * ech; p = lambda u, v, d=0.: o + r * u + up * v - n * d
        for a, b in zip(us, us[1:]):
            v0 = 0.
            for c, d in [*zip(vs, vs[1:])] + [(H, H)]:
                plein = d > c and not any(w[0] <= a and w[1] >= b and w[2] <= c and w[3] >= d for w in ouv)
                if plein: continue
                if c > v0: s.quad(p(a, v0), p(b, v0), p(b, c), p(a, c), couche, teinte, uv=np.array([[[a, v0], [a, c]], [[b, v0], [b, c]]]) / m + dec, lm=lm)
                v0 = d
        for w in ouv:
            a, b, c, d, g, t = w; k = dict(couche=couche, teinte=teinte, lm=lm); s.quad(p(a, c), p(a, c, prof), p(a, d, prof), p(a, d), **k); s.quad(p(b, c, prof), p(b, c), p(b, d), p(b, d, prof), **k); s.quad(p(a, d), p(a, d, prof), p(b, d, prof), p(b, d), **k); s.quad(p(a, c, prof), p(a, c), p(b, c), p(b, c, prof), **k)
            if g == 'porte': s.quad(p(a, c, prof), p(b, c, prof), p(b, d, prof), p(a, d, prof), 'planches', t, tourne=True); [s.poutre(p(a + .06, y, prof - .02), p(b - .06, y, prof - .02), .09, .03, n, 'taille', (.10, .095, .09)) for y in (c + .35, d - .45)]
            if g == 'fen': s.quad(p(a, c, prof), p(b, c, prof), p(b, d, prof), p(a, d, prof), 'verre', t, uv=np.array([[[0, 0], [0, 1]], [[1, 0], [1, 1]]], float)); s.poutre(p((a + b) / 2, c, prof - .02), p((a + b) / 2, d, prof - .02), .05, .04, n, teinte=(.7, .7, .7)); s.poutre(p(a, (c + d) / 2, prof - .02), p(b, (c + d) / 2, prof - .02), .05, .04, n, teinte=(.7, .7, .7))
G = Monde()
VERT, BLEU, ROUGE, OCRE = (.42, .62, .36), (.40, .55, .72), (.85, .30, .22), (1.05, .80, .45)
CREPIS = [(1.02, .95, .80), (1.0, .86, .62), (.98, .78, .62), (.92, .93, .86), (1.04, .98, .90), (.90, .74, .58)]
BOISF = [(.62, .56, .50), (.50, .45, .42), (.78, .66, .52)]

def toit(o, r, f, W, D, H, pente, debord=.45, rive=.35, teinte=(1, 1, 1), pignon=False, crepi=(1, 1, 1), bois_=(.6, .55, .5), poutres=True, chemin=True):
    """Toit à deux pans sur un rectangle : o coin avant gauche en haut des murs, r vers la droite, f vers le dehors (façade)."""
    up = A(0, 1, 0)
    if pignon: o, r, f, W, D = o - f * D, f, -r, D, W; o = o + 0 * r          # on tourne : le faîte part de la façade vers l'arrière
    hf = D / 2 * pente; na = max(5, int(W / 1.1)); nb = 7; sag = lambda a, b: -.07 * math.sin(math.pi * np.clip(a, 0, 1)) * (.4 + .6 * b) + .035 * (bruit(a * 9 + o[0], b * 5 + o[2]) - .5)
    for sg in (1, -1):
        P = np.zeros((na, nb, 3))
        for i, a in enumerate(np.linspace(0, 1, na)):
            for j, b in enumerate(np.linspace(-debord / (D / 2), 1, nb)): x = -rive + a * (W + 2 * rive); w = (D / 2) * (1 - b); d = (-D / 2 + sg * w); P[i, j] = o + r * x + f * d + up * (hf * b + sag(a, max(b, 0)) + .10)
        s_ = (sg < 0); G.grille(P, 'tuiles', teinte, lisse=True, inv=s_, lm=1.); Q = P - up * .11; G.grille(Q, 'planches', (.55, .5, .45), lisse=True, inv=not s_, lm=.5, tourne=True)
        for a in (0, -1): e = P[a]; n = -r if a == 0 else r; [G.poutre(e[j] - up * .07 + n * .02, e[j + 1] - up * .07 + n * .02, .20, .06, n, teinte=bois_) for j in range(0, nb - 1, 1)]
        G.poutre(P[0, 0] - up * .05, P[-1, 0] - up * .05, .13, .05, f * sg, teinte=bois_)
    fa = np.array([o + r * (-rive + a * (W + 2 * rive)) - f * D / 2 + up * (hf + .13 + sag(a, 1)) for a in np.linspace(0, 1, na)]); th = np.linspace(-.3, math.pi + .3, 7); G.grille(np.array([[q + f * .12 * math.cos(t) + up * .085 * math.sin(t) for t in th] for q in fa]), 'tuiles', tuple(.85 * c for c in teinte), lisse=True, inv=True, tourne=True, ech=1.)
    for a, n in ((0, -r), (W, r)):                                              # pignons
        b, c, d = o + r * a, o + r * a - f * D, o + r * a - f * D / 2 + up * hf; q = (b, c) if a == 0 else (c, b); lo, hi = q
        G.grille(np.array([[lo, d], [hi, d]]) if a else np.array([[lo, d], [hi, d]]), 'enduit', crepi, inv=a == 0) if False else G.quad(*((c, b, d, d) if a == 0 else (b, c, d, d)), 'enduit', crepi)
        if poutres:
            nn = n * .05; m = (b + c) / 2; G.poutre(m + nn, d + nn - up * .1, .18, .10, n, teinte=bois_, sans='Z')
            for t in (.27, .73): p = b + (c - b) * t; G.poutre(p + nn, p + nn + up * hf * (1 - abs(2 * t - 1)) * .97, .15, .10, n, teinte=bois_, sans='Z')
            G.poutre(b + nn + (c - b) * .18 + up * hf * .36, b + nn + (c - b) * .82 + up * hf * .36, .15, .10, n, teinte=bois_, sans='Z')
def maison(o, f, L, D, et=2, seed=0, pignon=None, h0=3.0, collide=True, arriere=.25):
    """Maison à colombages. o : milieu du pied de façade ; f : direction de la rue."""
    global rng; garde = rng; rng = np.random.default_rng(1000 + seed); R = rng; o, f = np.asarray(o, float), unit(np.asarray(f, float)); up = A(0, 1, 0); r = np.cross(up, f); cr = CREPIS[R.integers(len(CREPIS))]; cr = tuple(np.array(cr) * R.uniform(.9, 1.05)); bo = BOISF[R.integers(3)]; vo = [VERT, BLEU, ROUGE, OCRE][R.integers(4)]; tt = tuple(np.array([1, 1, 1]) * R.uniform(.8, 1.12) * (A(1, .96, .92) if R.random() < .5 else A(.86, .92, 1.0))); pignon = R.random() < .5 if pignon is None else pignon
    p = lambda u, v, w=0.: o + r * (u - L / 2) + up * v + f * w
    if collide: G.boites.append(dict(c=[*(o - f * D / 2)], t=[L / 2, D / 2], a=math.atan2(f[0], f[2]), h=h0 + et * 2.7 + D * .5))
    dp = R.uniform(.18, .62) * (L - 1.3) + .1; ouv = [(dp, dp + 1.12, 0., 2.25, 'porte', vo)]; G.points.setdefault('portes', []).append([*p(dp + .56, 1.2, .1)])
    for u in np.arange(.65, L - 1.4, 1.75):
        if abs(u + .5 - dp - .56) > 1.35: ouv.append((u, u + 1.0, 1.05, 2.15, 'fen', (1., 1., 1.) if R.random() < .7 else (.35, .4, .5)))
    G.mur(p(0, 0), r, L, h0, ouv, 'pierre', (1, .97, .92)); G.mur(p(L, 0), -f, D, h0, (), 'pierre', (1, .97, .92), lm=.6); G.mur(p(0, 0, -D), f, D, h0, (), 'pierre', (1, .97, .92), lm=.6); G.mur(p(L, 0, -D), -r, L, h0, (), 'pierre', lm=arriere)
    a, b = ouv[0][:2]; G.boite(p((a + b) / 2, 2.40, .03), (b - a + .5, .30, .16), np.stack([r, up, f], 1), 'taille'); [G.boite(p(q, 1.125, .02), (.22, 2.25, .12), np.stack([r, up, f], 1), 'taille') for q in (a - .11, b + .11)]; G.boite(p((a + b) / 2, .06, .30), (b - a + .5, .12, .60), np.stack([r, up, f], 1), 'taille', sans='Y')
    for w in ouv[1:]: G.boite(p((w[0] + w[1]) / 2, 1.0, .05), (1.24, .10, .20), np.stack([r, up, f], 1), 'taille'); G.boite(p((w[0] + w[1]) / 2, 2.24, .02), (1.3, .18, .10), np.stack([r, up, f], 1), 'taille')
    y, w, Li, De = h0, 0., L, D
    for e in range(et):
        dv = .34; w += dv; De += dv; h = 2.62; base = p(0, y, w); n_ = max(2, int(round(Li / 1.35))); pas = Li / n_; vit = [i for i in range(n_) if R.random() < .52 or n_ == 2]; vit = vit or [n_ // 2]; ouv = [(i * pas + pas / 2 - .42, i * pas + pas / 2 + .42, .92, 2.08, 'fen', (1.1, 1., .9) if R.random() < .62 else (.35, .42, .55)) for i in vit]
        G.quad(p(0, y, w), p(0, y, w - dv - .02), p(L, y, w - dv - .02), p(L, y, w), 'planches', (.6, .55, .5)); [G.boite(p(u, y - .07, w - dv / 2 - .05), (.15, .16, dv + .22), np.stack([r, up, f], 1), 'bois', bo, sans='Z') for u in np.linspace(.12, L - .12, n_ + 1)]
        G.mur(base, r, L, h, ouv, 'enduit', cr, prof=.12); G.mur(p(L, y, w), -f, De, h, (), 'enduit', cr, lm=.7); G.mur(p(0, y, w - De), f, De, h, (), 'enduit', cr, lm=.7); G.mur(p(L, y, w - De), -r, L, h, (), 'enduit', cr, lm=arriere)
        d = w + .04; k = dict(n=f, teinte=bo, sans='Z'); G.poutre(p(0, y + .10, d), p(L, y + .10, d), .22, .14, **k); G.poutre(p(0, y + h - .10, d), p(L, y + h - .10, d), .20, .12, **k)
        for i in range(n_ + 1): u = np.clip(i * pas, .10, L - .10); G.poutre(p(u, y + .2, d - .005), p(u, y + h - .2, d - .005), .19, .11, **k)
        for i in range(n_):
            if i in vit:
                u0, u1 = i * pas + pas / 2 - .42, i * pas + pas / 2 + .42; G.poutre(p(i * pas, y + .86, d - .01), p((i + 1) * pas, y + .86, d - .01), .12, .10, **k); G.poutre(p(i * pas, y + 2.13, d - .01), p((i + 1) * pas, y + 2.13, d - .01), .11, .10, **k)
                for sg, q in ((-1, u0), (1, u1)):
                    if pas > 1.25: th = R.uniform(.05, .5); dr = unit(r * sg * math.cos(th) + f * math.sin(th)); G.boite(p(q, y + 1.5, w + .10) + dr * .20, (.40, 1.16, .035), np.stack([dr, up, np.cross(dr, up)], 1), 'planches', vo)
                if R.random() < .45:                                            # jardinière fleurie
                    G.boite(p((u0 + u1) / 2, y + .80, w + .20), (.95, .16, .18), np.stack([r, up, f], 1), 'planches', (.7, .6, .5)); G.points.setdefault('fleurs', []).append([*p((u0 + u1) / 2, y + .90, w + .20), *map(float, r), int(R.integers(3))])
            else:
                q = R.random(); a_, b_ = p(i * pas + .08, y + .22, d - .012), p((i + 1) * pas - .08, y + h - .22, d - .012); c_, d_ = p(i * pas + .08, y + h - .22, d - .012), p((i + 1) * pas - .08, y + .22, d - .012); kk = dict(n=f, teinte=bo, sans='Zy' if 0 else 'Z')
                if q < .4: G.poutre(a_, b_, .15, .085, **kk); G.poutre(c_, d_, .15, .080, **kk)
                elif q < .75: G.poutre(*((a_, b_) if i < n_ / 2 else (c_, d_)), .16, .085, **kk)
                else: G.poutre(p(i * pas, y + h / 2, d - .01), p((i + 1) * pas, y + h / 2, d - .01), .14, .085, **kk)
        for sg, u, nn in ((1, L, r), (-1, 0, -r)):                               # côtés
            q = lambda v, t: p(u, y + v, w - De * t) + nn * .03; m = max(2, int(De / 1.9)); [G.poutre(q(v, 0), q(v, 1), .19, .10, nn, teinte=bo, sans='Z', lm=.6) for v in (.10, h - .1)]; [G.poutre(q(.2, i / m), q(h - .2, i / m), .17, .09, nn, teinte=bo, sans='Z', lm=.6) for i in range(m + 1)]; [G.poutre(q(.25, i / m), q(h - .25, (i + 1) / m), .14, .08, nn, teinte=bo, sans='Z', lm=.6) for i in range(m) if R.random() < .4]
        y += h
    toit(p(0, y, w), r, f, L, De, y, R.uniform(1.05, 1.45), teinte=tt, pignon=pignon, crepi=cr, bois_=bo)
    if R.random() < .8: cx = R.uniform(.25, .75) * L; hc = y + (De / 2) * 1.35 + .5; G.boite(p(cx, (y + hc) / 2, -De * .62 + w), (.75, hc - y, .62), np.stack([r, up, f], 1), 'pierre', (.95, .88, .82)); G.boite(p(cx, hc + .06, -De * .62 + w), (.95, .14, .82), np.stack([r, up, f], 1), 'taille'); G.points.setdefault('cheminees', []).append([*p(cx, hc + .2, -De * .62 + w)])
    if R.random() < .5:                                                         # enseigne
        q = p(L * .12, 2.85, .34); G.poutre(q - f * .4, q + f * .75, .06, .06, up, teinte=(.3, .28, .26)); G.boite(q + f * .42 - up * .38, (.60, .46, .05), np.stack([f, up, -r], 1), 'planches', vo); [G.boite(q + f * a - up * .09, (.02, .14, .02), None, 'taille', (.15, .14, .13)) for a in (.2, .64)]
    rng = garde

# ================================================================== pierre : remparts, tours, arches
def creneaux(a, b, y, n, ep=.5, h=.95, l=1.0, vide=.8, teinte=(1, 1, 1), lm=.8):
    a, b = np.asarray(a, float), np.asarray(b, float); x = unit(b - a); L = np.linalg.norm(b - a); m = max(1, int((L + vide) / (l + vide))); pas = (L - m * l) / max(1, m - 1) if m > 1 else 0; R = np.stack([x, A(0, 1, 0), np.cross(x, A(0, 1, 0))], 1); G.boite((a + b) / 2 + A(0, y + .25, 0), (L, .5, ep), R, 'pierre', teinte, sans='Y', lm=lm)
    for i in range(m): c = a + x * (l / 2 + i * (l + pas)); G.boite(c + A(0, y + .5 + h / 2, 0), (l, h, ep), R, 'pierre', teinte, sans='Y', lm=lm); G.boite(c + A(0, y + .5 + h + .05, 0), (l + .14, .12, ep + .14), R, 'taille', teinte, lm=lm)
def rempart(a, b, y0, h, ep=2.2, collide=True, dehors=1, lm=.8):
    """Mur épais de a à b ; « dehors » : côté des créneaux."""
    a, b = np.asarray(a, float), np.asarray(b, float); x = unit(b - a); L = np.linalg.norm(b - a); n = np.cross(x, A(0, 1, 0)); up = A(0, 1, 0)
    for sg in (1, -1):
        nu = max(2, int(L / 6) + 1); q0, q1 = (a, b) if sg > 0 else (b, a); xx = (q1 - q0) / L
        for i in range(nu - 1): c, d = q0 + xx * L * i / (nu - 1) + n * sg * ep / 2, q0 + xx * L * (i + 1) / (nu - 1) + n * sg * ep / 2; e = n * sg * .28; G.quad(c + up * y0 + e, d + up * y0 + e, d + up * (y0 + 1.3), c + up * (y0 + 1.3), 'pierre', (.88, .86, .84), lm=lm); G.quad(c + up * (y0 + 1.3), d + up * (y0 + 1.3), d + up * (y0 + h), c + up * (y0 + h), 'pierre', lm=lm)
    G.quad(a + n * ep / 2 + up * (y0 + h), b + n * ep / 2 + up * (y0 + h), b - n * ep / 2 + up * (y0 + h), a - n * ep / 2 + up * (y0 + h), 'taille', (.8, .78, .75), lm=.5); m = n * dehors * (ep / 2 - .22); G.poutre(a + n * dehors * (ep / 2 + .04) + up * (y0 + h - .1), b + n * dehors * (ep / 2 + .04) + up * (y0 + h - .1), .22, .18, n * dehors, 'taille', lm=lm); creneaux(a + m + up * y0, b + m + up * y0, h, n, lm=lm)
    if collide: c = (a + b) / 2; G.boites.append(dict(c=[c[0], y0, c[2]], t=[L / 2, ep / 2 + .3], a=math.atan2(n[0], n[2]), h=y0 + h))
def tour(c, r, y0, h, toitc=True, n=26, lm=1., teinte=(1, 1, 1), collide=True, drapeau=False):
    c = np.asarray(c, float); up = A(0, 1, 0); b = c + up * y0; G.cyl(b, b + up * 1.4, r + .35, r + .05, n, lm=lm, teinte=(.88, .86, .84)); G.cyl(b + up * 1.4, b + up * (h - 1.2), r + .05, r - .05, n, lm=lm, m=3); G.cyl(b + up * (h - 1.2), b + up * (h - .5), r - .05, r + .38, n, 'taille', lm=lm); G.cyl(b + up * (h - .5), b + up * (h + .1), r + .38, r + .38, n, 'pierre', lm=lm, haut=True)
    for i in range(10): a = 2 * math.pi * i / 10; d = A(math.cos(a), 0, math.sin(a)); G.boite(b + d * (r + .14) + up * (h + .55), (.62 * r / 2.4 + .25, .95, .46), np.stack([np.cross(up, d), up, d], 1), 'pierre', teinte, sans='Y', lm=lm)
    for a, y in ((.4, .45), (2.2, .62), (3.8, .35), (5.2, .7)): d = A(math.cos(a), 0, math.sin(a)); G.boite(b + d * (r - .03) + up * h * y, (.14, 1.1, .12), np.stack([np.cross(up, d), up, d], 1), 'taille', (.06, .06, .07), lm=.5)
    if toitc:
        q = b + up * (h + 1.1); G.cyl(b + up * (h + .1), q, r - .35, r - .35, n, 'pierre', lm=.6); m = 7; t = np.linspace(0, 1, m); th = np.linspace(0, 2 * math.pi, n + 1); R = (r + .55) * (1 - t) ** 1.12 + .02; H = r * 2.1 * t - .35 * (1 - t); P = np.stack([q[0] + np.cos(th)[:, None] * R, q[1] + np.broadcast_to(H, (n + 1, m)), q[2] + np.sin(th)[:, None] * R], -1); G.grille(P, 'tuiles', (.80, .88, 1.0), lisse=True, inv=True, lm=lm); G.cyl(q + up * -.33, q + up * -.36, r + .52, .3, n, 'planches', (.4, .36, .32), lm=.4); top = q + up * (r * 2.1 - .1); G.cyl(top, top + up * 1.7, .045, .03, 6, 'bois', (.3, .28, .26)); G.points.setdefault('fanions', []).append([*(top + up * 1.5)])
    if collide: G.ronds.append([c[0], c[2], r + .40, y0 + h])
def arche(c, f, l, hj, ep, W, H, couche='pierre', teinte=(1, 1, 1), lm=1., n=14, bandeau=True):
    """Massif percé d'une arche : c pied du milieu, f face, l largeur du passage, hj hauteur des jambages, W x H le massif."""
    c, f = np.asarray(c, float), unit(np.asarray(f, float)); up = A(0, 1, 0); th = np.linspace(math.pi, 0, n); k = 1.12
    for sg in (1, -1):
        F = f * sg; r = np.cross(up, F); p = lambda u, v, w=0.: c + r * u + up * v + F * (ep / 2 - w); m = METRE[couche]; q = lambda a, b, c_, d: G.quad(p(a, c_), p(b, c_), p(b, d), p(a, d), couche, teinte, uv=np.array([[[a, c_], [a, d]], [[b, c_], [b, d]]]) / m, lm=lm); q(-W / 2, -l / 2, 0, hj); q(l / 2, W / 2, 0, hj); arc = [(l / 2 * math.cos(t), hj + l / 2 * k * math.sin(t)) for t in th]; ht = hj + l / 2 * k
        q(-W / 2, -l / 2, hj, H); q(l / 2, W / 2, hj, H)
        for (a, b), (a2, b2) in zip(arc, arc[1:]): G.quad(p(a, b), p(a2, b2), p(a2, H), p(a, H), couche, teinte, uv=np.array([[[a, b], [a, H]], [[a2, b2], [a2, H]]]) / m, lm=lm)
        if bandeau:
            for i, ((a, b), (a2, b2)) in enumerate(zip(arc, arc[1:])): d, d2 = unit(A(a, b - hj)), unit(A(a2, b2 - hj)); e = .42; z = -.07; G.quad(p(a, b, z), p(a2, b2, z), p(a2 + d2[0] * e, b2 + d2[1] * e, z), p(a + d[0] * e, b + d[1] * e, z), 'taille', tuple(np.array(teinte) * (.92 + .16 * (i % 2)))); G.quad(p(a + d[0] * e, b + d[1] * e, z), p(a2 + d2[0] * e, b2 + d2[1] * e, z), p(a2 + d2[0] * e, b2 + d2[1] * e, .02), p(a + d[0] * e, b + d[1] * e, .02), 'taille'); G.quad(p(a2, b2, z), p(a, b, z), p(a, b, .02), p(a2, b2, .02), 'taille')
            for s2 in (-1, 1): a = s2 * l / 2; [G.boite(p(a + s2 * .20, y + .24, -.03), (.42 + .10 * (i % 2), .46, .10), np.stack([r, up, F], 1), 'taille') for i, y in enumerate(np.arange(0, hj - .3, .5))]
    r = np.cross(up, f); p = lambda u, v, w: c + r * u + up * v + f * w; P = np.array([[p(a, b, ep / 2), p(a, b, -ep / 2)] for a, b in [(-l / 2, 0), (-l / 2, hj * .5)] + arc + [(l / 2, hj * .5), (l / 2, 0)]]); G.grille(P, couche, tuple(np.array(teinte) * .92), lisse=False, lm=lm) if False else [G.quad(P[i, 0], P[i, 1], P[i + 1, 1], P[i + 1, 0], couche, tuple(np.array(teinte) * .92), lm=lm) for i in range(len(P) - 1)]
    G.quad(p(-W / 2, H, ep / 2), p(W / 2, H, ep / 2), p(W / 2, H, -ep / 2), p(-W / 2, H, -ep / 2), 'taille', (.8, .78, .75), lm=.5); [G.quad(p(sg * W / 2, 0, sg * ep / 2), p(sg * W / 2, 0, -sg * ep / 2), p(sg * W / 2, H, -sg * ep / 2), p(sg * W / 2, H, sg * ep / 2), couche, teinte, lm=.4) for sg in (1, -1)]
    a0 = math.atan2(f[0], f[2]); jl = (W - l) / 2; [G.boites.append(dict(c=[*(c + r * sg * (l / 2 + jl / 2))], t=[jl / 2, ep / 2], a=a0, h=c[1] + H)) for sg in (1, -1)]

# ================================================================== mobilier
def etal(c, a, t, seed=0):
    """Étal de marché : tréteaux, marchandises, auvent rayé."""
    R_ = np.random.default_rng(seed); f = A(math.sin(a), 0, math.cos(a)); up = A(0, 1, 0); r = np.cross(up, f); c = np.asarray(c, float); M = np.stack([r, up, f], 1); p = lambda u, v, w: c + r * u + up * v + f * w; G.boite(p(0, .86, 0), (2.5, .07, 1.05), M, 'planches', (.9, .85, .8)); G.boite(p(0, .62, .48), (2.45, .42, .03), M, 'planches', (.75, .7, .62)); [G.boite(p(u, 1.15 + .15 * (w < 0), w), (.09, 2.3 + .3 * (w < 0), .09), M, 'bois', (.7, .62, .55), sans='Y') for u in (-1.2, 1.2) for w in (-.5, .5)]
    n = 10; bl = (1.05, 1.0, .92)
    for i in range(n):
        u0, u1 = -1.42 + 2.84 * i / n, -1.42 + 2.84 * (i + 1) / n; P = np.array([[p(u, 2.62 - .42 * s - .10 * math.sin(math.pi * s), -.70 + 1.65 * s) for s in np.linspace(0, 1, 5)] + [p(u, 2.20 - .26, .97)] for u in (u0, u1)]); co = t if i % 2 else bl; G.grille(P, 'toile', co, lisse=True, inv=True); G.grille(P - up * .012, 'toile', tuple(np.array(co) * .8), lisse=True, lm=.6)
    k = R_.integers(3); g = [((.75, .16, .08), .055), ((.95, .62, .12), .060), ((.42, .55, .16), .050)]
    for b in range(3):
        cb = p(-.8 + .8 * b, .93, .05); G.boite(cb, (.66, .13, .72), M, 'planches', (1.05, .95, .8), sans='Y'); col, ra = g[(b + k) % 3]
        for q in range(16): d = cb + r * R_.uniform(-.25, .25) + f * R_.uniform(-.28, .28) + up * (.075 + R_.uniform(0, .04)); th = np.linspace(0, 2 * math.pi, 7); ph = np.linspace(-.5, math.pi / 2, 4); G.grille(np.array([[d + ra * A(math.cos(h) * math.cos(v), math.sin(v), math.sin(h) * math.cos(v)) for v in ph] for h in th]), 'toile', tuple(np.array(col) * R_.uniform(.8, 1.25)), lisse=True, inv=True, lm=.5)
    G.boites.append(dict(c=[*c], t=[1.3, .62], a=a, h=c[1] + 1.2))
def fontaine(c, r=2.6):
    c = np.asarray(c, float); up = A(0, 1, 0); n = 25; G.cyl(c, c + up * .16, r + .55, r + .55, n, 'taille', haut=True); pr = [(r + .02, .16), (r + .12, .28), (r, .36), (r - .02, .72), (r + .14, .78), (r + .14, .92), (r - .26, .92), (r - .26, .30)]; th = np.linspace(0, 2 * math.pi, n); G.grille(np.array([[c + A(math.cos(t) * q, y, math.sin(t) * q) for q, y in pr] for t in th]), 'taille', lisse=False, inv=True, lm=1.) if False else [G.grille(np.array([[c + A(math.cos(t) * pr[k][0], pr[k][1], math.sin(t) * pr[k][0]), c + A(math.cos(t) * pr[k + 1][0], pr[k + 1][1], math.sin(t) * pr[k + 1][0])] for t in th]), 'taille', (.96, .94, .9), lisse=True, inv=True) for k in range(len(pr) - 1)]
    for a, b, ra, rb in ((.2, .5, .62, .42), (.5, 1.7, .30, .24), (1.7, 1.95, .30, 1.15), (1.95, 2.08, 1.15, 1.18), (2.0, 2.9, .20, .15), (2.9, 3.1, .20, .55), (3.1, 3.2, .55, .56)): G.cyl(c + up * a, c + up * b, ra, rb, 18, 'taille')
    G.cyl(c + up * 1.98, c + up * 2.05, 1.16, 1.0, 18, 'taille', (.6, .6, .55), haut=True); G.cyl(c + up * 3.2, c + up * 3.75, .14, .02, 10, 'taille'); G.ronds.append([c[0], c[2], r + .30, c[1] + .95]); G.points['fontaine'] = [*map(float, c), r - .26]
def charrette(c, a):
    f = A(math.sin(a), 0, math.cos(a)); up = A(0, 1, 0); r = np.cross(up, f); c = np.asarray(c, float); M = np.stack([r, up, f], 1); p = lambda u, v, w: c + r * u + up * v + f * w; G.boite(p(0, .80, 0), (1.35, .07, 2.3), M, 'planches', (.8, .72, .62)); [G.boite(p(u, 1.06, 0), (.05, .46, 2.3), M, 'planches', (.8, .72, .62)) for u in (-.68, .68)]; G.boite(p(0, 1.06, -1.14), (1.35, .46, .05), M, 'planches', (.8, .72, .62)); [G.poutre(p(u, .82, .9), p(u * .8, .42, 2.7), .09, .08, up, teinte=(.7, .62, .55)) for u in (-.5, .5)]
    for u in (-.84, .84):
        th = np.linspace(0, 2 * math.pi, 15); [G.poutre(p(u, .62 + .56 * math.sin(t0), .56 * math.cos(t0)), p(u, .62 + .56 * math.sin(t1), .56 * math.cos(t1)), .10, .08, r, teinte=(.5, .45, .4)) for t0, t1 in zip(th, th[1:])]; [G.poutre(p(u, .62, 0), p(u, .62 + .54 * math.sin(t), .54 * math.cos(t)), .05, .05, r, teinte=(.6, .55, .5)) for t in th[:-1:2]]
    G.cyl(p(-.95, .62, 0), p(.95, .62, 0), .06, .06, 8, 'bois'); P = np.array([[p(.62 * math.cos(t), .9 + .62 * math.sin(t) * (.8 + .25 * bruit(w * 2 + 9, t)), w) for w in np.linspace(-1.05, 1.05, 7)] for t in np.linspace(0, math.pi, 11)]); G.grille(P, 'toile', (1.1, .82, .38), lisse=True, ech=.5); [G.quad(p(-.62, .9, sg * 1.05), p(.62, .9, sg * 1.05), p(.4, 1.42, sg * 1.05), p(-.4, 1.42, sg * 1.05), 'toile', (1.0, .74, .34), inv=sg < 0) for sg in (1, -1)]; G.boites.append(dict(c=[*c], t=[.95, 1.3], a=a, h=c[1] + 1.3))
def torche(c, f):
    c, f = np.asarray(c, float), np.asarray(f, float); up = A(0, 1, 0); G.poutre(c, c + f * .32, .05, .05, up, 'taille', (.12, .11, .10)); q = c + f * .32; G.cyl(q - up * .15, q + up * .18, .05, .10, 8, 'taille', (.14, .12, .11)); G.points.setdefault('feux', []).append([*(q + up * .26), .8])
def brasero(c):
    c = np.asarray(c, float); up = A(0, 1, 0); [G.poutre(c + A(math.cos(a) * .34, 0, math.sin(a) * .34), c + A(-math.cos(a) * .2, .95, -math.sin(a) * .2), .05, .05, up, 'taille', (.12, .11, .10)) for a in (0, 2.1, 4.2)]; G.cyl(c + up * .78, c + up * 1.12, .22, .42, 14, 'taille', (.15, .13, .12)); G.cyl(c + up * 1.12, c + up * 1.05, .42, .3, 14, 'taille', (.9, .25, .08), haut=True); G.points.setdefault('feux', []).append([*(c + up * 1.15), 1.6]); G.ronds.append([c[0], c[2], .42, c[1] + 1.1])
def bannieres(l):
    for c, f, w in l: G.points.setdefault('bannieres', []).append([*map(float, c), *map(float, f), w])

def monter():
    up = A(0, 1, 0); T = lambda x, z: float(marche(x, z))
    # ---- forêt : ruine, campement, barrières
    G.zone = 0; zr = 84; arche((px(zr), T(px(zr), zr) - .3, zr), (.25, 0, 1), 3.6, 3.0, 1.1, 6.6, 6.3, teinte=(.86, .92, .82)); q = A(px(zr) + 3.9, 0, zr - 1.2); [G.boite(A(q[0] + a, T(q[0] + a, q[2] + b) + .22, q[2] + b), (.9, .55, .6), np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]]), 'pierre', (.85, .9, .8)) for a, b, t in ((.8, .4, .4), (1.7, -.6, 1.2), (.4, -1.5, 2.), (-9.6, .3, .8), (-10.4, -1.2, 1.9))]
    charrette((px(64) + 4.6, T(px(64) + 4.6, 64), 64), 2.4); c = A(px(62) - 3.9, 0, 62); c[1] = T(c[0], c[2]); [G.cyl(c + A(math.cos(a) * .42, .06, math.sin(a) * .42), c + A(math.cos(a + .1) * .43, .10, math.sin(a + .1) * .43), .12, .10, 6, 'roche', haut=True) for a in np.arange(9) * .7]; [G.poutre(c + A(math.cos(a) * .32, .05, math.sin(a) * .32), c + A(-math.cos(a) * .10, .42, -math.sin(a) * .10), .09, .09, up, teinte=(.35, .3, .28)) for a in (0, 1.3, 2.5, 3.9, 5.1)]; G.points.setdefault('feux', []).append([c[0], c[1] + .15, c[2], 1.3]); G.ronds.append([c[0], c[2], .55, c[1] + .6])
    for a, b in ((.9, 1.9), (3.6, 1.8)): d = c + A(math.cos(a) * b, .20, math.sin(a) * b); e = A(-math.sin(a), 0, math.cos(a)); G.cyl(d - e * .8, d + e * .8, .21, .19, 10, 'ecorce'); [G.cyl(d + e * s_ * .8, d + e * s_ * .801, .20, .001, 10, 'bois', (1.3, 1.2, 1.0)) for s_ in (-1, 1)]; G.ronds.append([d[0], d[2], .5, d[1] + .2])
    for sg in (-1, 1):
        for z in np.arange(47, 58, 1.9):
            x = float(px(z)) + sg * 3.6; x2 = float(px(z + 1.9)) + sg * 3.6; y, y2 = T(x, z), T(x2, z + 1.9); G.boite((x, y + .45, z), (.13, 1.15, .13), None, 'bois', (.75, .7, .62), sans='Y'); [G.poutre((x, y + h, z), (x2, y2 + h, z + 1.9), .11, .05, A(1, 0, 0), teinte=(.8, .74, .66)) for h in (.45, .82)]
    # ---- pont
    G.zone = 1; Z = np.linspace(18.5, 42.5, 25); W = 3.0; P = np.array([[A(x, tablier(z) - .04 * (x / W) ** 2, z) for z in Z[::-1]] for x in np.linspace(-W, W, 5)]); G.grille(P, 'paves', lisse=True)
    for sg in (-1, 1):
        for a, b in zip(Z, Z[1:]):
            y0, y1 = float(tablier(a)), float(tablier(b)); x = sg * (W + .18); q = [A(x - sg * .18, y0, a), A(x - sg * .18, y1, b)]; e = A(sg, 0, 0); I = [q[0], q[1], q[1] + up * .78, q[0] + up * .78]; I = I if sg > 0 else [I[1], I[0], I[3], I[2]]; G.quad(*I, 'pierre'); yb = lambda z: -5.2 if not 24.6 < z < 36.4 else -5.2 + 4.9 * math.sqrt(max(0, 1 - ((z - 30.5) / 5.9) ** 2)); O = [A(x + sg * .20, yb(b), b), A(x + sg * .20, yb(a), a), A(x + sg * .20, y0 + .78, a), A(x + sg * .20, y1 + .78, b)]; O = O if sg > 0 else [O[1], O[0], O[3], O[2]]; G.quad(*O, 'pierre', (.9, .9, .86)); G.poutre(A(x + sg * .01, y0 + .86, a), A(x + sg * .01, y1 + .86, b), .56, .18, up, 'taille')
        for z in (18.7, 42.3): G.boite((sg * (W + .2), 1.0, z), (.75, 2.0, .75), None, 'pierre', sans='Y'); G.boite((sg * (W + .2), 2.05, z), (.95, .16, .95), None, 'taille'); [G.cyl((sg * (W + .2), 2.1, z), (sg * (W + .2), 2.5, z), .30, .02, 4, 'taille')]
    th = np.linspace(0, math.pi, 13); [G.quad(A(W + .38, -5.2 + 4.9 * math.sin(a), 30.5 + 5.9 * math.cos(a)), A(-W - .38, -5.2 + 4.9 * math.sin(a), 30.5 + 5.9 * math.cos(a)), A(-W - .38, -5.2 + 4.9 * math.sin(b), 30.5 + 5.9 * math.cos(b)), A(W + .38, -5.2 + 4.9 * math.sin(b), 30.5 + 5.9 * math.cos(b)), 'pierre', (.8, .82, .78), lm=.6) for a, b in zip(th, th[1:])]
    # ---- porte du bourg
    zp = 10.; arche((0, 0, zp), (0, 0, 1), 4.4, 3.0, 3.2, 8.6, 7.4); creneaux((-4.2, 0, zp + 1.38), (4.2, 0, zp + 1.38), 7.4, None); G.poutre((-4.3, 7.2, zp + 1.64), (4.3, 7.2, zp + 1.64), .24, .2, A(0, 0, 1), 'taille')
    for sg in (-1, 1): tour((sg * 6.4, 0, zp + .3), 2.7, -.5, 11.5); rempart((sg * 8.6, 0, zp) if sg < 0 else (46, 0, zp), (-46, 0, zp) if sg < 0 else (8.6, 0, zp), -1., 7.4, dehors=-1 if sg < 0 else -1); tour((sg * 27, 0, zp + .5), 2.5, -1., 10.5); torche((sg * 2.95, 2.9, zp + 1.66), (0, 0, 1)); torche((sg * 2.95, 2.9, zp - 1.66), (0, 0, -1))
    bannieres([((sg * 3.0, 6.7, zp + 1.80), (0, 0, 1), .85) for sg in (-1, 1)]); G.points['archers'] = [[-2.775, 7.75, zp + .9], [2.775, 7.75, zp + .9]]; G.points['herse'] = [[0, 0, zp + .5, 0]]
    # ---- grand-rue
    G.zone = 2; zz = 6.6; i = 0
    for sg, larg in ((-1, [7.2, 6.4, 8.0, 6.0, 7.6, 6.8, 7.0, 6.6]), (1, [6.4, 7.8, 6.2, 2.6, 7.4, 6.6, 8.2, 6.2, 5.0])):
        z = zz
        for w in larg:
            zc = z - w / 2; x = float(px(zc)); fac = 5.3 + .35 * ((i * 7) % 3 - 1); d = (px(zc - 1) - px(zc + 1)) / 2.; f = unit(A(-sg, 0, 0) + A(0, 0, -sg * -float(d)))
            if w < 3: ruelle = zc; charrette((x + sg * 7.6, 0, zc), math.pi / 2 * sg); G.boites.append(dict(c=[x + sg * 11, 0, zc], t=[1.4, .3], a=math.pi / 2, h=6)); G.zone = 2; G.mur((x + sg * 11.2, 0, zc - 1.4) if sg > 0 else (x + sg * 11.2, 0, zc + 1.4), (0, 0, sg * 1.), 2.8, 5, (), 'pierre')
            else: maison((x + sg * fac, 0, zc), f, w - .12, 8.4, 2 if (i * 5) % 7 else 3 if i % 2 else 1, seed=i * 3 + 1)
            z -= w; i += 1
    za = -27.4; x = float(px(za)); arche((x, 0, za), (0, 0, 1), 5.2, 2.7, 2.6, 11.4, 6.6, teinte=(1, .98, .94)); G.mur((x - 5.1, 6.6, za + 1.45), (1, 0, 0), 10.2, 2.5, [(q, q + .9, .8, 1.9, 'fen', (1.1, 1, .9)) for q in (1.2, 3.2, 6.1, 8.1)], 'enduit', CREPIS[1]); G.mur((x + 5.1, 6.6, za - 1.45), (-1, 0, 0), 10.2, 2.5, [(q, q + .9, .8, 1.9, 'fen', (1.1, 1, .9)) for q in (1.2, 3.2, 6.1, 8.1)], 'enduit', CREPIS[1]); toit(A(x - 5.1, 9.1, za + 1.45), A(1, 0, 0), A(0, 0, 1), 10.2, 2.9, 9.1, 1.2, crepi=CREPIS[1], teinte=(.9, .95, 1.))
    for s_ in (1.49, -1.49): [G.poutre((x - 5.1, 6.6 + v, za + s_), (x + 5.1, 6.6 + v, za + s_), .2, .12, A(0, 0, np.sign(s_)), teinte=BOISF[0]) for v in (.1, 2.42)]; [G.poutre((x - 5.1 + u, 6.7, za + s_), (x - 5.1 + u, 9., za + s_), .17, .1, A(0, 0, np.sign(s_)), teinte=BOISF[0]) for u in (.1, 1.05, 2.25, 3.05, 4.25, 5.1, 5.95, 7.15, 7.95, 9.15, 10.1)]
    for z, sg, t, s_ in ((-3.5, 1, (.80, .14, .10), 1), (-14.5, -1, (.16, .36, .62), 2), (-36.5, 1, (.20, .48, .26), 3), (-40.5, -1, (.82, .55, .12), 4)): etal((float(px(z)) + sg * 3.7, 0, z), -sg * math.pi / 2, t, s_)
    for z in (-9., -22., -34., -45.): sg = 1 if int(-z) % 2 else -1; torche((float(px(z)) + sg * 4.95, 2.75, z), (-sg, 0, 0))
    G.points['guirlandes'] = [[float(px(z)) - 5.0, 6.2, z, float(px(z)) + 5.0, 6.0, z + d] for z, d in ((2, -1.5), (-6, 1.2), (-12, -1.), (-19, 1.5), (-33, -1.2), (-39, 1.4), (-46, -1.))]
    # ---- place
    G.zone = 3; fontaine((0, 0, -68.5)); k = 60
    for x, z, f, w, d, e in ((-13.2, -52.6, (0, 0, -1), 13.0, 7, 2), (13.0, -52.6, (0, 0, -1), 12.6, 7, 2), (-18.2, -59.8, (1, 0, 0), 8.6, 8, 2), (-18.2, -68.6, (1, 0, 0), 8.4, 8, 3), (-18.2, -77.4, (1, 0, 0), 8.6, 8, 2), (18.2, -60.2, (-1, 0, 0), 8.8, 8, 3), (18.2, -69.4, (-1, 0, 0), 9.0, 8, 2), (18.2, -78.0, (-1, 0, 0), 7.8, 8, 2)): maison((x, 0, z), f, w, d, e, seed=k); k += 1
    for x, z, a, t, s_ in ((10.6, -61.0, -math.pi / 2, (.80, .14, .10), 5), (11.4, -65.4, -math.pi / 2, (.82, .55, .12), 6), (-11.8, -76.4, math.pi / 2, (.16, .36, .62), 7), (9.4, -79.6, math.pi - .5, (.45, .16, .42), 8)): etal((x, 0, z), a, t, s_)
    th = np.linspace(0, 2 * math.pi, 13); G.points['chene'] = [-9.6, 0, -61.6]; [G.boite((-9.6 + 1.7 * math.cos(a), .22, -61.6 + 1.7 * math.sin(a)), (.86, .44, .34), np.array([[-math.sin(a), 0, math.cos(a)], [0, 1, 0], [-math.cos(a), 0, -math.sin(a)]]).T, 'taille', sans='Y') for a in th[:-1]]; G.ronds.append([-9.6, -61.6, 1.95, 3])
    # ---- montée et château
    G.zone = 4; a, b, m = MARCHES; n = 15; pr, he = (a - b) / n, m / n; L = 11.5
    for i in range(n): z, y = a - i * pr, i * he; [(G.quad((x, y, z), (x + L / 4, y, z), (x + L / 4, y + he, z), (x, y + he, z), 'taille', (.86, .84, .8)), G.quad((x, y + he, z), (x + L / 4, y + he, z), (x + L / 4, y + he, z - pr), (x, y + he, z - pr), 'taille', (1, .98, .95))) for x in np.arange(4) * L / 4 - L / 2]
    for sg in (-1, 1): q0, q1 = A(sg * (L / 2 + .4), 0, a + .3), A(sg * (L / 2 + .4), m, b); G.poutre(q0 + up * .1, q1 + up * .1, 1.6, .8, A(1, 0, 0), 'pierre'); G.poutre(q0 + up * .95, q1 + up * .95, 1.0, .14, up, 'taille'); G.boites.append(dict(c=[sg * (L / 2 + .4), 0, (a + b) / 2], t=[.4, (a - b) / 2 + .3], a=0, h=3)); G.boite(q0 + up * .7, (1.1, 1.6, 1.1), None, 'pierre'); G.boite(q0 + up * 1.55, (1.3, .16, 1.3), None, 'taille'); brasero(q0 + up * 1.62 + A(0, 0, 0)); G.ronds.pop()
    for sg in (-1, 1): G.quad(*((A(sg * 40, -1, a - 2), A(sg * 6.6, -1, a - 2), A(sg * 6.6, 3.0, a - 2), A(sg * 40, 3.0, a - 2)) if sg < 0 else (A(6.6, -1, a - 2), A(40, -1, a - 2), A(40, 3., a - 2), A(6.6, 3., a - 2))), 'pierre', (.9, .88, .85)); G.poutre((sg * 6.6, 3.05, a - 1.9), (sg * 40, 3.05, a - 1.9), .5, .2, up, 'taille'); G.boites.append(dict(c=[sg * 23.3, 0, a - 6], t=[16.7, 4.2], a=0, h=3))
    zc = -101.; arche((0, m, zc), (0, 0, 1), 4.8, 3.6, 3.0, 9.4, 9.2); creneaux((-4.6, m, zc + 1.28), (4.6, m, zc + 1.28), 9.2, None); G.points['herse'].append([0, m, zc + .5, 1])
    for sg in (-1, 1): tour((sg * 7.0, 0, zc + .2), 2.9, m - 1, 15.5); rempart((9.0, 0, zc) if sg > 0 else (-19, 0, zc), (19, 0, zc) if sg > 0 else (-9.0, 0, zc), m - 2, 10.4, dehors=1 if sg > 0 else 1); tour((sg * 19, 0, zc - .5), 3.0, m - 1.5, 15); rempart((sg * 18, 0, zc - 2) if sg > 0 else (sg * 18, 0, -136), (sg * 18, 0, -136) if sg > 0 else (sg * 18, 0, zc - 2), m - 1, 9.4, dehors=1); torche((sg * 3.2, m + 3.2, zc + 1.56), (0, 0, 1)); torche((sg * 3.2, m + 3.2, zc - 1.56), (0, 0, -1)); [brasero((sg * x, m, z)) for x, z in ((12.5, -108.), (12.5, -128.))]
    bannieres([((sg * 2.95, m + 8.2, zc + 1.70), (0, 0, 1), 1.0) for sg in (-1, 1)] + [((sg * 16.84, m + 7.2, z), (-sg, 0, 0), 1.5) for sg in (-1, 1) for z in (-110., -118., -126.)] + [((x, m + 11.5, -133.8), (0, 0, 1), 2.0) for x in (-5.6, 5.6)])
    # donjon
    o = A(-8, m - 1, -134.); W, H, D = 16., 24., 13.; fe = [(x, x + 1.1, y, y + 2.2, 'fen', (1.1, 1, .9)) for x in (2.2, 4.6, 10.3, 12.7) for y in (9.5, 16.5)]; G.mur(o, A(1, 0, 0), W, H, fe + [(6.6, 9.4, 1., 5.0, 'porte', (.7, .6, .5))], 'pierre', prof=.45, ech=1.3); G.mur(o + A(W, 0, 0), A(0, 0, -1), D, H, [(x, x + 1., y, y + 2., 'fen', (1.1, 1, .9)) for x in (3., 8.6) for y in (10.5, 17)], 'pierre', ech=1.3, lm=.5); G.mur(o + A(0, 0, -D), A(0, 0, 1), D, H, [(x, x + 1., y, y + 2., 'fen', (1.1, 1, .9)) for x in (3., 8.6) for y in (10.5, 17)], 'pierre', ech=1.3, lm=.5); creneaux(o + A(0, 0, -.2), o + A(W, 0, -.2), H, None, ep=.6, h=1.2, l=1.3, vide=1.0); [creneaux(o + A(x, 0, -.2), o + A(x, 0, -D), H, None, ep=.6, h=1.2, l=1.3, vide=1.0, lm=.4) for x in (.2, W - .2)]; G.poutre(o + A(0, H - .15, .1), o + A(W, H - .15, .1), .4, .3, A(0, 0, 1), 'taille'); G.poutre(o + A(0, 7.6, .1), o + A(W, 7.6, .1), .35, .3, A(0, 0, 1), 'taille'); G.boite(o + A(8, 5.35, .1), (3.8, .5, .5), None, 'taille'); G.boites.append(dict(c=[0, m, -140.5], t=[8.2, 6.6], a=0, h=28))
    for x, z in ((-8, -134.4), (8, -134.4)): tour((x, 0, z), 2.6, m - 1, 30)
    for x, z in ((-8, -147), (8, -147)): tour((x, 0, z), 2.5, m - 1, 33, lm=.4)
    q = o + A(0, 0, -.5); toit(A(-6.2, m - 1 + H + .3, -136.), A(1, 0, 0), A(0, 0, 1), 12.4, 9.5, 0, 1.5, teinte=(.78, .88, 1.02), crepi=(.9, .86, .8)); rempart((-18, 0, -136), (-10, 0, -136), m - 1, 9.4, dehors=-1); rempart((10, 0, -136), (18, 0, -136), m - 1, 9.4, dehors=-1); G.points['balcon'] = [[-14.4, m + 8.4, -135.6], [14.4, m + 8.4, -135.6]]

# ================================================================== terrain
def terrain():
    xs = np.r_[np.linspace(-75, -22, 16)[:-1], np.linspace(-22, -11, 9)[:-1], np.linspace(-11, 11, 37), np.linspace(11, 22, 9)[1:], np.linspace(22, 75, 16)[1:]]; zs = np.linspace(125, -140, 266); X, Z = np.meshgrid(xs, zs, indexing='ij'); Y = sol(X, Z); a, b, m = MARCHES
    Y = Y - np.where((Z < a + .3) & (Z > b - 1) & (np.abs(X) < 6.4), .5, 0) - np.where((np.abs(X) < 2.6) & (Z > 17.5) & (Z < 43.5), .5, 0); Y = np.where((Z > 16.5) & (Z < 24.8) & (np.abs(X) < 3.2), np.minimum(Y, tablier(Z) - .4), Y); Y = np.where((Z > 36) & (Z < 44.) & (np.abs(X) < 3.2), np.minimum(Y, tablier(Z) - .4), Y); P = np.stack([X, Y, Z], -1); d = np.abs(X - px(Z)) + 1.2 * (fbm(X, Z, .5, 3) - .5); foret = ss(16, 20, Z); te = foret * ss(2.9, 1.7, d); gz, gx = np.gradient(Y, axis=1) / np.gradient(Z, axis=1), np.gradient(Y, axis=0) / np.gradient(X, axis=0); pente = np.hypot(gx, gz); ro = ss(.72, 1.1, pente + .3 * (fbm(X, Z, .4, 3) - .5)) * foret; te = np.maximum(te, foret * ss(.62, .72, fbm(X, Z, .12)) * .7 * (1 - ro)); camp = np.exp(-((X - px(62) + 3.9) ** 2 + (Z - 62) ** 2) / 7); te = np.maximum(te, np.clip(camp, 0, 1))
    pa = ss(18, 15.5, Z) * (np.abs(X) < 60); bo = ss(4.6, 3.6, np.abs(X - px(Z)) + .5 * (fbm(X, Z, 1.1, 2) - .5)); pl = ss(16.6, 15.6, np.abs(X)) * ss(-50, -51.5, Z); pa = pa * np.maximum(np.maximum(bo, pl), .0 * X); te = np.where(Z < 17, (1 - pa) * ss(20, 16, Z), te); us = ss(.60, .74, fbm(X, Z, .16)) * .55; te = np.maximum(te, pa * us); pa = pa * (1 - us)
    M = np.stack([np.clip(te, 0, 1), np.clip(pa, 0, 1), np.clip(ro, 0, 1)], -1); G.zone = 9; G.grille(P, 'herbe', lisse=True, uv=np.stack([X, -Z], -1), mel=M); return xs, zs
def champ():
    """Grille à 0,5 m : hauteur où marcher, part d'herbe."""
    x = np.arange(-32, 32.01, .5); z = np.arange(-140, 124.01, .5); X, Z = np.meshgrid(x, z, indexing='ij'); H = marche(X, Z); Hs = sol(X, Z); d = np.abs(X - px(Z)) + 1.2 * (fbm(X, Z, .5, 3) - .5); gz, gx = np.gradient(Hs, .5, axis=1), np.gradient(Hs, .5, axis=0); he = ss(16, 21, Z) * ss(1.9, 3.4, d) * ss(1.0, .7, np.hypot(gx, gz)) * (1 - ss(.60, .70, fbm(X, Z, .12)) * .8) * ss(-2.4, -1.2, Hs); he *= 1 - ((np.abs(X) < 3.8) & (Z > 17.5) & (Z < 43.5)); he *= 1 - np.exp(-((X - px(62) + 3.9) ** 2 + (Z - 62) ** 2) / 7); return x, z, H, he

# ================================================================== végétation
def tubes(sk, n):
    V, N_, U, F = [], [], [], []
    for pts, rad in sk:
        pts, rad = np.array(pts), np.array(rad); T = unit(np.gradient(pts, axis=0)); u = unit(np.cross(T[0], A(.3, .1, 1))); L = 0; b = len(V)
        for i, (p, r) in enumerate(zip(pts, rad)):
            u = unit(u - T[i] * (u @ T[i])); w = np.cross(T[i], u); L += np.linalg.norm(p - pts[i - 1]) if i else 0
            for k in range(n + 1): a = 2 * math.pi * k / n; d = math.cos(a) * u + math.sin(a) * w; V.append(p + d * r); N_.append(d); U.append((k / n * max(1, round(rad[0] * 5)), L / 1.4))
        for i in range(len(pts) - 1):
            for k in range(n): a = b + i * (n + 1) + k; F += [(a, a + 1, a + n + 2), (a, a + n + 2, a + n + 1)]
    return np.array(V), np.array(N_), np.array(U), np.array(F)
def arbre(seed, H=9., sorte='chene'):
    R = np.random.default_rng(seed); sk, bouts = [], []; cart = []
    if sorte == 'sapin':
        n = 9; pts = [A(R.normal(0, .06) * i / n, H * i / n - .3, R.normal(0, .06) * i / n) for i in range(n + 1)]; sk.append((pts, [.26 * (1 - i / n) ** .8 + .02 for i in range(n + 1)])); y = 1.6
        while y < H - .3:
            t = (y - 1.2) / (H - 1.2); L = 2.7 * (1 - t) ** .85 + .25; m = 7 if t < .6 else 5; o = R.random() * 6
            for k in range(m): a = o + 2 * math.pi * k / m + R.normal(0, .12); d = A(math.cos(a), -.32 + .55 * t, math.sin(a)); cart.append((A(0, y, 0) + A(math.cos(a), 0, math.sin(a)) * .05, unit(d), L * R.uniform(.85, 1.12), 1))
            y += .52 * (1 - .45 * t)
        cart.append((A(0, H - .9, 0), A(0, 1, .02), 1.1, 1)); cart.append((A(0, H - .9, 0), A(.02, 1, 0), 1.1, 1))
    else:
        def pousse(p, d, L, r, niv):
            n = 6 if niv == 0 else 4; pts, rad = [p], [r]; q = p.copy(); dd = d.copy()
            for i in range(n): dd = unit(dd + R.normal(0, .13 if niv else .07, 3) + A(0, .10 if niv else .05, 0)); q = q + dd * L / n; pts.append(q); rad.append(r * (1 - .55 * (i + 1) / n))
            sk.append((pts, rad))
            if niv >= 2: bouts.append((q, dd)); bouts.append((pts[2], dd)); return
            m = [6, 4][niv]
            for k in range(m): t = R.uniform(.5, 1.) if niv == 0 else R.uniform(.35, 1.); j = min(n - 1, int(t * n)); a = 2 * math.pi * (k + R.random() * .6) / m; ax = unit(np.cross(dd, A(math.cos(a), .2, math.sin(a)))); an = R.uniform(.6, 1.05); nd = unit(dd * math.cos(an) + ax * math.sin(an)); pousse(pts[j] * (1 - (t * n - j)) + pts[j + 1] * (t * n - j), nd, L * R.uniform(.52, .72), rad[j] * .55, niv + 1)
            if niv == 1: bouts.append((q, dd))
        pousse(A(0, -.35, 0), A(R.normal(0, .06), 1, R.normal(0, .06)), H * .62, .30 * H / 9, 0)
        for q, d in bouts:
            for _ in range(5): o = q + R.normal(0, .46, 3) * H / 9; cart.append((o, unit(R.normal(0, 1, 3)), R.uniform(1.25, 1.9) * H / 9, 0))
    V, N_, U, F = tubes(sk[:1] + [s for s in sk[1:] if s[1][0] > .035], 8 if sorte != 'sapin' else 7); C = np.array([c[0] for c in cart]); ce = A(0, C[:, 1].mean() - (.8 if sorte != 'sapin' else H * .25), 0); LV, LN, LU, LF, LC = [], [], [], [], []
    for o, d, L, g in cart:
        if g == 1: up = unit(np.cross(np.cross(d, A(0, 1, 0)) + 1e-4, d)); s_ = unit(np.cross(d, up)); w = L * .52; pts = [o - s_ * w, o + s_ * w, o + s_ * w + d * L, o - s_ * w + d * L]; uv = [(.5, .5), (1, .5), (1, 0), (.5, 0)]; mid = o + d * L * .5
        else: a = unit(np.cross(d, A(.3, 1, .2))); b = np.cross(d, a); w = L / 2; pts = [o - a * w - b * w, o + a * w - b * w, o + a * w + b * w, o - a * w + b * w]; uv = [(0, .5), (.5, .5), (.5, 0), (0, 0)]; mid = o
        b0 = len(LV); LV += pts; LU += uv; LF += [(b0, b0 + 1, b0 + 2), (b0, b0 + 2, b0 + 3)]
        for q in pts: LN.append(unit(q - ce) if g == 0 else unit(unit(q * A(1, .15, 1) + 1e-6) + A(0, .55, 0)))
        rr = np.linalg.norm(mid - ce) / (H * .36) if g == 0 else 1; LC += [np.clip(.42 + .62 * rr, .4, 1.05) * R.uniform(.85, 1.12)] * 4 if g == 0 else [.45, .45, 1.05, 1.05]
    return dict(tronc=(V, N_, U, F), feuilles=(np.array(LV), np.array(LN), np.array(LU, float), np.array(LF), np.array(LC)))
def touffe(kind, seed):
    """Fougères et buissons : quelques cartes croisées."""
    R = np.random.default_rng(seed); V, N_, U, F, Cc = [], [], [], [], []
    if kind == 'fougere': L = [(A(0, 0, 0), a, .75, .85, (0, 1)) for a in (0, 1.05, 2.1)]
    else: L = [(A(R.normal(0, .35), R.uniform(.25, .75), R.normal(0, .35)), R.random() * 6, .85, .85, (0, 0)) for _ in range(13)]
    for o, a, w, h, c in L:
        s_ = A(math.cos(a), 0, math.sin(a)); d = unit(A(0, 1, 0) + (R.normal(0, .55, 3) if kind != 'fougere' else 0)); o2 = o if kind == 'fougere' else o - d * h / 2; b = len(V); V += [o2 - s_ * w / 2, o2 + s_ * w / 2, o2 + s_ * w / 2 + d * h, o2 - s_ * w / 2 + d * h]; u0, v0 = c[0] * .5, c[1] * .5; U += [(u0, v0 + .5), (u0 + .5, v0 + .5), (u0 + .5, v0), (u0, v0)]; F += [(b, b + 1, b + 2), (b, b + 2, b + 3)]; N_ += [unit(A(0, 1, 0) + .35 * s_ * k) for k in (-1, 1, 1, -1)]; Cc += [.40, .40, 1., 1.]
    return tuple(map(np.array, (V, N_, U, F, Cc)))
def rocher(seed):
    from scipy.spatial import ConvexHull
    R = np.random.default_rng(seed); n = 9; th, ph = np.meshgrid(np.linspace(0, 2 * math.pi, 17), np.linspace(.02, math.pi - .02, n), indexing='ij'); D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], -1); k = [unit(R.normal(0, 1, 3)) for _ in range(11)]; r = np.min([.72 / np.maximum(D @ q, .30) for q in k] + [np.full(D.shape[:2], 1.)], 0); P = D * r[..., None] * A(1.1, .75, .9); P[..., 1] = np.maximum(P[..., 1], -.35); du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); N_ = unit(np.cross(dv, du)); N_ = np.where((N_ * D).sum(-1, keepdims=True) < 0, -N_, N_); m = P.shape[1]; F = [(i * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(16) for j in range(m - 1)] + [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1) for i in range(16) for j in range(m - 1)]; U = np.stack([th / 6.28 * 1.5, ph / 3.14 * .7], -1); return P.reshape(-1, 3), N_.reshape(-1, 3), U.reshape(-1, 2), np.array(F)
def semer():
    R = np.random.default_rng(77); arbres, bui, fou, roc = [], [], [], []; loin = lambda x, z, L, d: all((x - a[0]) ** 2 + (z - a[2]) ** 2 > d * d for a in L)
    for _ in range(9000):
        z = R.uniform(17, 124); x = R.uniform(-62, 62); d = abs(x - float(px(z))); h = float(sol(x, z))
        if d < 6.2 + (3 if z > 104 else 0) * 0 and z < 102 or h < -.9 or (abs(x) < 9 and z < 46) or z < 17.5 and abs(x) < 12 or z < 19: continue
        if (x - float(px(62)) + 3.9) ** 2 + (z - 62) ** 2 < 14: continue
        e = 3.4 if d < 20 else 5.0
        if loin(x, z, arbres, e) and len(arbres) < 210: k = 3 if fbm(x, z, .05) > .52 or d > 30 and R.random() < .5 else int(R.integers(3)); arbres.append([x, h - .1, z, R.random() * 6.28, R.uniform(.78, 1.25), k])
    for _ in range(4000):
        z = R.uniform(18, 118); x = float(px(z)) + R.choice([-1, 1]) * (3.4 + R.exponential(5)); h = float(sol(x, z))
        if h < -1.2 or abs(x) > 40 or (abs(x) < 4.4 and z < 46): continue
        q = R.random()
        if q < .42 and len(fou) < 330 and loin(x, z, fou, .8): fou.append([x, h - .04, z, R.random() * 6.28, R.uniform(.7, 1.35)])
        elif q < .60 and len(bui) < 95 and abs(x - float(px(z))) > 5 and loin(x, z, bui, 2.): bui.append([x, h - .1, z, R.random() * 6.28, R.uniform(.8, 1.6)])
        elif q < .68 and len(roc) < 70 and abs(x - float(px(z))) > 4.6 and loin(x, z, roc, 2.4): roc.append([x, h - .05, z, R.random() * 6.28, R.uniform(.35, 1.5), int(R.integers(3))])
    for _ in range(40): z = R.uniform(24, 37); x = R.uniform(-30, 30); (abs(x) > 4) and roc.append([x, float(sol(x, z)) + .1, z, R.random() * 6.28, R.uniform(.5, 1.6), int(R.integers(3))])
    c = G.points['chene']; arbres.append([c[0], .1, c[2], 1.0, 1.15, 0]); [arbres.append([sg * R.uniform(11, 15), 2.3, z, R.random() * 6, .7, 3]) for sg in (-1, 1) for z in ()]
    for a in arbres:
        if abs(a[0] - float(px(a[2]))) < 14: G.ronds.append([a[0], a[2], .42 * a[4], a[1] + 6])
    for r in roc:
        if r[4] > .55 and r[1] > -1: G.ronds.append([r[0], r[2], r[4] * .85, r[1] + r[4] * .5])
    return dict(arbres=arbres, buissons=bui, fougeres=fou, rochers=roc)

# ================================================================== écriture
def ranger(L):
    """Range les panneaux dans l'atlas de lumière : étagères, du plus haut au plus bas."""
    W, H = LM[0] - XSOL, LM[1]; lo, hi = 2., 60.
    def essai(d, poser=False):
        T = []
        for i, p in enumerate(L): q = d * math.sqrt(p['lm']) if p['lm'] < 1 else d * p['lm']; w, h = max(2, math.ceil(p['W'] * q)), max(2, math.ceil(p['H'] * q)); w, h = min(w, W - 4), min(h, H - 4); T.append((h, w, i, 0) if h <= w or 1 else 0)
        T = [(min(h, w), max(h, w), i, h > w) for h, w, i, _ in T]; T.sort(key=lambda t: (-t[0], -t[1])); x = y = e = 0; R = {}
        for h, w, i, tr in T:
            if x + w + 4 > W: y += e; x = e = 0
            if y + h + 4 > H: return None
            R[i] = (XSOL + x + 2, y + 2, w, h, tr); x += w + 4; e = max(e, h + 4)
        return R
    for _ in range(18): m = (lo + hi) / 2; lo, hi = (m, hi) if essai(m) else (lo, m)
    print('densité de lumière %.1f texels/m' % lo); return essai(lo)
def glb(path, noeuds):
    """Écrit un glb : noeuds = [(nom, {attribut: tableau}, indices)]."""
    B, V, Ac, Me, No = b'', [], [], [], []
    def acc(a, typ, ct, cible, mm=False, nrm=False):
        nonlocal B; b = a.tobytes(); B += b'\0' * (-len(B) % 4); V.append(dict(buffer=0, byteOffset=len(B), byteLength=len(b), target=cible)); B += b; q = dict(bufferView=len(V) - 1, componentType=ct, count=len(a) if typ != 'SCALAR' else a.size, type=typ)
        if mm: q |= dict(min=a.min(0).tolist(), max=a.max(0).tolist())
        if nrm: q['normalized'] = True
        Ac.append(q); return len(Ac) - 1
    for nom, at, f in noeuds:
        pr = {}
        for k, a in at.items(): a = np.ascontiguousarray(a, np.float32); pr[k] = acc(a, {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[a.shape[1] if a.ndim > 1 else 1], 5126, 34962, k == 'POSITION')
        Me.append(dict(name=nom, primitives=[dict(attributes=pr, indices=acc(np.ascontiguousarray(f, np.uint32).ravel(), 'SCALAR', 5125, 34963))])); No.append(dict(name=nom, mesh=len(Me) - 1))
    B += b'\0' * (-len(B) % 4); j = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(No))))], nodes=No, meshes=Me, accessors=Ac, bufferViews=V, buffers=[dict(byteLength=len(B))])).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x4E4942) + B)
def assembler(L, R=None):
    P, N_, U, U1, C, F, Z = [], [], [], [], [], [], []; o = 0
    for i, p in enumerate(L):
        nu, nv = p['P'].shape[:2]; a, b = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')
        if R is not None: x, y, w, h, tr = R[i]; a_, b_ = (b, a) if tr else (a, b); U1.append(np.stack([(x + .5 + a_ * (w - 1)) / LM[0], (y + .5 + b_ * (h - 1)) / LM[1]], -1).reshape(-1, 2))
        else: U1.append(np.zeros((nu * nv, 2)))
        P.append(p['P'].reshape(-1, 3)); N_.append(p['N'].reshape(-1, 3)); U.append(p['uv'].reshape(-1, 2)); C.append(np.c_[(p['mel'] if p['mel'] is not None else p['t']).reshape(-1, 3), np.full(nu * nv, p['c'], float)]); k = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)).ravel() + o; q = np.stack([k, k + nv, k + nv + 1, k, k + nv + 1, k + 1], 1).reshape(-1, 3); F.append(q); Z.append(np.full(len(q), p['z'])); o += nu * nv
    P, N_, U, U1, C, F, Z = map(np.concatenate, (P, N_, U, U1, C, F, Z)); ar = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); k = ar > 1e-9; return P, N_, U, U1, C, F[k], Z[k]
def objets():
    """Objets mobiles : tonneau, caisse, herse, dans leur propre repère, sans carte de lumière."""
    global G, rng; garde, G0 = rng, G; R = []; rng = np.random.default_rng(5)
    def fin(nom): P, N_, U, U1, C, F, _ = assembler(G.P); R.append((nom, dict(POSITION=P, NORMAL=N_, TEXCOORD_0=U, COLOR_0=C), F))
    up = A(0, 1, 0); G = Monde(); th = np.linspace(0, 2 * math.pi, 21); y = np.linspace(0, .92, 7); r = .27 + .07 * np.sin(np.pi * y / .92); G.grille(np.array([[A(math.cos(t) * q, h, math.sin(t) * q) for h, q in zip(y, r)] for t in th]), 'planches', (.95, .85, .7), lisse=True, inv=True, tourne=True, ech=.7); [G.cyl(up * (h - .03), up * (h + .03), q, q, 20, 'taille', (.16, .15, .145)) for h, q in ((.10, .297), (.30, .332), (.62, .332), (.82, .297))]; G.cyl(up * .86, up * .87, .28, .27, 20, 'planches', (.8, .72, .6), haut=True); fin('tonneau')
    G = Monde(); s_ = .72; G.boite((0, s_ / 2, 0), (s_ - .06,) * 3, None, 'planches', (1., .9, .75)); [G.boite((x, s_ / 2, z), (.10, s_, .10), None, 'bois', (.8, .7, .6)) for x in (-.32, .32) for z in (-.32, .32)]; [G.boite((0, h, z), (s_, .10, .09), None, 'bois', (.8, .7, .6)) for h in (.05, s_ - .05) for z in (-.325, .325)]; [G.boite((x, h, 0), (.09, .10, s_), None, 'bois', (.8, .7, .6)) for h in (.05, s_ - .05) for x in (-.325, .325)]; fin('caisse')
    G = Monde(); [G.boite((x, 2.75, 0), (.13, 5.5, .10), None, 'bois', (.55, .5, .46)) for x in np.linspace(-2.2, 2.2, 10)]; [G.boite((0, h, .06), (4.7, .14, .06), None, 'bois', (.55, .5, .46)) for h in np.arange(.5, 5.4, .62)]; [G.cyl((x, 0, 0), (x, -.22, 0), .065, .005, 6, 'taille', (.2, .19, .18)) for x in np.linspace(-2.2, 2.2, 10)]; [G.boite((x, h, .11), (.05, .05, .03), None, 'taille', (.25, .24, .22)) for x in np.linspace(-2.2, 2.2, 10) for h in np.arange(.5, 5.4, .62)]; fin('herse')
    G = Monde(); G.boite((0, .02, 0), (.55, .035, .11), None, 'planches', (1, .9, .75)); fin('eclat'); G, rng = G0, garde; return R
def ecrire():
    monter(); xs, zs = terrain(); v = semer(); L = G.P; so = len(L) - 1; print(len(L), 'panneaux'); R = ranger(L[:so]); R[so] = (2, 2, XSOL - 4, LM[1] - 4, False); P, N_, U, U1, C, F, Z = assembler(L, R); print(len(F), 'triangles'); no = []
    for z in range(5):
        # découpe en tronçons, pour ne dessiner que ce que l'on voit
        f = F[Z == z]; cz = P[f].mean(1)[:, 2]; bornes = {0: [-1e9, 1e9], 1: [-1e9, 1e9], 2: [-1e9, -27, 1e9], 3: [-1e9, 1e9], 4: [-1e9, -120, 1e9]}[z]
        for i, (a, b) in enumerate(zip(bornes, bornes[1:])): g = f[(cz >= a) & (cz < b)]; q, r_ = np.unique(g, return_inverse=True); no.append((f'decor{z}_{i}', dict(POSITION=P[q], NORMAL=N_[q], TEXCOORD_0=U[q], TEXCOORD_1=U1[q], COLOR_0=C[q]), r_.reshape(-1, 3)))
    f = F[Z == 9]; q, r_ = np.unique(f, return_inverse=True); no.append(('sol', dict(POSITION=P[q], NORMAL=N_[q], TEXCOORD_0=U[q], TEXCOORD_1=U1[q], COLOR_0=C[q]), r_.reshape(-1, 3))); np.savez(OUT + '/monde.npz', P=P, N=N_, U=U, U1=U1, C=C, F=F, R=np.array([[*R[i]] for i in range(len(L))])); no += objets(); veg = {}
    for i, (s_, H, k) in enumerate(((11, 10., 'chene'), (12, 8.6, 'chene'), (13, 9.4, 'chene'), (14, 11.5, 'sapin'))): t = arbre(s_, H, k); V, n, u, f = t['tronc']; no.append((f'tronc{i}', dict(POSITION=V, NORMAL=n, TEXCOORD_0=u, COLOR_0=np.c_[np.ones((len(V), 3)), np.full(len(V), ID['ecorce'])]), f)); V, n, u, f, c = t['feuilles']; no.append((f'feuilles{i}', dict(POSITION=V, NORMAL=n, TEXCOORD_0=u, COLOR_0=np.c_[c, c, c, c]), f)); veg[i] = t; print(k, len(t['tronc'][3]) + len(f), 'triangles')
    for nom, k in (('fougere', 1), ('buisson', 2)): V, n, u, f, c = touffe(nom, k); no.append((nom, dict(POSITION=V, NORMAL=n, TEXCOORD_0=u, COLOR_0=np.c_[c, c, c, c]), f))
    for i in range(3): V, n, u, f = rocher(30 + i); no.append((f'rocher{i}', dict(POSITION=V, NORMAL=n, TEXCOORD_0=u, COLOR_0=np.c_[np.ones((len(V), 3)), np.full(len(V), ID['roche'])]), f))
    for nom, at, _ in no:                                                        # couleurs entre 0 et 1 pour tenir sur huit bits : teinte / 1,25, couche / 15
        c = at['COLOR_0']; at['COLOR_0'] = c if nom == 'sol' else np.clip(c / A(1.25, 1.25, 1.25, 1.25 if nom[:4] in ('feui', 'foug', 'buis') else 15), 0, 1)
    glb(OUT + '/monde_raw.glb', no); import pickle; pickle.dump((veg, v, {i: rocher(30 + i) for i in range(3)}), open(OUT + '/veg.pkl', 'wb')); x, z, H, he = champ(); np.concatenate([H.astype(np.float32).ravel(), he.astype(np.float32).ravel()]).tofile(OUT + '/sol.bin'); arr = lambda o: [arr(k) for k in o] if isinstance(o, (list, tuple)) else round(float(o), 3)
    cou = [[float(px(q)), 7.4 if q > 44 else 2.7 if q > 18 else 5.5 if q > 11 else 2.0 if q > 8.2 else 4.4 if q > -51.5 else 16.4 if q > -85.5 else 5.4 if q > -99 else 2.2 if q > -103 else 16.] for q in np.arange(-140, 125)]
    json.dump(dict(sol=dict(x0=-32, z0=-140, pas=.5, nx=len(x), nz=len(z)), couloir=dict(z0=-140, v=arr(cou)), boites=[dict(c=arr(b['c']), t=arr(b['t']), a=round(b['a'], 4), h=round(float(b['h']), 2)) for b in G.boites], ronds=arr(G.ronds), points={k: arr(q) for k, q in G.points.items()}, vegetation={k: arr(q) for k, q in v.items()}, soleil=arr(SOLEIL.tolist()), lumiere=dict(l=LM[0], h=LM[1], sol=XSOL)), open(OUT + '/monde.json', 'w'), separators=(',', ':')); print({k: len(q) for k, q in v.items()}, len(G.boites), 'boites', len(G.ronds), 'ronds')

# ================================================================== lumière
def scene_bake():
    import bpy, pickle; from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; D = np.load(OUT + '/monde.npz'); B = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1); moy = {}
    from PIL import Image
    for i, n in enumerate(COUCHES): moy[i] = (np.asarray(Image.open(f'{DECO}{n}_col.webp').resize((4, 4)), float).mean((0, 1)) / 255) ** 2.2
    def mesh(nom, V, F): m = bpy.data.meshes.new(nom); m.vertices.add(len(V)); m.vertices.foreach_set('co', B(V).astype(np.float32).ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 3); m.update(calc_edges=True); o = bpy.data.objects.new(nom, m); sc.collection.objects.link(o); return o
    def matiere(nom, att): m = bpy.data.materials.new(nom); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = att; nt.links.new(a.outputs[0], b.inputs[0]); return m, nt, b
    P, F, C = D['P'], D['F'], D['C']; ob = mesh('monde', P, F); c = np.array([moy[int(k)] for k in range(len(COUCHES))])[C[:, 3].astype(int)] * C[:, :3]; so = np.zeros(len(P), bool); so[-1] = True; ns = 266 * (len(P) and 1); r = D['R']; pas = C[:, 3] == ID['herbe']; w = C[pas][:, :3]; h = moy[ID['herbe']] * A(.8, .8, .7); q = np.broadcast_to(h, w.shape); q = q * (1 - w[:, :1]) + moy[ID['terre']] * w[:, :1]; q = q * (1 - w[:, 1:2]) + moy[ID['paves']] * w[:, 1:2]; q = q * (1 - w[:, 2:]) + moy[ID['roche']] * w[:, 2:]; c[pas] = q; a = ob.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.clip(c, 0, .9), np.ones(len(c))].astype(np.float32).ravel()); uv = ob.data.uv_layers.new(name='UVMap'); u = D['U1'][F.ravel()].copy(); uv.data.foreach_set('uv', u.astype(np.float32).ravel()); m, nt, _ = matiere('monde', 'col'); ob.data.materials.append(m)
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); ob.data.normals_split_custom_set_from_vertices([tuple(k) for k in B(D['N'])])
    veg, v, roc = pickle.load(open(OUT + '/veg.pkl', 'rb')); mf = bpy.data.materials.new('f'); mf.use_nodes = True; n2 = mf.node_tree; b = n2.nodes['Principled BSDF']; b.inputs[0].default_value = (.055, .075, .018, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; ti = n2.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(DECO + 'feuilles.webp'); n2.links.new(ti.outputs['Alpha'], b.inputs['Alpha']); mt = bpy.data.materials.new('t'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.05, .038, .028, 1); mr = mt.copy(); mr.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.13, .125, .105, 1); base = {}
    for i, t in veg.items(): V, n, uu, f = t['tronc']; a_ = mesh('tr', V, f); a_.data.materials.append(mt); V, n, uu, f, _ = t['feuilles']; b_ = mesh('fe', V, f); b_.data.materials.append(mf); l = b_.data.uv_layers.new(name='UVMap'); q = uu[f.ravel()].copy(); q[:, 1] = 1 - q[:, 1]; l.data.foreach_set('uv', q.astype(np.float32).ravel()); base[i] = (a_, b_)
    base['r'] = [mesh('r', q[0], q[3]) for q in roc.values()]; [o.data.materials.append(mr) for o in base['r']]
    def poser(o, x, y, z, a, e): c = bpy.data.objects.new('i', o.data); sc.collection.objects.link(c); c.location = (x, -z, y); c.rotation_euler = (0, 0, a); c.scale = (e, e, e)
    for x, y, z, a, e, k in v['arbres']: [poser(o, x, y, z, a, e) for o in base[int(k)]]
    for x, y, z, a, e, k in v['rochers']: poser(base['r'][int(k)], x, y, z, a, e)
    for l in base.values():
        for o in l: o.hide_render = True
    return bpy, sc, ob, m
def cuire(k):
    bpy, sc, ob, m = scene_bake(); from mathutils import Vector
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; nt = w.node_tree; g = nt.nodes.new('ShaderNodeTexCoord'); s_ = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(g.outputs['Generated'], s_.inputs[0]); nt.links.new(s_.outputs['Z'], r.inputs[0]); r.color_ramp.elements[0].color = (1.05, .86, .64, 1); r.color_ramp.elements[1].color = (.30, .47, .86, 1); r.color_ramp.elements[0].position = .0; r.color_ramp.elements[1].position = .55; nt.links.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1. if k != 'soleil' else 0.
    if k in ('rebond', 'soleil'): l = bpy.data.lights.new('s', 'SUN'); l.energy = 5.; l.color = (1, .82, .58) if k == 'rebond' else (1, 1, 1); l.angle = .02; o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); d = A(SOLEIL[0], -SOLEIL[2], SOLEIL[1]); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()
    im = bpy.data.images.new('b', *LM, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; ob.select_set(True); bpy.context.view_layer.objects.active = ob; sc.render.bake.margin = 0; sc.cycles.samples = {'ciel': 40, 'rebond': 40, 'soleil': 12, 'normale': 1}[k]; sc.cycles.diffuse_bounces = 3; sc.cycles.max_bounces = 4; sc.cycles.transparent_max_bounces = 12; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('TH', 4))
    if k == 'normale': sc.render.bake.normal_space = 'OBJECT'; bpy.ops.object.bake(type='NORMAL')
    else: bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if k == 'rebond' else {'DIRECT'})
    a = np.empty(LM[0] * LM[1] * 4, np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}/lum_{k}.npy', a.reshape(LM[1], LM[0], 4)[..., :3].astype(np.float16)); print(k, 'cuit', flush=True)
def lumiere():
    from scipy.ndimage import gaussian_filter; from PIL import Image
    ci, re, so, no = (np.load(f'{OUT}/lum_{k}.npy').astype(np.float32) for k in ('ciel', 'rebond', 'soleil', 'normale')); n = unit(no * 2 - 1); d = A(SOLEIL[0], -SOLEIL[2], SOLEIL[1]).astype(np.float32); nl = np.clip(n @ d, 0, 1); vis = np.clip(so[..., 0] / (5 / math.pi * np.maximum(nl, .06)) * (1 if so.max() < 3 else 1), 0, 1); vis[nl < .02] = 0; irr = ci + re; print('irradiance', np.percentile(irr, [5, 50, 95, 99.5]), 'soleil', so.max()); R = np.load(OUT + '/monde.npz')['R'].astype(int); S = np.zeros((LM[1], LM[0], 4), np.float32)
    for x, y, w, h, _ in R:
        q = np.concatenate([irr[y:y + h, x:x + w], vis[y:y + h, x:x + w, None]], -1)
        if min(w, h) > 2: q = np.stack([gaussian_filter(q[..., i], 1.0 if i < 3 else .6, mode='nearest') for i in range(4)], -1)
        S[y - 2:y + h + 2, x - 2:x + w + 2] = np.pad(q, ((2, 2), (2, 2), (0, 0)), 'edge')
    MAXI = 2.2; a = np.dstack([np.clip(S[..., :3] / MAXI, 0, 1) ** .5, S[..., 3]]); Image.fromarray((a[..., :3] * 255 + .5).astype(np.uint8)).save(OUT + '/lumiere.webp', quality=88, method=6); Image.fromarray((np.clip(a[..., 3], 0, 1) * 255 + .5).astype(np.uint8)).resize((LM[0] // 1, LM[1] // 1)).save(OUT + '/soleil.webp', quality=70, method=6); print([os.path.getsize(OUT + f'/{k}.webp') // 1024 for k in ('lumiere', 'soleil')], 'Ko')
def bandes():
    """Empile les treize matières en une bande par carte, en deux définitions."""
    from PIL import Image
    for t in (1024, 512):
        for k, q in (('col', 86), ('nor', 88), ('orm', 80)):
            b = Image.new('RGB', (t, t * len(COUCHES))); [b.paste(Image.open(f'{DECO}{n}_{k}.webp').convert('RGB').resize((t, t), Image.LANCZOS), (0, i * t)) for i, n in enumerate(COUCHES)]; p = f'{OUT}/decor_{k}_{t}.webp'; b.save(p, quality=q if t > 512 else q - 6, method=5); print(p, os.path.getsize(p) // 1024, 'Ko')
if __name__ == '__main__': {'geo': ecrire, 'bandes': bandes, 'cuire': lambda: cuire(sys.argv[2]), 'lumiere': lumiere}[sys.argv[1]]()
