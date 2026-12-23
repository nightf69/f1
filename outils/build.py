"""Fabrique un personnage complet : python build.py heros|brigand|archer|colosse|chef   (variables MH_DATA, MPFB_TEX, OUT)"""
import os, sys, math, json, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from mathutils import Vector
import mh, geo, matieres
from mailles import *
from vetements import *
from geo import ss, g, unit, win
import persos
NAME = sys.argv[1]; OUT = os.environ['OUT']; T0 = time.time(); D = persos.PERSOS[NAME]
log = lambda *a: print(f'[{NAME} {time.time()-T0:5.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S2 = (('L', 1, 'l'), ('R', -1, 'r'))

class Ctx: pass
C = Ctx(); C.nom = NAME; v, vt, F = mh.load_base(); D['corps'](v); v *= .1; SK, W = mh.skeleton(v); lowy = v[:13380, 1].min(); v[:, 1] -= lowy
J = {b: (a - [0, lowy, 0], c - [0, lowy, 0], p) for b, (a, c, p) in SK.items()}; jt = lambda n: v[sorted({c[0] for f in F[n] for c in f})].mean(0)

v_lisse = v.copy()                                                          # sans oreilles : la capuche se pose dessus
for s, sg, c_ in S2:
    ids = np.array(sorted({int(l.split()[0]) for l in open(f'{mh.T}ears/{c_}-ear-scale-incr.target') if l.strip() and l[0] != '#'})); P = v[ids]; a0 = (P[:, 0] * sg).min(); v_lisse[ids, 0] = sg * (a0 + (P[:, 0] * sg - a0) * .25)
# ---------- oreilles d'elfe : la moitié haute s'étire vers l'arrière et le dehors
if D.get('elfe'):
    for s, sg, c_ in S2:
        ids = np.array(sorted({int(l.split()[0]) for l in open(f'{mh.T}ears/{c_}-ear-scale-incr.target') if l.strip() and l[0] != '#'})); P = v[ids]; top, bot = P[:, 1].max(), P[:, 1].min(); att = P[:, 0] * sg; k = ss(.30, 1, (P[:, 1] - bot) / (top - bot)); out = ss(att.min() + .002, att.min() + .016, att)
        ax = np.array([sg * .66, .20, -.62]); ax = unit(ax) * D['elfe']; tip = (k ** 1.7) * out; Q = P + tip[:, None] * ax; r = tip / tip.max(); c = Q[r > .8].mean(0) - unit(ax) * D['elfe'] * .8; h = (Q - c) @ unit(ax); L = c + h[:, None] * unit(ax); s_ = (np.clip(r, 0, 1) ** .5 * .90)[:, None]; v[ids] = Q * (1 - s_) + L * s_

# ---------- doigts : axes de fermeture, et poings fermés pour ceux qui n'ouvrent jamais la main
DOIGTS = {}
for s, sg, c_ in S2:
    a, b = J[f'finger3-1.{s}'][0], J[f'finger3-3.{s}'][1]; lat = J[f'finger2-1.{s}'][0] - J[f'finger5-1.{s}'][0]; dirm = J[f'finger3-2.{s}'][0] - a; h = unit(lat - unit(dirm) * (lat @ unit(dirm))); cou = b - a - unit(dirm) * ((b - a) @ unit(dirm)); n = np.cross(h, unit(dirm)); h = h if n @ cou > 0 else -h; DOIGTS[s] = {}
    for f in range(1, 6):
        for k in range(1, 4):
            if f > 1: d = J[f'finger{f}-2.{s}'][0] - J[f'finger{f}-1.{s}'][0]; hh = unit(h - unit(d) * (h @ unit(d)))
            else: d = J[f'finger1-2.{s}'][0] - J[f'finger1-1.{s}'][0]; pa = unit(cou); hh = unit(np.cross(unit(d), pa + unit(dirm) * .15 - unit(lat) * .55))
            DOIGTS[s][f'finger{f}-{k}'] = hh
POING = {1: (.35, .75, .85), 2: (1.35, 1.75, 1.0), 3: (1.42, 1.75, 1.0), 4: (1.46, 1.75, 1.0), 5: (1.50, 1.72, 1.0)}
def rot(ax, a): x, y, z = ax; c, s = math.cos(a), math.sin(a); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def fermer(q, amt=1.):
    """Ferme les poings du maillage de base (déformation par les os des doigts)."""
    q = q.copy(); add = np.zeros_like(q); tot = np.zeros(len(q))
    for s, sg, c_ in S2:
        for f in range(1, 6):
            R, p = np.eye(3), J[f'finger{f}-1.{s}'][0].copy(); o0 = p
            for k in range(1, 4):
                o = J[f'finger{f}-{k}.{s}'][0]; p = p + R @ (o - o0); o0 = o; R = R @ rot(DOIGTS[s][f'finger{f}-{k}'], POING[f][k - 1] * amt)
                for i, w in W[f'finger{f}-{k}.{s}']: add[i] += w * (p + R @ (q[i] - o)); tot[i] += w
    m = tot > 0; q[m] = q[m] * (1 - tot[m, None]) + add[m]; return q
if D.get('poings', True): v = fermer(v)

# ---------- squelette réduit
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'head', 'jaw', 'eye.L', 'eye.R']
for s in '.L', '.R': KEEP += [b + s for b in ('clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe1-1', 'orbicularis03', 'orbicularis04')]
if not D.get('poings', True): KEEP += [f'finger{f}-{k}.{s}' for s in 'LR' for f in range(1, 6) for k in range(1, 4)]
par = {b: x[2] for b, x in J.items()}
def up(b):
    while b not in KEEP: b = par[b]
    return b
