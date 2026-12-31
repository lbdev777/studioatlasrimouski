# Les caméras. cam et cible en mètres (u, v, z) ; azel : azimut et hauteur du soleil ; dy : décalage de l'objectif, pour garder du fleuve en haut.
B = dict(soleil=4.2, cielf=.55, azel=(172, 33), flou=.8, std=1, expo=-.22, teinte=(1, .93, .82), ciel=(.40, .63, 1.0), eau=(8, 50, 116))
N = dict(nuit=1, soleil=.05, cielf=.10, ciel=(.12, .22, .55), teinte=(.6, .7, 1), expo=.1)
LARGE = dict(cam=(-880, -350, 320), cible=(-160, 350, 0), lens=39, dy=.036)
CELL = dict(cam=(-640, -300, 430), cible=(-440, 300, 0), lens=55, dy=.17)


def vignette(u, v, accent, d, h):
    return B | dict(cam=(u - d * .8, v - d, h), cible=(u, v, 3), lens=60, accent=accent)


# Les prix en tours : (u, v, côté, bas, haut, matière). 3 cm de haut par dollar, donc 5 000 $ = 150 m.
P = .03
T = [(-548, 398, 30, 0, 459 * P, "nous"), (-392, 398, 30, 0, 588 * P, "autre"), (-243, 398, 30, 0, 1500 * P, "autre"), (-243, 398, 30, 1500 * P, 5000 * P, "verre")]
REP = {"nous": (-548, 398, 459 * P), "plate": (-392, 398, 588 * P), "bas": (-243, 398, 1500 * P), "haut": (-243, 398, 5000 * P)}
TOURS = B | dict(tours=T, rep=REP, azel=(205, 36))

VUES = {
    "jour-l": B | LARGE, "nuit-l": B | N | LARGE, "jour-m": B | CELL, "nuit-m": B | N | CELL,
    "f1": vignette(-154, 190, [(-154, 190)], 100, 80), "f2": vignette(113, 248, [(113, 248)], 100, 80), "f3": vignette(505, 368, [(505, 368)], 112, 88),
    "f4": vignette(-105, 265, [(-128, 233), (-149, 246), (-101, 291), (-82, 299), (-133, 291)], 150, 116),
    "prix-l": TOURS | dict(cam=(-470, -420, 285), cible=(-420, 398, 88), lens=46),
    "prix-m": TOURS | dict(cam=(-440, -420, 430), cible=(-394, 398, 70), lens=80, dy=.11),
}
