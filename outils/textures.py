"""Matières du décor, calculées et raccordables. python textures.py DOSSIER
Chaque matière donne trois images : couleur, relief (normales), et orm (R occlusion, G rugosité, B métal)."""
import sys, os, math, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFilter
SORTIE = sys.argv[1]; os.makedirs(SORTIE, exist_ok=True); N = 1024
Y, X = np.mgrid[0:N, 0:N] / N
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
flou = lambda a, s: gaussian_filter(a, s, mode='wrap')
C = lambda *c: np.array(c, float)

def bruit(fx, fy=None, seed=0):
    """Bruit de valeur raccordable, fréquence entière."""
    fy = fy or fx; g = np.random.default_rng(seed).random((fy, fx)); return map_coordinates(g, [(Y * fy), (X * fx)], order=3, mode='grid-wrap')
def fbm(f, o=5, seed=0, k=.5, fy=None):
    s, a, t = 0, 1, 0
    for i in range(o): s = s + a * bruit(f << i, (fy or f) << i, seed + i * 7); t += a; a *= k
    return s / t
def norm(a): lo, hi = np.percentile(a, [1, 99]); return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)
def tordre(a, dx, dy): return map_coordinates(a, [(Y + dy) * N, (X + dx) * N], order=1, mode='grid-wrap')
def mel(a, b, k): k = np.asarray(k)[..., None]; return a * (1 - k) + b * k
def sauver(nom, col, h, rough, metre, prof, ao=1., metal=0., q=(84, 86, 78), res=N):
    """h : hauteur 0..1 ; prof : profondeur réelle en mètres ; metre : côté du carreau en mètres."""
    px = metre / N; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * prof / (2 * px); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * prof / (2 * px); n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    occ = np.ones_like(h)
    for s in (4, 12, 30): occ -= ao * .55 * np.clip(flou(h, s) - h, 0, 1) * prof / (s * px) * .35
    occ = np.clip(occ, .15, 1); col = np.clip(col, 0, 1) * (.55 + .45 * occ[..., None])
    def ecrire(a, k, ql):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im = im.resize((res, res), Image.LANCZOS) if res != N else im; im.save(f'{SORTIE}/{nom}_{k}.webp', quality=ql, method=6)
    ecrire(col, 'col', q[0]); ecrire(n * .5 + .5, 'nor', q[1]); ecrire(np.stack([occ, np.clip(rough, .04, 1) + 0 * h, metal + 0 * h], -1), 'orm', q[2]); print(nom, [os.path.getsize(f'{SORTIE}/{nom}_{k}.webp') // 1024 for k in ('col', 'nor', 'orm')], 'Ko', flush=True)
def voronoi(pts, dedans=2):
    P = np.concatenate([pts + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); d, k = cKDTree(P).query(np.stack([X.ravel(), Y.ravel()], 1), k=dedans); return d.reshape(N, N, dedans), (k % len(pts)).reshape(N, N, dedans), P[k].reshape(N, N, dedans, 2)

def paves():
    r = np.random.default_rng(3); n = 13; P = np.array([[(i + .5 * (j % 2) + r.uniform(-.24, .24)) / n, (j + .5 + r.uniform(-.20, .20)) / n] for j in range(n + 1) for i in range(n)][:n * n]); P = np.array([[(i + .5 * (j % 2) + r.uniform(-.24, .24)) / n, (j + .5 + r.uniform(-.20, .20)) / (n + 1)] for j in range(n + 1) for i in range(n)]) % 1
    d, k, Q = voronoi(P); nn = Q[..., 1, :] - Q[..., 0, :]; L = np.linalg.norm(nn, axis=-1); bord = (d[..., 1] ** 2 - d[..., 0] ** 2) / (2 * L) * n; bord = bord + (fbm(16, 4, 5) - .5) * .10
    haut = ss(.02, .30, bord) ** .7; id_ = k[..., 0]; t1, t2 = r.random(len(P))[id_], r.random(len(P))[id_]; use = fbm(8, 5, 11); h = haut * (.72 + .28 * t1) + .10 * use * haut + .05 * fbm(64, 3, 2); h = norm(h)
    base = mel(C(.34, .32, .29), C(.47, .43, .37), t2); base = mel(base, C(.29, .30, .32), ss(.7, 1, t1)); base = base * (.80 + .40 * use[..., None]) * (.94 + .12 * bruit(256, 256, 1)[..., None]); joint = 1 - ss(.03, .16, bord); base = mel(base, C(.15, .125, .085), joint); mousse = ss(.52, .70, fbm(5, 5, 31)) * (1 - ss(.10, .30, bord)); base = mel(base, C(.17, .21, .075), mousse * .8)
    sauver('paves', base, h, .86 - .22 * haut * ss(.4, .8, use) + .1 * joint, 3., .045)
def pierre():
    r = np.random.default_rng(8); hs = np.array([.13, .10, .15, .12, .11, .14, .10, .15]); hs = hs / hs.sum(); y = np.r_[0, np.cumsum(hs)]; bord = np.zeros((N, N)); id_ = np.zeros((N, N), int); m = 0; Xw = X + (fbm(6, 4, 4) - .5) * .012; Yw = Y + (fbm(6, 4, 9) - .5) * .012
    lig = np.clip(np.searchsorted(y, Yw % 1, 'right') - 1, 0, 7); dy = np.minimum((Yw % 1) - y[lig], y[lig + 1] - (Yw % 1))
    for j in range(8):
        w = r.uniform(.7, 1.5, 6 if j % 2 else 5); w /= w.sum(); x = np.r_[0, np.cumsum(w)]; of = r.random(); q = lig == j; xx = (Xw[q] + of) % 1; c = np.clip(np.searchsorted(x, xx, 'right') - 1, 0, len(w) - 1); bord[q] = np.minimum(np.minimum(xx - x[c], x[c + 1] - xx), dy[q]); id_[q] = m + c; m += len(w)
    bord = bord + (fbm(24, 4, 3) - .5) * .014; t1, t2, t3 = (r.random(m)[id_] for _ in range(3)); us = fbm(10, 6, 21, .6); haut = ss(.004, .030, bord) ** .6; gx = (t1 - .5) * X * 0; ecl = ss(.62, .78, fbm(14, 5, 77)); h = norm(haut * (.75 + .25 * t3) + .30 * us * haut - .22 * ecl * haut + .06 * fbm(90, 3, 6))
    base = mel(C(.50, .45, .37), C(.62, .57, .47), t2); base = mel(base, C(.43, .41, .39), ss(.55, 1, t1)); base = base * (.74 + .52 * us[..., None]); base = mel(base, base * C(.80, .74, .66), ecl); joint = 1 - ss(.004, .016, bord); base = mel(base, C(.30, .265, .21), joint * .8); lich = ss(.60, .74, fbm(7, 6, 41, .65)); base = mel(base, C(.36, .35, .20), lich * .45)
    sauver('pierre', base, h, .90 - .06 * haut, 3., .050)
def enduit():
    a = fbm(5, 6, 1, .55); b = tordre(fbm(14, 5, 2), (a - .5) * .1, 0 * X); r = norm(np.abs(tordre(fbm(4, 6, 12, .6), (b - .5) * .06, (a - .5) * .06) - .5)); fis = 1 - ss(.0, .022, r); fis *= ss(.45, .6, fbm(3, 3, 19)); h = norm(.6 * b + .3 * fbm(60, 4, 5) - .9 * fis)
    base = np.ones((N, N, 3)) * C(.86, .82, .73); base = base * (.86 + .26 * norm(a)[..., None]); base = mel(base, C(.62, .55, .43), ss(.60, .92, norm(fbm(3, 6, 33, .6))) * .55); base = mel(base, C(.34, .29, .22), fis * .7)
    sauver('enduit', base, h, .93, 3., .014)
def bois():
    v = np.random.default_rng(4); d = tordre(fbm(2, 4, 7, fy=24), 0 * X, (fbm(3, 3, 3) - .5) * .05); fil = fbm(3, 5, 1, .6, fy=96); fil = tordre(fil, 0 * X, (fbm(2, 3, 5, fy=6) - .5) * .07); fente = ss(.63, .74, tordre(fbm(2, 4, 17, .6, fy=48), 0 * X, (fbm(2, 3, 5, fy=6) - .5) * .07)); h = norm(.5 * fil + .35 * d - .8 * fente)
    base = mel(C(.25, .165, .10), C(.46, .33, .215), norm(fil)); base = base * (.75 + .5 * norm(d)[..., None]); base = mel(base, C(.09, .06, .04), fente * .85); base = mel(base, C(.42, .37, .31), ss(.6, .95, norm(fbm(4, 4, 23))) * .35)
    sauver('bois', base, h, .80, 2., .012, res=1024)
def planches():
    n = 7; r = np.random.default_rng(6); i = np.floor(Y * n).astype(int); f = Y * n - i; b = np.minimum(f, 1 - f); t = r.random(n)[i]; o = (r.random(n) * 7).astype(int)[i] / 7; fil = fbm(3, 5, 1, .6, fy=112); fil = map_coordinates(fil, [((Y + o) % 1) * N, ((X + o * .7) % 1) * N], order=1, mode='grid-wrap'); no = np.zeros((N, N))
    for _ in range(9): cx, cy = r.random(), (r.integers(n) + r.uniform(.3, .7)) / n; dx = np.abs(X - cx); dx = np.minimum(dx, 1 - dx); no = np.maximum(no, np.exp(-((dx / .020) ** 2 + ((Y - cy) / .011) ** 2)))
    joint = 1 - ss(.02, .06, b); clou = np.zeros((N, N))
    for j in range(n):
        for cx in (.06, .56):
            for e in (.28, .72): clou = np.maximum(clou, ss(.0058, .0042, np.hypot(X - cx, Y - (j + e) / n)))
    h = norm(ss(0, .10, b) * .8 + .25 * fil - joint * .6 - .2 * no + .25 * clou); base = mel(C(.27, .18, .11), C(.47, .33, .21), .6 * t + .4 * norm(fil)); base = mel(base, C(.13, .08, .05), no * .8); base = mel(base, C(.05, .035, .025), joint * .9); base = mel(base, C(.13, .12, .12), clou)
    sauver('planches', base, h, .80 - .35 * clou, 2., .018, metal=clou * .8)
def tuiles():
    n, m = 12, 10; r = np.random.default_rng(9); h = np.full((N, N), -9.); col = np.zeros((N, N, 3)); jo = np.zeros((N, N)); T = r.random((m, n, 3))
    for j in range(m + 1, -3, -1):
        x = X * n + .5 * (j % 2); i = np.floor(x).astype(int); f = x - i; v = (Y * m - j); jj = j % m; t = T[jj, i % n]; bas = 1.62 - .34 * np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)); bas = 1.02 + .46 * np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)) ** 1.1 + (t[..., 0] - .5) * .14; ok = (v > 0) & (v < bas) & (np.abs(f - .5) < .478); hh = .25 + .55 * (v / 1.5) + .16 * (1 - (2 * f - 1) ** 2) + .12 * (t[..., 1] - .5); hh = np.where(ok, hh, -9); q = ok & (v > 0) & ((v > .5) | (h < -1)) & (hh > h)
        h = np.where(q, hh, h); c = mel(C(.40, .165, .095), C(.52, .25, .145), t[..., 2]); c = mel(c, C(.27, .145, .11), ss(.72, 1, t[..., 1])); col[q] = c[q]; jo = np.where(q, ss(.10, .0, bas - v) + ss(.06, .0, np.minimum(f, 1 - f)), jo)
    h = np.where(h < -1, 0, h); us = fbm(9, 6, 14, .6); col = col * (.70 + .6 * us[..., None]); col = col * (1 - .35 * np.clip(jo, 0, 1)[..., None]); mo = ss(.56, .74, fbm(5, 6, 61, .6)); col = mel(col, C(.20, .21, .08), mo * .55); sauver('tuiles', col, norm(h + .08 * us), .84 + .1 * mo, 2., .050)
