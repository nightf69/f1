"""Monte les sons du jeu à partir d'enregistrements CC0 (liste et adresses dans sons/SOURCES.md).
Usage : python fabriquer_sons.py dossier_des_sources dossier_de_sortie [bruits|boucles|musique]
Les coups (tete, lourd, corps, garde, chute) viennent du jeu de boxe, déjà montés."""
import glob, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
SRC, OUT = sys.argv[1], sys.argv[2]
QUOI = sys.argv[3] if len(sys.argv) > 3 else 'bruits boucles musique'
dB = lambda v: 10 ** (v / 20)


def lire(motif, ch=1, d=0, l=None):
    f = sorted(x for x in glob.glob(os.path.join(SRC, '**', motif), recursive=True) if '__MACOSX' not in x)
    assert f, motif
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', *(['-ss', str(d)] if d else []), *(['-t', str(l)] if l else []), '-i', f[0], '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32)
    return x.reshape(-1, ch).astype(float) if ch > 1 else x.astype(float)


def ecrire(nom, x, debit='96k', crete=-1.5, norme=True):
    x = np.asarray(x)
    if norme: x = x / (np.abs(x).max() + 1e-9) * dB(crete)
    x = x.reshape(len(x), -1)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', debit, '-map_metadata', '-1', os.path.join(OUT, nom + '.mp3')], input=x.astype(np.float32).tobytes(), check=True)
    print(nom, round(len(x) / SR, 2), 's')


def filtre(x, f, type_, ordre=2): return sosfilt(butter(ordre, f, type_, fs=SR, output='sos'), x, axis=0)
def vitesse(x, k): n = np.arange(0, len(x) - 1, k); return np.interp(n, np.arange(len(x)), x)
def doux(x, k=1.5): x = x / (np.abs(x).max() + 1e-9); return np.tanh(k * x) / np.tanh(k)


