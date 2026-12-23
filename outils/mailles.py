"""Petits outils de maillage au-dessus de bpy. Partout : mètres, y vers le haut, z vers l'avant (repère MakeHuman)."""
import os, bpy, bmesh, numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from geo import ss, unit

B = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)      # MakeHuman -> Blender
M = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)      # Blender -> MakeHuman
sc = lambda: bpy.context.scene

def sel(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
def mod(ob, kind, **k):
    sel(ob); m = ob.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier=m.name)
def _get(ob, what): a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get(what, a); return M(a.reshape(-1, 3))
co = lambda ob: _get(ob, 'co')
nr = lambda ob: _get(ob, 'normal')
def setco(ob, p): ob.data.vertices.foreach_set('co', B(p).ravel()); ob.data.update()
def lisse(ob): ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
def attr(ob, name, a):
    a = np.broadcast_to(np.asarray(a, np.float32), (len(ob.data.vertices),))
    x = ob.data.attributes.get(name) or ob.data.attributes.new(name, 'FLOAT', 'POINT'); x.data.foreach_set('value', a)
def lire(ob, name):
    a = np.zeros(len(ob.data.vertices), np.float32); x = ob.data.attributes.get(name)
    if x: x.data.foreach_get('value', a)
    return a
def poids(ob, names):
    idx = {ob.vertex_groups[n].index for n in names if n in ob.vertex_groups}; r = np.zeros(len(ob.data.vertices))
    for x in ob.data.vertices:
        for q in x.groups:
            if q.group in idx: r[x.index] += q.weight
    return r
def tuer(ob, mask):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(mask)[0]], context='VERTS'); bm.to_mesh(ob.data); bm.free(); ob.data.update()
def couper(ob, p, n, masque=None):
    """Coupe nette par un plan (point, normale) ; retire ce qui est du côté de la normale. masque : ne touche que ces sommets."""
    bm = bmesh.new(); bm.from_mesh(ob.data); q, d = B(np.array([p], float))[0], B(np.array([n], float))[0]
    if masque is None: geo = bm.verts[:] + bm.edges[:] + bm.faces[:]
    else: ok = lambda e: all(masque[v.index] for v in e.verts); geo = [v for v in bm.verts if masque[v.index]] + [e for e in bm.edges if ok(e)] + [f for f in bm.faces if ok(f)]
    bmesh.ops.bisect_plane(bm, geom=geo, plane_co=q, plane_no=d, clear_outer=True, clear_inner=False); bm.to_mesh(ob.data); bm.free(); ob.data.update()
def aretes(ob): e = np.empty(len(ob.data.edges) * 2, int); ob.data.edges.foreach_get('vertices', e); return e.reshape(-1, 2)
def adoucir(ob, f, it, mask=None):
    e = aretes(ob); n = len(ob.data.vertices); deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)[:, None]; a = co(ob); k = f if mask is None else f * np.asarray(mask)[:, None]
    for _ in range(it):
        s = np.zeros_like(a); np.add.at(s, e[:, 0], a[e[:, 1]]); np.add.at(s, e[:, 1], a[e[:, 0]]); a = a + k * (s / deg - a)
    setco(ob, a)
def maille(name, V, F, os_=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in B(np.asarray(V, float))], [], [tuple(int(i) for i in f) for f in F]); ob = bpy.data.objects.new(name, me); sc().collection.objects.link(ob); lisse(ob)
    if os_: ob.vertex_groups.new(name=os_).add(range(len(V)), 1, 'REPLACE')
    return ob
def grille(name, P, ferme=False, ouvert_u=()):
    """P[u, v, 3] -> surface. ferme : la direction u boucle. ouvert_u : colonnes où la surface est fendue."""
    nu, nv = P.shape[:2]; F = []; idx = np.arange(nu * nv).reshape(nu, nv)
    for i in range(nu if ferme else nu - 1):
        if i in ouvert_u: continue
        j = (i + 1) % nu
        for k in range(nv - 1): F.append((idx[i, k], idx[j, k], idx[j, k + 1], idx[i, k + 1]))
    return maille(name, P.reshape(-1, 3), F)
def arbre(ob): return BVHTree.FromPolygons([tuple(x) for x in co(ob)], [q.vertices[:] for q in ob.data.polygons])
def arbre_de(obs):
    V, F, o = [], [], 0
    for ob in obs:
        p = co(ob); V += [tuple(x) for x in p]; F += [[i + o for i in q.vertices] for q in ob.data.polygons]; o += len(p)
    return BVHTree.FromPolygons(V, F)
def dehors(p, bv, d):
    """Repousse les points à au moins d au-dessus de la surface."""
    out = p.copy(); d = np.broadcast_to(d, (len(p),))
    for i, x in enumerate(p):
        h = bv.find_nearest(Vector(x))
        if h[0] is None: continue
        n = np.array(h[1]); q = np.array(h[0]); s = (x - q) @ n
        if s < d[i]: out[i] = x + n * (d[i] - s)
    return out