def terre():
    r = np.random.default_rng(12); a = fbm(4, 6, 3, .55); P = r.random((420, 2)); d, k, _ = voronoi(P, 1); R = (.006 + .015 * r.random(420) ** 3)[k[..., 0]]; ga = np.sqrt(np.clip(1 - (d[..., 0] / R) ** 2, 0, 1)) * (r.random(420) < .75)[k[..., 0]]; t = r.random(420)[k[..., 0]]; fin = fbm(40, 5, 8, .6); h = norm(.55 * a + .28 * fin + .55 * ga * (R / .02)); base = mel(C(.255, .185, .115), C(.42, .325, .215), norm(.6 * a + .4 * fin)); base = mel(base, mel(C(.36, .33, .29), C(.52, .48, .41), t), ss(.1, .5, ga)); sauver('terre', base, h, .95 - .12 * ga, 4., .060)
def herbe():
    a = fbm(5, 6, 2, .55); im = Image.new('RGB', (N, N), (56, 64, 24)); D = ImageDraw.Draw(im); r = np.random.default_rng(5)
    for q in range(26000):
        x, y, l, an = r.random() * N, r.random() * N, r.uniform(14, 38), r.normal(-math.pi / 2, .7); t = q / 26000; c = C(52, 66, 20) * (1 - t) + C(112, 124, 48) * t + r.normal(0, 9, 3) + (C(48, 26, 4) if r.random() < .12 else 0); c = tuple(int(np.clip(v, 0, 255)) for v in c)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -40 < x + ox < N + 40 and -40 < y + oy < N + 40: D.line([(x + ox, y + oy), (x + ox + math.cos(an) * l, y + oy + math.sin(an) * l)], fill=c, width=2)
    b = np.asarray(im, float) / 255; lum = b.mean(-1); h = norm(flou(lum, 1.) + .5 * a); base = b * (.70 + .5 * norm(a)[..., None]); base = mel(base, C(.27, .215, .12), ss(.66, .9, norm(fbm(6, 5, 44))) * .5); sauver('herbe', base, h, .95, 3., .055, q=(80, 80, 70))