WG = {k: {} for k in KEEP}
for b, l in W.items():
    d = WG['toe1-1' + b[-2:] if b.startswith('toe') else up(b)]
    for i, w in l: d[i] = d.get(i, 0) + w
def piece(name, faces, uv=False, groups=None, v_=None):
    if isinstance(faces, str): faces = F[faces]
    ids = sorted({c[0] for f in faces for c in f}); m = {a: i for i, a in enumerate(ids)}; ob = maille(name, (v if v_ is None else v_)[ids], [[m[c[0]] for c in f] for f in faces]); me = ob.data
    if uv: l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', vt[[c[1] for f in faces for c in f]].ravel())
    for k, d in {**WG, **(groups or {})}.items():
        vg = ob.vertex_groups.new(name=k)
        for i, w in d.items():
            if i in m and w > .001: vg.add([m[i]], w, 'REPLACE')
    return ob
C.v, C.F, C.J, C.piece = v, F, J, piece

# ---------- corps
SF = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cuir-chevelu.json'))); body = piece('corps', 'body', uv=True); mod(body, 'SUBSURF', levels=1, render_levels=1)
arm2 = poids(body, BRAS); tete0 = poids(body, ['head', 'jaw', 'neck02']); p, n = co(body), nr(body)
if D.get('muscles'): setco(body, p + n * geo.sculpt(p, n, J, arm2, amp=D['muscles'])[:, None]); adoucir(body, .35, 1, 1 - ss(.02, .1, tete0))
if D.get('sculpter'): D['sculpter'](C, body)
p, n = co(body), nr(body); E = {s: jt(f'joint-{s}-eye') for s in 'lr'}; ex, ey, ez = E['l']; head = poids(body, ['head', 'jaw', 'neck02', 'orbicularis03.L', 'orbicularis03.R', 'orbicularis04.L', 'orbicularis04.R'])
C.corps = body; C.col = body; C.lisse = piece('lisse', 'body', v_=v_lisse); mod(C.lisse, 'SUBSURF', levels=1, render_levels=1); C.lisse.hide_render = True; C.E = E; u = np.abs(p[:, 0]); C.taille = J['spine04'][0][1] + .018 + D.get('taille', 0); ear = (head > .5) & (np.abs(p[:, 1] - ey + .02) < .03); C.oreille = p[ear & (u > u[ear].max() - .012)][:, 2].mean(); C.derriere_tete = p[(head > .9)][:, 2].min()
tr = p[arm2 < .15]; C.devant = lambda y: tr[(np.abs(tr[:, 1] - y) < .02) & (np.abs(tr[:, 0]) < .09)][:, 2].max(); C.derriere = lambda y: tr[(np.abs(tr[:, 1] - y) < .02) & (np.abs(tr[:, 0]) < .12)][:, 2].min(); C.centre = lambda y: np.array([0, y, (C.devant(y) + C.derriere(y)) / 2])
jawp = p[(head > .5) & (u < .02) & (p[:, 1] < ey - .06) & (p[:, 2] > ez - .035)]; C.menton = jawp[:, 1].min(); hip = p[(arm2 < .05)]; C.hanches = tranches(hip, J['lowerleg01.L'][0][1] - .1, J['spine02'][0][1])
def pont(q, lo, hi, k=1.):
    """Un vêtement enjambe les creux : au-dessus de la taille, chaque tranche tend vers son enveloppe convexe."""
    r, cz = tranches(q[np.abs(q[:, 0]) < J['upperarm01.L'][0][0] + .01], lo - .01, hi + .02); an = np.arctan2(q[:, 0], q[:, 2] - cz); w = k * ss(lo - .01, lo + .06, q[:, 1]) * (1 - ss(hi - .10, hi, q[:, 1])) * (np.abs(q[:, 0]) < J['upperarm01.L'][0][0]); R = r(q[:, 1], an); q = q.copy(); q[:, 0] += w * (R * np.sin(an) - q[:, 0]); q[:, 2] += w * (cz + R * np.cos(an) - q[:, 2]); return q
