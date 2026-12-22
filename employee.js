// Bureau des employés : les sites en fenêtres, comme la vue des tâches d'un ordinateur.
// Chaque aperçu est le vrai site, dans un cadre isolé (bac à sable). Seuls les cadres près de l'écran existent :
// à 500 sites, on n'en charge qu'une poignée à la fois.
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  let { sites, droits, types, essai, jeton } = JSON.parse($("#donnees").textContent);
  const main = $("#fenetres"), q = $("#q"), selType = $("#type"), curseur = $("#taille"), outils = $("#outils"), retour = $("#retour"), avis = $("#avis");
  const boutonsEtat = [...document.querySelectorAll(".etats button")];
  const filtre = { etat: "", type: "", texte: "" };
  const GROUPES = [
    ["actif", "Clients actifs", "Sites en ligne sur leur domaine."],
    ["prospect", "Prospects", "Aperçus privés préparés pour des commerces. Aucun n’est client."],
    ["suspendu", "Suspendus", "Sites archivés, hors ligne."],
  ];
  const ETAT = { actif: "En ligne", prospect: "Prospect", suspendu: "Suspendu" };
  const LARGEUR = 1280, HAUTEUR = 800;          // l'écran d'ordinateur simulé dans chaque fenêtre
  const EN_MEME_TEMPS = 4, PLAFOND = 36;          // chargements simultanés ; cadres gardés hors de l'écran
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const svg = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const CRAYON = svg("M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 2ZM14.5 5.5l3 3");
  const AGRANDIR = svg("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5");

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plat = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const heure = (t) => new Date(t).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
  const lisible = (hex) => { // texte foncé ou clair selon le fond
    const n = parseInt(String(hex).slice(1), 16), l = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.6 ? "#0B1B33" : "#FFFFFF";
  };
  const adresseDe = (s) => s.etat === "actif" ? s.domaine || "/apercu/" + s.slug : s.etat === "prospect" ? "/apercu/" + s.slug : s.domaine || "hors ligne";
  const publicDe = (s) => s.etat === "actif" && s.domaine ? "https://" + s.domaine + "/" : s.etat === "suspendu" ? "/employee/apercu/" + s.id : "/apercu/" + s.slug;
  const cle = (s) => [s.id, s.nom, s.slug, s.domaine, s.etat, s.type, s.metier, s.ville, s.demandes, s.depuis, s.c ? s.c.bg + s.c.hd + s.c.acc : ""].join("|");
  function attente(s) {
    const h = Math.round(48 - (Date.now() - s.depuis) / 36e5);
    return { retard: h < 0, texte: `${s.demandes} demande${s.demandes > 1 ? "s" : ""} en attente, ${h < 0 ? `en retard de ${-h} h` : `reste ${h} h`}` };
  }

  // ---------- les fenêtres ----------
  const vues = new Map();        // id du site → sa fenêtre
  const vivantes = new Set();    // fenêtres qui ont un cadre chargé ou en chargement
  const file = [];
  let enCours = 0, ouverte = null, appareil = innerWidth < 700 ? "cellulaire" : "ordinateur", courant = 0, aRefaire = false;

  function tuile(s) {
    const li = document.createElement("li");
    li.className = "case";
    const a = s.demandes ? attente(s) : null, nom = esc(s.nom), adr = esc(adresseDe(s));
    li.innerHTML = `<article class="fenetre" data-etat="${s.etat}" aria-label="${nom}">
<header class="titre"><span class="mono" aria-hidden="true">${esc((plat(s.nom).match(/[a-z0-9]/) || ["?"])[0].toUpperCase())}</span><h3 title="${nom}">${nom}</h3><span class="ou">${adr}</span>
<span class="etat"><i></i><span>${ETAT[s.etat]}</span></span>
${droits.modifier ? `<a class="modifier" href="/admin/sites/${s.id}" target="_blank" rel="noopener" tabindex="-1" title="Modifier ${nom}" aria-label="Modifier ${nom}">${CRAYON}</a>` : ""}</header>
<div class="vue"><div class="ecran"></div><button type="button" class="ouvrir" tabindex="-1" aria-label="Agrandir ${nom}, ${ETAT[s.etat].toLowerCase()}"><span class="loupe" aria-hidden="true">${AGRANDIR}</span></button></div>
<footer class="bas">${essai ? '<span class="marque-essai">Essai</span>' : ""}<span class="adresse">${adr}</span><span class="frais"></span></footer>
${a ? `<a class="attente${a.retard ? " retard" : ""}" href="/admin/portail" target="_blank" rel="noopener" tabindex="-1">${a.texte}</a>` : ""}
<p class="alerte" hidden>Aperçu en panne : le site ne s’est pas affiché.</p></article>`;
    const fen = li.firstElementChild;
    if (s.c) {
      for (const k of ["bg", "hd", "acc", "fg"]) fen.style.setProperty("--" + k, s.c[k]);
      fen.style.setProperty("--sur-acc", lisible(s.c.acc));
    }
    return { site: s, cle: cle(s), li, fen, ecran: $(".ecran", fen), cadre: null, etat: "vide", proche: false, minuteur: 0, vu: 0 };
  }

  const guetteur = new IntersectionObserver((es) => {
    for (const e of es) {
      const v = vues.get(+e.target.dataset.id);
      if (!v) continue;
      v.proche = e.isIntersecting;
      if (v.proche) demander(v);
    }
    alleger();
  }, { rootMargin: "500px 0px" });
  const mesureur = new ResizeObserver((es) => { for (const e of es) { const v = vues.get(+e.target.closest(".case").dataset.id); if (v) ajuster(v); } });

  function demander(v) {
    if (v.cadre) return;
    file.push(v);
    pomper();
  }
  function pomper() {
    while (enCours < EN_MEME_TEMPS && file.length) {
      const v = file.shift();
      if (!v.cadre && (v.proche || v === ouverte) && vues.get(v.site.id) === v) creer(v);
    }
  }
  const adresseCadre = (v) => `/employee/apercu/${v.site.id}?m=${v.site.modifie}&j=${jeton}`;
  function creer(v) {
    const f = document.createElement("iframe");
    // Sans « allow-same-origin » : la page affichée n'a accès ni à la session, ni au bureau.
    f.setAttribute("sandbox", "allow-scripts");
    f.title = "Aperçu de " + v.site.nom;
    f.inert = v !== ouverte;
    f.src = adresseCadre(v);
    f.addEventListener("load", () => { if (v.cadre === f && v.etat === "charge") { clearTimeout(v.minuteur); v.minuteur = setTimeout(() => fini(v, false), 1500); } });
    v.cadre = f; v.etat = "charge"; enCours++; vivantes.add(v);
    v.minuteur = setTimeout(() => fini(v, false), 20000);
    v.ecran.append(f);
    mesureur.observe(v.ecran);
    ajuster(v);
  }
  // Dit à la page si elle est en vignette (pas de barre de défilement, remontée en haut) ou agrandie.
  const direVue = (v) => { try { v.cadre.contentWindow.postMessage({ atlas: "vue", grande: v === ouverte }, "*"); } catch {} };
  // ok : la page a dit « je suis affichée ». Sinon (erreur du serveur, délai dépassé), c'est une alerte technique.
  function fini(v, ok) {
    if (v.etat !== "charge") return;
    clearTimeout(v.minuteur); enCours--; v.etat = ok ? "pret" : "panne";
    v.fen.classList.toggle("pret", ok); v.fen.classList.toggle("panne", !ok);
    $(".alerte", v.fen).hidden = ok;
    if (ok) { v.vu = Date.now(); $(".frais", v.fen).textContent = "Aperçu de " + heure(v.vu); direVue(v); }
    pomper();
  }
  function liberer(v) {
    if (!v.cadre || v === ouverte) return;
    if (v.etat === "charge") { clearTimeout(v.minuteur); enCours--; }
    mesureur.unobserve(v.ecran); v.cadre.remove(); v.cadre = null; v.etat = "vide"; vivantes.delete(v);
    v.fen.classList.remove("pret");
  }
  function alleger() {
    if (vivantes.size <= PLAFOND) return;
    for (const v of vivantes) { if (vivantes.size <= PLAFOND) break; if (!v.proche) liberer(v); }
    pomper();
  }
  function recharger(v) {
    if (!v.cadre) return;
    if (v.etat !== "charge") enCours++;
    v.etat = "charge"; clearTimeout(v.minuteur); v.minuteur = setTimeout(() => fini(v, false), 20000);
    // « replace » : recharger un aperçu n'ajoute rien à l'historique du navigateur.
    const u = adresseCadre(v) + "&r=" + Date.now();
    try { v.cadre.contentWindow.location.replace(u); } catch { v.cadre.src = u; }
  }
  // Le cadre garde la largeur d'un vrai écran, puis il est réduit à la taille de sa fenêtre.
  function ajuster(v) {
    if (!v.cadre) return;
    const L = v.ecran.clientWidth, H = v.ecran.clientHeight;
    if (!L || !H) return;
    let l = LARGEUR, marge = 0, plafond = Infinity;
    if (v === ouverte) {
      if (appareil === "ordinateur") l = Math.max(L, 1100);
      else if (appareil === "tablette") { l = 820; plafond = 1180; marge = L > 860 ? 20 : 0; }
      else if (L < 440) l = L;
      else { l = 390; plafond = 844; marge = 20; }
    }
    const e = Math.min(1, (L - 2 * marge) / l), h = v === ouverte ? Math.min(plafond, Math.round((H - 2 * marge) / e)) : HAUTEUR;
    v.cadre.style.width = l + "px"; v.cadre.style.height = h + "px";
    v.cadre.style.transform = `translate(${Math.round((L - l * e) / 2)}px,${marge}px) scale(${e})`;
  }

  window.addEventListener("message", (m) => {
    const d = m.data;
    if (!d || typeof d.atlas !== "string") return;
    let v = null;
    for (const x of vivantes) if (x.cadre && x.cadre.contentWindow === m.source) { v = x; break; }
    if (!v) return;
    if (d.atlas === "pret") {
      const neuf = v.etat === "charge" && v.fen.classList.contains("pret");
      fini(v, true);
      if (neuf) { v.fen.classList.add("neuf"); setTimeout(() => v.fen.classList.remove("neuf"), 1600); }
    } else if (d.atlas === "echap" && v === ouverte) fermer();
    else if (d.atlas === "lien" && v === ouverte) annoncer(`« ${String(d.texte || "Ce lien").slice(0, 60)} » mène à ${String(d.href || "").slice(0, 120)}`, /^https?:\/\//.test(d.href) ? d.href : "");
  });

  // ---------- message au bas de l'écran ----------
  let minuteurAvis = 0;
  function annoncer(texte, lien) {
    avis.textContent = texte;
    if (lien) { const a = document.createElement("a"); a.href = lien; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Ouvrir"; avis.append(a); }
    avis.hidden = false; clearTimeout(minuteurAvis); minuteurAvis = setTimeout(() => (avis.hidden = true), 7000);
  }

  // ---------- la grille : trois groupes, dans l'ordre des noms ----------
  const listes = {};
  function charpente() {
    main.innerHTML = GROUPES.map(([k, titre, note]) => `<section class="groupe" data-groupe="${k}" aria-labelledby="g-${k}"><header><h2 id="g-${k}">${titre} <span class="n"></span></h2><p>${note}</p></header><ul class="grille"></ul>${k === "actif"
      ? '<div class="vide" hidden><h3>Aucun client actif pour l’instant</h3><p>Un site devient actif à sa mise en ligne sur son domaine. D’ici là, les aperçus préparés pour des commerces restent des prospects.</p></div>' : ""}</section>`).join("")
      + `<div class="vide" id="rien" hidden><h3></h3><p></p><button type="button" class="bouton" data-action="tout-voir">Tout afficher</button></div>`;
    for (const [k] of GROUPES) listes[k] = $(`[data-groupe="${k}"] .grille`, main);
  }
  // Ne touche que les fenêtres qui ont changé : les autres gardent leur aperçu déjà chargé.
  function synchroniser(nouveaux) {
    sites = nouveaux;
    const garde = new Set(sites.map((s) => s.id));
    if (ouverte && (!garde.has(ouverte.site.id) || ouverte.cle !== cle(sites.find((s) => s.id === ouverte.site.id)))) { aRefaire = true; return; }
    for (const [id, v] of vues) if (!garde.has(id)) { liberer(v); guetteur.unobserve(v.li); v.li.remove(); vues.delete(id); }
    for (const [k] of GROUPES) {
      const ordre = sites.filter((s) => s.etat === k);
      let suivant = null; // la fenêtre devant laquelle insérer, en remontant la liste
      for (let i = ordre.length - 1; i >= 0; i--) {
        const s = ordre[i];
        let v = vues.get(s.id);
        if (v && v.cle === cle(s)) {
          if (v.site.modifie !== s.modifie) { v.site = s; recharger(v); } else v.site = s;
        } else {
          if (v) { liberer(v); guetteur.unobserve(v.li); v.li.remove(); }
          v = tuile(s); v.li.dataset.id = s.id; vues.set(s.id, v);
          listes[k].insertBefore(v.li, suivant);
          guetteur.observe(v.li);
        }
        suivant = v.li;
      }
    }
    types = types || {};
    const presents = [...new Set(sites.map((s) => s.type))].sort((a, b) => (types[a] || a).localeCompare(types[b] || b, "fr"));
    selType.innerHTML = '<option value="">Tous</option>' + presents.map((t) => `<option value="${esc(t)}">${esc(types[t] || t)}</option>`).join("");
    selType.value = presents.includes(filtre.type) ? filtre.type : (filtre.type = "");
    appliquer();
  }

  // ---------- recherche et filtres ----------
  function appliquer() {
    const mots = plat(filtre.texte).split(/\s+/).filter(Boolean);
    const n = { "": 0, actif: 0, prospect: 0, suspendu: 0 }, total = { actif: 0, prospect: 0, suspendu: 0 };
    let montres = 0;
    for (const v of vues.values()) {
      const s = v.site;
      total[s.etat]++;
      if (!v.index) v.index = plat([s.nom, s.domaine, s.slug, s.metier, s.ville, types[s.type]].join(" "));
      const autres = (!filtre.type || s.type === filtre.type) && mots.every((m) => v.index.includes(m));
      if (autres) { n[""]++; n[s.etat]++; }
      const vu = autres && (!filtre.etat || s.etat === filtre.etat);
      v.li.hidden = !vu;
      if (vu) montres++;
    }
    for (const b of boutonsEtat) { b.setAttribute("aria-pressed", String(b.dataset.etat === filtre.etat)); $("b", b).textContent = n[b.dataset.etat]; }
    const precis = !!(filtre.type || mots.length);
    // Sans aucun client actif, le groupe reste affiché et le dit, plutôt que de disparaître.
    const aucunClient = total.actif === 0 && !precis && (!filtre.etat || filtre.etat === "actif") && vues.size > 0;
    for (const [k] of GROUPES) {
      const g = listes[k].parentElement, dedans = filtre.etat ? (filtre.etat === k ? n[k] : 0) : n[k];
      g.hidden = !dedans && !(k === "actif" && aucunClient);
      $(".n", g).textContent = dedans;
      if (k === "actif") $(".vide", g).hidden = !aucunClient;
    }
    const rien = $("#rien");
    rien.hidden = vues.size > 0 && (montres > 0 || aucunClient);
    if (!rien.hidden) {
      const vide = !vues.size;
      $("h3", rien).textContent = vide ? "Aucun site enregistré" : mots.length ? `Aucun site ne correspond à « ${filtre.texte.trim()} »` : "Aucun site dans cette sélection";
      $("p", rien).textContent = vide ? "Les sites créés dans la console apparaissent ici, chacun dans sa fenêtre." : "Essayez un autre nom, ou retirez un filtre.";
      $("button", rien).hidden = vide;
    }
    if (!vues.has(courant) || vues.get(courant).li.hidden) courant = (visibles()[0] || { site: { id: 0 } }).site.id;
    marquerCourant();
  }
  const visibles = () => [...main.querySelectorAll(".case:not([hidden])")].map((li) => vues.get(+li.dataset.id)).filter(Boolean);
  // Une seule fenêtre à la fois est dans l'ordre des tabulations ; les flèches déplacent ce point.
  let marquee = null;
  function marquerCourant() {
    const v = vues.get(courant), pose = (x, t) => { for (const e of x.fen.querySelectorAll(".ouvrir, .modifier, .attente")) e.tabIndex = t; };
    if (marquee && marquee !== v) pose(marquee, -1);
    if (v) pose(v, v === ouverte ? -1 : 0);
    marquee = v || null;
  }
  function viser(v) {
    if (!v) return;
    courant = v.site.id; marquerCourant();
    $(".ouvrir", v.fen).focus({ preventScroll: true });
    v.li.scrollIntoView({ block: "nearest", behavior: reduit ? "auto" : "smooth" });
  }
  function voisin(dx, dy) {
    const liste = visibles(), i = liste.findIndex((v) => v.site.id === courant);
    if (i < 0) return liste[0];
    if (dx) return liste[i + dx];
    const a = liste[i].li.getBoundingClientRect();
    let mieux = null, score = Infinity;
    for (const v of liste) {
      const b = v.li.getBoundingClientRect(), ecart = (b.top - a.top) * dy;
      if (ecart < 8) continue;
      const s = ecart * 4 + Math.abs(b.left - a.left);
      if (s < score) { score = s; mieux = v; }
    }
    return mieux;
  }

  // ---------- agrandir une fenêtre, revenir au bureau ----------
  const autour = [$(".barre"), $(".filtres"), $(".pied")];
  function transition(f) {
    if (reduit || !document.startViewTransition) { f(); return Promise.resolve(); }
    const t = document.startViewTransition(f);
    t.updateCallbackDone.catch((e) => console.error(e)); // une erreur dans notre code ne doit pas passer sous silence
    t.ready.catch(() => {});                              // un passage interrompu par le suivant n'est pas une erreur
    return t.finished.catch(() => {});
  }
  function poser(v) {       // la fenêtre devient le plein écran ; sa place dans la grille est gardée
    v.li.style.height = v.li.offsetHeight + "px";
    v.fen.classList.add("ouverte");
    $(".titre", v.fen).prepend(retour); v.fen.append(outils);
    retour.hidden = outils.hidden = false;
    $('[data-action="onglet"]', outils).href = publicDe(v.site);
    const m = $('[data-action="modifier"]', outils); m.hidden = !droits.modifier; m.href = "/admin/sites/" + v.site.id;
    const liste = visibles(), i = liste.indexOf(v);
    $("#rang").textContent = `${i + 1} sur ${liste.length}`;
    $('[data-action="precedent"]', outils).disabled = i <= 0; $('[data-action="suivant"]', outils).disabled = i < 0 || i >= liste.length - 1;
    for (const b of outils.querySelectorAll("[data-appareil]")) b.setAttribute("aria-pressed", String(b.dataset.appareil === appareil));
    v.fen.dataset.largeur = appareil;
    if (v.cadre) { v.cadre.inert = false; ajuster(v); direVue(v); } else creer(v);
  }
  function ranger(v) {
    v.fen.classList.remove("ouverte"); delete v.fen.dataset.largeur; v.li.style.height = "";
    if (v.cadre) { v.cadre.inert = true; direVue(v); }
  }
  // L'adresse suit la fenêtre agrandie (« #site-12 ») : le bouton Précédent du navigateur, ou le geste de retour
  // d'un cellulaire, revient au bureau au lieu de quitter la page, et l'adresse d'un site peut être gardée.
  let pousse = false;
  const TITRE = document.title;
  let cible = null, fermeture = false;   // un geste répété pendant le passage ne relance rien
  function ouvrir(v, parHistorique) {
    if (!v || v === ouverte || v === cible) return;
    const ancre = "#site-" + v.site.id;
    if (!parHistorique && location.hash !== ancre) { if (ouverte || pousse) history.replaceState(null, "", ancre); else { history.pushState(null, "", ancre); pousse = true; } }
    document.title = v.site.nom + " · " + TITRE;
    cible = v;
    if (!ouverte) v.fen.style.viewTransitionName = "fenetre";
    transition(() => {
      cible = null;
      const avant = ouverte;
      if (avant === v) return;
      // D'un site au suivant : l'ancien plein écran se fond dans le nouveau.
      if (avant) { ouverte = null; ranger(avant); ajuster(avant); avant.fen.style.viewTransitionName = ""; }
      v.fen.style.viewTransitionName = "fenetre";
      ouverte = v; courant = v.site.id;
      document.body.classList.add("ouvert");
      for (const e of autour) e.inert = true;
      poser(v); marquerCourant();
      retour.focus({ preventScroll: true });
    });
  }
  function fermer(parHistorique) {
    if (!ouverte || fermeture) return;
    fermeture = true;
    if (!parHistorique) { if (pousse) history.back(); else if (location.hash) history.replaceState(null, "", location.pathname + location.search); }
    pousse = false; document.title = TITRE;
    avis.hidden = true;
    let v = null;
    transition(() => {
      fermeture = false;
      v = ouverte;
      if (!v) return;
      ouverte = null; ranger(v);
      retour.hidden = outils.hidden = true; document.body.append(retour, outils);
      document.body.classList.remove("ouvert");
      for (const e of autour) e.inert = false;
      ajuster(v); marquerCourant();
      v.li.scrollIntoView({ block: "nearest" });
      $(".ouvrir", v.fen).focus({ preventScroll: true });
      if (aRefaire) { aRefaire = false; synchroniser(sites); }
    }).then(() => { if (v && ouverte !== v && cible !== v) v.fen.style.viewTransitionName = ""; });
  }

  // ---------- gestes ----------
  document.addEventListener("click", (e) => {
    const o = e.target.closest(".ouvrir");
    if (o) return void ouvrir(vues.get(+o.closest(".case").dataset.id));
    const a = e.target.closest("[data-action]"), ap = e.target.closest("[data-appareil]");
    if (ap && ouverte) {
      appareil = ap.dataset.appareil;
      for (const b of outils.querySelectorAll("[data-appareil]")) b.setAttribute("aria-pressed", String(b === ap));
      // Le cadre glisse vers sa nouvelle largeur (seulement ici : à l'ouverture, il arrive déjà à la bonne taille).
      const f = ouverte.fen; f.classList.add("glisse"); setTimeout(() => f.classList.remove("glisse"), 400);
      f.dataset.largeur = appareil; ajuster(ouverte);
      return;
    }
    if (!a) return;
    const quoi = a.dataset.action;
    if (quoi === "fermer") fermer();
    else if (quoi === "actualiser" && ouverte) recharger(ouverte);
    else if ((quoi === "precedent" || quoi === "suivant") && ouverte) { const l = visibles(); ouvrir(l[l.indexOf(ouverte) + (quoi === "suivant" ? 1 : -1)]); }
    else if (quoi === "tout-voir") { filtre.etat = filtre.type = filtre.texte = ""; q.value = ""; selType.value = ""; appliquer(); q.focus(); }
  });
  for (const b of boutonsEtat) b.addEventListener("click", () => { filtre.etat = b.dataset.etat; appliquer(); });
  selType.addEventListener("change", () => { filtre.type = selType.value; appliquer(); });
  q.addEventListener("input", () => { filtre.texte = q.value; appliquer(); });
  main.addEventListener("focusin", (e) => { const li = e.target.closest(".case"); if (li && !ouverte && +li.dataset.id !== courant) { courant = +li.dataset.id; marquerCourant(); } });

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const champ = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
    if (ouverte) {
      if (e.key === "Escape") { e.preventDefault(); fermer(); }
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const l = visibles(), v = l[l.indexOf(ouverte) + (e.key === "ArrowRight" ? 1 : -1)]; if (v) { e.preventDefault(); ouvrir(v); } }
      else if (e.key === "r" || e.key === "R") recharger(ouverte);
      return;
    }
    if (e.target === q && e.key === "Escape") { if (q.value) { q.value = filtre.texte = ""; appliquer(); } else q.blur(); return; }
    if (e.target === q && (e.key === "ArrowDown" || e.key === "Enter")) { e.preventDefault(); return viser(visibles()[0]); }
    if (champ) return;
    if (e.key === "/") { e.preventDefault(); q.focus(); q.select(); return; }
    const pas = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (pas) { e.preventDefault(); const dedans = !!document.activeElement.closest(".case"); viser(dedans ? voisin(pas[0], pas[1]) || vues.get(courant) : vues.get(courant) || visibles()[0]); }
    else if (e.key === "Home" || e.key === "End") { const l = visibles(); e.preventDefault(); viser(e.key === "Home" ? l[0] : l[l.length - 1]); }
  });

  // ---------- taille des fenêtres ----------
  function bornes() {
    const etroit = innerWidth < 700;
    curseur.min = etroit ? 150 : 200; curseur.max = Math.max(+curseur.min + 50, Math.min(720, Math.round(document.documentElement.clientWidth - 28)));
  }
  function tailler(px, garder) {
    curseur.value = px;
    document.documentElement.style.setProperty("--taille", curseur.value + "px");
    if (garder) try { localStorage.setItem("atlas.bureau.taille", curseur.value); } catch {}
  }
  bornes();
  let voulue = innerWidth < 700 ? 320 : 400;
  try { voulue = +localStorage.getItem("atlas.bureau.taille") || voulue; } catch {}
  tailler(voulue);
  curseur.addEventListener("input", () => tailler(curseur.value, true));
  addEventListener("resize", () => { bornes(); if (ouverte) ajuster(ouverte); });

  // ---------- suivre les changements : un site modifié recharge son aperçu tout seul ----------
  let etag = "", sonde = 0;
  async function sonder() {
    try {
      const r = await fetch("/employee/etat", { headers: etag ? { "if-none-match": etag } : {}, cache: "no-store", credentials: "same-origin" });
      if (r.status === 401) return void location.assign("/admin/bureau");
      jeton = r.headers.get("x-atlas-jeton") || jeton;
      if (r.status !== 200) return;
      etag = r.headers.get("etag") || "";
      const d = await r.json();
      droits = d.droits; types = d.types;
      synchroniser(d.sites);
    } catch {}
  }
  function cadence() {
    clearInterval(sonde);
    if (document.visibilityState === "visible") { sonder(); sonde = setInterval(sonder, 15000); }
  }
  document.addEventListener("visibilitychange", cadence);
  addEventListener("focus", sonder);

  const parAdresse = () => vues.get(+(location.hash.match(/^#site-(\d+)$/) || [])[1]);
  addEventListener("popstate", () => { const v = parAdresse(); if (v) { ouvrir(v, true); pousse = true; } else fermer(true); });

  charpente();
  synchroniser(sites);
  ouvrir(parAdresse(), true);
  sonde = setInterval(sonder, 15000);
})();