def pardessus(ob, bv, d, R=.05, it=2, masque=None):
    """Pose une pièce par-dessus toutes les couches : on vise la surface la plus haute depuis l'extérieur."""
    for _ in range(it):
        p, n = co(ob), nr(ob)
        for i in range(len(p)):
            if masque is not None and masque[i] < .5: continue
            h = bv.ray_cast(Vector(p[i] + n[i] * R), Vector(-n[i]), R + .04)
            if h[0] is None: continue
            s = (p[i] - np.array(h[0])) @ n[i]
            if s < d: p[i] += n[i] * (d - s)
        setco(ob, p)
        if _ < it - 1: adoucir(ob, .4, 2)
def rayon(bv, o, d):
    h = bv.ray_cast(Vector(o), Vector(d)); return None if h[0] is None else (np.array(h[0]), np.array(h[1]))
def habiller(ob, corps, it=0, garder=None):
    """Reprend les poids de squelette du point de peau le plus proche, puis les lisse."""
    noms = [g.name for g in corps.vertex_groups]; W = np.zeros((len(corps.data.vertices), len(noms)))
    for x in corps.data.vertices:
        for q in x.groups: W[x.index, q.group] = q.weight
    P = co(corps); polys = [list(q.vertices) for q in corps.data.polygons]; bv = BVHTree.FromPolygons([tuple(x) for x in P], polys); R = np.zeros((len(ob.data.vertices), len(noms)))
    for i, x in enumerate(co(ob)):
        f = polys[bv.find_nearest(Vector(x))[2]]; w = 1 / (np.linalg.norm(P[f] - x, axis=1) + 1e-4) ** 2; R[i] = (W[f] * w[:, None]).sum(0) / w.sum()
    if it:
        e = aretes(ob); n = len(R); deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)[:, None]
        for _ in range(it): s = np.zeros_like(R); np.add.at(s, e[:, 0], R[e[:, 1]]); np.add.at(s, e[:, 1], R[e[:, 0]]); R = R * .4 + s / deg * .6
    ecrire_poids(ob, noms, R)
def ecrire_poids(ob, noms, R):
    ob.vertex_groups.clear(); R = R / np.maximum(R.sum(1, keepdims=True), 1e-9)
    for k, n in enumerate(noms):
        i = np.nonzero(R[:, k] > .004)[0]
        if len(i):
            g = ob.vertex_groups.new(name=n)
            for a in i: g.add([int(a)], float(R[a, k]), 'REPLACE')
def tissu(ob, corps, pin, n=30, grandir=.05, raideur=12, pli=.12, masse=.12, ecart=.004, gravite=1.):
    """Simulation de tissu, posée sur le corps. pin : 0..1 par sommet. SIM=0 la saute, pour essayer vite."""
    if os.environ.get('SIM') == '0': return
    for o in corps:
        sel(o); bpy.ops.object.modifier_add(type='COLLISION'); o.collision.thickness_outer = .003; o.collision.cloth_friction = 6
    vg = ob.vertex_groups.new(name='pin')
    for i, w in enumerate(np.asarray(pin, float)): vg.add([i], float(w), 'REPLACE')
    sel(ob); bpy.ops.object.modifier_add(type='CLOTH'); cl = ob.modifiers[-1]; c = cl.settings; c.quality = 6; c.mass = masse; c.vertex_group_mass = 'pin'; c.pin_stiffness = 5; c.tension_stiffness = raideur; c.compression_stiffness = raideur; c.shear_stiffness = raideur / 3; c.bending_stiffness = pli; c.shrink_min = -grandir; c.air_damping = 2; c.effector_weights.gravity = gravite
    cl.collision_settings.distance_min = ecart; cl.collision_settings.collision_quality = 3; cl.collision_settings.use_self_collision = False; cl.point_cache.frame_end = n; sc().frame_end = n
    for i in range(1, n + 1): sc().frame_set(i)
    bpy.ops.object.modifier_apply(modifier=cl.name); sc().frame_set(1); ob.vertex_groups.remove(ob.vertex_groups['pin'])
    for o in corps: o.modifiers.remove(o.modifiers[-1])
def tranches(q, y0, y1, pas=.008, bande=.011, n=181):
    """Enveloppe convexe de chaque tranche horizontale : r(y, angle), angle 0 = avant, +pi/2 = gauche du corps."""
    from scipy.spatial import ConvexHull
    ys = np.arange(y0, y1 + pas, pas); th = np.linspace(-np.pi, np.pi, n); m = (q[:, 1] > y0) & (q[:, 1] < y1); cz = (q[m][:, 2].min() + q[m][:, 2].max()) / 2; tab = []
    for y in ys:
        p = q[np.abs(q[:, 1] - y) < bande][:, [0, 2]] - [0, cz]
        if len(p) < 8: tab.append(tab[-1] if tab else np.full(n, .1)); continue
        e = ConvexHull(p).equations; D = np.stack([np.sin(th), np.cos(th)], 1) @ e[:, :2].T; tab.append(np.min(np.where(D > 1e-6, -e[:, 2] / np.maximum(D, 1e-6), 9), axis=1))
    tab = np.array(tab)
    def r(y, a):
        y, a = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float)); a = np.angle(np.exp(1j * a)); fy = np.clip((y - ys[0]) / pas, 0, len(ys) - 1.001); fa = np.clip((a + np.pi) / (2 * np.pi) * (n - 1), 0, n - 1.001); i, j = fy.astype(int), fa.astype(int); u, v = fy - i, fa - j
        return (tab[i, j] * (1 - u) + tab[i + 1, j] * u) * (1 - v) + (tab[i, j + 1] * (1 - u) + tab[i + 1, j + 1] * u) * v
    return r, cz