C.pont = pont; C.dos = {}
for s, sg, c_ in S2:
    wr = J['wrist.' + s][0]; ax = unit(wr - J['lowerarm01.' + s][0]); th = J[f'finger2-1.{s}'][0] - J[f'finger5-1.{s}'][0]; lat = unit(th - ax * (th @ ax)); bk = np.cross(ax, lat); mid = J[f'finger3-1.{s}'][0]; C.dos[s] = bk if bk @ (J[f'finger3-3.{s}'][1] - mid) < 0 else -bk

# masques de peau
face = head * ss(-.1, .5, n[:, 2] + .5 * (p[:, 2] > ez - .05)); fr = p[head > .9][:, 2].max()
brow_y = lambda x: ey + .0165 + .0095 * ss(0, .026, x - ex + .02) - .008 * ss(.014, .036, x - ex); brow = np.exp(-((p[:, 1] - brow_y(u)) / .0042) ** 2) * ss(ex - .022, ex - .014, u) * (1 - ss(ex + .022, ex + .036, u)) * (p[:, 2] > ez - .02) * (head > .5)
from PIL import Image
LI = np.asarray(Image.open(os.environ['MPFB_TEX'] + '/mpfb_lips.jpg').convert('L'), float)[::-1] / 255; uvv = np.zeros((len(p), 2)); lu = np.zeros(len(body.data.loops) * 2); body.data.uv_layers[0].data.foreach_get('uv', lu); lv = np.zeros(len(body.data.loops), int); body.data.loops.foreach_get('vertex_index', lv); uvv[lv] = lu.reshape(-1, 2)
lips = LI[np.clip((uvv[:, 1] * 2047).astype(int), 0, 2047), np.clip((uvv[:, 0] * 2047).astype(int), 0, 2047)] * (head > .3); ly = p[(lips > .5) & (n[:, 2] > .3)][:, 1].mean(); oz = C.oreille
top = np.interp(u, [0, .010, .022, .030, .044, .056, .066, .076], [ly + .019, ly + .0195, ly + .015, ly + .006, ly + .007, ly + .022, ey - .012, ey + .004]); beard = ss(-.003, .004, top - p[:, 1]) * ss(ly - .074, ly - .052, p[:, 1]) * ss(oz + .004, oz + .018, p[:, 2]) * (poids(body, ['head', 'jaw', 'neck02', 'neck01']) > .4) * (1 - ss(.1, .4, lips)); beard *= 1 - .75 * g(u - .016, .008) * win(ly - .024, ly - .008, .003, p[:, 1])
side = ss(ey - .035, ey - .005, p[:, 1]) * (1 - ss(oz + .008, oz + .020, p[:, 2])); back = ss(ey - .085, ey - .06, p[:, 1]) * (1 - ss(oz - .028, oz - .016, p[:, 2])); crown = ss(ey + .050, ey + .062, p[:, 1] - .012 * g(u - .05, .02)) * (1 - ss(ez - .012, ez + .004, p[:, 2] + .35 * np.clip(u - .035, 0, 1) - .55 * np.clip(p[:, 1] - ey - .07, 0, .1))); hair = np.clip(np.maximum.reduce([crown, side * (u > .05), back]), 0, 1) * (head > .6); hair *= 1 - np.exp(-((p[:, 1] - ey + .008) / .036) ** 2 - ((p[:, 2] - oz) / .021) ** 2) * (u > .068)
q3 = np.c_[u, p[:, 1:]]; red = head * (np.exp(-((p - [0, ey - .034, fr - .008]) ** 2).sum(1) / .017 ** 2) + .7 * np.exp(-((q3 - [.045, ey - .034, ez + .005]) ** 2).sum(1) / .025 ** 2)); vein = np.zeros(len(p))
for s in 'LR':
    red += .8 * np.exp(-((p - J['lowerarm01.' + s][0]) ** 2).sum(1) / .045 ** 2) + .5 * np.exp(-((p - J['upperarm01.' + s][0] - [0, .04, 0]) ** 2).sum(1) / .07 ** 2); vein += poids(body, [b + '.' + s for b in ('lowerarm01', 'lowerarm02')]) + .75 * poids(body, ['upperarm02.' + s, 'upperarm01.' + s]) * ss(-.3, .5, n[:, 2])
    red += .7 * poids(body, [f'finger{f}-{k}.{s}' for f in range(1, 6) for k in (2, 3)])
