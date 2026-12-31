// Portail client de Studio Atlas : clés d'accès (empreinte, visage ou NIP de l'appareil) et petits gestes des formulaires.
// Aucune donnée n'est gardée dans le navigateur : tout passe par le serveur, qui vérifie chaque action.
(function () {
  "use strict";
  var b64 = function (buf) { var s = "", b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  var deb = function (s) { s = atob(s.replace(/-/g, "+").replace(/_/g, "/")); var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  function envoyer(url, corps) {
    return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps || {}), credentials: "same-origin" })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  }
  // Le message paraît dans le bloc où la personne vient d'agir (la page d'entrée en a deux, dont un caché).
  function dire(el, txt, classe) { var z = (el.closest("[data-bienvenue],[data-retour],.cle") || el.closest("main")).querySelector(".retourjs"); if (z) { z.textContent = txt; z.className = "retourjs " + (classe || ""); } }
  var possible = !!(window.PublicKeyCredential && navigator.credentials);
  // L'adresse du portail : « /admin » sur le site du commerce, « /client » ailleurs. Le serveur l'écrit dans la page.
  var B = document.documentElement.getAttribute("data-base") || "/client";
  // Le bouton nomme ce que l'appareil offre vraiment : Face ID, Touch ID ou l'empreinte.
  var ua = navigator.userAgent, pomme = /iPhone|iPad|Macintosh/.test(ua);
  var genre = /iPhone/.test(ua) && screen.height > 736 ? "ios" : pomme ? "touch" : /Android/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : "";
  // Ni empreinte, ni visage, ni NIP sur cet appareil (souvent un ordinateur) : on montre le mot de passe, plutôt que de laisser
  // le navigateur réclamer une clé USB.
  (possible && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ? PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable() : Promise.resolve(false))
    .catch(function () { return false; }).then(function (oui) { if (!oui) document.documentElement.className += " sans-bio"; });
  if (genre && possible) Array.prototype.forEach.call(document.querySelectorAll("[data-" + genre + "]"), function (b) { b.textContent = b.getAttribute("data-" + genre) + (b.getAttribute("data-suffixe") || ""); });
  var SANS = "Cet appareil ou ce navigateur ne permet pas l'accès par empreinte ou visage. Vous pouvez continuer avec les liens reçus par texto.";

  // Crée la clé d'accès de cet appareil. La promesse échoue si l'appareil refuse ou si la personne annule.
  function cle() {
    return envoyer(B + "/api/cle/options").then(function (o) {
      if (!o.challenge) throw new Error(o.error || "");
      o.challenge = deb(o.challenge); o.user.id = deb(o.user.id);
      o.excludeCredentials = (o.excludeCredentials || []).map(function (c) { return { type: c.type, id: deb(c.id) }; });
      return navigator.credentials.create({ publicKey: o });
    }).then(function (c) {
      var r = c.response;
      if (!r.getPublicKey || !r.getAuthenticatorData || !r.getPublicKey()) throw new Error(SANS);
      return envoyer(B + "/api/cle", { id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.getAuthenticatorData()), cle: b64(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() });
    }).then(function (j) { if (!j.ok) throw new Error(j.error || ""); });
  }
  function creerCle(btn) {
    if (!possible) return dire(btn, SANS, "erreur");
    btn.disabled = true;
    cle().then(function () {
      if (location.pathname === B + "/compte") return location.replace(B + "/compte?ok=1");
      dire(btn, "C'est activé. La prochaine fois, votre visage ou votre empreinte suffit.", "ok");
      btn.hidden = true;
    }).catch(function (e) {
      btn.disabled = false;
      dire(btn, e && e.name === "InvalidStateError" ? "Cet appareil est déjà activé." : e && e.name === "NotAllowedError" ? "Activation annulée. Vous pouvez réessayer quand vous voulez." : (e && e.message) || "L'activation n'a pas fonctionné sur cet appareil. Vous pouvez continuer sans.", "erreur");
    });
  }

  function entrer(btn) {
    if (!possible) return dire(btn, SANS, "erreur");
    btn.disabled = true;
    envoyer(B + "/api/connexion/options").then(function (o) {
      if (!o.challenge) throw new Error(o.error || "");
      o.challenge = deb(o.challenge);
      return navigator.credentials.get({ publicKey: o });
    }).then(function (c) {
      var r = c.response;
      return envoyer(B + "/api/connexion", { id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) });
    }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "");
      location.replace(B);
    }).catch(function (e) {
      btn.disabled = false;
      dire(btn, e && e.name === "NotAllowedError" ? "Connexion annulée. Si cet appareil n'a jamais été activé, ouvrez plutôt le lien reçu par texto." : (e && e.message) || "La connexion n'a pas fonctionné. Réessayez.", "erreur");
    });
  }

  // Lien d'invitation : le jeton est après le # (il n'est donc jamais envoyé au serveur par le simple chargement de la page).
  // Il faut toucher le bouton : un aperçu de lien fabriqué par une application de messagerie ne peut pas le consommer.
  var jeton = "", bienvenue = document.querySelector("[data-bienvenue]"), retour = document.querySelector("[data-retour]");
  if (bienvenue && retour) {
    // Le lien du texto porte le code après le # (jamais envoyé au serveur par le simple chargement de la page) : on accueille.
    // Sans code dans l'adresse, la page d'entrée ordinaire reste là, avec sa case pour le taper.
    jeton = location.hash.slice(1).replace(/[\s-]/g, "");
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    if (/^\d{8}$/.test(jeton)) { bienvenue.hidden = false; retour.hidden = true; }
  } else if (/^#[\d\s-]{8,12}$/.test(location.hash)) {
    // Lien du texto rouvert sur un appareil déjà connecté : le code ne reste pas dans la barre d'adresse.
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  }
  // Un seul geste : le lien est accepté, puis l'empreinte ou le visage s'active. Un refus de l'appareil n'empêche pas d'entrer.
  function accepter(btn) {
    btn.disabled = true;
    envoyer(B + "/api/invitation", { jeton: jeton }).then(function (j) {
      if (!j.ok) { btn.disabled = false; return dire(btn, j.error || "Ce lien n'est plus valide.", "erreur"); }
      var suite = function (ok) { location.replace(B + (j.autres ? "/compte?autres=1" : ok ? "?ok=cle" : "")); };
      if (!possible) return suite(false);
      return cle().then(function () { suite(true); }, function () { suite(false); });
    }).catch(function () { btn.disabled = false; dire(btn, "La connexion à Internet a manqué. Réessayez.", "erreur"); });
  }

  // Mot de passe : à la première entrée (le lien est accepté, puis le mot de passe est gardé), ou pour revenir.
  var PERDU = "La connexion à Internet a manqué. Réessayez.";
  function mdpNeuf(form, b) {
    var mdp = form.elements.mdp.value;
    if (mdp.length < 10) return dire(form, "Il faut au moins 10 caractères.", "erreur");
    b.disabled = true;
    envoyer(B + "/api/invitation", { jeton: jeton }).then(function (j) {
      if (!j.ok) { b.disabled = false; return dire(form, j.error || "Ce lien n'est plus valide.", "erreur"); }
      // Entrée faite. Si le mot de passe est refusé (trop facile à deviner), la page Compte le redemande.
      return envoyer(B + "/api/mdp", { mdp: mdp }).then(function (k) { location.replace(B + (!k.ok ? "/compte?ok=mdp-refuse" : j.autres ? "/compte?autres=1" : "")); });
    }).catch(function () { b.disabled = false; dire(form, PERDU, "erreur"); });
  }
  function mdpEntrer(form, b) {
    b.disabled = true;
    envoyer(B + "/api/connexion/mdp", { tel: form.elements.tel.value, mdp: form.elements.mdp.value }).then(function (j) {
      if (j.ok) return location.replace(B);
      b.disabled = false; dire(form, j.error || "Ce mot de passe n'est pas le bon.", "erreur");
    }).catch(function () { b.disabled = false; dire(form, PERDU, "erreur"); });
  }
  // Code tapé à la main (première visite sans le lien, ou sur un ordinateur) : on entre, puis la page Compte demande
  // de choisir comment revenir.
  function codeEntrer(form, b) {
    b.disabled = true;
    envoyer(B + "/api/invitation", { jeton: form.elements.code.value }).then(function (j) {
      if (j.ok) return location.replace(B + "/compte?" + (j.autres ? "autres=1" : "ok=premier"));
      b.disabled = false; dire(form, j.error || "Ce code n'est plus valide.", "erreur");
    }).catch(function () { b.disabled = false; dire(form, PERDU, "erreur"); });
  }
  document.addEventListener("submit", function (e) {
    var f = e.target.closest("form[data-mdp]"); if (!f) return;
    e.preventDefault(); ({ neuf: mdpNeuf, entrer: mdpEntrer, code: codeEntrer })[f.getAttribute("data-mdp")](f, f.querySelector("button[type=submit]"));
  });

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-action]"); if (!b) return;
    // Une page peut porter plusieurs listes (site sur mesure) : chacune est un bloc [data-liste] avec sa liste et son gabarit.
    var a = b.getAttribute("data-action"), li = b.closest(".ligne"), bloc = b.closest("[data-liste]"), ol = bloc ? bloc.querySelector("ol") : document.getElementById("lignes"), gabarit = bloc ? bloc.querySelector("template") : document.getElementById("ligne-vide");
    if (a === "creer-cle") creerCle(b);
    else if (a === "entrer") entrer(b);
    else if (a === "accepter") accepter(b);
    else if (a === "voir-mdp") { var bloc = b.closest("[data-bienvenue],[data-retour]"); bloc.className += " choix-mdp"; bloc.querySelector("input[type=password]").focus(); }
    else if (a === "ajouter" && ol && ol.children.length < 40) { var n = gabarit.content.firstElementChild.cloneNode(true); ol.appendChild(n); n.querySelector("input").focus(); }
    else if (a === "retirer" && li) li.parentNode.removeChild(li);
    else if (a === "monter" && li && li.previousElementSibling) { li.parentNode.insertBefore(li, li.previousElementSibling); b.focus(); }
  });

  // Démonstration publique : le formulaire redessine le site dans le cadre voisin ; sur un cellulaire, on y fait défiler la page.
  var demo = document.querySelector("form[data-demo]");
  if (demo) demo.addEventListener("submit", function () {
    dire(demo, "C'est en ligne!", "ok");
    try { var c = window.parent.document.getElementById("site-demo"); if (c && window.parent.innerWidth < 900) c.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
  });

  // Horaire : « Fermé » cache les heures du jour. En rouvrant un jour vide, on reprend les heures du jour ouvert le plus proche.
  var jours = Array.prototype.slice.call(document.querySelectorAll(".jour"));
  jours.forEach(function (j, i) {
    var c = j.querySelector("input[type=checkbox]"), h = j.querySelectorAll("input[type=time]");
    c.addEventListener("change", function () {
      j.classList.toggle("est-ferme", c.checked);
      if (c.checked || h[0].value || h[1].value) return;
      var voisin = jours.slice(0, i).reverse().concat(jours.slice(i + 1)).filter(function (x) { return x.querySelector("input[type=time]").value; })[0];
      var v = voisin ? voisin.querySelectorAll("input[type=time]") : null;
      h[0].value = v ? v[0].value : "09:00"; h[1].value = v ? v[1].value : "17:00";
    });
  });
})();
