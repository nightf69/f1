#!/bin/bash
# Refabrique les personnages et leurs textures.
#   MH_DATA    dossier « makehuman/data » du dépôt makehuman
#   MPFB_TEX   dossier « data/textures » du dépôt mpfb2
#   OUT        dossier de travail
# Il faut Python avec numpy, scipy, pillow et bpy 5.3, et gltf-transform (npm) dans le PATH.
set -e
ICI=$(cd "$(dirname "$0")" && pwd); MODELES="$ICI/../modeles"; PY=${PY:-python}; export MH_DATA MPFB_TEX OUT TH=${TH:-1} SPP=${SPP:-3}
mkdir -p "$OUT/tex" "$MODELES"; NOMS=${*:-heros brigand archer colosse chef}
if [ -z "$CUIRE_SEUL" ]; then for n in $NOMS; do $PY "$ICI/build.py" $n; $PY "$ICI/export.py" $n; done; fi
for n in $NOMS; do
  gltf-transform meshopt "$OUT/${n}_raw.glb" "$MODELES/$n.glb" --level medium; cp "$OUT/$n.json" "$MODELES/"
  $PY -c "from PIL import Image; Image.open('$OUT/${n}_oeil.png').save('$MODELES/${n}_oeil.webp', quality=92)"
done
for n in $NOMS; do for m in corps tenue; do for c in col orm nor; do
  r=1024; [ $n = heros ] && r=2048; echo "$r $n $m $c"
done; done; done | xargs -P ${PAR:-3} -L 1 sh -c 'RES=$0 '"$PY"' "'"$ICI"'/bake.py" $1 $2 $3 | grep Ko'
for n in $NOMS; do cp "$OUT"/tex/${n}_*.webp "$MODELES/"; done