def catmull(K, t):
    """Courbe lisse par les points K[k, ...] aux abscisses 0..1."""
    K = np.asarray(K, float); n = len(K); x = np.clip(np.asarray(t, float), 0, 1) * (n - 1); i = np.minimum(x.astype(int), n - 2); f = (x - i).reshape(-1, *[1] * (K.ndim - 1)); g = lambda k: K[np.clip(k, 0, n - 1)]
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
def ruban(name, C, N, larg, ep=.004, os_=None, bombe=.25):
    """Bande plate le long de C[k,3], normales N[k,3]. Section arrondie sur les bords. Pose g_u (long) et g_v (travers, -1..1)."""
    C, N = np.asarray(C, float), unit(np.asarray(N, float)); k = len(C); T = unit(np.gradient(C, axis=0)); S = unit(np.cross(N, T)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; larg = np.broadcast_to(larg, (k,)); sec = [(-1, 0), (-.94, .75), (-.5, 1), (0, 1 + bombe * .2), (.5, 1), (.94, .75), (1, 0)]; V, U, W = [], [], []
    for i in range(k):
        for a, h in sec: V.append(C[i] + S[i] * a * larg[i] / 2 + N[i] * ep * h); U.append(L[i]); W.append(a)
    m = len(sec); F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(k - 1) for j in range(m - 1)]
    for i in (0, k - 1): f = [i * m + j for j in range(m)]; F.append(f[::-1] if i == 0 else f)
    ob = maille(name, V, F, os_); attr(ob, 'g_u', U); attr(ob, 'g_v', W); return ob
def sens(ob, bv=None, centre=None):
    """Remet les faces vers l'extérieur."""
    sel(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
def revolution(name, prof, axe0, axe1, n=24, os_=None, ell=(1, 1), ref=(0, 0, 1)):
    """Profil [(t, r)] tourné autour du segment axe0-axe1."""
    a, b = np.asarray(axe0, float), np.asarray(axe1, float); d = unit(b - a); s = unit(np.cross(d, ref)); o = np.cross(s, d); V = []
    for t, r in prof:
        for k in range(n): u = 2 * math.pi * k / n; V.append(a + (b - a) * t + r * (math.cos(u) * s * ell[0] + math.sin(u) * o * ell[1]))
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
    for i in (0, len(prof) - 1): f = [i * n + j for j in range(n)]; F.append(f if i else f[::-1])
    ob = maille(name, V, F, os_); sens(ob); return ob
def boite(name, c, X, Y, Z, dims, os_=None, arrondi=.25):
    """Boîte arrondie : centre, trois axes, demi-dimensions."""
    bpy.ops.mesh.primitive_cube_add(size=2); ob = bpy.context.object; ob.name = name; mod(ob, 'BEVEL', width=arrondi, segments=2); a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3) * dims; setco(ob, np.asarray(c) + a[:, :1] * np.asarray(X) + a[:, 1:2] * np.asarray(Y) + a[:, 2:] * np.asarray(Z)); lisse(ob); sens(ob)
    if os_: ob.vertex_groups.new(name=os_).add(range(len(a)), 1, 'REPLACE')
    return ob

def enveloppe(ob, bv, nu, nv, d, marge=.09, flou=1.3, it=2, masque=None, borne=.06):
    """Grille fermée posée par-dessus toutes les couches : le décalage est dilaté puis lissé sur la grille, donc jamais de bord déchiré."""
    from scipy.ndimage import maximum_filter, gaussian_filter
    MO = ('wrap', 'nearest')
    for _ in range(it):
        P = co(ob).reshape(nu, nv, 3); Q = np.stack([gaussian_filter(P[..., k], 2.5, mode=MO) for k in range(3)], -1); N = np.cross(np.roll(Q, -1, 0) - np.roll(Q, 1, 0), np.gradient(Q, axis=1)); N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        if (N * (P - P.mean((0, 1)))).sum() < 0: N = -N
        B = np.zeros((nu, nv))
        for i in range(nu):
            for j in range(nv):
                if masque is not None and masque[i, j] < .02: continue
                h = bv.ray_cast(Vector(P[i, j] + N[i, j] * marge), Vector(-N[i, j]), marge + .03)
                if h[0] is not None: B[i, j] = min(borne, max(0, d - (P[i, j] - np.array(h[0])) @ N[i, j]))
        G = gaussian_filter(maximum_filter(B, size=(3, 3), mode=MO), flou, mode=MO)
        if masque is not None: G = G * masque
        setco(ob, (P + N * G[..., None]).reshape(-1, 3))
