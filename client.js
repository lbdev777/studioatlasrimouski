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
  var SANS = "Cet appareil ou ce navigateur ne permet pas l'accès par empreinte ou visage. Vous pouvez continuer avec les liens reçus par texto.";

  function creerCle(btn) {
    if (!possible) return dire(btn, SANS, "erreur");
    btn.disabled = true;
    envoyer("/client/api/cle/options").then(function (o) {
      if (!o.challenge) throw new Error(o.error || "");
      o.challenge = deb(o.challenge); o.user.id = deb(o.user.id);
      o.excludeCredentials = (o.excludeCredentials || []).map(function (c) { return { type: c.type, id: deb(c.id) }; });
      return navigator.credentials.create({ publicKey: o });
    }).then(function (c) {
      var r = c.response;
      if (!r.getPublicKey || !r.getAuthenticatorData || !r.getPublicKey()) throw new Error(SANS);
      return envoyer("/client/api/cle", { id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.getAuthenticatorData()), cle: b64(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() });
    }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "");
      if (location.pathname === "/client/compte") return location.replace("/client/compte?ok=1");
      dire(btn, "C'est activé. La prochaine fois, touchez « Ouvrir mon portail » et c'est tout.", "ok");
      btn.hidden = true;
    }).catch(function (e) {
      btn.disabled = false;
      dire(btn, e && e.name === "InvalidStateError" ? "Cet appareil est déjà activé." : e && e.name === "NotAllowedError" ? "Activation annulée. Vous pouvez réessayer quand vous voulez." : (e && e.message) || "L'activation n'a pas fonctionné sur cet appareil. Vous pouvez continuer sans.", "erreur");
    });
  }

  function entrer(btn) {
    if (!possible) return dire(btn, SANS, "erreur");
    btn.disabled = true;
    envoyer("/client/api/connexion/options").then(function (o) {
      if (!o.challenge) throw new Error(o.error || "");
      o.challenge = deb(o.challenge);
      return navigator.credentials.get({ publicKey: o });
    }).then(function (c) {
      var r = c.response;
      return envoyer("/client/api/connexion", { id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) });
    }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "");
      location.replace("/client");
    }).catch(function (e) {
      btn.disabled = false;
      dire(btn, e && e.name === "NotAllowedError" ? "Connexion annulée. Si cet appareil n'a jamais été activé, ouvrez plutôt le lien reçu par texto." : (e && e.message) || "La connexion n'a pas fonctionné. Réessayez.", "erreur");
    });
  }

  // Lien d'invitation : le jeton est après le # (il n'est donc jamais envoyé au serveur par le simple chargement de la page).
  // Il faut toucher le bouton : un aperçu de lien fabriqué par une application de messagerie ne peut pas le consommer.
  var jeton = "";
  if (document.querySelector("[data-bienvenue]")) {
    jeton = location.hash.slice(1);
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    if (!jeton) dire(document.querySelector("[data-bienvenue]"), "Ce lien est incomplet. Rouvrez le texto et touchez le lien au complet.", "erreur");
  }
  function accepter(btn) {
    btn.disabled = true;
    envoyer("/client/api/invitation", { jeton: jeton }).then(function (j) {
      if (j.ok) return location.replace(j.autres ? "/client/compte?autres=1" : "/client");
      btn.disabled = false; dire(btn, j.error || "Ce lien n'est plus valide.", "erreur");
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

  // Horaire : « Fermé » estompe les heures du jour.
  function fermer(c) { c.closest(".jour").classList.toggle("est-ferme", c.checked); }
  Array.prototype.forEach.call(document.querySelectorAll(".jour input[type=checkbox]"), function (c) {
    fermer(c);
    c.addEventListener("change", function () { fermer(c); if (!c.checked) c.closest(".jour").querySelector("input[type=time]").focus(); });
  });
})();
