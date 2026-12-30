# La rue commerçante du design 1, dessinée en SVG. Lumière : d'en haut, à gauche. Aucun nom de commerce, seulement des métiers.
import random
G = 560                                   # le trottoir
R = random.Random(1608)

def r(x, y, w, h, f, x2=""): return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" fill="{f}"{" " + x2 if x2 else ""}/>'
def p(d, f, x2=""): return f'<path d="{d}" fill="{f}"{" " + x2 if x2 else ""}/>'
def l(x1, y1, x2, y2, c, w=2, x3=""): return f'<path d="M{x1:g} {y1:g}L{x2:g} {y2:g}" stroke="{c}" stroke-width="{w:g}" fill="none"{" " + x3 if x3 else ""}/>'
def t(x, y, s, size, c, x2=""): return f'<text x="{x:g}" y="{y:g}" font-size="{size:g}" fill="{c}" text-anchor="middle"{" " + x2 if x2 else ""}>{s}</text>'

def clin(x, y, w, h, base, trait, pas=11):          # déclin de bois
    s = r(x, y, w, h, base); d = "".join(f"M{x:g} {yy:g}h{w:g}" for yy in range(int(y + pas), int(y + h), pas))
    return s + f'<path d="{d}" stroke="{trait}" stroke-width="1.6" fill="none"/>'
