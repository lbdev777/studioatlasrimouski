# La maquette de Rimouski

Tout le décor du site sort d'ici : les vrais bâtiments, les vraies rues et la vraie rive du centre-ville, en 3D, rendus avec Cycles.

- `ville.json` : bâtiments, rues, stationnements, parcs et eau, en mètres. Repère tourné de 45° : `u` suit la rive vers le nord-est,
  `v` va vers le fleuve. Origine : 48,452 N, 68,52 O. Tiré d'OpenStreetMap le 30 décembre 2026.
  **© les contributeurs d'OpenStreetMap, sous licence ODbL** : la mention doit rester au pied du site, et une base dérivée reste sous ODbL.
- Les **hauteurs sont estimées** selon l'emprise au sol (les étages connus d'OpenStreetMap sont respectés). Le relief n'y est pas.
- `trace.py` puis `vecteurs.py` : comment `ville.json` a été tiré du plan. `plan.py` : la rive en SVG, pour l'en-tête des pages.
- `vues.py` : les caméras. `maquette.py` : la scène. `silhouettes.py` : les bâtiments qu'on peut toucher. `images.py` : les WebP et `tours.json`.

## Refaire une image

    pip install bpy shapely mapbox_earcut opencv-python pillow        # bpy = Blender 5 en module Python
    cd outils/ville && mkdir -p rendus
    python3 maquette.py jour-l rendus/jour-l.png 2560 1440 64         # vue, sortie, largeur, hauteur, échantillons
    python3 maquette.py jour-l rendus/id-l.png 2560 1440 1 ident      # une couleur par bâtiment, pour silhouettes.py
    python3 silhouettes.py && python3 images.py

Vues : `jour-l`, `jour-m`, `nuit-l`, `nuit-m` (accueil), `prix-l`, `prix-m` (les tours), `f1` à `f4` (forfaits). `l` = large, `m` = cellulaire.

**Si un prix change** : la hauteur des tours vient de `T` dans `vues.py`. `outils/site.py` refuse d'écrire l'accueil tant que l'image ne suit pas.

**Ajouter un commerce client sur la carte** : `accent` dans `vues.py` peint un bâtiment en orange.