def roche():
    a = fbm(4, 7, 6, .55); b = np.abs(tordre(fbm(5, 6, 16, .55), (a - .5) * .16, (a - .5) * .10) - .5); cr = ss(0, .05, b); st = tordre(fbm(3, 5, 26, .6, fy=18), 0 * X, (a - .5) * .25); h = norm(.55 * a + .32 * cr + .30 * st + .08 * fbm(70, 3, 9)); base = mel(C(.27, .26, .245), C(.52, .49, .44), h); base = mel(base, C(.40, .35, .27), ss(.55, .9, norm(st)) * .5); base = mel(base, C(.23, .27, .10), ss(.60, .82, norm(fbm(6, 6, 51, .6))) * .6); sauver('roche', base, h, .92, 4., .16)
def ecorce():
    a = tordre(np.abs(fbm(10, 5, 5, .55, fy=3) - .5), (fbm(4, 4, 2) - .5) * .10, 0 * X); h = norm(ss(0, .11, a) + .35 * fbm(30, 4, 8, fy=12)); base = mel(C(.085, .062, .045), C(.33, .265, .20), h); base = mel(base, C(.22, .25, .10), ss(.62, .85, norm(fbm(4, 5, 14))) * .6); sauver('ecorce', base, h, .93, 1.4, .040, res=512)
