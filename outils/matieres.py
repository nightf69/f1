"""Matières procédurales (peau, tenue, yeux, poils) en nœuds Cycles, prêtes à cuire : couleur, occlusion/rugosité/métal, relief."""
import bpy, math, numpy as np
from vetements import *
class X:                                                     # petite algèbre sur les nœuds
    t = None
    def __init__(s, k): s.k = k
    @staticmethod
    def w(a): return a.k if isinstance(a, X) else a
    @classmethod
    def m(c, op, *a, clamp=False):
        n = c.t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, x in enumerate(a):
            x = c.w(x)
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: c.t.links.new(x, n.inputs[i])
        return X(n.outputs[0])
    def __add__(s, o): return X.m('ADD', s, o)
    __radd__ = __add__
    def __sub__(s, o): return X.m('SUBTRACT', s, o)
    def __rsub__(s, o): return X.m('SUBTRACT', o, s)
    def __mul__(s, o): return X.m('MULTIPLY', s, o)
    __rmul__ = __mul__
    def __truediv__(s, o): return X.m('DIVIDE', s, o)
    def sat(s): return X.m('ADD', s, 0, clamp=True)
    def abs(s): return X.m('ABSOLUTE', s)
    def pow(s, e): return X.m('POWER', s, e)
    def max(s, o): return X.m('MAXIMUM', s, o)
    def min(s, o): return X.m('MINIMUM', s, o)
    def sin(s): return X.m('SINE', s)
    def ss(s, a, b):
        n = X.t.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; X.t.links.new(s.k, n.inputs[0]); n.inputs[1].default_value = a; n.inputs[2].default_value = b; return X(n.outputs[0])
def at(n): a = X.t.nodes.new('ShaderNodeAttribute'); a.attribute_name = n; return X(a.outputs['Fac'])
def pos(scale=(1, 1, 1)):
    g_ = X.t.nodes.new('ShaderNodeNewGeometry')
    if scale == (1, 1, 1): return g_.outputs['Position']
    m = X.t.nodes.new('ShaderNodeVectorMath'); m.operation = 'MULTIPLY'; X.t.links.new(g_.outputs['Position'], m.inputs[0]); m.inputs[1].default_value = scale; return m.outputs[0]
def noise(sc_, det=3, rough=.55, p=None, dist=0.):
    n = X.t.nodes.new('ShaderNodeTexNoise'); X.t.links.new(p or pos(), n.inputs['Vector']); n.inputs['Scale'].default_value = sc_; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist; return X(n.outputs[0])
def voro(sc_, feat='F1', p=None, rnd=1.):
    n = X.t.nodes.new('ShaderNodeTexVoronoi'); n.feature = feat; X.t.links.new(p or pos(), n.inputs['Vector']); n.inputs['Scale'].default_value = sc_; n.inputs['Randomness'].default_value = rnd; return X(n.outputs['Distance'])
def tex(path):
    n = X.t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True); n.image.colorspace_settings.name = 'Non-Color'; return X(n.outputs['Color'])
def ao(d, local=False):
    n = X.t.nodes.new('ShaderNodeAmbientOcclusion'); n.inputs['Distance'].default_value = d; n.samples = 12; n.only_local = local; return X(n.outputs['AO'])
def mix(a, b, f, mode='MIX'):
    n = X.t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.inputs[0].default_value = 1
    if isinstance(f, X): X.t.links.new(f.k, n.inputs[0])
    else: n.inputs[0].default_value = f
    for i, c in ((6, a), (7, b)):
        if isinstance(c, X): X.t.links.new(c.k, n.inputs[i])
        else: n.inputs[i].default_value = (*c, 1)
    return X(n.outputs[2])
