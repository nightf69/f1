"""Prépare une copie du jeu sans caméra ni téléphone, pour les pages qui interdisent la webcam (artefact claude.ai).
python3 outils/version_clavier.py dossier"""
import base64, json, os, re, shutil, sys
ici, vers = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), sys.argv[1]
sauf = re.compile(r'pose_landmarker|vendor/mediapipe|LICENSE-peerjs|qrcode|peerjs|SOURCES|__pycache__')
for d in ('js', 'modeles', 'polices', 'sons', 'vendor'):
    for r, _, l in os.walk(os.path.join(ici, d)):
        for f in l:
            a = os.path.relpath(os.path.join(r, f), ici)
            if not sauf.search(a) and not f.startswith('.'): os.makedirs(os.path.dirname(os.path.join(vers, a)), exist_ok=True); shutil.copyfile(os.path.join(ici, a), os.path.join(vers, a))
# ces pages refusent les fichiers .glb et .bin : on les range en texte, et un petit relais les rend au chargeur
for f in os.listdir(os.path.join(vers, 'modeles')):
    if f.endswith(('.glb', '.bin')): p = os.path.join(vers, 'modeles', f); json.dump({'b64': base64.b64encode(open(p, 'rb').read()).decode()}, open(p + '.json', 'w')); os.remove(p)
os.replace(os.path.join(vers, 'vendor/three/LICENSE'), os.path.join(vers, 'vendor/three/LICENSE.txt'))
RELAIS = '''<script>{ const f = window.fetch; window.fetch = async (q, o) => { const u = String(q.url || q); if (!/\\.(glb|bin)$/.test(u)) return f(q, o); const r = await f(u + '.json'); if (!r.ok) return r; const { b64 } = await r.json(); return new Response(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); }; }</script>'''
shutil.copyfile(os.path.join(ici, 'style.css'), os.path.join(vers, 'style.css')); s = open(os.path.join(ici, 'index.html')).read()
s = re.sub(r'<title>.*?</title>', '<title>Rôdeur, version clavier</title>\n<meta name="claude:search" content="Jeu de combat en 3D à la troisième personne, au clavier et à la souris, ou à la manette. Un rôdeur à capuche rouge traverse un bois, une ville fortifiée et un château, se bat aux poings puis aux lames elfiques, tire à l’arc, et gagne en trois quêtes un écu d’énergie et un trait de lumière. Beat ’em up médiéval.">', s)
s = re.sub(r'\n<script src="vendor/peerjs.*?</script>', '', s); s = s.replace('<body data-ecran', '<body data-clavier data-ecran').replace('<link rel="modulepreload" href="js/main.js">', '')
s = re.sub(r'<p class="intro">.*?</p>', '<p class="intro">Traverse le bois et la ville, bats-toi, tire à l’arc, et prends le château au sénéchal. Trois quêtes donnent des lames elfiques, un écu d’énergie et un trait de lumière.</p>', s)
s = re.sub(r'\n\s*<button class="grand" id="b-pc">.*?</button>\n\s*<button class="grand second" id="b-tel">.*?</button>\n\s*<div class="rang"><button class="lien" id="b-manette">.*?</button><button class="lien" id="b-clavier">.*?</button>', '\n      <button class="grand" id="b-clavier">Jouer au clavier</button>\n      <button class="grand second" id="b-manette">Jouer à la manette</button>\n      <div class="rang">', s)
s = re.sub(r'<p class="note">L\'image de la caméra.*?</p>', '<p class="note">Cette page interdit la webcam. La version qui lit tes gestes est dans le dépôt f1.</p>', s)
s = re.sub(r'(<h2>Comment on joue</h2>).*?<h3>Au clavier</h3>', r'''\1
    <p>Un losange rouge se remplit au-dessus de celui qui va frapper. Pare, ou esquive : de côté contre un coup droit ou un uppercut, en bas contre un crochet. L'adversaire reste alors ouvert un instant, et tes coups font plus mal.</p>
    <p>Après trois coups qui touchent, un crochet ou un uppercut le projette sur les autres. Quand la jauge d'or est pleine, l'onde renverse tout le monde autour de toi. Si tu tombes, frappe pour te relever avant dix.</p>
    <p>Trois quêtes donnent chacune un pouvoir. Les lames jumelles sortent toutes seules au combat. L'écu d'énergie s'ouvre avec la garde : levé juste avant le coup, il renvoie l'attaque. Le trait de lumière part quand tu frappes droit sans personne à portée. Arrive en courant sur un adversaire et frappe : le premier coup le projette.</p>''', s, flags=re.S)
s = s.replace('<script type="importmap">', RELAIS + '\n<script type="importmap">')
open(os.path.join(vers, 'index.html'), 'w').write(s)