def toile():
    f = 128; tr = np.sin(X * f * 2 * np.pi) * .5 + .5; ch = np.sin(Y * f * 2 * np.pi) * .5 + .5; da = ((np.floor(X * f * 2) + np.floor(Y * f * 2)) % 2); pl = fbm(4, 4, 3, fy=2); h = norm(.35 * (tr * da + ch * (1 - da)) + pl); base = np.ones((N, N, 3)) * .86; base = base * (.80 + .28 * norm(pl)[..., None]) * (.93 + .1 * (tr * da + ch * (1 - da))[..., None]); base = mel(base, C(.55, .47, .36), ss(.6, .95, norm(fbm(5, 5, 8))) * .4); sauver('toile', base, h, .92, 1.5, .010, res=512)
def verre():
    """Fenêtre à losanges sertis de plomb. Un carreau d'image = une fenêtre."""
    u, v = X * 6, Y * 8; a, b = (u + v) % 1, (u - v) % 1; d = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)); pb = 1 - ss(.035, .06, d); id_ = (np.floor(u + v) * 13 + np.floor(u - v) * 7).astype(int) % 97; r = np.random.default_rng(2); t = r.random(97)[id_]; h = norm(pb * .8 + t * .15 + .1 * fbm(12, 3, 4)); g = np.exp(-(((X - .5) / .42) ** 2 + ((Y - .62) / .5) ** 2)); base = mel(C(.75, .42, .13), C(1., .74, .36), t) * (.35 + .75 * g[..., None]); base = mel(base, C(.04, .04, .045), pb); sauver('verre', base, h, .16 + .5 * pb, 1., .006, ao=.3, metal=pb * .3, res=512)