nose = head * np.exp(-((p - [0, ey - .036, fr - .006]) ** 2).sum(1) / .026 ** 2)
for k, a in dict(m_red=red, m_beard=beard, m_hair=hair, m_brow=brow, m_vein=np.clip(vein, 0, 1), m_face=np.clip(face, 0, 1), m_nose=nose, m_sale=.45 + .55 * (1 - head)).items(): attr(body, k, np.clip(a, 0, 1.2))
C.ly, C.beard, C.browm, C.hairm = ly, beard, brow, hair; log('corps', len(p))

# ---------- tenue
def union(obs, name='u'):
    V, Fs, o = [], [], 0
    for ob in obs: q = co(ob); V.append(q); Fs += [[i + o for i in f.vertices] for f in ob.data.polygons]; o += len(q)
    r = maille(name, np.concatenate(V), Fs); r.hide_render = True; return r
C.union = union; parts, os_nus = D['tenue'](C); log('tenue', sum(len(o.data.polygons) for o in parts))

# ---------- cheveux, sourcils, cils
rng = np.random.default_rng(7); x, nx = co(body), nr(body); body.data.calc_loop_triangles(); tri = np.array([t.vertices[:] for t in body.data.loop_triangles]); HS = list(D['poils'](C, rng, x, nx, tri) if D.get('poils') else [])
def browdir(P): o = np.c_[np.sign(P[:, 0]) * (.55 + 14 * (np.abs(P[:, 0]) - ex + .02)), 1.0 - 34 * np.clip(np.abs(P[:, 0]) - ex + .02, 0, 1), 0 * P[:, 0]]; return unit(o)
HS.append(strands(rng, x, nx, tri, brow, D.get('sourcils', 900), lambda P: np.full(len(P), .0078), .00034, browdir, lambda P: np.full(len(P), .22), 1, .16)); LV, LN, LT, LS = [], [], [], []
for c_ in 'lr':
    for grp in (f'helper-{c_}-eyelashes-1', f'helper-{c_}-eyelashes-2'):
        ids = sorted({c[0] for f in F[grp] for c in f}); P = v[ids]; ce = E[c_]; dd = np.linalg.norm(P - ce, axis=1); near = P[dd < np.median(dd)]; near = near[np.argsort(near[:, 0])]
        if len(near) < 3: continue
        s_ = np.linspace(0, len(near) - 1, 40); Q = np.stack([np.interp(s_, range(len(near)), near[:, i]) for i in range(3)], 1) + rng.normal(0, .0002, (40, 3)); sgn = 1 if Q[:, 1].mean() > ce[1] else -1; Lc = .0088 if sgn > 0 else .0045
        for P0 in Q: d = unit(np.array([(P0[0] - ce[0]) * 28, .55 * sgn, .9])); m_ = P0 + d * Lc * .55; e_ = P0 + d * Lc + np.array([0, .0026 * sgn, 0]); si = np.array([.0002, 0, 0]); o = len(LV); LV += [P0 - si, P0 + si, m_ - si * .7, m_ + si * .7, e_]; LN += [[0, .3, 1]] * 5; LT += [(o, o + 1, o + 3), (o, o + 3, o + 2), (o + 2, o + 3, o + 4)]; LS += [.35] * 5
HS.append((np.array(LV), unit(np.array(LN)), np.array(LT), np.array(LS))); o = 0; PV, PN, PT, PS = [], [], [], []
for V, N, T, Sh in HS: PV.append(V); PN.append(N); PT.append(np.asarray(T) + o); PS.append(Sh); o += len(V)
PV, PN, PT, PS = map(np.concatenate, (PV, PN, PT, PS)); hr = maille('poils', PV, PT.tolist()); attr(hr, '_SHADE', PS); habiller(hr, body, 0); hr.data.normals_split_custom_set_from_vertices([tuple(k) for k in B(PN)]); log('poils', len(PT))

