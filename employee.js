// Bureau de l'équipe : les sites en fenêtres, comme la vue des tâches d'un ordinateur.
// Chaque aperçu est le vrai site, dans un cadre isolé (bac à sable). Seuls les cadres près de l'écran existent :
// à 500 sites, on n'en charge qu'une poignée à la fois. Une fenêtre agrandie ouvre le travail sur ce site :
// dossiers (alertes d'Atlas Monitor et demandes), éditeur visuel, versions. Ce fichier n'accorde aucun droit :
// il cache ce que le compte ne peut pas faire, et le serveur refuse de toute façon.
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  let { sites, types, essai, jeton, moi, equipe } = JSON.parse($("#donnees").textContent);
  const main = $("#fenetres"), q = $("#q"), selType = $("#type"), selEmploye = $("#employe"), bDossiers = $("#f-dossiers"), curseur = $("#taille"), outils = $("#outils"), retour = $("#retour"), avis = $("#avis"), panneauEl = $("#panneau");
  const boutonsEtat = [...document.querySelectorAll(".etats button")];
  const filtre = { etat: "", type: "", texte: "", dossiers: false, employe: 0 };
  const peux = (d) => moi.droits.includes(d);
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
  const AGRANDIR = svg("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5");

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plat = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const heure = (t) => new Date(t).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
  const quand = (t) => { const d = new Date(t); return (d.toDateString() === new Date().toDateString() ? "" : d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" }) + ", ") + heure(t); };
  const pluriel = (n, un, des) => `${n} ${n > 1 ? des || un + "s" : un}`;
  const delai = (t) => { const h = Math.round((t - Date.now()) / 36e5), a = Math.abs(h), d = a >= 48 ? pluriel(Math.round(a / 24), "jour") : a + " h"; return h < 0 ? "en retard de " + d : "reste " + d; };
  const lisible = (hex) => { // texte foncé ou clair selon le fond
    const n = parseInt(String(hex).slice(1), 16), l = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.6 ? "#0B1B33" : "#FFFFFF";
  };
  const adresseDe = (s) => s.etat === "actif" ? s.domaine || "/apercu/" + s.slug : s.etat === "prospect" ? "/apercu/" + s.slug : s.domaine || "hors ligne";
  const publicDe = (s) => s.etat === "actif" && s.domaine ? "https://" + s.domaine + "/" : s.etat === "suspendu" ? "/employee/apercu/" + s.id : "/apercu/" + s.slug;
  const cle = (s) => [s.id, s.nom, s.slug, s.domaine, s.etat, s.type, s.metier, s.ville, s.c ? s.c.bg + s.c.hd + s.c.acc : ""].join("|");
  // Ce qui bouge sans que la fenêtre change : la veille d'Atlas Monitor, les alertes, les demandes, le brouillon en cours.
  const vif = (s) => JSON.stringify([s.verifie, s.controle, s.alertes, s.demandes, s.echeance, s.brouillon]);
  function peindre(v) {
    const s = v.site, w = $(".veille", v.fen);
    v.vif = vif(s);
    // Un site jamais contrôlé, ou modifié depuis son contrôle, n'est jamais présenté comme étant en bon état.
    w.textContent = s.etat === "suspendu" ? "Hors ligne, non surveillé" : s.verifie ? "Vérifié à " + quand(s.verifie) : s.controle ? "Modifié, à revérifier" : "Jamais vérifié";
    w.className = "veille" + (s.verifie && s.etat !== "suspendu" ? (s.alertes.length ? " ko" : " ok") : "");
    w.title = s.verifie ? "Dernier contrôle d’Atlas Monitor sur l’état actuel du site" : "Atlas Monitor n’a pas encore contrôlé l’état actuel de ce site";
    $(".bandes", v.fen).innerHTML = s.alertes.map((a) => `<button type="button" class="bande signal" data-alerte="${a.id}" tabindex="-1"><strong>Lien brisé</strong> « ${esc(a.element)} », ${a.responsable ? "confié à " + esc(a.responsable) : a.statut === "prise" ? "pris en charge" : "personne ne s’en occupe"}</button>`).join("")
      + (s.demandes ? `<button type="button" class="bande${s.echeance < Date.now() ? " retard" : ""}" data-ouvre="dossiers" tabindex="-1">${pluriel(s.demandes, "demande")} en attente, ${delai(s.echeance)}</button>` : "")
      + (s.brouillon ? `<button type="button" class="bande calme" data-ouvre="${peux("brouillon") ? "edition" : "dossiers"}" tabindex="-1">Brouillon en cours, ${esc(s.brouillon)}</button>` : "");
  }

  // ---------- les fenêtres ----------
  const vues = new Map();        // id du site → sa fenêtre
  const vivantes = new Set();    // fenêtres qui ont un cadre chargé ou en chargement
  const file = [];
  let enCours = 0, ouverte = null, appareil = innerWidth < 700 ? "cellulaire" : "ordinateur", courant = 0, aRefaire = false;

  function tuile(s) {
    const li = document.createElement("li");
    li.className = "case";
    const nom = esc(s.nom), adr = esc(adresseDe(s));
    li.innerHTML = `<article class="fenetre" data-etat="${s.etat}" aria-label="${nom}">
<header class="titre"><span class="mono" aria-hidden="true">${esc((plat(s.nom).match(/[a-z0-9]/) || ["?"])[0].toUpperCase())}</span><h3 title="${nom}">${nom}</h3><span class="ou">${adr}</span>
<span class="etat"><i></i><span>${ETAT[s.etat]}</span></span></header>
<div class="vue"><div class="ecran"></div><button type="button" class="ouvrir" tabindex="-1" aria-label="Agrandir ${nom}, ${ETAT[s.etat].toLowerCase()}"><span class="loupe" aria-hidden="true">${AGRANDIR}</span></button></div>
<footer class="bas">${essai ? '<span class="marque-essai">Essai</span>' : ""}<span class="adresse">${adr}</span><span class="veille"></span></footer>
<div class="bandes"></div>
<p class="alerte" hidden>Aperçu en panne : le site ne s’est pas affiché.</p></article>`;
    const fen = li.firstElementChild;
    if (s.c) {
      for (const k of ["bg", "hd", "acc", "fg"]) fen.style.setProperty("--" + k, s.c[k]);
      fen.style.setProperty("--sur-acc", lisible(s.c.acc));
    }
    const v = { site: s, cle: cle(s), vif: "", li, fen, ecran: $(".ecran", fen), cadre: null, etat: "vide", proche: false, minuteur: 0, y: 0 };
    peindre(v);
    return v;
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
  // La fenêtre agrandie peut montrer le brouillon ou une version passée ; une vignette montre toujours la version en ligne.
  const adresseCadre = (v) => `/employee/apercu/${v.site.id}?m=${v.site.modifie}&j=${jeton}` + (v !== ouverte ? "" : pan.vue === "brouillon" ? "&b=1" : pan.vue.startsWith("v:") ? "&v=" + pan.vue.slice(2) : "");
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
  const poster = (v, m) => { try { v.cadre.contentWindow.postMessage(m, "*"); } catch {} };
  const direVue = (v) => poster(v, { atlas: "vue", grande: v === ouverte, edition: v === ouverte && pan.mode === "edition", y: v === ouverte ? v.y : 0 });
  // ok : la page a dit « je suis affichée ». Sinon (erreur du serveur, délai dépassé), c'est une alerte technique.
  function fini(v, ok) {
    if (v.etat !== "charge") return;
    clearTimeout(v.minuteur); enCours--; v.etat = ok ? "pret" : "panne";
    v.fen.classList.toggle("pret", ok); v.fen.classList.toggle("panne", !ok);
    $(".alerte", v.fen).hidden = ok;
    if (ok) {
      direVue(v);
      if (v === ouverte) {
        if (pan.aMontrer) { poster(v, { atlas: "montrer", ...pan.aMontrer }); pan.aMontrer = null; }
        if (pan.mode === "edition" && pan.bloc) poster(v, { atlas: "choisir", bloc: pan.bloc });
      }
    }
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
    } else if (v !== ouverte) return;
    else if (d.atlas === "echap") echapper();
    else if (d.atlas === "lien") annoncer(`« ${String(d.texte || "Ce lien").slice(0, 60)} » mène à ${String(d.href || "").slice(0, 120)}`, /^https?:\/\//.test(d.href) ? d.href : "");
    else if (d.atlas === "brise") annoncer(`« ${String(d.texte || "Ce lien").slice(0, 60)} » mène à ${String(d.href).slice(0, 60)}, une section qui n’existe pas dans cette page.`);
    else if (d.atlas === "defile") v.y = +d.y || 0;
    else if (d.atlas === "montre" && !d.ok) annoncer("Cet élément n’est pas dans la version affichée.");
    else if (d.atlas === "bloc") choisirBloc(String(d.bloc || ""), String(d.champ || ""));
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
    if (ouverte) {
      const s = sites.find((x) => x.id === ouverte.site.id);
      if (!s || ouverte.cle !== cle(s)) { aRefaire = true; return; }
      // Le site ouvert a bougé (une alerte, un brouillon, un contrôle) : le panneau suit, sauf si on est en train d'y écrire.
      if (vif(s) !== ouverte.vif && pan.mode && !pan.muet && !pan.touche && !pan.sale && !panneauEl.contains(document.activeElement)) setTimeout(charger, 0, true);
    }
    for (const [id, v] of vues) if (!garde.has(id)) { liberer(v); guetteur.unobserve(v.li); v.li.remove(); vues.delete(id); }
    for (const [k] of GROUPES) {
      const ordre = sites.filter((s) => s.etat === k);
      let suivant = null; // la fenêtre devant laquelle insérer, en remontant la liste
      for (let i = ordre.length - 1; i >= 0; i--) {
        const s = ordre[i];
        let v = vues.get(s.id);
        if (v && v.cle === cle(s)) {
          const change = v.site.modifie !== s.modifie;
          v.site = s; v.index = "";
          if (change) recharger(v);
          if (v.vif !== vif(s)) peindre(v);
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
    // Qui je suis, et pour le propriétaire le filtre par employé. « En service » vient de l'horaire inscrit dans la console, rien n'est surveillé.
    $("#moi").textContent = moi.proprio ? "Propriétaire" : moi.nom + (moi.enService ? " · en service" : "");
    $("#f-employe").hidden = !moi.proprio || !equipe.length;
    selEmploye.innerHTML = '<option value="">Toute l’équipe</option>' + equipe.map((e) => `<option value="${e.id}">${esc(e.nom)}${e.enService ? " · en service" : ""}</option>`).join("");
    selEmploye.value = equipe.some((e) => e.id === filtre.employe) ? filtre.employe : ""; filtre.employe = +selEmploye.value || 0;
    appliquer();
  }

  // ---------- recherche et filtres ----------
  function appliquer() {
    const mots = plat(filtre.texte).split(/\s+/).filter(Boolean);
    const n = { "": 0, actif: 0, prospect: 0, suspendu: 0 }, total = { actif: 0, prospect: 0, suspendu: 0 };
    const assignes = filtre.employe ? new Set((equipe.find((e) => e.id === filtre.employe) || {}).sites || []) : null;
    let montres = 0, avecDossier = 0;
    for (const v of vues.values()) {
      const s = v.site;
      total[s.etat]++;
      if (!v.index) v.index = plat([s.nom, s.domaine, s.slug, s.metier, s.ville, types[s.type]].join(" "));
      const base = (!filtre.type || s.type === filtre.type) && mots.every((m) => v.index.includes(m)) && (!assignes || assignes.has(s.id)), dossier = s.alertes.length > 0 || s.demandes > 0;
      if (base && dossier) avecDossier++;
      const autres = base && (!filtre.dossiers || dossier);
      if (autres) { n[""]++; n[s.etat]++; }
      const vu = autres && (!filtre.etat || s.etat === filtre.etat);
      v.li.hidden = !vu;
      if (vu) montres++;
    }
    for (const b of boutonsEtat) { b.setAttribute("aria-pressed", String(b.dataset.etat === filtre.etat)); $("b", b).textContent = n[b.dataset.etat]; }
    bDossiers.setAttribute("aria-pressed", String(filtre.dossiers)); $("b", bDossiers).textContent = avecDossier;
    { const nb = $("#nb-demandes"), n = [...vues.values()].reduce((somme, v) => somme + v.site.demandes, 0); if (nb) { nb.textContent = n; nb.hidden = !n; } }
    const precis = !!(filtre.type || mots.length || filtre.dossiers || filtre.employe);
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
      $("h3", rien).textContent = vide ? (moi.proprio ? "Aucun site enregistré" : "Aucun site ne vous est assigné") : mots.length ? `Aucun site ne correspond à « ${filtre.texte.trim()} »` : filtre.dossiers ? "Aucun dossier ouvert" : "Aucun site dans cette sélection";
      $("p", rien).textContent = vide ? (moi.proprio ? "Les sites créés dans la console apparaissent ici, chacun dans sa fenêtre." : "Le propriétaire du studio choisit les sites de chaque compte. Dès qu’un site vous est assigné, il apparaît ici.")
        : filtre.dossiers && !mots.length ? "Ni alerte d’Atlas Monitor ni demande en attente sur les sites de cette sélection." : "Essayez un autre nom, ou retirez un filtre.";
      $("button", rien).hidden = vide;
    }
    if (!vues.has(courant) || vues.get(courant).li.hidden) courant = (visibles()[0] || { site: { id: 0 } }).site.id;
    marquerCourant();
  }
  const visibles = () => [...main.querySelectorAll(".case:not([hidden])")].map((li) => vues.get(+li.dataset.id)).filter(Boolean);
  // Une seule fenêtre à la fois est dans l'ordre des tabulations ; les flèches déplacent ce point.
  let marquee = null;
  function marquerCourant() {
    const v = vues.get(courant), pose = (x, t) => { for (const e of x.fen.querySelectorAll(".ouvrir, .bande")) e.tabIndex = t; };
    if (marquee && marquee !== v) pose(marquee, -1);
    if (v) pose(v, 0);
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
    $(".titre", v.fen).prepend(retour); v.fen.append(outils, panneauEl);
    retour.hidden = outils.hidden = false;
    $('[data-action="onglet"]', outils).href = publicDe(v.site);
    $('[data-panneau="edition"]', outils).hidden = !peux("brouillon");
    const liste = visibles(), i = liste.indexOf(v);
    $("#rang").textContent = `${i + 1} sur ${liste.length}`;
    $('[data-action="precedent"]', outils).disabled = i <= 0; $('[data-action="suivant"]', outils).disabled = i < 0 || i >= liste.length - 1;
    for (const b of outils.querySelectorAll("[data-appareil]")) b.setAttribute("aria-pressed", String(b.dataset.appareil === appareil));
    v.fen.dataset.largeur = appareil;
    if (v.cadre) { v.cadre.inert = false; ajuster(v); direVue(v); } else creer(v);
  }
  function ranger(v) {
    v.fen.classList.remove("ouverte"); delete v.fen.dataset.largeur; v.li.style.height = ""; v.y = 0;
    quitterPanneau(v);
    if (v.cadre) { v.cadre.inert = true; direVue(v); }
  }
  // L'adresse suit la fenêtre agrandie (« #site-12 ») : le bouton Précédent du navigateur, ou le geste de retour
  // d'un cellulaire, revient au bureau au lieu de quitter la page, et l'adresse d'un site peut être gardée.
  let pousse = false;
  const TITRE = document.title;
  let cible = null, fermeture = false;   // un geste répété pendant le passage ne relance rien
  // mode : le panneau à ouvrir avec la fenêtre (une bande « Lien brisé » ouvre les dossiers) ; apres : quoi faire une fois ses données là.
  function ouvrir(v, parHistorique, mode, apres) {
    if (!v || v === cible) return;
    if (v === ouverte) { if (mode) panneau(mode, apres, true); return; }
    const ancre = "#site-" + v.site.id;
    if (!parHistorique && location.hash !== ancre) { if (ouverte || pousse) history.replaceState(null, "", ancre); else { history.pushState(null, "", ancre); pousse = true; } }
    document.title = v.site.nom + " · " + TITRE;
    cible = v;
    if (!ouverte) v.fen.style.viewTransitionName = "fenetre";
    transition(() => {
      cible = null;
      const avant = ouverte, garde = mode || pan.mode;   // d'un site au suivant, le panneau reste ouvert sur le même travail
      if (avant === v) return;
      // D'un site au suivant : l'ancien plein écran se fond dans le nouveau.
      if (avant) { ouverte = null; ranger(avant); ajuster(avant); avant.fen.style.viewTransitionName = ""; }
      v.fen.style.viewTransitionName = "fenetre";
      ouverte = v; courant = v.site.id;
      document.body.classList.add("ouvert");
      for (const e of autour) e.inert = true;
      poser(v); marquerCourant();
      retour.focus({ preventScroll: true });
      if (garde) panneau(garde, apres, true);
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
      retour.hidden = outils.hidden = panneauEl.hidden = true; document.body.append(retour, outils, panneauEl);
      document.body.classList.remove("ouvert");
      for (const e of autour) e.inert = false;
      ajuster(v); marquerCourant();
      v.li.scrollIntoView({ block: "nearest" });
      $(".ouvrir", v.fen).focus({ preventScroll: true });
      if (aRefaire) { aRefaire = false; synchroniser(sites); }
    }).then(() => { if (v && ouverte !== v && cible !== v) v.fen.style.viewTransitionName = ""; });
  }


  // ---------- le panneau de travail d'une fenêtre agrandie : dossiers, éditeur, versions ----------
  // vue : ce que l'aperçu montre (« ligne », « brouillon » ou « v:12 », une version passée).
  const pan = { mode: "", site: 0, vue: "ligne", ed: null, dossiers: null, versions: null, version: null, bloc: "", choix: null, local: {}, vol: {}, sale: false, touche: false, msg: null, sauve: "", aMontrer: null };
  const revs = new Map();   // site → révision du brouillon qu'on a sous les yeux
  let fileSauve = Promise.resolve(), minuteurSauve = 0;
  const PRIO = { basse: "Basse", normale: "Normale", haute: "Haute" };
  const BLOCS = [["annonce", "Annonce en haut de la page"], ["hero", "Haut de la page"], ["services", "Prix et services"], ["apropos", "À propos"], ["galerie", "Photos"], ["coordonnees", "Horaire et coordonnées"],
    ["rdv", "Formulaire de rendez-vous"], ["soumission", "Formulaire de soumission"], ["contact", "Formulaire de contact"]];
  const JOURS = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];
  const BASCULE = { rdv: "formRdv", soumission: "formSoumission", contact: "formContact" };
  const vignette = (k) => "/img/" + k.split("/").map(encodeURIComponent).join("/") + "?w=480";

  async function api(chemin, corps) {
    try {
      const r = await fetch(chemin, corps === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
      if (r.status === 401) { location.assign("/employee"); return [401, {}]; }
      let d = {};
      try { d = await r.json(); } catch {}
      return [r.status, d];
    } catch { return [0, { erreur: "Le serveur ne répond pas. Vérifiez la connexion, puis réessayez." }]; }
  }
  const refus = (r, defaut) => r.raison || r.refus || r.erreur || defaut;

  function panneau(mode, apres, force) {
    if (!ouverte) return;
    if (mode === pan.mode && !force) mode = "";              // le même bouton referme le panneau
    if (mode === "edition" && !peux("brouillon")) mode = "dossiers";
    sauver();
    Object.assign(pan, { mode, bloc: "", choix: null, version: null, msg: null });
    ouverte.fen.classList.toggle("avec-panneau", !!mode);
    panneauEl.hidden = !mode;
    for (const b of outils.querySelectorAll("[data-panneau]")) b.setAttribute("aria-pressed", String(b.dataset.panneau === mode));
    // L'éditeur travaille sur le brouillon ; sans panneau, l'aperçu revient à la version en ligne.
    const vue = mode === "edition" ? "brouillon" : mode && pan.vue === "brouillon" ? "brouillon" : "ligne";
    if (vue !== pan.vue) voir(vue); else direVue(ouverte);
    if (!mode) return;
    panneauEl.innerHTML = tete() + '<p class="p-vide">Chargement…</p>';
    charger().then(() => apres && pan.mode === mode && apres());
  }
  function quitterPanneau(v) {
    sauver();
    const autre = pan.vue !== "ligne";
    Object.assign(pan, { mode: "", site: 0, vue: "ligne", ed: null, dossiers: null, versions: null, version: null, bloc: "", choix: null, local: {}, vol: {}, sale: false, touche: false, msg: null, sauve: "", aMontrer: null });
    v.fen.classList.remove("avec-panneau");
    for (const b of outils.querySelectorAll("[data-panneau]")) b.setAttribute("aria-pressed", "false");
    if (autre) recharger(v);
  }
  function echapper() { if (pan.mode) panneau(""); else fermer(); }
  function voir(vue) {
    pan.vue = vue;
    if (ouverte) recharger(ouverte);
    majBrouillon();
  }
  // discret : rafraîchissement venu de la veille du bureau ; il s'efface si quelqu'un a commencé à remplir le panneau entre-temps.
  async function charger(discret) {
    if (!ouverte || !pan.mode) return;
    const id = ouverte.site.id, mode = pan.mode;
    const [[st, ed], [, autre]] = await Promise.all([api(`/employee/sites/${id}/edition`), mode === "dossiers" ? api(`/employee/sites/${id}/dossiers`) : mode === "versions" ? api(`/employee/sites/${id}/versions`) : [0, null]]);
    if (!ouverte || ouverte.site.id !== id || pan.mode !== mode || (discret === true && (pan.touche || pan.sale))) return;
    if (st !== 200) { panneauEl.innerHTML = tete() + `<p class="p-msg ko">${esc(refus(ed, "Ce site n’est plus accessible."))}</p>`; return; }
    pan.site = id; pan.ed = ed; revs.set(id, ed.brouillon ? ed.brouillon.rev : 0);
    if (mode === "dossiers") pan.dossiers = autre;
    if (mode === "versions") pan.versions = Array.isArray(autre) ? autre : [];
    rendre();
  }
  const NOM_PAN = { dossiers: "Dossiers", edition: "Modifier", versions: "Versions" };
  const tete = () => `<header class="p-tete"><h2>${NOM_PAN[pan.mode] || ""}</h2><button type="button" class="outil" data-p="fermer" aria-label="Fermer le panneau" title="Fermer le panneau (Échap)">${svg("M6 6l12 12M18 6L6 18")}</button></header>`;
  // Ce que la personne a déplié (dossiers fermés, détail du brouillon) le reste quand le panneau se redessine.
  function garder(f) {
    const o = [".fermes", ".b-diffs"].filter((c) => $(c + "[open]", panneauEl));
    f();
    for (const c of o) { const e = $(c, panneauEl); if (e) e.open = true; }
  }
  function rendre() {
    const haut = panneauEl.scrollTop;
    garder(() => (panneauEl.innerHTML = tete() + `<div id="p-brouillon">${barreBrouillon()}</div><div id="p-corps">${corps()}</div>`));
    panneauEl.scrollTop = haut; pan.touche = false;
  }
  const majBrouillon = () => { const b = $("#p-brouillon"); if (b && pan.ed) garder(() => (b.innerHTML = barreBrouillon())); };
  const majCorps = () => { const c = $("#p-corps"); if (c && pan.ed) c.innerHTML = corps(); };
  const corps = () => pan.mode === "dossiers" ? vueDossiers() : pan.mode === "edition" ? vueEdition() : vueVersions();
  const diffs = (l) => `<dl class="diff">${l.map((x) => `<dt>${esc(x.nom)}</dt><dd><del>${esc(x.avant) || "(vide)"}</del><ins>${esc(x.apres) || "(vide)"}</ins></dd>`).join("")}</dl>`;

  // Le brouillon du site, visible dans les trois panneaux : qui l'a écrit, ce qu'il change, et le choix de ce que l'aperçu montre.
  function barreBrouillon() {
    const b = pan.ed.brouillon;
    let h = pan.msg ? `<p class="p-msg ${pan.msg.genre}" role="status">${esc(pan.msg.texte)}${pan.msg.recharge ? ' <button type="button" class="lien" data-p="recharger">Recharger le brouillon</button>' : ""}</p>` : "";
    if (pan.vue.startsWith("v:")) h += '<p class="p-msg">L’aperçu montre une version passée. <button type="button" class="lien" data-p="vue" data-vue="ligne">Revenir à la version en ligne</button></p>';
    if (!b) return h + (pan.mode === "edition" && peux("brouillon") ? `<p class="p-note">Aucun brouillon pour l’instant : le premier changement en commence un. Rien n’est en ligne avant la publication.${pan.sauve ? ` <span id="p-sauve">${esc(pan.sauve)}</span>` : ""}</p>` : "");
    h += `<section class="brouillon" aria-label="Brouillon"><p class="b-qui"><strong>Brouillon</strong> ${esc(b.auteur)}, ${quand(b.modifie)}<span id="p-sauve">${esc(pan.sauve)}</span></p>
<div class="deux" role="group" aria-label="Version affichée dans l’aperçu"><button type="button" data-p="vue" data-vue="ligne" aria-pressed="${pan.vue === "ligne"}">En ligne</button><button type="button" data-p="vue" data-vue="brouillon" aria-pressed="${pan.vue === "brouillon"}">Brouillon</button></div>`;
    if (b.perime) h += '<p class="p-msg ko">Le site en ligne a changé depuis le début de ce brouillon. Il ne peut plus être publié : annulez-le et repartez de la version en ligne.</p>';
    for (const x of b.brises) h += `<p class="p-msg ko">Dans ce brouillon, « ${esc(x.texte)} » mène à ${esc(x.href)}, une section qui n’existe pas.</p>`;
    h += b.diffs.length ? `<details class="b-diffs"><summary>${pluriel(b.diffs.length, "changement")} par rapport à la version en ligne</summary>${diffs(b.diffs)}</details>` : '<p class="p-note">Ce brouillon est identique à la version en ligne.</p>';
    return h + `<div class="p-actions">${peux("publier") ? `<button type="button" class="plein" data-p="publier"${b.perime || !b.diffs.length ? " disabled" : ""}>Publier</button>` : '<span class="p-note">La publication revient à un compte autorisé.</span>'}${peux("brouillon") ? '<button type="button" class="sobre" data-p="annuler">Annuler le brouillon</button>' : ""}</div></section>`;
  }

  // ----- dossiers : les alertes d'Atlas Monitor et les demandes du commerçant -----
  const faits = (l) => `<dl class="faits">${l.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const journal = (j) => j.length ? `<details class="journal" open><summary>Historique (${j.length})</summary><ol>${j.map((x) => `<li><time>${quand(x.ts)}</time><strong>${esc(x.qui)}</strong><span>${esc(x.detail)}</span></li>`).join("")}</ol></details>` : "";
  const versChamp = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  function releve(d) {
    if (!peux("modifier")) return d.note ? `<p class="note"><strong>Note de relève.</strong> ${esc(d.note)}</p>` : "";
    const ici = equipe.filter((e) => !e.sites || e.sites.includes(pan.site));
    return `<div class="releve"><label>Note de relève<textarea data-c="note" rows="3" maxlength="1200" placeholder="Ce qui a été fait, ce qui reste, ce qu’il faut savoir.">${esc(d.note || "")}</textarea></label>
<div class="cote"><label>Priorité<select data-c="priorite">${Object.keys(PRIO).map((k) => `<option value="${k}"${k === d.priorite ? " selected" : ""}>${PRIO[k]}</option>`).join("")}</select></label><label>Échéance<input type="datetime-local" data-c="echeance" value="${d.echeance ? versChamp(d.echeance) : ""}"></label></div>
<div class="p-actions"><button type="button" class="sobre" data-p="noter">Enregistrer la relève</button></div>
${moi.proprio ? `<div class="cote bas"><label>Responsable<select data-c="employe"><option value="0">Personne</option>${ici.map((e) => `<option value="${e.id}"${e.id === d.responsable_id ? " selected" : ""}>${esc(e.nom)}${e.enService ? " · en service" : ""}</option>`).join("")}</select></label><button type="button" class="sobre" data-p="confier">Confier</button></div>` : ""}</div>`;
  }
  function correction(a) {
    const pub = pan.ed.publie.libres, cles = Object.keys(pub).filter((k) => pub[k].lien === a.cible);
    if (!cles.length) return '<p class="p-note">Ce lien ne vient pas d’une section modifiable d’ici : sa correction demande une intervention technique.</p>';
    const b = pan.ed.brouillon, prevu = b && b.champs.libres[cles[0]] ? b.champs.libres[cles[0]].lien : "";
    return `<div class="correction">${prevu && prevu !== a.cible ? `<p class="p-note">Dans le brouillon, ce lien mène maintenant à <strong>${esc(prevu)}</strong>.</p>` : ""}
<label>Nouvelle destination du lien<select data-c="lien"><option value="" disabled hidden${pan.ed.ancres.some((x) => prevu === "#" + x.id) ? "" : " selected"}>Choisir une section de la page…</option>${pan.ed.ancres.filter((x) => !cles.includes(x.id)).map((x) => `<option value="#${esc(x.id)}"${prevu === "#" + x.id ? " selected" : ""}>${esc(x.nom)}</option>`).join("")}<option value="autre">Autre destination…</option></select></label>
<label hidden>Autre destination<input data-c="autre" maxlength="300" placeholder="#section, https://…, tel: ou mailto:" spellcheck="false" autocapitalize="none"></label>
<div class="p-actions"><button type="button" class="plein" data-p="corriger">Préparer la correction</button></div>
<p class="p-note">La correction va dans le brouillon. Rien ne change en ligne avant la publication, et seul le contrôle d’Atlas Monitor ferme l’incident.</p></div>`;
  }
  function carteAlerte(a) {
    const ouvert = a.statut !== "resolue", aMoi = a.statut === "prise" && (moi.proprio ? !a.responsable_id : a.responsable_id === moi.id);
    return `<article class="dossier${ouvert ? " alerte-ouverte" : ""}" data-genre="alerte" data-id="${a.id}"><h3>Lien brisé : « ${esc(a.element)} »</h3><p>${esc(a.diagnostic)}</p>
${faits([["Page", a.page], ["Détecté", quand(a.detecte)], ["État", !ouvert ? "Fermé par Atlas Monitor, " + quand(a.resolu) : a.statut === "prise" ? "Pris en charge par " + (a.responsable || "le propriétaire") : "Ouvert, personne ne s’en occupe"], ouvert && ["Priorité", PRIO[a.priorite] || a.priorite], ouvert && a.echeance && ["Échéance", quand(a.echeance) + " (" + delai(a.echeance) + ")"]])}
${ouvert ? `<div class="p-actions"><button type="button" class="sobre" data-p="montrer">Montrer dans la page</button>${peux("modifier") && !aMoi ? '<button type="button" class="sobre" data-p="prendre">Prendre en charge</button>' : ""}</div>${peux("modifier") && peux("brouillon") ? correction(a) : ""}${releve(a)}` : a.note ? `<p class="note"><strong>Note de relève.</strong> ${esc(a.note)}</p>` : ""}
${journal(a.journal)}</article>`;
  }
  // Une demande d'un commerçant : le résumé ici, tout le reste (conversation, photos, attente, fermeture) dans sa fiche.
  function carteDemande(d) {
    const ouvert = d.statut === "recue", aMoi = moi.proprio ? false : d.responsable_id === moi.id;
    return `<article class="dossier" data-genre="demande" data-id="${d.id}"><h3>Demande du commerçant</h3><blockquote>${esc(d.texte)}</blockquote>
${faits([["Reçue", quand(d.ts)], ["État", ouvert ? (d.etat === "attente" ? "En attente du commerçant" : d.etat === "traitement" ? "En traitement" : "Reçue") + (d.responsable ? ", confiée à " + d.responsable : d.pris ? "" : ", personne ne s’en occupe") : (d.statut === "faite" ? "Réglée" : "Refusée") + (d.regle ? ", " + quand(d.regle) : "")], ouvert && d.genre !== "hors" && d.etat !== "attente" && ["Échéance", quand(d.echeance) + " (" + delai(d.echeance) + ")"], !ouvert && d.reponse && ["Réponse", d.reponse]])}
<div class="p-actions">${ouvert && peux("modifier") && !aMoi && !d.pris ? '<button type="button" class="sobre" data-p="prendre">Prendre en charge</button>' : ""}<a class="plein" href="/employee/demandes/${d.id}">Ouvrir le dossier</a></div>
${journal(d.journal)}</article>`;
  }
  function vueDossiers() {
    const s = ouverte.site, D = pan.dossiers || { alertes: [], demandes: [] };
    const a1 = D.alertes.filter((a) => a.statut !== "resolue"), a0 = D.alertes.filter((a) => a.statut === "resolue"), d1 = D.demandes.filter((d) => d.statut === "recue"), d0 = D.demandes.filter((d) => d.statut !== "recue");
    return `<section class="veilleur"><p><strong>Atlas Monitor</strong> ${s.etat === "suspendu" ? "ne surveille pas un site hors ligne." : s.verifie ? `a contrôlé l’état actuel de ce site à ${quand(s.verifie)} : ${a1.length ? pluriel(a1.length, "problème") : "aucun problème"}.` : s.controle ? "n’a pas encore contrôlé ce site depuis sa dernière modification. Son état n’est pas connu." : "n’a jamais contrôlé ce site. Son état n’est pas connu."}</p>
<button type="button" class="sobre" data-p="controler">Contrôler maintenant</button></section>
${a1.map(carteAlerte).join("")}${d1.map(carteDemande).join("")}${a1.length || d1.length ? "" : '<p class="p-vide">Aucun dossier ouvert pour ce site.</p>'}
${a0.length || d0.length ? `<details class="fermes"><summary>Dossiers fermés (${a0.length + d0.length})</summary>${a0.map(carteAlerte).join("")}${d0.map(carteDemande).join("")}</details>` : ""}`;
  }
  function montrer(a) {
    pan.aMontrer = { href: a.cible, texte: a.element };
    // L'alerte décrit la version en ligne : c'est elle qu'on montre.
    if (pan.vue !== "ligne") voir("ligne");
    else if (ouverte.etat === "pret") { poster(ouverte, { atlas: "montrer", ...pan.aMontrer }); pan.aMontrer = null; }
  }

  // ----- éditeur visuel : on clique une section dans le site, ses champs s'ouvrent ici ; tout va dans le brouillon -----
  function valeurs() {
    const o = { ...(pan.ed.brouillon ? pan.ed.brouillon.champs : pan.ed.publie) };
    for (const c of [pan.vol, pan.local]) for (const k in c) o[k] = k === "libres" || k === "mesure" ? { ...o[k], ...c[k] } : c[k];
    return o;
  }
  const texte = (k, nom, max, long, v, plus = "") => `<label>${nom}${long ? `<textarea data-k="${k}" rows="${long}" maxlength="${max}"${plus}>${esc(v)}</textarea>` : `<input data-k="${k}" maxlength="${max}" value="${esc(v)}"${plus}>`}</label>`;
  function listePhotos(photos, seule) {
    if (pan.choix !== null) {
      const groupes = {};
      for (const k of [...new Set([...pan.ed.publie.photos, ...pan.ed.banque])]) if (!k.startsWith("client:")) (groupes[k.split("/")[0]] ||= []).push(k);
      return `<div class="banque"><p class="p-note">${pan.choix < 0 ? "Choisissez la photo à ajouter." : "Choisissez la photo de remplacement."} <button type="button" class="lien" data-p="photo-non">Ne rien changer</button></p>
${Object.entries(groupes).map(([g, l]) => `<h4>${esc(g[0].toUpperCase() + g.slice(1))}</h4><div class="mosaique">${l.map((k) => `<button type="button" data-p="photo-prendre" data-photo="${esc(k)}" title="${esc(k)}"><img src="${vignette(k)}" alt="${esc(k.split("/").pop().replace(/\.\w+$/, ""))}" loading="lazy" width="120" height="90"></button>`).join("")}</div>`).join("")}</div>`;
    }
    const l = seule ? photos.slice(0, 1) : photos;
    return `<ul class="photos">${l.map((k, i) => `<li>${k.startsWith("client:") ? '<span class="sans">Photo du commerçant</span>' : `<img src="${vignette(k)}" alt="" loading="lazy" width="120" height="90">`}<div><span>${i === 0 ? "Grande photo du haut de la page" : "Photo " + (i + 1)}</span><button type="button" class="sobre" data-p="photo-changer" data-i="${i}">Remplacer</button>${i ? `<button type="button" class="sobre" data-p="photo-retirer" data-i="${i}">Retirer</button>` : ""}</div></li>`).join("")}</ul>
${!seule && photos.length < 12 ? '<div class="p-actions"><button type="button" class="sobre" data-p="photo-changer" data-i="-1">Ajouter une photo</button></div>' : !l.length ? '<div class="p-actions"><button type="button" class="sobre" data-p="photo-changer" data-i="-1">Choisir une photo</button></div>' : ""}`;
  }
  const ligneService = (x) => `<li class="svc"><input data-k="services" data-f="n" value="${esc(x.n)}" maxlength="90" placeholder="Nom" aria-label="Nom"><input data-k="services" data-f="p" value="${esc(x.p)}" maxlength="30" placeholder="Prix" aria-label="Prix"><button type="button" class="outil" data-p="svc-retirer" aria-label="Retirer cette ligne" title="Retirer cette ligne">${svg("M6 6l12 12M18 6L6 18")}</button><input data-k="services" data-f="d" value="${esc(x.d)}" maxlength="220" placeholder="Description (facultative)" aria-label="Description"></li>`;
  function champsBloc(k, c) {
    if (k === "annonce") return texte("annonce", "Annonce en haut de la page", 120, 0, c.annonce) + '<p class="p-note">Laissez vide pour retirer le bandeau d’annonce.</p>';
    if (k === "hero") return texte("accroche", "Phrase d’accueil", 200, 3, c.accroche) + texte("metier", "Métier", 60, 0, c.metier) + listePhotos(c.photos, true);
    if (k === "services") return `<ul class="services">${c.services.map(ligneService).join("")}</ul><div class="p-actions"><button type="button" class="sobre" data-p="svc-ajouter">Ajouter une ligne</button></div>` + texte("servicesNote", "Note sous les prix", 160, 0, c.servicesNote);
    if (k === "apropos") return texte("apropos", "Texte de la section À propos", 1500, 9, c.apropos);
    if (k === "galerie") return listePhotos(c.photos, false);
    if (k === "coordonnees") return texte("telephone", "Téléphone", 30, 0, c.telephone, ' inputmode="tel"') + texte("adresse", "Adresse", 120, 0, c.adresse) + `<div class="cote">${texte("ville", "Ville", 60, 0, c.ville)}${texte("codepostal", "Code postal", 10, 0, c.codepostal)}</div>
<fieldset class="horaire"><legend>Horaire</legend>${JOURS.map(([j, n]) => `<div class="jour" data-j="${j}"><span>${n}</span><input type="time" data-k="horaire" data-f="o" value="${esc(c.horaire[j] ? c.horaire[j][0] : "")}" aria-label="${n}, ouverture"><input type="time" data-k="horaire" data-f="f" value="${esc(c.horaire[j] ? c.horaire[j][1] : "")}" aria-label="${n}, fermeture"></div>`).join("")}<p class="p-note">Un jour sans heures est affiché fermé.</p></fieldset>` + texte("horaireNote", "Note sous l’horaire", 160, 0, c.horaireNote);
    if (BASCULE[k]) return `<label class="coche"><input type="checkbox" data-k="${BASCULE[k]}"${c[BASCULE[k]] ? " checked" : ""}> Afficher ce formulaire sur le site</label><p class="p-note">Retirer un formulaire retire sa section : un bouton qui y mène deviendrait un lien brisé. Le brouillon le signale avant la publication.</p>`;
    const L = c.libres[k];
    if (L) {
      const connu = pan.ed.ancres.some((x) => "#" + x.id === L.lien), ancre = L.lien.startsWith("#");
      return `<div class="libre" data-bloc="${k}">${texte("libres", "Titre", 80, 0, L.titre, ' data-f="titre"')}${texte("libres", "Texte", 600, 5, L.texte, ' data-f="texte"')}${texte("libres", "Texte du bouton (vide : pas de bouton)", 40, 0, L.bouton, ' data-f="bouton"')}
<label>Le bouton mène à<select data-k="libres" data-f="dest">${pan.ed.ancres.filter((x) => x.id !== k).map((x) => `<option value="#${esc(x.id)}"${"#" + x.id === L.lien ? " selected" : ""}>${esc(x.nom)}</option>`).join("")}${ancre && !connu ? `<option value="${esc(L.lien)}" selected>${esc(L.lien)} (section absente de la page)</option>` : ""}<option value=""${!ancre && L.lien ? " selected" : ""}>Autre destination…</option></select></label>
<label${ancre || !L.lien ? " hidden" : ""}>Autre destination<input data-k="libres" data-f="lien" value="${ancre ? "" : esc(L.lien)}" maxlength="300" placeholder="https://…, tel: ou mailto:" spellcheck="false" autocapitalize="none"></label></div>`;
    }
    return '<p class="p-vide">Cette section ne se modifie pas depuis le bureau. Son contenu et sa mise en page se règlent dans la console du studio : demandez l’intervention du propriétaire.</p>';
  }
  function vueEdition() {
    const e = pan.ed, c = valeurs();
    if (!peux("brouillon")) return '<p class="p-vide">Votre compte consulte les sites, sans pouvoir les modifier.</p>';
    if (e.mesure) return e.mesure.length ? `<p class="p-note">Cette page est faite sur mesure. Les champs ci-dessous sont reliés aux éléments encadrés quand vous survolez le site ; cliquez-en un pour y aller.</p>
${e.mesure.map((f) => texte("mesure", esc(f.nom), f.max, f.long ? 3 : 0, c.mesure[f.cle] ?? f.defaut, ` data-cle="${esc(f.cle)}"`)).join("")}
<p class="p-note">Tout le reste de cette page (mise en page, photos, autres textes) demande une intervention technique.</p>` : '<p class="p-vide">Cette page est faite sur mesure et ne déclare aucun champ modifiable. Tout changement demande une intervention technique.</p>';
    const noms = [...BLOCS, ...Object.keys(c.libres).map((k) => [k, c.libres[k].titre || "Section libre"])];
    if (!pan.bloc) return `<p class="p-note">Cliquez une section dans le site, ou choisissez-la ici.</p><ul class="sections">${noms.map(([k, n]) => `<li><button type="button" data-p="bloc" data-bloc="${k}">${esc(n)}</button></li>`).join("")}</ul>
<p class="p-note">Couleurs, mise en page, offre spéciale, questions fréquentes, avis et offre d’emploi se règlent dans la console du studio.</p>`;
    return `<button type="button" class="lien" data-p="bloc" data-bloc="">Toutes les sections</button><h3>${esc((noms.find((x) => x[0] === pan.bloc) || [0, "Section"])[1])}</h3>${champsBloc(pan.bloc, c)}`;
  }
  function choisirBloc(bloc, champ) {
    if (pan.mode !== "edition" || !pan.ed || !peux("brouillon")) return;
    if (pan.ed.mesure) { const el = [...panneauEl.querySelectorAll("[data-cle]")].find((x) => x.dataset.cle === champ); if (el) el.focus(); return; }
    pan.bloc = bloc; pan.choix = null; majCorps();
    panneauEl.scrollTop = 0;
  }
  // Un changement va dans « local », puis au serveur après un court silence. Les envois se suivent un à la fois : chacun porte la révision qu'il a vue.
  function noter(k, v, dans) {
    pan.local[k] = dans ? { ...pan.local[k], ...v } : v;
    pan.sale = true; pan.sauve = "Enregistrement…";
    const e = $("#p-sauve"); if (e) e.textContent = pan.sauve;
    clearTimeout(minuteurSauve); minuteurSauve = setTimeout(sauver, 700);
  }
  function sauver() {
    clearTimeout(minuteurSauve);
    if (!pan.sale || !pan.ed) return fileSauve;
    const c = pan.local, site = pan.site;
    pan.vol = { ...pan.vol, ...c }; pan.local = {}; pan.sale = false;
    return (fileSauve = fileSauve.then(async () => {
      const [st, r] = await api(`/employee/sites/${site}/brouillon`, { rev: revs.get(site) || 0, c });
      if (st === 200) revs.set(site, r.rev);
      if (pan.site !== site) return;
      if (st === 200) {
        pan.sauve = "Enregistré à " + heure(Date.now()); pan.msg = null;
        const [s2, ed] = await api(`/employee/sites/${site}/edition`);
        if (pan.site !== site || s2 !== 200) return;
        pan.ed = ed; revs.set(site, ed.brouillon ? ed.brouillon.rev : 0);
        if (!pan.sale) pan.vol = {};
        if (pan.vue === "brouillon") recharger(ouverte);
        majBrouillon();
        pan.muet = true; await sonder(); pan.muet = false;
      } else {
        // Refusé : rien n'a été écrit. Ce qui a été tapé reste dans les champs ; le message dit quoi corriger.
        pan.sauve = "Non enregistré"; pan.msg = { genre: "ko", texte: refus(r, "Ce changement n’a pas pu être enregistré."), recharge: st === 409 };
        if (st !== 409) { pan.local = { ...c, ...pan.local }; }
        pan.vol = {};
        majBrouillon();
      }
    }));
  }
  // Deux gestes pour ce qui ne se reprend pas d'un clic : le bouton dit ce qu'il va faire, le second clic le fait.
  function sur(b, question) {
    if (b.dataset.sur) return true;
    const avant = b.textContent;
    b.dataset.sur = "1"; b.textContent = question; b.classList.add("grave");
    setTimeout(() => { if (b.isConnected) { delete b.dataset.sur; b.textContent = avant; b.classList.remove("grave"); } }, 6000);
    return false;
  }
  const verdict = (r) => `Atlas Monitor a contrôlé le site aussitôt : ${r.problemes ? pluriel(r.problemes, "problème détecté", "problèmes détectés") + ". Voyez les dossiers." : "aucun problème."}`;

  // ----- versions : chaque publication et chaque restauration, avec l'état d'avant -----
  function vueVersions() {
    const L = pan.versions || [], V = pan.version;
    if (!L.length) return '<p class="p-vide">Aucun changement enregistré pour ce site. Chaque publication et chaque restauration apparaîtra ici, avec son auteur et l’état d’avant.</p>';
    return `<ol class="versions">${L.map((v) => `<li${V && V.id === v.id ? ' class="choisie"' : ""}><button type="button" data-p="version" data-id="${v.id}" aria-expanded="${!!(V && V.id === v.id)}"><time>${quand(v.ts)}</time><strong>${esc(v.auteur)}</strong><span>${esc(v.resume || "Changement")}</span></button>
${V && V.id === v.id ? `<div class="detail"><h4>Avant et après ce changement</h4>${V.diffs.length ? diffs(V.diffs) : '<p class="p-note">Ce changement ne touche aucun champ que le bureau sait comparer (mise en page ou réglage de la console).</p>'}
<div class="p-actions"><button type="button" class="sobre" data-p="voir-version">Voir le site d’avant ce changement</button>${peux("restaurer") && V.actuel.length ? '<button type="button" class="sobre" data-p="restaurer">Restaurer cet état</button>' : ""}</div>
<p class="p-note">${V.actuel.length ? `Restaurer remettrait le site en ligne dans l’état d’avant ce changement (${V.actuel.map((x) => x.nom).join(", ")}). L’état actuel serait gardé dans cette liste, et Atlas Monitor recontrôlerait le site.` : "Le site en ligne est déjà dans cet état."}</p></div>` : ""}</li>`).join("")}</ol>`;
  }

  // ----- gestes dans le panneau -----
  panneauEl.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-p]");
    if (!b || !ouverte) return;
    const quoi = b.dataset.p, id = ouverte.site.id, carte = b.closest(".dossier"), lire = (c) => { const x = carte && $(`[data-c="${c}"]`, carte); return x ? x.value : ""; };
    const dossier = async (action, plus = {}) => {
      const [st, r] = await api(`/employee/dossiers/${carte.dataset.genre}/${carte.dataset.id}`, { action, ...plus });
      pan.msg = st === 200 ? null : { genre: "ko", texte: refus(r, "Cette action a été refusée.") };
      return st === 200 ? r : null;
    };
    if (quoi === "fermer") return panneau("");
    if (quoi === "vue") return voir(b.dataset.vue);
    if (quoi === "bloc") { pan.bloc = b.dataset.bloc; pan.choix = null; majCorps(); if (pan.bloc) poster(ouverte, { atlas: "choisir", bloc: pan.bloc }); return; }
    if (quoi === "svc-ajouter") { $(".services", panneauEl).insertAdjacentHTML("beforeend", ligneService({ n: "", d: "", p: "" })); $(".services li:last-child input", panneauEl).focus(); return; }
    if (quoi === "svc-retirer") { const l = b.closest("ul"); b.closest("li").remove(); return lireServices(l); }
    if (quoi === "photo-changer") { pan.choix = +b.dataset.i; return majCorps(); }
    if (quoi === "photo-non") { pan.choix = null; return majCorps(); }
    if (quoi === "photo-prendre" || quoi === "photo-retirer") {
      const p = [...valeurs().photos];
      if (quoi === "photo-retirer") p.splice(+b.dataset.i, 1); else if (pan.choix < 0) p.push(b.dataset.photo); else p[pan.choix] = b.dataset.photo;
      pan.choix = null; noter("photos", p); return majCorps();
    }
    if (quoi === "montrer") { const a = pan.dossiers.alertes.find((x) => x.id === +carte.dataset.id); return a && montrer(a); }
    if (quoi === "version") {
      if (pan.version && pan.version.id === +b.dataset.id) pan.version = null;
      else { const [st, r] = await api(`/employee/sites/${id}/versions/${+b.dataset.id}`); pan.version = st === 200 ? r : null; }
      return majCorps();
    }
    if (quoi === "voir-version") return voir("v:" + pan.version.id);
    const lien = quoi === "corriger" ? (lire("lien") === "autre" ? lire("autre").trim() : lire("lien")) : "";
    if (quoi === "corriger" && !lien) { pan.msg = { genre: "ko", texte: "Choisissez d’abord où ce bouton doit mener." }; return majBrouillon(); }
    if ((quoi === "annuler" && !sur(b, "Effacer ce brouillon pour de bon")) || (quoi === "restaurer" && !sur(b, "Confirmer la restauration")) || (quoi === "refusee" && !sur(b, "Confirmer le refus"))) return;
    b.disabled = true;
    if (quoi === "recharger") { pan.local = {}; pan.vol = {}; pan.sale = false; pan.msg = null; pan.sauve = ""; }
    else if (quoi === "publier") {
      await sauver();
      const [st, r] = await api(`/employee/sites/${id}/publier`, { rev: revs.get(id) || 0 });
      pan.msg = st === 200 ? { genre: r.problemes ? "ko" : "ok", texte: "Publié. " + verdict(r) } : { genre: "ko", texte: refus(r, "La publication a échoué."), recharge: st === 409 };
      if (st === 200) { pan.vue = "ligne"; pan.sauve = ""; pan.bloc = ""; }
    } else if (quoi === "annuler") {
      clearTimeout(minuteurSauve); pan.local = {}; pan.vol = {}; pan.sale = false;
      await fileSauve;
      const [st, r] = await api(`/employee/sites/${id}/annuler`, {});
      pan.msg = st === 200 ? { genre: "ok", texte: "Brouillon effacé. Le site en ligne n’a pas changé." } : { genre: "ko", texte: refus(r, "Le brouillon n’a pas pu être effacé.") };
      if (st === 200) { pan.sauve = ""; if (pan.mode !== "edition") pan.vue = "ligne"; }
    } else if (quoi === "restaurer") {
      const [st, r] = await api(`/employee/sites/${id}/restaurer`, { version: pan.version.id });
      pan.msg = st === 200 ? { genre: r.problemes ? "ko" : "ok", texte: "État restauré. " + verdict(r) } : { genre: "ko", texte: refus(r, "La restauration a échoué.") };
      if (st === 200) { pan.vue = "ligne"; pan.version = null; }
    } else if (quoi === "controler") {
      const [st, r] = await api(`/employee/sites/${id}/controler`, {});
      pan.msg = st === 200 ? { genre: r.problemes ? "ko" : "ok", texte: `Contrôle terminé à ${heure(r.ts)} : ${r.problemes ? pluriel(r.problemes, "problème") : "aucun problème"}.` } : { genre: "ko", texte: refus(r, "Le contrôle a échoué.") };
    } else if (quoi === "prendre") await dossier("prendre");
    else if (quoi === "noter") { const t = Date.parse(lire("echeance")); if (await dossier("noter", { note: lire("note"), priorite: lire("priorite"), ...(t ? { echeance: t } : {}) })) pan.msg = { genre: "ok", texte: "Relève enregistrée." }; }
    else if (quoi === "confier") await dossier("confier", { employe: +lire("employe") });
    else if (quoi === "faite" || quoi === "refusee") await dossier(quoi, { reponse: lire("reponse") });
    else if (quoi === "corriger") {
      await sauver();
      if (await dossier("corriger", { lien })) { pan.msg = { genre: "ok", texte: "Correction préparée dans le brouillon. Regardez l’aperçu, puis publiez : le contrôle se relance à la publication." }; pan.vue = "brouillon"; }
    }
    // Le bureau d'abord (bandes, veille), puis le panneau, une seule fois.
    pan.muet = true; await sonder(); pan.muet = false;
    if (!ouverte || ouverte.site.id !== id) return;
    await charger();
    recharger(ouverte);
  });
  function lireServices(l) { noter("services", [...l.querySelectorAll(".svc")].map((r) => ({ n: $('[data-f="n"]', r).value, d: $('[data-f="d"]', r).value, p: $('[data-f="p"]', r).value }))); }
  panneauEl.addEventListener("input", (e) => {
    const el = e.target, k = el.dataset.k;
    pan.touche = true;   // quelqu'un remplit ce panneau : le rafraîchissement automatique attend
    if (el.dataset.c === "lien") { const autre = el.closest(".correction").querySelector('[data-c="autre"]').parentElement; autre.hidden = el.value !== "autre"; if (!autre.hidden) autre.firstElementChild.focus(); return; }
    if (!k) return;
    if (k === "services") lireServices(el.closest("ul"));
    else if (k === "horaire") {
      const h = {};
      for (const r of panneauEl.querySelectorAll(".jour")) { const o = $('[data-f="o"]', r).value, f = $('[data-f="f"]', r).value; if (o && f) h[r.dataset.j] = [o, f]; }
      noter(k, h);
    } else if (k === "libres") {
      const r = el.closest(".libre"), lu = (f) => $(`[data-f="${f}"]`, r).value, autre = $('[data-f="lien"]', r).parentElement;
      if (el.dataset.f === "dest") autre.hidden = el.value !== "";
      noter(k, { [r.dataset.bloc]: { titre: lu("titre"), texte: lu("texte"), bouton: lu("bouton"), lien: lu("dest") || lu("lien").trim() } }, true);
    } else if (k === "mesure") noter(k, { [el.dataset.cle]: el.value }, true);
    else noter(k, el.type === "checkbox" ? el.checked : el.value);
  });
  // Dans une page sur mesure, le champ où l'on écrit encadre son élément dans le site.
  panneauEl.addEventListener("focusin", (e) => { if (e.target.dataset.cle && ouverte) poster(ouverte, { atlas: "choisir", bloc: e.target.dataset.cle }); });
  addEventListener("pagehide", sauver);

  // ---------- gestes ----------
  document.addEventListener("click", (e) => {
    const o = e.target.closest(".ouvrir"), bande = e.target.closest(".bande");
    if (o) return void ouvrir(vues.get(+o.closest(".case").dataset.id));
    if (bande) {
      const id = +bande.dataset.alerte;
      return void ouvrir(vues.get(+bande.closest(".case").dataset.id), false, id ? "dossiers" : bande.dataset.ouvre, id ? () => { const a = pan.dossiers && pan.dossiers.alertes.find((x) => x.id === id); if (a) montrer(a); } : null);
    }
    const pn = e.target.closest("[data-panneau]");
    if (pn && ouverte) return void panneau(pn.dataset.panneau);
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
    else if (quoi === "tout-voir") { filtre.etat = filtre.type = filtre.texte = ""; filtre.dossiers = false; filtre.employe = 0; q.value = ""; selType.value = selEmploye.value = ""; appliquer(); q.focus(); }
  });
  bDossiers.addEventListener("click", () => { filtre.dossiers = !filtre.dossiers; appliquer(); });
  selEmploye.addEventListener("change", () => { filtre.employe = +selEmploye.value || 0; appliquer(); });
  for (const b of boutonsEtat) b.addEventListener("click", () => { filtre.etat = b.dataset.etat; appliquer(); });
  selType.addEventListener("change", () => { filtre.type = selType.value; appliquer(); });
  q.addEventListener("input", () => { filtre.texte = q.value; appliquer(); });
  main.addEventListener("focusin", (e) => { const li = e.target.closest(".case"); if (li && !ouverte && +li.dataset.id !== courant) { courant = +li.dataset.id; marquerCourant(); } });

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const champ = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
    if (ouverte) {
      if (e.key === "Escape") { e.preventDefault(); if (champ) e.target.blur(); else echapper(); }
      else if (champ) return;   // on écrit dans le panneau : les flèches et les lettres sont pour le texte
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
      if (r.status === 401) return void location.assign("/employee");
      jeton = r.headers.get("x-atlas-jeton") || jeton;
      if (r.status !== 200) return;
      etag = r.headers.get("etag") || "";
      const d = await r.json();
      types = d.types; moi = d.moi; equipe = d.equipe;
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
