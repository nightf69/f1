"""Change la couleur du vêtement du héros sans refabriquer le modèle : la tunique passe au noir, la capuche et le mantelet au rouge passé.
   gltf-transform copy modeles/heros.glb /tmp/heros_nu.glb      (enlève la compression, que ce script ne lit pas)
   python outils/teindre.py /tmp/heros_nu.glb texture_claire.webp sortie.webp
La texture claire est celle du premier héros, en tissu écru (git show a1db42a:modeles/heros_tenue_col.webp > texture_claire.webp). persos.py porte déjà les nouvelles couleurs. Le script repère l'écru et le fil rouge des bordures, et garde plis, poussière et cuir."""
import sys, json, struct, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, binary_dilation
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
CAPUCHE, TUNIQUE, FIL_C, FIL_T = np.array((.262, .098, .080)), np.array((.036, .031, .030)), np.array((.050, .020, .018)), np.array((.36, .14, .09))
ECRU, FIL = np.array((.47, .43, .36)), np.array((.20, .055, .040))
lin = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4); srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, 1) ** (1 / 2.4) - .055); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def maillage(chemin, nom):
    b = open(chemin, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); d = b[28 + n:]; T = {5126: 'f4', 5125: 'u4', 5123: 'u2', 5121: 'u1', 5122: 'i2', 5120: 'i1'}; K = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
    def lire(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(T[a['componentType']]); k = K[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); p = v.get('byteStride', t.itemsize * k); x = np.ndarray((a['count'], k), t, d, o, (p, t.itemsize)).astype(float); return x / {'i2': 32767, 'u2': 65535, 'u1': 255, 'i1': 127}[t.str[1:]] if a.get('normalized') else x
    m = next(m for m in j['meshes'] if m['name'] == nom)['primitives'][0]; no = next(k for k in j['nodes'] if k.get('mesh') is not None and j['meshes'][k['mesh']]['name'] == nom); P = lire(m['attributes']['POSITION']) * np.array(no.get('scale', (1, 1, 1))) + np.array(no.get('translation', (0, 0, 0))); mat = j['materials'][m['material']].get('pbrMetallicRoughness', {}) if 'material' in m else {}; U = lire(m['attributes']['TEXCOORD_0']); x = mat.get('baseColorTexture', {}).get('extensions', {}).get('KHR_texture_transform')
    if x: U = U * np.array(x.get('scale', (1, 1))) + np.array(x.get('offset', (0, 0)))
    return P, U, lire(m['indices']).astype(int).reshape(-1, 3)


def capuche(P, F):
    """La capuche et son mantelet : la pièce qui monte le plus haut."""
    _, q = np.unique(np.round(P / np.ptp(P) * 4e4), axis=0, return_inverse=True); q = q.ravel(); f = q[F]; n = q.max() + 1; _, c = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)), directed=False); c = c[q]; t = c[F[:, 0]]; k = np.unique(t, return_counts=True); gros = [a for a, b in zip(*k) if b > 200]; h = max(gros, key=lambda a: P[F[t == a]][..., 1].max()); print('capuche :', (t == h).sum(), 'triangles sur', len(F), 'de y', P[F[t == h]][..., 1].min().round(3), 'à', P[F[t == h]][..., 1].max().round(3)); return t == h


if __name__ == '__main__':
    P, U, F = maillage(sys.argv[1], 'tunique'); im = np.asarray(Image.open(sys.argv[2]).convert('RGB'), float) / 255; H, W = im.shape[:2]; m = Image.new('L', (W, H)); g = ImageDraw.Draw(m); [g.polygon([tuple(p) for p in U[t] * (W, H)], fill=255, outline=255) for t in F[capuche(P, F)]]
    autre = Image.new('L', (W, H)); g = ImageDraw.Draw(autre); [g.polygon([tuple(p) for p in U[t] * (W, H)], fill=255, outline=255) for t in F[~capuche(P, F)]]; cap = np.asarray(m) > 0; cap = binary_dilation(cap, iterations=5) & ~((np.asarray(autre) > 0) & ~cap)
    c = lin(im); L = c @ (.2126, .7152, .0722); r, v, b = c[..., 0], c[..., 1], c[..., 2]; sat = (r - b) / np.maximum(r, 1e-4)
    # part de fil : entre l'écru et le rouge brun de la broderie, à luminosité égale
    fil = ss(.34, .62, sat) * (r > v * 1.35); ecru = ss(.075, .15, L) * (1 - ss(.40, .55, sat)) * (b < r * 1.02); bord = gaussian_filter((ecru > .5).astype(float), 5) > .22; fil = fil * bord * (L < .40); w = np.clip(np.maximum(ecru, fil), 0, 1)[..., None]
    pli = np.clip(L / (ECRU @ (.2126, .7152, .0722)), .25, 1.25)[..., None] ** .85; base = np.where(cap[..., None], CAPUCHE, TUNIQUE); coud = np.where(cap[..., None], FIL_C, FIL_T); neuf = base * pli * (1 - fil[..., None]) + coud * fil[..., None]; o = c * (1 - w) + neuf * w
    Image.fromarray((np.clip(srgb(o), 0, 1) * 255 + .5).astype(np.uint8)).save(sys.argv[3], quality=90, method=6)
