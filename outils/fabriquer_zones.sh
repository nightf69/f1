#!/bin/bash
# Refabrique les trois cartes des quêtes : forêt des Veilleurs, crypte, cimes.
#   OUT        dossier de travail
#   SPP        rayons par point de lumière (48 pour le jeu, 4 pour un essai)
#   NM         dossier qui contient node_modules (gltf-transform et meshoptimizer), s'il n'est pas dans le PATH
# Il faut Python avec numpy, scipy, pillow et bpy 5.3. Noms possibles : anciens crypte cimes.
set -e
ICI=$(cd "$(dirname "$0")" && pwd); MODELES="$ICI/../modeles"; PY=${PY:-python}; export OUT SPP=${SPP:-48} TH=${TH:-4}; NOMS=${*:-anciens crypte cimes}; GT=${NM:+$NM/node_modules/.bin/}gltf-transform
mkdir -p "$OUT"; [ -d "$OUT/deco" ] || $PY "$ICI/zones.py" deco
for n in $NOMS; do $PY "$ICI/zones.py" geo $n; [ -n "$SANS_LUMIERE" ] || $PY "$ICI/zones.py" cuire $n | grep -v Info; "$GT" meshopt "$OUT/${n}_raw.glb" "$MODELES/$n.glb" --level medium; cp "$OUT/$n.json" "$OUT/$n.bin" "$OUT/${n}_lum.webp" "$OUT/${n}_soleil.webp" "$MODELES/"; done
node "$ICI/alleger.mjs" "$OUT" $(echo $NOMS | tr ' ' ,)
