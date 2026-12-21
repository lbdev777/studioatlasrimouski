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
  function dire(el, txt, classe) { var z = el.closest("main").querySelector(".retourjs"); if (z) { z.textContent = txt; z.className = "retourjs " + (classe || ""); } }
  var possible = !!(window.PublicKeyCredential && navigator.credentials);
  // L'adresse du portail : « /admin » sur le site du commerce, « /client » ailleurs. Le serveur l'écrit dans la page.
  var B = document.documentElement.getAttribute("data-base") || "/client";
  // Le bouton nomme ce que l'appareil offre vraiment : Face ID, Touch ID ou l'empreinte.
  var ua = navigator.userAgent, pomme = /iPhone|iPad|Macintosh/.test(ua);
  var genre = /iPhone/.test(ua) && screen.height > 736 ? "ios" : pomme ? "touch" : /Android/.test(ua) ? "android" : "";
  if (genre && possible) Array.prototype.forEach.call(document.querySelectorAll("[data-" + genre + "]"), function (b) { b.textContent = b.getAttribute("data-" + genre); });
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
  if (bienvenue) {
    jeton = location.hash.slice(1);
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    // Page d'entrée : avec un lien de texto on accueille, sinon on propose de rentrer.
    if (retour) { if (/^[A-Za-z0-9_-]{20,}$/.test(jeton)) { bienvenue.hidden = false; retour.hidden = true; } }
    else if (!jeton) dire(bienvenue, "Ce lien est incomplet. Rouvrez le texto et touchez le lien au complet.", "erreur");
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

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-action]"); if (!b) return;
    var a = b.getAttribute("data-action"), li = b.closest(".ligne"), ol = document.getElementById("lignes");
    if (a === "creer-cle") creerCle(b);
    else if (a === "entrer") entrer(b);
    else if (a === "accepter") accepter(b);
    else if (a === "ajouter" && ol && ol.children.length < 40) { var n = document.getElementById("ligne-vide").content.firstElementChild.cloneNode(true); ol.appendChild(n); n.querySelector("input").focus(); }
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
