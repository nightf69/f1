// Versions allégées des modèles pour les PC sans grosse carte graphique.
// node outils/alleger.mjs dossier_des_glb_bruts   (il faut @gltf-transform/core, extensions, functions et meshoptimizer)
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import path from 'node:path';
const req = createRequire(process.env.NM ? path.join(process.env.NM, 'x.js') : import.meta.url), imp = async n => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'), { weld, simplifyPrimitive, meshopt, prune, dedup } = await imp('@gltf-transform/functions'), { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = await imp('meshoptimizer');
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]); const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const src = process.argv[2], dst = path.join(path.dirname(fileURLToPath(import.meta.url)), '../modeles');
// part des triangles gardée, puis écart permis : fraction de la taille du maillage, ou mètres si le troisième nombre est là (les bords restent alors en place)
const P = {
  heros: { corps: [.22, .01], oeil: [.2, .05], poils: [.35, .05], tunique: [.4, .002] }, brigand: { corps: [.3, .02], oeil: [.15, .05], poils: [.5, .05], gilet: [.3, .02] }, archer: { corps: [.3, .02], oeil: [.15, .05], poils: [.5, .05], gilet: [.3, .02] }, chef: { corps: [.4, .02], oeil: [.15, .05], poils: [.5, .05], cuirasse: [.25, .02] }, colosse: { corps: [.25, .02], oeil: [.15, .05], poils: [.12, .05], pan: [.35, .02] },
  monde: { sol: [.30, .03, 1], tronc: [.16, .05], feuilles: [1, 0], decor: [.7, .008, 1], herse: [.4, .01], rocher: [.5, .05] },
  anciens: { sol: [.45, .03, 1], decor: [.8, .008, 1] }, crypte: { decor: [.85, .008, 1] }, cimes: { sol: [.45, .04, 1], decor: [.7, .012, 1] } };
for (const n of process.argv[3] ? process.argv[3].split(',') : Object.keys(P)) {
  const d = await io.read(path.join(src, n + '_raw.glb')); await d.transform(dedup(), weld()); let a = 0, b = 0;
  for (const m of d.getRoot().listMeshes()) { const k = Object.keys(P[n]).find(k => m.getName().startsWith(k)), r = k && P[n][k]; for (const p of m.listPrimitives()) { const x = p.getIndices().getCount() / 3; a += x; if (r && r[0] < 1) { const A = p.getAttribute('POSITION'), a = A.getMin([]), b = A.getMax([]), L = Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2]); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: r[0], error: r[2] ? r[1] / L : r[1], lockBorder: !!r[2] }); } const y = p.getIndices().getCount() / 3; b += y; console.log('  ', n, m.getName(), x, '->', y); } }
  await d.transform(prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(path.join(dst, n + '_leger.glb'), d); console.log(n, a, '->', b);
}
