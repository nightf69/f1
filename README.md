# Rôdeur

Un jeu de combat en 3D à la troisième personne, dans le navigateur. Une caméra te filme et le rôdeur fait tes gestes : tu balances les bras, il marche ; tu boxes, il se bat ; tu bandes un arc, il tire. Neuf scènes mènent du bois à la cour du château, où le sénéchal attend.

## Jouer

1. Ouvre https://nightf69.github.io/f1/ dans Chrome ou Edge, sur un PC, branché à la télé si tu peux. (La page existe une fois GitHub Pages activé sur ce dépôt.)
2. Choisis la caméra du PC, ou le téléphone : dans ce cas, scanne le code affiché à l'écran.
3. Place-toi à deux ou trois mètres de la caméra, visible de la tête aux hanches, avec une lumière devant toi.
4. Suis l'échauffement, un geste à la fois. Lève les deux bras pour le passer.

Le jeu garde la dernière scène atteinte : l'accueil propose d'y repartir.

## Les gestes

Balance les bras le long du corps pour marcher. Plie les coudes et accélère pour courir. Le rôdeur suit le chemin tout seul ; penche-toi sur le côté pour le quitter. Pour reculer, écarte les deux bras de chaque côté, mains basses, et tiens la pose.

Le combat reprend les règles du jeu de boxe. Poings près du visage, tu pares. Penche-toi contre un coup droit ou un uppercut, baisse-toi contre un crochet : l'adversaire reste ouvert une seconde et tes coups font 65 % de dégâts en plus. Un losange rouge se remplit au-dessus de celui qui va frapper. Après trois coups qui touchent, un crochet ou un uppercut projette l'adversaire et renverse ceux de derrière.

Pour l'arc, tends un bras vers l'écran et amène l'autre main à ta joue, coude à hauteur d'épaule. La visée part sur l'ennemi le plus proche de l'axe ; bouge le bras tendu pour la corriger. Écarte la main de la joue d'un coup sec et la flèche part. L'arc ne sort pas quand un adversaire est au contact. La visée monte jusqu'à 70 degrés. Sous un archer trop haut ou caché par le mur, le rôdeur recule tout seul pendant que tu bandes l'arc, jusqu'à l'endroit d'où il peut tirer.

Chaque coup porté, paré ou esquivé remplit la jauge d'or. Pleine, lève les deux bras : une onde renverse tout le monde à cinq mètres et demi à la ronde. Si tu tombes, frappe dans le vide pour te relever avant dix. À la troisième chute dans une scène, elle recommence.

## Au clavier

Les flèches font marcher, flèche bas fait reculer sans se retourner, Maj fait courir, la souris tourne la caméra. En combat, les flèches esquivent et S recule. F et J donnent les droites, D et K les crochets, C et N les uppercuts, Maj vise le corps, Espace pare, E lance l'onde. Garde le clic gauche ou R enfoncé pour tendre l'arc, relâche pour tirer. Échap met en pause, M coupe le son.

## Ce que voit la caméra

L'image reste dans l'appareil qui filme. Avec le téléphone, seules les positions de treize points du corps partent vers le PC, en liaison directe. Le service public de PeerJS met les deux appareils en relation au départ. S'il ne répond pas, il reste la caméra du PC.

## Précision de la lecture

Les essais ont été faits avec une personne virtuelle filmée par une caméra virtuelle et lue par MediaPipe. Ces chiffres ne viennent donc pas d'une vraie webcam. Sur 274 secondes de film, la marche est reconnue sur 95 % des images, la course sur toutes, 28 arcs sur 30 sont vus et aucune flèche ne part toute seule. Le rôdeur démarre environ une demi-seconde après le premier balancement et s'arrête trois quarts de seconde après le dernier. Le recul a été jugé à part, sur 328 secondes de film : les treize gestes sont vus, une demi-seconde après le début du mouvement, et aucun recul ne part pendant la marche, la course, la garde, les coups ou le tir. La lecture des coups vient du jeu de boxe, qui en donne les chiffres.

## Si le jeu rame

Au chargement, le jeu chronomètre la carte graphique et choisit une qualité d'image. La page peut se recharger une ou deux fois au premier lancement, le temps de trouver la bonne. En partie, il baisse la définition dès que des images arrivent en retard et la remonte quand il y a de la marge.

Le menu pause permet de choisir l'image à la main : légère, simple, belle ou maximale. Il affiche aussi les images par seconde, les lectures de la caméra par seconde et le nom de la carte graphique.

Si l'accueil prévient que la 3D est calculée sans la carte graphique, active l'accélération graphique dans les paramètres du navigateur, rubrique Système. Un PC portable sur batterie peut aussi brider le navigateur : branche-le.

## Réglages dans l'adresse

`?qualite=haute`, `moyenne`, `basse` ou `legere` fixe la qualité d'image.

`?lecture=CPU-lite` force la lecture du corps sur le processeur, utile si la carte graphique pose problème. Autres valeurs : `GPU-full`, `GPU-lite`, `CPU-full`.

`?scene=3` commence à la scène voulue, de 0 à 8.

## Lancer en local

Il n'y a rien à compiler.

```bash
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000. La caméra du téléphone exige une adresse en https : elle ne marche donc qu'une fois le jeu en ligne.

## Le code

`js/main.js` tient les écrans, les entrées et la boucle. `rendu.js` fait l'image, `monde.js` le décor, `perso.js` et `anim.js` les personnages et leurs mouvements, `arc.js` l'arc, les flèches et la cape. `combat.js` contient les règles et les adversaires, `niveau.js` les neuf scènes, `camera.js` les cadrages, `marques.js` les repères dessinés sur l'image. `reglage.js` choisit la qualité d'image. `pose.js` ouvre la webcam, `detect.js` transforme les points du corps en gestes. `lien.js` relie le téléphone.

`outils/` contient les scripts qui ont fabriqué les personnages, le décor et les sons, et le banc d'essai des gestes (`outils/gestes/`). Le jeu n'en a pas besoin. `outils/alleger.mjs` fabrique les modèles allégés (`modeles/*_leger.glb`). `outils/version_clavier.py` prépare une copie sans caméra, pour les pages qui interdisent la webcam.

## Sources

Le corps des personnages part du maillage de base de MakeHuman et des masques de peau de MPFB, tous deux en CC0. Tenues, armes, décor, textures et animations sont faits par du code. Musiques et bruitages viennent d'enregistrements CC0 dont la liste est dans `sons/SOURCES.md`.

Bibliothèques incluses dans `vendor/` : Three.js (MIT), MediaPipe Tasks Vision et ses modèles de pose (Apache 2.0), PeerJS (MIT), qrcode-generator de Kazuhiko Arase (MIT). Polices : Grenze et Grenze Gotisch (SIL Open Font License 1.1).
