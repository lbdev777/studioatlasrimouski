# Les quatre designs du 30 décembre 2026

Maquettes de page d'accueil préparées pour que le propriétaire choisisse la direction artistique du site public. Rien d'ici n'est
servi par le site (dossier exclu dans `.assetsignore`). Une fois le choix fait, on garde le design retenu et on efface le reste.

- `contenu.py` : l'argumentaire commun (questions par métier, tout ce qu'on sait faire, forfaits, comparaison, étapes, questions).
- `rue.py`, `carte.py`, `facture.py`, `journee.py` : un design chacun. `SORTIE=/un/dossier python3 maquettes/rue.py` écrit la page.
- `choix.html` : la page qui les présente. Elle s'attend à trouver les quatre pages, `fonts/` et `img/` à côté d'elle.
- `cotes.json` : le tracé de la côte. © les contributeurs d'OpenStreetMap (ODbL), via `@geo-maps/earth-coastlines-100m`.
- `carte.py` demande `pip install shapely`.
- Polices, toutes libres (SIL OFL), tirées des paquets `@fontsource` : Besley, Hanken Grotesk, Libre Caslon Condensed, Alegreya Sans,
  Libre Franklin, Mynerve, Sofia Sans et Sofia Sans Extra Condensed.

Prix du marché cités : relevés le 30 décembre 2026 (site vitrine au Québec, 1 500 $ à 5 000 $ ; plateforme de boutique, 49 $ par mois
plus des frais par vente). À revérifier avant la mise en ligne. Aucun compétiteur n'y est nommé, à la demande du propriétaire.