# ---------- peau cachée
dead = np.ones(len(x), bool); dead &= ~os_nus(C, x, body); peau_n = (~dead).sum(); tuer(body, dead); log('peau visible', peau_n)
if D.get('tris'): seuil(body, D['tris'][0])

# ---------- yeux
eyes = []
for s, sg, c_ in S2:
    ids = sorted({c[0] for f in F[f'helper-{c_}-eye'] for c in f}); P = v[ids]; ce = (P.min(0) + P.max(0)) / 2; R = (P[:, 0].max() - P[:, 0].min()) / 2 * .985; N1, N2 = 14, 24; V, UV_, Fs = [], [], []
    for i in range(N1 + 1):
        ph = math.pi * (i / N1) ** 1.3
        for j in range(N2): a = 2 * math.pi * j / N2; bulge = 1 + .055 * math.exp(-(ph / .36) ** 2); V.append(ce + R * bulge * np.array([math.sin(ph) * math.cos(a), math.sin(ph) * math.sin(a), math.cos(ph)])); UV_.append((.5 + .5 * ph / math.pi * math.cos(a), .5 + .5 * ph / math.pi * math.sin(a)))
    for i in range(N1):
        for j in range(N2): k, l = i * N2 + j, i * N2 + (j + 1) % N2; Fs.append((k, k + N2, l + N2, l))
    e = maille('oeil' + s, V, Fs, 'eye.' + s); l = e.data.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.array([UV_[i] for f in Fs for i in f]).ravel()); eyes.append(e)

# ---------- équipement en un seul maillage, une seule texture
gear = parts[0]; sel(gear)
for q_ in parts:
    for a in ('g_mat', 'g_bord', 'g_long', 'g_u', 'g_v', '_LOOSE'):
        if a not in q_.data.attributes: attr(q_, a, 9. if a == 'g_bord' else 0.)
    q_.select_set(True)
bpy.context.view_layer.objects.active = gear; bpy.ops.object.join(); gear.name = 'tenue'
if D.get('tris'): seuil(gear, D['tris'][1]); sel(gear)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0016); bpy.ops.object.mode_set(mode='OBJECT')
if 'UVMap' not in gear.data.uv_layers: gear.data.uv_layers[0].name = 'UVMap'
tris = lambda o: sum(len(f.vertices) - 2 for f in o.data.polygons); log('tenue cousue', tris(gear), 'triangles')

# ---------- armature
ad = bpy.data.armatures.new('sq'); ar = bpy.data.objects.new('squelette', ad); sc().collection.objects.link(ar); sel(ar); bpy.ops.object.mode_set(mode='EDIT'); eb = {}
for k in KEEP:
    a, c, _ = J[k]; e = ad.edit_bones.new(k); e.head = B(a[None])[0]; e.tail = B(c[None])[0]; eb[k] = e
    if e.length < .004: e.tail = e.head + Vector((0, 0, .02))
for k in KEEP:
    if par[k]: eb[k].parent = eb[up(par[k])]
bpy.ops.object.mode_set(mode='OBJECT')
for o_ in [body, gear, hr] + eyes:
    sel(o_)
    if len(o_.vertex_groups) > 1: bpy.ops.object.vertex_group_limit_total(limit=4); bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    m = o_.modifiers.new('sq', 'ARMATURE'); m.object = ar; o_.parent = ar
matieres.peau(body, D['peau'], os.environ['MPFB_TEX']); matieres.tenue(gear, D['couleurs']); matieres.poils(hr, D['peau']['hair']); matieres.oeil(eyes, *D['iris'], OUT, NAME)
for o_ in list(bpy.data.objects):
    if o_ not in [body, gear, hr, ar] + eyes: bpy.data.objects.remove(o_)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{NAME}.blend'); L3 = lambda a: list(map(float, a))
json.dump({'height': float(x[:, 1].max()), 'eye': L3(E['l']), 'back': {s: L3(C.dos[s]) for s in 'LR'}, 'parent': {k: (up(par[k]) if par[k] else None) for k in KEEP}, 'waist': float(C.taille), 'joints': {k: [L3(J[k][0]), L3(J[k][1])] for k in KEEP}, 'doigts': None if D.get('poings', True) else {s: {k: L3(a) for k, a in DOIGTS[s].items()} for s in 'LR'}, 'poing': POING, **getattr(C, 'extra', {})}, open(f'{OUT}/{NAME}.json', 'w'))
log('enregistré', dict(corps=tris(body), tenue=tris(gear), poils=tris(hr)))