def brique(x, y, w, h, base, fonce, clair, n=70):
    s = r(x, y, w, h, base); a = b = ""
    for _ in range(n):
        ry = y + 6 + 9 * R.randrange(int((h - 12) / 9)); rx = x + 4 + 19 * R.randrange(max(1, int((w - 24) / 19))) + (9 if (int(ry) // 9) % 2 else 0)
        if rx + 16 > x + w: continue
        d = f"M{rx:g} {ry:g}h16v6h-16z"
        if R.random() < .6: a += d
        else: b += d
    return s + p(a, fonce) + p(b, clair)
def fen(x, y, w, h, cadre="#FFFDF6", cols=2, rows=2, seuil=True, rideau="", linteau=""):
    s = ""
    if linteau: s += r(x - 7, y - 13, w + 14, 10, linteau)
    s += r(x - 5, y - 5, w + 10, h + 10, cadre) + r(x, y, w, h, "var(--vitre)")
    if rideau: s += p(f"M{x} {y}h{w*.34:g}q-2 {h*.5:g} -{w*.26:g} {h*.72:g}h-{w*.08:g}z", rideau) + p(f"M{x+w} {y}h-{w*.34:g}q2 {h*.5:g} {w*.26:g} {h*.72:g}h{w*.08:g}z", rideau)
    s += p(f"M{x+w*.12:g} {y+h}L{x+w*.52:g} {y}h{w*.2:g}L{x+w*.32:g} {y+h}z", "#fff", 'opacity=".22" class="reflet"')
    for i in range(1, cols): s += r(x + w * i / cols - 1.6, y, 3.2, h, cadre)
    for i in range(1, rows): s += r(x, y + h * i / rows - 1.6, w, 3.2, cadre)
    if seuil: s += r(x - 9, y + h + 5, w + 18, 6, cadre) + r(x - 9, y + h + 11, w + 18, 4, "#0B1B2A", 'opacity=".22"')
    return s
def porte(x, y, w, h, c, cadre="#FFFDF6", vitre=.55):
    return r(x - 6, y - 6, w + 12, h + 6, cadre) + r(x, y, w, h, c) + r(x + w * .16, y + h * .08, w * .68, h * vitre, "var(--vitre)") + p(f"M{x+w*.2:g} {y+h*(vitre+.08):g}L{x+w*.5:g} {y+h*.08:g}h{w*.16:g}L{x+w*.36:g} {y+h*(vitre+.08):g}z", "#fff", 'opacity=".22" class="reflet"') + f'<circle cx="{x+w*.86:g}" cy="{y+h*.72:g}" r="3.4" fill="#F2C14E"/>' + r(x - 6, y + h - 3, w + 12, 7, "#8C8577")
def auvent(x, y, w, h, a, b, n, deb=14):          # toile rayée, avec son ombre sur la façade
    s = p(f"M{x-deb} {y+h+13}h{w+2*deb}v20h-{w+2*deb}z", "#0B1B2A", 'opacity=".2"')
    for i in range(n):
        x1, x2 = x + w * i / n, x + w * (i + 1) / n; b1, b2 = x - deb + (w + 2 * deb) * i / n, x - deb + (w + 2 * deb) * (i + 1) / n
        c = a if i % 2 == 0 else b
        s += p(f"M{x1:.1f} {y}L{x2:.1f} {y}L{b2:.1f} {y+h}v6q0 11 -{(b2-b1)/2:.1f} 11t-{(b2-b1)/2:.1f} -11v-6z", c)
    return s + p(f"M{x} {y}h{w}l{deb*.45:.1f} {h*.42:.1f}h-{w+deb*.9:.1f}z", "#fff", 'opacity=".13"')
def enseigne(x, y, w, h, fond, texte, c, size, bord="", x2=""):
    s = r(x + 3, y + 5, w, h, "#0B1B2A", 'opacity=".25" rx="4"') + r(x, y, w, h, fond, 'rx="4"')
    if bord: s += f'<rect x="{x+5}" y="{y+5}" width="{w-10}" height="{h-10}" fill="none" stroke="{bord}" stroke-width="2" rx="2"/>'
    return s + t(x + w / 2, y + h / 2 + size * .35, texte, size, c, x2)
def ombre(x, y, w, h, f=.13, part=.09): return p(f"M{x+w*(1-part):g} {y}H{x+w:g}V{y+h}H{x+w*(1-part):g}z", "#0B1B2A", f'opacity="{f}"')
def lampe(x, y, d=1): return f'<path d="M{x} {y}q{14*d} -14 {24*d} 0" stroke="#22303C" stroke-width="3" fill="none"/>' + p(f"M{x+16*d} {y}h{16*d}l{4*d} 9h-{24*d}z", "#22303C") + f'<ellipse class="halo" cx="{x+24*d}" cy="{y+16}" rx="16" ry="9" fill="#FFD777"/>'

def cantine(x):
    w = 330; y = 372; s = ""
    s += r(x, y, w, G - y, "#FFF8EA") + clin(x, y + 96, w, G - y - 96, "#D8402E", "#B73121", 12)
    s += r(x - 8, y - 12, w + 16, 16, "#EDE3CD") + r(x, y + 4, w, 5, "#0B1B2A", 'opacity=".25"')
    s += "".join(l(x + 60 + i * 210, y - 12, x + 60 + i * 210, y - 44, "#3B4650", 5) for i in range(2))
    s += enseigne(x + 22, y - 104, w - 44, 66, "#D8402E", "Casse-croûte", "#FFF8EA", 34, "#FFD98A")
    s += p(f"M{x+w-40} {y-92}l26 -20l-3 14l18 -3l-26 21l3 -13z", "#FFC93C")
    # guichets
    s += r(x + 20, y + 28, 190, 78, "#2B3944") + r(x + 26, y + 34, 178, 66, "var(--vitre)") + p(f"M{x+44} {y+100}l44 -66h26l-44 66z", "#fff", 'opacity=".22" class="reflet"') + r(x + 112, y + 34, 5, 66, "#2B3944")
    s += r(x + 12, y + 104, 206, 10, "#C9CFD2") + r(x + 12, y + 114, 206, 4, "#0B1B2A", 'opacity=".3"')
    # personne au comptoir
    s += f'<circle cx="{x+70}" cy="{y+64}" r="11" fill="#C98A62"/>' + p(f"M{x+52} {y+100}q2 -24 18 -24t18 24z", "#fff") + p(f"M{x+58} {y+58}q12 -14 24 0z", "#D8402E")
    s += auvent(x + 14, y + 2, 202, 24, "#D8402E", "#FFF8EA", 11, 12)
    # menu et porte
    s += r(x + 234, y + 30, 76, 66, "#17332B") + "".join(l(x + 243, y + 44 + i * 11, x + 243 + (34, 28, 38, 24)[i], y + 44 + i * 11, "#F4EFE0", 2.6) + l(x + 291, y + 44 + i * 11, x + 302, y + 44 + i * 11, "#FFC93C", 2.6) for i in range(4))
    s += ombre(x, y, w, G - y)
    # guirlande
    s += f'<path d="M{x+w-4} {y-10}q60 46 118 4" stroke="#22303C" stroke-width="2" fill="none"/>' + "".join(f'<circle class="ampoule" cx="{x+w+14+i*22}" cy="{y+7+(8,13,14,8,-1)[i]}" r="4.6" fill="#FFD777"/>' for i in range(5))
    # table à pique-nique
    a = x + w + 14
    s += r(a, G - 46, 96, 8, "#C98B4C") + r(a - 12, G - 26, 34, 6, "#B1773C") + r(a + 74, G - 26, 34, 6, "#B1773C") + l(a + 22, G - 40, a + 6, G, "#8F5D2C", 6) + l(a + 74, G - 40, a + 90, G, "#8F5D2C", 6)
    s += p(f"M{a+36} {G-46}l-4 -16h22l-4 16z", "#fff") + "".join(l(a + 36 + i * 4, G - 60, a + 34 + i * 5, G - 72 - (i % 2) * 4, "#F2B632", 3.4) for i in range(5))
    return s, w + 110

def salon(x):
    w = 226; y = 196; s = brique(x, y, w, G - y, "#A9492F", "#943C25", "#BC5B3F", 150)
    s += r(x - 10, y - 18, w + 20, 20, "#2E6E68") + r(x - 14, y - 26, w + 28, 9, "#3B857E") + "".join(r(x + 6 + i * 31, y + 2, 12, 12, "#2E6E68") for i in range(7)) + r(x, y + 14, w, 5, "#0B1B2A", 'opacity=".2"')
    for j in range(2):
        for i in range(2): s += fen(x + 34 + i * 96, y + 40 + j * 96, 56, 62, "#FFFDF6", 2, 2, True, "#F3D9C4" if (i + j) % 2 else "", "#D9B9A0")
    s += r(x, G - 142, w, 142, "#2E6E68") + r(x, G - 142, w, 6, "#1F524D")
    s += r(x + 16, G - 100, 122, 78, "#FFFDF6") + r(x + 21, G - 95, 112, 68, "var(--vitre)")
    # miroirs et chaise
    s += f'<ellipse cx="{x+50}" cy="{G-66}" rx="14" ry="20" fill="#FFFDF6" opacity=".8"/>' + p(f"M{x+82} {G-34}v-22q0 -8 8 -8h12q8 0 8 8v22z", "#17332B") + r(x + 94, G - 34, 5, 8, "#8b9") + p(f"M{x+34} {G-27}l40 -68h20l-40 68z", "#fff", 'opacity=".2" class="reflet"')
    s += porte(x + 158, G - 104, 48, 104, "#F1B24A")
    s += enseigne(x + 14, G - 140, w - 28, 32, "#FFFDF6", "Coiffure", "#1F524D", 23)
    # enseigne suspendue : ciseaux
    s += l(x + w, G - 176, x + w + 34, G - 176, "#22303C", 4) + f'<circle cx="{x+w+22}" cy="{G-150}" r="21" fill="#F1B24A"/><circle cx="{x+w+22}" cy="{G-150}" r="21" fill="none" stroke="#22303C" stroke-width="3"/><path d="M{x+w+13} {G-162}l18 20m0 -20l-18 20" stroke="#22303C" stroke-width="3" stroke-linecap="round"/><circle cx="{x+w+12}" cy="{G-139}" r="4" fill="none" stroke="#22303C" stroke-width="2.6"/><circle cx="{x+w+32}" cy="{G-139}" r="4" fill="none" stroke="#22303C" stroke-width="2.6"/>'
    return s + ombre(x, y, w, G - y), w

def garage(x):
    w = 372; y = 356; s = clin(x, y, w, G - y, "#E9EEF0", "#C9D3D8", 14)
    s += p(f"M{x-10} {y+4}V{y-34}h70l24 -26h{w-168}l24 26h70v38z", "#1D5C8A") + p(f"M{x-10} {y-4}h{w+20}v8h-{w+20}z", "#15466B")
    s += t(x + w / 2, y - 18, "Garage", 42, "#fff")
    for i in range(2):
        a = x + 22 + i * 128
        s += r(a - 5, G - 128, 116, 128, "#15466B")
        if i == 0:
            s += r(a, G - 122, 106, 122, "#22303C") + r(a, G - 122, 106, 18, "#C9D3D8") + r(a, G - 122, 106, 122, "var(--vitre)", 'opacity=".28"')
            # auto sur le pont
            s += r(a + 14, G - 46, 78, 6, "#F1B24A") + r(a + 24, G - 40, 7, 40, "#8C979E") + r(a + 76, G - 40, 7, 40, "#8C979E") + p(f"M{a+8} {G-52}q0 -14 14 -15l10 -15q2 -3 6 -3h24q5 0 8 4l11 14q14 2 14 15z", "#C8402E") + p(f"M{a+34} {G-68}l7 -11h11v11zM{a+56} {G-79}h7l8 11h-15z", "#CFE6EE") + f'<circle cx="{a+27}" cy="{G-52}" r="8" fill="#111C24"/><circle cx="{a+77}" cy="{G-52}" r="8" fill="#111C24"/>'
        else:
            s += r(a, G - 122, 106, 122, "#fff") + "".join(r(a, G - 122 + k * 24, 106, 2.4, "#C9D3D8") for k in range(1, 5)) + "".join(r(a + 7 + k * 25, G - 92, 18, 15, "var(--vitre)") for k in range(4))
    s += fen(x + 284, G - 122, 62, 44, "#15466B", 2, 1) + r(x + 292, G - 54, 46, 54, "#1D5C8A") + r(x + 298, G - 48, 34, 20, "var(--vitre)")
    s += "".join(f'<ellipse cx="{x+w+24}" cy="{G-8-i*15}" rx="21" ry="8.5" fill="#1B2730"/><ellipse cx="{x+w+24}" cy="{G-10-i*15}" rx="9" ry="3.4" fill="#4C5B66"/>' for i in range(4))
    return s + ombre(x, y, w, G - y, .1, .05), w + 48

def boutique(x):
    w = 262; y = 300; s = clin(x, y, w, G - y, "#F1B24A", "#D99730", 11)
    # toit mansardé
    s += p(f"M{x-10} {y+2}q22 -40 30 -112h{w-40}q8 72 30 112z", "#37474F") + "".join(f'<path d="M{x-2+0} {y-10-i*18}h{w+4}" stroke="#2A373E" stroke-width="2" opacity=".7"/>' for i in range(0)) + p(f"M{x+16} {y-110}h{w-32}v-9h-{w-32}z", "#FFFDF6") + r(x - 14, y, w + 28, 10, "#FFFDF6") + r(x, y + 10, w, 5, "#0B1B2A", 'opacity=".2"')
    d = "".join(f"M{x+26+(k%2)*12+i*24:g} {y-18-k*20:g}l12 0" for k in range(5) for i in range(int((w - 60) / 24)))
    s += f'<path d="{d}" stroke="#4C5E68" stroke-width="3"/>'
    for i in range(2):
        a = x + 50 + i * 106
        s += p(f"M{a-10} {y-62}l37 -26l37 26z", "#FFFDF6") + p(f"M{a-2} {y-62}l29 -20l29 20z", "#5A6B75") + r(a - 4, y - 62, 62, 60, "#FFFDF6") + fen(a + 6, y - 54, 42, 42, "#FFFDF6", 2, 2, False, "#DCEBE4")
    for i in range(3): s += fen(x + 26 + i * 80, y + 28, 50, 60, "#FFFDF6", 2, 2, True, "" if i == 1 else "#F6E3C0")
    s += r(x, G - 134, w, 134, "#6B2F2A") + r(x, G - 134, w, 6, "#521F1B")
    s += r(x + 14, G - 98, 152, 80, "#FFFDF6") + r(x + 19, G - 93, 142, 70, "var(--vitre)")
    # mannequin, chandails, sac
    s += p(f"M{x+42} {G-80}q10 6 20 0l9 11l-7 8v26h-24v-26l-7 -8z", "#2E6E68") + r(x + 50, G - 34, 4, 11, "#22303C") + p(f"M{x+88} {G-58}h34v10h-34zM{x+90} {G-46}h30v10h-30zM{x+88} {G-34}h34v10h-34z", "#C8402E") + p(f"M{x+90} {G-46}h30v10h-30z", "#1D5C8A") + p(f"M{x+134} {G-24}v-26h18v26z", "#F1B24A") + f'<path d="M{x+138} {G-50}q5 -12 10 0" stroke="#22303C" stroke-width="2" fill="none"/>' + p(f"M{x+30} {G-23}l44 -70h20l-44 70z", "#fff", 'opacity=".16" class="reflet"')
    s += porte(x + 190, G - 100, 50, 100, "#1D5C8A") + enseigne(x + 14, G - 132, w - 28, 30, "#FFFDF6", "Boutique", "#6B2F2A", 22)
    return s + ombre(x, y, w, G - y), w

def boulangerie(x):
    w = 244; y = 322; s = clin(x, y, w, G - y, "#F7F1E3", "#DDD3BC", 11)
    s += p(f"M{x-18} {y+4}L{x+w/2} {y-122}L{x+w+18} {y+4}z", "#B73B2A") + p(f"M{x+w/2} {y-122}L{x+w+18} {y+4}h-26L{x+w/2} {y-98}z", "#8F2B1D") + p(f"M{x+16} {y+4}L{x+w/2} {y-86}L{x+w-16} {y+4}z", "#F7F1E3")
    s += f'<circle cx="{x+w/2}" cy="{y-26}" r="25" fill="#FFFDF6"/><circle cx="{x+w/2}" cy="{y-26}" r="20" fill="var(--vitre)"/><path d="M{x+w/2} {y-46}v40m-20 -20h40" stroke="#FFFDF6" stroke-width="3"/>'
    s += r(x + w - 62, y - 118, 26, 66, "#8D5B44") + r(x + w - 66, y - 124, 34, 9, "#6F4230") + f'<path class="fumee" d="M{x+w-49} {y-130}q-14 -18 2 -34t-2 -36" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".75"/>'
    for i in range(3): s += fen(x + 26 + i * 72, y + 22, 44, 50, "#B73B2A", 2, 2, True, "#FFE9C9" if i != 1 else "")
    s += r(x + 14, G - 106, 142, 86, "#B73B2A") + r(x + 19, G - 101, 132, 76, "var(--vitre)")
    # étagères de pains
    s += r(x + 19, G - 62, 132, 5, "#B1773C") + r(x + 19, G - 30, 132, 5, "#B1773C") + "".join(p(f"M{x+26+i*30} {G-62}q0 -17 12 -17t12 17z", ("#C98234", "#DB9A46", "#B9702A", "#DB9A46")[i]) for i in range(4)) + "".join(f'<ellipse cx="{x+38+i*36}" cy="{G-36}" rx="14" ry="6.5" fill="{("#E0A450", "#C98234", "#E0A450")[i]}"/>' for i in range(3)) + p(f"M{x+34} {G-25}l46 -76h20l-46 76z", "#fff", 'opacity=".18" class="reflet"')
    s += auvent(x + 12, G - 126, 146, 20, "#2E6E68", "#FFFDF6", 9, 10)
    s += porte(x + 180, G - 102, 46, 102, "#2E6E68")
    s += enseigne(x + 14, G - 160, w - 28, 30, "#B73B2A", "Boulangerie", "#FFF8EA", 21)
    return s + ombre(x, y, w, G - y), w

def entrepreneur(x):
    w = 306; y = 316; s = clin(x, y + 40, w, G - y - 40, "#2F6B4F", "#25573F", 12)
    s += r(x - 8, y, w + 16, 46, "#2F6B4F") + r(x + 40, y - 30, w - 80, 34, "#2F6B4F") + r(x - 13, y - 8, 53, 9, "#FFFDF6") + r(x + w - 40, y - 8, 53, 9, "#FFFDF6") + r(x + 35, y - 38, w - 70, 10, "#FFFDF6") + r(x - 8, y + 46, w + 16, 5, "#0B1B2A", 'opacity=".22"') + f'<circle cx="{x+w/2}" cy="{y-13}" r="9" fill="#F1B24A"/>'
    s += enseigne(x + 18, y + 2, w - 36, 42, "#FFFDF6", "Entrepreneur", "#25573F", 29, "#F1B24A")
    s += r(x + 20, G - 124, 104, 124, "#FFFDF6") + r(x + 26, G - 118, 92, 118, "#C6A06A") + "".join(l(x + 26 + i * 18.4, G - 118, x + 26 + i * 18.4, G, "#A9834F", 2) for i in range(1, 5)) + p(f"M{x+26} {G-118}L{x+118} {G-10}M{x+118} {G-118}L{x+26} {G-10}", "none", 'stroke="#FFFDF6" stroke-width="8"')
    s += fen(x + 146, G - 118, 56, 56, "#FFFDF6", 2, 2) + porte(x + 252, G - 104, 42, 104, "#F1B24A")
    # échelle
    s += l(x + 214, G, x + 226, y + 62, "#D9B06A", 5) + l(x + 232, G, x + 244, y + 62, "#D9B06A", 5) + "".join(l(x + 215 + i * 1.6, G - 18 - i * 22, x + 233 + i * 1.6, G - 18 - i * 22, "#D9B06A", 4) for i in range(8))
    s += ombre(x, y + 40, w, G - y - 40)
    # camionnette
    a = x + w + 12
    s += p(f"M{a} {G-16}v-36h84l6 -30q2 -8 10 -8h28q7 0 10 6l13 28l22 5q7 2 7 9v26z", "#FFFDF6") + p(f"M{a} {G-34}h180v18h-180z", "#DDE5E8") + p(f"M{a+98} {G-54}l5 -24h16v24zM{a+125} {G-78}h7l11 24h-18z", "var(--vitre)") + f'<circle cx="{a+34}" cy="{G-13}" r="14" fill="#1B2730"/><circle cx="{a+34}" cy="{G-13}" r="6" fill="#AEBAC1"/><circle cx="{a+142}" cy="{G-13}" r="14" fill="#1B2730"/><circle cx="{a+142}" cy="{G-13}" r="6" fill="#AEBAC1"/>' + "".join(r(a - 14 + i * 4, G - 60 - i * 7, 100, 6, ("#C98B4C", "#DBA765", "#B1773C")[i]) for i in range(3))
    return s, w + 208

def auberge(x):
    w = 350; y = 262; s = clin(x, y, w, G - y, "#CFE0E4", "#AFC6CC", 11)
    s += p(f"M{x-16} {y+4}L{x+40} {y-96}h{w-80}L{x+w+16} {y+4}z", "#8F2B1D") + p(f"M{x+w-40} {y-96}L{x+w+16} {y+4}h-40L{x+w-66} {y-96}z", "#0B1B2A", 'opacity=".2"') + "".join(l(x + 46 + i * 26, y - 96, x - 8 + 26 * i * 1.13 + i * 1.5, y, "#7A2417", 2) for i in range(1, 11))
    for i in range(3):
        a = x + 58 + i * 96
        s += p(f"M{a-10} {y-34}l34 -34l34 34z", "#FFFDF6") + r(a - 4, y - 34, 56, 38, "#FFFDF6") + fen(a + 6, y - 28, 36, 28, "#FFFDF6", 2, 1, False)
    s += r(x - 16, y, w + 32, 9, "#FFFDF6")
    for i in range(4): s += fen(x + 28 + i * 82, y + 30, 46, 62, "#FFFDF6", 2, 2, True, "#fff" if i % 2 else "#F3D9C4")
    # galerie
    s += r(x - 22, y + 128, w + 44, 14, "#FFFDF6") + r(x - 22, y + 142, w + 44, 5, "#0B1B2A", 'opacity=".22"')
    for i in range(3): s += fen(x + (22, 222, 288)[i], G - 122, 44, 74, "#FFFDF6", 2, 3, False, "#F3D9C4")
    s += porte(x + 128, G - 124, 58, 110, "#8F2B1D")
    s += r(x - 22, G - 14, w + 44, 14, "#D9D3C4") + "".join(r(x - 18 + i * 62.3, y + 142, 8, G - y - 156, "#FFFDF6") for i in range(7) if i not in (3,)) + r(x - 22, G - 50, 140, 5, "#FFFDF6") + r(x + 204, G - 50, 168, 5, "#FFFDF6") + "".join(r(x - 14 + i * 11, G - 46, 3, 32, "#FFFDF6") for i in range(12)) + "".join(r(x + 208 + i * 11, G - 46, 3, 32, "#FFFDF6") for i in range(15))
    s += r(x + 110, G - 8, 96, 8, "#BFB8A6")
    s += enseigne(x + 96, y + 104, w - 192, 32, "#22506B", "Auberge", "#FFF8EA", 23)
    return s + ombre(x, y, w, G - y, .1, .05), w + 24

def kiosque(x):
    w = 236; y = 424; s = r(x + 8, y, 10, G - y, "#8F5D2C") + r(x + w - 18, y, 10, G - y, "#8F5D2C") + r(x + 18, y, w - 36, 62, "#0B1B2A", 'opacity=".28"')
    s += f'<circle cx="{x+118}" cy="{y+34}" r="13" fill="#E3B08C"/>' + p(f"M{x+92} {G-62}q0 -34 26 -34t26 34z", "#2E6E68") + p(f"M{x+98} {y+30}q20 -26 40 0q-20 -8 -40 0z", "#E8CF8A")
    s += r(x, G - 66, w, 12, "#C98B4C") + r(x + 6, G - 54, w - 12, 54, "#B1773C") + "".join(l(x + 6, G - 54 + i * 14, x + w - 6, G - 54 + i * 14, "#8F5D2C", 2) for i in range(1, 4))
    for i, (c, n) in enumerate((("#D8402E", 6), ("#E98A2B", 6), ("#4F8F3A", 5), ("#F1C93C", 6))):
        a = x + 10 + i * 56
        s += p(f"M{a} {G-66}h48l-5 -20h-38z", "#DBA765") + "".join(f'<circle cx="{a+9+(k%4)*10+(5 if k>3 else 0)}" cy="{G-86-(7 if k>3 else 0)}" r="6.6" fill="{c}"/>' for k in range(n))
    s += auvent(x, y - 34, w, 34, "#4F8F3A", "#FFFDF6", 9, 16)
    s += enseigne(x + 26, G - 46, w - 52, 34, "#FFF8EA", "Maraîcher", "#2F5C22", 23)
    return s, w

def vide(x):
    w = 268; y = 286; s = brique(x, y, w, G - y, "#D8CDB9", "#C6B9A1", "#E6DDCC", 130)
    s += r(x - 10, y - 20, w + 20, 22, "#22303C") + r(x - 14, y - 28, w + 28, 9, "#33424E") + r(x, y + 2, w, 5, "#0B1B2A", 'opacity=".2"')
    for i in range(3): s += fen(x + 26 + i * 82, y + 32, 50, 64, "#22303C", 2, 2, True)
    s += r(x, G - 138, w, 138, "#22303C")
    s += r(x + 14, G - 92, 156, 74, "#FFFDF6") + r(x + 19, G - 87, 146, 64, "var(--vitre)") + p(f"M{x+34} {G-23}l40 -64h20l-40 64z", "#fff", 'opacity=".2" class="reflet"')
    s += porte(x + 194, G - 98, 52, 98, "#F1B24A")
    s += r(x + 12, G - 134, w - 24, 36, "#FFFDF6", 'rx="4"') + f'<rect x="{x+17}" y="{G-129}" width="{w-34}" height="26" fill="none" stroke="#22303C" stroke-width="2.4" stroke-dasharray="7 6" rx="2"/>' + t(x + w / 2, G - 109, "Votre commerce", 21, "#22303C")
    s += r(x + 48, G - 70, 88, 34, "#FFC93C", 'transform="rotate(-4 %g %g)"' % (x + 92, G - 53)) + t(x + 92, G - 46, "À vous", 22, "#22303C", 'transform="rotate(-4 %g %g)"' % (x + 92, G - 53))
    return s + ombre(x, y, w, G - y), w

def lampadaire(x): return r(x - 3, G - 190, 6, 190, "#22303C") + r(x - 8, G - 12, 16, 12, "#22303C") + p(f"M{x-13} {G-190}h26l-5 -26h-16z", "#22303C") + p(f"M{x-9} {G-193}h18l-3 -19h-12z", "#FFE7A3", 'class="lanterne"') + p(f"M{x-15} {G-216}h30l-15 -12z", "#22303C") + f'<circle class="halo" cx="{x}" cy="{G-203}" r="44" fill="#FFD777"/>'

RUE = [("cantine", "Casse-croûte", cantine), ("salon", "Coiffure", salon), ("garage", "Garage", garage), ("boutique", "Boutique", boutique), ("boulangerie", "Boulangerie", boulangerie), ("entrepreneur", "Entrepreneur", entrepreneur), ("auberge", "Auberge", auberge), ("maraicher", "Maraîcher", kiosque), ("vous", "Votre commerce", vide)]

def rue():
    x = 40; s = ""; pos = {}
    for i, (k, nom, f) in enumerate(RUE):
        d, w = f(x); pos[k] = (x, w)
        s += f'<g class="b" data-k="{k}" tabindex="0" role="button" aria-label="{nom}">{d}</g>'
        x += w + (30 if k != "maraicher" else 36)
        if i in (1, 3, 6): x += 34 if i == 1 else 0; s += lampadaire(x - 4); x += 24
    L = x + 20
    sol = r(0, G, L, 26, "var(--trottoir)") + r(0, G + 26, L, 5, "#0B1B2A", 'opacity=".25"') + "".join(l(i, G, i - 8, G + 26, "#0B1B2A", 1.4, 'opacity=".18"') for i in range(60, int(L), 92))
    return f'<svg class="rue" viewBox="0 120 {L} {G+31-120}" role="group" aria-label="Une rue commerçante. Touchez un commerce.">{sol}{s}</svg>', L, pos