def marbre():
    """Pierre de taille lisse, pour les encadrements, la fontaine et les marches."""
    a = fbm(5, 6, 71, .55); pi = ss(.70, .80, fbm(48, 3, 72)); h = norm(.5 * a - .5 * pi + .2 * fbm(80, 3, 73)); base = mel(C(.50, .465, .40), C(.66, .62, .54), norm(a)); base = mel(base, C(.36, .31, .24), pi * .6 + ss(.62, .9, norm(fbm(3, 5, 75))) * .3); sauver('taille', base, h, .84, 2., .012, res=512)

# ------------------------------------------------------------------ feuillages (avec transparence)
def feuillage():
    """Atlas 2 x 2 : rameau de feuillu, rameau de sapin, fougère et lierre."""
    S = 1024; K = 2; im = Image.new('RGBA', (S * K, S * K), (0, 0, 0, 0)); r = np.random.default_rng(21); H = S * K // 2
    def feuille(D, x, y, l, an, c, lar=.36):
        ca, sa = math.cos(an), math.sin(an); t = np.linspace(0, 1, 9); w = np.sin(np.pi * t ** .8) * l * lar; q = [(x + ca * l * a - sa * b, y + sa * l * a + ca * b) for a, b in zip(t, w)]; q2 = [(x + ca * l * a + sa * b, y + sa * l * a - ca * b) for a, b in zip(t, w)]; f = lambda k: tuple(int(np.clip(v * k, 0, 255)) for v in c) + (255,); D.polygon(q + q2[::-1], fill=f(1)); D.polygon(q + [(x, y)], fill=f(.84)); D.line([(x, y), (x + ca * l * .9, y + sa * l * .9)], fill=f(1.25), width=2 * K)
    def rameau(ox, oy, fn): t = Image.new('RGBA', (H, H), (0, 0, 0, 0)); fn(ImageDraw.Draw(t), H); im.paste(t, (ox * H, oy * H))
    def feuillu(D, h):
        for q in range(190):
            t = q / 190; an = r.uniform(0, 2 * math.pi); d = (r.random() ** .6) * h * .40; x, y = h / 2 + math.cos(an) * d, h / 2 + math.sin(an) * d; c = (C(38, 58, 14) * (1 - t) + C(104, 124, 38) * t) * r.uniform(.85, 1.15) + (C(46, 22, -6) if r.random() < .10 else 0); feuille(D, x, y, r.uniform(.085, .135) * h, an + r.normal(0, .8), c, .30)
    def sapin(D, h):
        def branche(x, y, an, L, k):
            n = int(L / (3.4 * K)); 
            for i in range(n):
                t = i / n; px, py = x + math.cos(an) * L * t, y + math.sin(an) * L * t
                for sg in (-1, 1): a2 = an + sg * r.uniform(.7, 1.05); l = (.060 + .02 * r.random()) * h * (1 - .6 * t); c = C(26, 46, 22) * r.uniform(.7, 1.5) + C(14, 16, 2) * t; D.line([(px, py), (px + math.cos(a2) * l, py + math.sin(a2) * l)], fill=tuple(int(v) for v in np.clip(c, 0, 255)) + (255,), width=2 * K)
            D.line([(x, y), (x + math.cos(an) * L, y + math.sin(an) * L)], fill=(60, 42, 26, 255), width=int((3 if k else 5) * K))
            if k: return
            for i in range(1, 9): t = i / 9.; [branche(x + math.cos(an) * L * t, y + math.sin(an) * L * t, an + sg * r.uniform(.6, .85), L * .52 * (1 - t * .75), 1) for sg in (-1, 1)]
        branche(h * .5, h * .97, -math.pi / 2, h * .92, 0)
    def fougere(D, h):
        for q in range(9):
            a0 = -math.pi / 2 + (q - 4) * .27 + r.normal(0, .05); L = h * r.uniform(.70, .92) * (1 - .05 * abs(q - 4)); x, y = h * .5, h * .98; n = 26; c = C(50, 74, 22) * r.uniform(.8, 1.3); a = a0
            for i in range(n):
                t = i / n; a += (q - 4) * .008 + .002; x += math.cos(a) * L / n; y += math.sin(a) * L / n; l = h * .115 * math.sin(math.pi * (t * .92 + .06)) ** .8 * (1 - .4 * t)
                for sg in (-1, 1): feuille(D, x, y, l, a + sg * 1.15, c * r.uniform(.85, 1.15), .16)
    def lierre(D, h):
        for q in range(230): x, y = r.random() * h, r.random() * h; t = q / 230; x = np.clip(x, h * .06, h * .94); y = np.clip(y, h * .06, h * .94); c = C(28, 46, 16) * (1 - t) + C(74, 98, 36) * t; [feuille(D, x, y, h * r.uniform(.05, .075), math.pi / 2 + dx + r.normal(0, .2), c, .40) for dx in (-.9, 0, .9)]
    rameau(0, 0, feuillu); rameau(1, 0, sapin); rameau(0, 1, fougere); rameau(1, 1, lierre); im = im.resize((S, S), Image.LANCZOS); a = np.asarray(im, float); al = a[..., 3:] / 255; c = a[..., :3] * al; w = al.copy()
    for s in (2, 6, 18): c2 = np.stack([gaussian_filter(c[..., i], s) for i in range(3)], -1); w2 = gaussian_filter(w[..., 0], s)[..., None]; c = np.where(al > .5, a[..., :3], c2 / np.maximum(w2, 1e-3)) * np.maximum(al, .999 * (w2 > .003)); w = np.maximum(al, (w2 > .003) * 1.)
    c = np.where(w > 0, c, [50, 62, 24]); Image.fromarray(np.concatenate([np.clip(c, 0, 255), a[..., 3:]], -1).astype(np.uint8)).save(f'{SORTIE}/feuilles.webp', quality=86, method=6, exact=True); print('feuilles', os.path.getsize(f'{SORTIE}/feuilles.webp') // 1024, 'Ko')
def banniere():
    """Bannière du seigneur : une tour noire sur champ rouge, bordure d'or."""
    w, h = 256, 640; K = 4; im = Image.new('RGBA', (w * K, h * K), (0, 0, 0, 0)); D = ImageDraw.Draw(im); q = lambda *p: [(x * K, y * K) for x, y in p]; D.polygon(q((0, 0), (w, 0), (w, h - 70), (w / 2, h - 4), (0, h - 70)), fill=(196, 150, 58, 255)); D.polygon(q((12, 10), (w - 12, 10), (w - 12, h - 77), (w / 2, h - 19), (12, h - 77)), fill=(118, 16, 20, 255)); D.polygon(q((20, 18), (w - 20, 18), (w - 20, h - 82), (w / 2, h - 28), (20, h - 82)), fill=(134, 20, 24, 255)); n = (22, 18, 20, 255); D.rectangle(q((86, 220), (170, 400)), fill=n)
    for i in range(4): D.rectangle(q((76 + i * 28, 176), (94 + i * 28, 206)), fill=n)
    D.rectangle(q((76, 200), (178, 224)), fill=n); D.polygon(q((86, 400), (170, 400), (184, 426), (72, 426)), fill=n); D.pieslice(q((110, 330), (146, 380)), 180, 360, fill=(196, 150, 58, 255)); D.rectangle(q((110, 354), (146, 426)), fill=(196, 150, 58, 255)); D.rectangle(q((122, 250), (134, 290)), fill=(196, 150, 58, 255))
    for y in (110, 480): D.polygon(q((128, y - 26), (150, y), (128, y + 26), (106, y)), fill=(196, 150, 58, 255))
    im = im.resize((w, h), Image.LANCZOS); a = np.asarray(im, float); yy, xx = np.mgrid[0:h, 0:w]; r = np.random.default_rng(3); g = gaussian_filter(r.random((h, w)), 6); g = (g - g.min()) / (g.max() - g.min()); a[..., :3] *= (.72 + .4 * g + .06 * ((xx + yy) % 2))[..., None]; Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{SORTIE}/banniere.webp', quality=86, method=6)
COUCHES = ['paves', 'pierre', 'enduit', 'bois', 'planches', 'tuiles', 'terre', 'herbe', 'roche', 'ecorce', 'toile', 'verre', 'taille']
if __name__ == '__main__':
    noms = sys.argv[2:] or [paves, pierre, enduit, bois, planches, tuiles, terre, herbe, roche, ecorce, toile, verre, marbre, feuillage, banniere]
    for f in noms: (globals()[f] if isinstance(f, str) else f)()