def debut(name): m = bpy.data.materials.new(name); m.use_nodes = True; X.t = m.node_tree; return m
def fin(m, col, rough, height, occ, metal):
    """Range les sorties pour la cuisson : couleur, AO/rugosité/métal, relief."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; L = nt.links.new
    L(col.k, b.inputs['Base Color']); L(X.w(rough), b.inputs['Roughness'])
    if isinstance(metal, X): L(metal.k, b.inputs['Metallic'])
    else: b.inputs['Metallic'].default_value = metal
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = 1; bp.inputs['Strength'].default_value = 1; L(height.k, bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    e = nt.nodes.new('ShaderNodeEmission'); e.name = 'E_col'; L(col.k, e.inputs[0]); c = nt.nodes.new('ShaderNodeCombineColor'); f = nt.nodes.new('ShaderNodeEmission'); f.name = 'E_orm'; L(c.outputs[0], f.inputs[0])
    for i, s in enumerate((occ, rough, metal)):
        if isinstance(s, X): L(s.k, c.inputs[i])
        else: c.inputs[i].default_value = s

def peau(body, c, T):
    m = debut('peau'); red, beard, hair, brow, vein, face, nose, dirt = [at('m_' + k) for k in 'red beard hair brow vein face nose sale'.split()]; mul = lambda a, b: tuple(x * y for x, y in zip(a, b))
    lip = tex(T + '/mpfb_lips.jpg'); areo = tex(T + '/mpfb_aureolae.jpg'); lid = tex(T + '/mpfb_eyelids.jpg'); ear = tex(T + '/mpfb_ears.jpg')
    col = mix(c['base'], c['dark'], (noise(7, 4) - .38) * .9); col = mix(col, c['red'], ((noise(26, 5, .6) - .47) * 1.5).sat() * .45); col = mix(col, c['red'], (red * c.get('rouge', .55) + ear * .35 + lid * .25).sat()); col = mix(col, mul(c['base'], (.62, .62, .62)), voro(95).ss(.16, .05) * noise(16, 2).ss(.56, .70) * c.get('taches', .6)); col = mix(col, (.045, .020, .012), voro(19).ss(.062, .036) * noise(5, 1).ss(.52, .6) * c.get('taches', .6))
    ridge = (1 - (noise(17, 2, .5, dist=.6) - .5).abs() * 13).sat(); vn = ridge * vein * noise(6, 1).ss(.40, .60); col = mix(col, mul(c['base'], (.70, .84, 1.02)), vn * .30); fol = voro(1150, rnd=.9).ss(.50, .22); fol2 = noise(700, 2)
    col = mix(col, tuple(.55 * a + .45 * b * k for a, b, k in zip(c['hair'], c['base'], (.28, .32, .42))), beard * c['beard'] * (.50 + fol * .5)); col = mix(col, c['hair'], (hair * (.70 + fol2 * .35)).sat() * c.get('crane', .5)); col = mix(col, c.get('sourcil', c['hair']), (brow * c['brow'] * (.35 + fol2)).sat())
    lipn = noise(900, 3, .6, pos((1, 1, .22))); col = mix(col, c['lip'], lip * (.55 + lipn * .5)); col = mix(col, mul(c['lip'], (.45, .45, .45)), areo * .75); cav = ao(.012, True); wide = ao(.10); col = mix(col, mul(c['dark'], (.62, .42, .38)), (1 - cav) * .85); sale = (dirt * noise(13, 5, .7).ss(.42, .66)).sat(); col = mix(col, (.050, .036, .026), sale * c.get('crasse', .0))
    pores = voro(1000); skn = noise(420, 4, .62); wr = noise(150, 5, .6, pos((1, 1, 2.2))); ht = pores.ss(0, .55) * (.00007 + .00016 * nose + .00009 * face) + skn * .00026 + wr * .00045 + vn.ss(.15, .9) * .00105 + lipn * lip * .0006 + fol * beard * .00012 + noise(46, 3) * .0009; ro = .50 + (skn - .5) * .30 + (wr - .5) * .15 - nose * .10 - lip * .12 + beard * .08 + hair * .22 - (noise(9, 3) - .5) * .22 + sale * .2
    fin(m, col, ro.sat(), ht, (cav * .45 + wide * .55), 0.); body.data.materials.clear(); body.data.materials.append(m)

def tenue(gear, q):
    """q : une couleur (linéaire) par matière, plus 'broderie'. Les matières non portées sont sautées."""
    m = debut('tenue'); k = at('g_mat'); use = sorted({int(round(x)) for x in np.unique(lire(gear, 'g_mat'))}); is_ = {i: X.m('COMPARE', k, float(i), .45) for i in use}; bord, lg, gu, gv = at('g_bord'), at('g_long'), at('g_u'), at('g_v'); P = pos(); sep = X.t.nodes.new('ShaderNodeSeparateXYZ'); X.t.links.new(P, sep.inputs[0]); x, y, z = (X(o) for o in sep.outputs)
    z0 = lambda a, f: tuple(min(1, v * f) for v in a); weave = (z * 2300).sin() * (x * 2300 + y * 2300).sin(); chev = (z * 1500 + x * 1100 + ((x * 700).sin() * 1.3)).sin(); fine = noise(900, 2); laine = noise(520, 3, .7); cuir = voro(430, 'DISTANCE_TO_EDGE').ss(0, .16); creux = noise(38, 5, .62, dist=.8); tache = noise(6, 4, .6); usure = noise(24, 5, .65); cav = ao(.012); wide = ao(.10); arete = (1 - ao(.010, True))
    # galon brodé : deux tresses entrelacées entre deux filets
    v = (bord - .0165) / .0085; ph = lg * 175; t1 = (v - ph.sin() * .62).abs().ss(.34, .20); t2 = (v + ph.sin() * .62).abs().ss(.34, .20); perle = ((v * v) + ((ph * 1.0).sin() * 0 + (ph + 0).sin().abs() * 2.2).pow(2)).ss(.10, .03); filet = ((bord - .0045).abs().ss(.0022, .0014)).max((bord - .0285).abs().ss(.0020, .0012)); galon = t1.max(t2).max(perle).max(filet); zone = bord.ss(.0315, .0305)
    C_, R_, H_, M_ = [], [], [], []
    def pose(i, col, ro, ht, me=0.): C_.append((i, col)); R_.append((i, ro)); H_.append((i, ht)); M_.append((i, me))
    or_ = q.get('broderie', (.55, .36, .10))
    for i in use:
        c = q[i]
        if i in (LIN, TOILE, BANDE):
            cc = mix(z0(c, .72), z0(c, 1.12), tache); cc = mix(cc, z0(c, .45), usure.ss(.58, .80) * q.get('sale', .3)); pose(i, cc, .86 + (laine - .5) * .1, weave * .00010 + noise(70, 4) * .0010 + laine * .0002 + ((z * 330 + noise(9, 2) * 9).sin() * .0007 if i == BANDE else 0 * laine))
        elif i in (TUNIQUE, CAPE):
            cc = mix(z0(c, .66), z0(c, 1.22), tache); cc = mix(cc, z0(c, 1.45), laine.ss(.55, .85) * .35); cc = mix(cc, z0(c, .42), usure.ss(.60, .82) * q.get('sale', .3))
            if q.get('galon', True): cc = mix(cc, z0(q.get('fond', c), .62), zone * .9); cc = mix(cc, or_, (galon * zone).sat()); pose(i, cc, .88 + (laine - .5) * .12 - (galon * zone).sat() * .42, chev * .00012 + laine * .0004 + noise(60, 4) * .0011 + (galon * zone).sat() * .0011, (galon * zone).sat() * .55)
            else: pose(i, cc, .88 + (laine - .5) * .12, chev * .00012 + laine * .0004 + noise(60, 4) * .0011)
        elif i in (CUIR, BOTTE):
            cc = mix(z0(c, .55), z0(c, 1.25), creux.ss(.25, .75)); cc = mix(cc, z0(c, 2.1), (usure.ss(.60, .78) * .45 + arete.ss(.12, .5) * .7).sat() * q.get('patine', .6)); cc = mix(cc, z0(c, .35), (1 - cuir) * .25); pt = (gv.abs() - .74).abs().ss(.09, .05) * ((gu * 900).sin().ss(-.2, .2)); cc = mix(cc, z0(or_, .55), pt * .5); surp = ((bord - .007).abs().ss(.0016, .0009)) * ((lg * 900 + z * 0).sin().ss(-.3, .3)); cc = mix(cc, z0(c, 2.6), surp * .5)
            pose(i, cc, (.50 + (creux - .5) * .45 - arete.ss(.12, .5) * .10 + cuir * .05).sat(), cuir * .00016 + creux * .0012 + fine * .00006 - pt * .0004 - surp * .0004 + (gv.abs() - .87).abs().ss(.05, .0) * -.0004)
        elif i == SEMELLE: pose(i, mix(z0(c, .6), c, noise(30, 4)), .85, (z * 1500).sin() * .0003 + fine * .0003)
        elif i in (LAITON, ACIER):
            r = noise(55, 6, .7); ox = (cav.ss(.85, .35) * .8 + r.ss(.56, .72) * q.get('rouille', .35)).sat(); cc = mix(c, z0(c, 1.35), arete.ss(.1, .5)); cc = mix(cc, (.055, .038, .024) if i == ACIER else (.09, .055, .018), ox); ray = noise(260, 3, .6, pos((1, 6, 1))); pose(i, cc, (.30 + r * .22 + ox * .35 - arete.ss(.1, .5) * .12 + (ray - .5) * .2).sat(), r * .0009 + noise(18, 3) * .0022 + ray * .00012, (1 - ox * .75).sat())
        elif i == ECHARPE: cc = mix(z0(c, .55), z0(c, 1.2), tache); cc = mix(cc, z0(c, .4), usure.ss(.58, .8) * q.get('sale', .3)); fr = bord.ss(.030, .028) * ((bord - .02).abs().ss(.004, .003)).max((bord - .012).abs().ss(.0016, .001)); cc = mix(cc, or_, fr * .9); pose(i, cc, .80 + (laine - .5) * .12, weave * .00010 + noise(80, 4) * .0012 + laine * .0002)
        elif i == BOIS: pose(i, mix(z0(c, .6), z0(c, 1.2), noise(40, 4, .6, pos((1, 1, .1)))), .6, noise(200, 3) * .0002)
        elif i == PLUME: pose(i, mix(c, q.get('plume2', (.62, .58, .50)), (gu * 9).sin().ss(.1, .3)), .75, (z * 3000 + x * 2000).sin() * .0002)
        elif i == FOURRURE: f = noise(210, 5, .75, pos((1, 1, .22))); pose(i, mix(z0(c, .3), z0(c, 1.9), f.ss(.3, .75)), .95, f * .006 + noise(40, 3) * .006)
        elif i == MAILLES:
            u, w = lg * 1, bord * 1; a = X.m('FRACT', u * 105 + X.m('FLOOR', w * 115) * .5) - .5; b = X.m('FRACT', w * 115) - .5; d = (a * a + b * b * 1.3).pow(.5); an = (d - .36).abs().ss(.17, .04); pose(i, mix(z0(c, .12), c, an), (.62 - an * .22), an * .0016, an * .95)
    def somme(L, base):
        r = None
        for i, v_ in L:
            t = is_[i] * v_ if isinstance(v_, (X, float, int)) else None; r = t if r is None else r + t
        return r
    col = None
    for i, c in C_: col = c if col is None else mix(col, c, is_[i])
    if not isinstance(col, X): col = mix(col, col, 0.)
    sale = (z.ss(.55, .02) * .8 + .2) * usure.ss(.50, .78); col = mix(col, (.060, .045, .030), sale * q.get('boue', .45)); col = mix(col, (.018, .013, .010), (1 - cav).sat() * .60); ro = somme(R_, 0); fin(m, col, ro.sat(), somme(H_, 0), (cav * .4 + wide * .6), somme(M_, 0).sat()); gear.data.materials.clear(); gear.data.materials.append(m)

def poils(hr, c):
    m = debut('poils'); sh = at('_SHADE'); b = m.node_tree.nodes['Principled BSDF']; X.t.links.new(mix((0, 0, 0), tuple(min(1, x * 1.6) for x in c), (sh * .75).sat()).k, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; hr.data.materials.clear(); hr.data.materials.append(m)
def oeil(eyes, i0, i1, OUT, name, N=512):
    """Iris vu de face : fibres radiales, limbe sombre, veines du blanc. sRGB."""
    rng = np.random.default_rng(3); y, x = np.mgrid[0:N, 0:N] / N - .5; r = np.hypot(x, y) * 2; a = np.arctan2(y, x); R = .180; P = .058; i0, i1 = np.array(i0), np.array(i1)
    f = sum(np.sin(a * k + rng.uniform(0, 6.3) + 6 * r * rng.uniform(-1, 1)) * w for k, w in ((23, .5), (41, .4), (67, .35), (97, .3), (151, .2))); q = np.clip((r - P) / (R - P), 0, 1); iris = (i0 * q[..., None] + i1 * (1 - q[..., None])) * (1 + .28 * f[..., None]) * (1 - .75 * np.clip((q - .72) / .28, 0, 1)[..., None] ** 1.5)
    vv = np.clip(np.sin(a * 9 + 5 * np.sin(r * 14 + a * 2)) - .93, 0, 1) * 14 * np.clip((r - .26) / .2, 0, 1); w = np.array((.80, .76, .72)) * (1 - .25 * np.clip((r - .22) / .3, 0, 1)[..., None]); w = w * (1 - vv[..., None] * np.array((.06, .32, .34))); s = lambda u, v, x: np.clip((x - u) / (v - u), 0, 1)[..., None]; c = iris + (w - iris) * s(R - .008, R + .010, r); im = c * s(P - .006, P + .006, r)
    I = bpy.data.images.new('oeil', N, N); I.pixels.foreach_set(np.c_[im.reshape(-1, 3), np.ones(N * N)].astype(np.float32).ravel()); I.pack(); m = debut('oeil'); t = X.t.nodes.new('ShaderNodeTexImage'); t.image = I; b = m.node_tree.nodes['Principled BSDF']; X.t.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .06
    from PIL import Image
    Image.fromarray((np.clip(im[::-1], 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{name}_oeil.png')
    for e in eyes: e.data.materials.clear(); e.data.materials.append(m)