def actif(x, seuil=.06, queue=.12, maxi=9):
    """Garde la partie sonore, avec une attaque nette et une fin en fondu."""
    h = 220; e = np.sqrt(np.array([np.mean(x[i:i + h] ** 2) for i in range(0, len(x) - h, h)])); on = np.where(e > e.max() * seuil)[0]
    a = max(0, on[0] * h - 200); b = min(len(x), on[-1] * h + int(queue * SR), a + int(maxi * SR)); y = x[a:b].copy(); y[:60] *= np.linspace(0, 1, 60); q = min(len(y) // 2, int(queue * SR)); y[-q:] *= np.linspace(1, 0, q) ** 2
    return y / (np.abs(y).max() + 1e-9)


def monter(calques, duree):
    y = np.zeros(int(duree * SR))
    for x, g, t in calques: i = int(t * SR); n = min(len(x), len(y) - i); y[i:i + n] += x[:n] * dB(g)
    q = int(.05 * SR); y[-q:] *= np.linspace(1, 0, q); return y


def bruits():
    for i, n in enumerate(['1yell9', '1yell15', '3grunt4', '3grunt1', '3yell3', '1yell2', '2yell1', '3yell4']): ecrire(f'cri{i + 1}', doux(filtre(actif(lire(n + '.wav'), maxi=.45), 120, 'high')), '80k')
    for i, n in enumerate(['1yell4', '3yell5', 'yell7', 'yell8', '2yell2', '3yell12']): ecrire(f'mort{i + 1}', doux(filtre(actif(lire(n + '.wav'), maxi=1.1), 120, 'high')), '80k')
    B = lambda n, **k: actif(lire(f'impactwood{n:02}.mp3.flac'), **k); C = lambda n, **k: actif(lire(f'crack{n:02}.mp3.flac'), **k)
    for i, (a, b, c) in enumerate([(15, 4, 5), (10, 2, 9), (8, 5, 10)]): ecrire(f'bois{i + 1}', doux(monter([(B(a, maxi=.7), 0, 0), (C(b, maxi=.8), -4, .03), (C(c, maxi=.4), -7, .12)], 1.1), 1.8))
    arc = actif(lire('Bow.wav')); ecrire('corde', monter([(arc, 0, 0), (vitesse(arc, .6), -9, .004)], .32), '80k')
    for i, n in enumerate([14, 11, 12]): ecrire(f'plante{i + 1}', doux(monter([(vitesse(B(n, maxi=.25), 1.5), 0, 0), (vitesse(B(7, maxi=.2), 1.9), -8, .002)], .24), 1.4), '80k')
    for i, n in enumerate(['SandL1', 'SandR1', 'SandL2', 'SandR2', 'SandL3', 'SandR3']): ecrire(f'terre{i + 1}', actif(lire(f'Fantozzi-{n}.flac'), .1, .06), '64k', -3)
    pierre = [actif(lire(f'Fantozzi-{n}.flac'), .1, .06) for n in ('StoneL1', 'StoneR1', 'StoneL2', 'StoneR2', 'StoneL3', 'StoneR3')]
    for i, x in enumerate(pierre): ecrire(f'pierre{i + 1}', x, '64k', -3)
    W = lambda n: actif(lire(f'winch - Marker #{n}.wav'), .05, .1); h = monter([(W(6), -2, 0), (W(5), -3, 1.1), (W(6), -3, 2.0), (vitesse(B(1, maxi=.9), .6), 0, 3.1)], 4.0); ecrire('herse', doux(h + filtre(h, 400, 'low') * .6))


def boucle(nom, y, x, debit, niveau):
    """Ferme la boucle par un fondu, puis ajoute .25 s de marge : son.js boucle de .125 s à .125 s + durée."""
    q = int(x * SR); r = np.linspace(0, 1, q)[:, None]; y = np.concatenate([y[:q] * np.sin(r * np.pi / 2) + y[-q:] * np.cos(r * np.pi / 2), y[q:-q]]) if q else y
    y = y * niveau / (np.sqrt((y ** 2).mean()) + 1e-9); y = np.where(np.abs(y) > .7, np.sign(y) * (.7 + .28 * np.tanh((np.abs(y) - .7) / .28)), y); b = int(.25 * SR); ecrire(nom, np.concatenate([y[-b:], y, y[:b]]), debit, norme=False); print('   boucle de', round(len(y) / SR, 5))


def boucles():
    boucle('foret', filtre(lire('o.wav', 2, 12, 40), 180, 'high'), 3, '96k', .06); boucle('riviere', filtre(lire('r.wav', 2, 10, 22), 90, 'high'), 2.5, '96k', .09)
    boucle('vent', filtre(lire('w.wav', 2, 8, 30), 60, 'high'), 3, '80k', .06); boucle('feu', filtre(lire('fire.wav', 2, 3, 16), 90, 'high'), 1.5, '80k', .08)


def musique():
    # balade : 110 à la minute, le morceau se répète au bout de 144 temps. combat : 105 à la minute, 24 mesures après l'entrée des tambours
    e = lire('e.mp3', 2); a = (np.abs(e).max(1) > .003).argmax() + int(32 * 60 / 110 * SR); boucle('balade', filtre(e[a:a + int((144 * 60 / 110 + 2) * SR)], 45, 'high'), 2, '112k', .10)
    b = lire('b.mp3', 2); a = (np.abs(b).max(1) > .01).argmax() + int(16 * 60 / 105 * SR); boucle('combat', filtre(b[a:a + int((96 * 60 / 105 + .5) * SR)], 45, 'high'), .5, '112k', .125)
    c = lire('f.wav', 2); boucle('chef', filtre(c, 45, 'high'), 0, '112k', .125)
    for nom, f, l, k in [('victoire', 'v.mp3', 32, 3), ('defaite', 'd.mp3', 26, 5)]:
        y = lire(f, 2); a = (np.abs(y).max(1) > .003).argmax(); y = y[a:a + int(l * SR)].copy(); q = int(k * SR); y[-q:] *= np.linspace(1, 0, q)[:, None] ** 2; ecrire(nom, y, '112k', -3)


for q in ('bruits', 'boucles', 'musique'):
    if q in QUOI: globals()[q]()
