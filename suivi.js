/* Suivi des demandes, commun au portail, à la console et au bureau :
   1. les comptes à rebours vivent à partir de l'échéance gardée par le serveur (jamais d'une heure calculée ici) ;
   2. les listes se rechargent seules, sauf pendant qu'on écrit ;
   3. les photos jointes sont montrées, puis réduites avant l'envoi. */
(function () {
  "use strict";
  // L'horloge de l'appareil peut être fausse : on compte à partir de l'heure que le serveur a écrite dans la page.
  var decalage = (+document.body.getAttribute("data-maintenant") || Date.now()) - Date.now();
  var H = 36e5, PROCHE = 18 * H, CRITIQUE = 6 * H;
  function duree(ms) { var m = Math.round(Math.abs(ms) / 6e4), h = Math.floor(m / 60); return h >= 48 ? Math.floor(h / 24) + " j " + (h % 24) + " h" : h ? h + " h " + ("0" + (m % 60)).slice(-2) : m + " min"; }
  function battre() {
    var now = Date.now() + decalage;
    Array.prototype.forEach.call(document.querySelectorAll("[data-echeance]"), function (el) {
      var ms = +el.getAttribute("data-echeance") - now, niveau = ms <= 0 ? "depasse" : ms <= CRITIQUE ? "critique" : ms <= PROCHE ? "proche" : "normal";
      var avant = (el.className.match(/ech-(\w+)/) || [])[1];
      el.querySelector(".ech-temps").textContent = (ms <= 0 ? "depuis " : "") + duree(ms);
      // Le niveau a changé (une échéance vient d'être dépassée) : la page est rechargée pour que le serveur redise tout le reste.
      if (avant !== niveau && !ecrit()) location.reload();
    });
  }
  function ecrit() {
    var a = document.activeElement;
    return (a && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) || Array.prototype.some.call(document.querySelectorAll("textarea"), function (t) { return t.value.trim() !== t.defaultValue.trim(); }) || !!document.querySelector(".photos-liste li");
  }
  if (document.querySelector("[data-echeance]")) setInterval(battre, 30000);
  if (document.querySelector("[data-rafraichir]")) setInterval(function () { if (!ecrit() && document.visibilityState === "visible") location.reload(); }, 60000);

  // ---------- photos : vignettes, puis réduction (1600 points au plus, JPEG) avant l'envoi ----------
  var MAX = 1600, QUALITE = 0.82;
  function reduire(fichier) {
    return new Promise(function (ok) {
      if (!/^image\//.test(fichier.type) || !window.createImageBitmap) return ok(fichier);
      createImageBitmap(fichier).then(function (im) {
        var k = Math.min(1, MAX / Math.max(im.width, im.height)), c = document.createElement("canvas");
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(function (b) { ok(b && b.size < fichier.size ? new File([b], "photo.jpg", { type: "image/jpeg" }) : fichier); }, "image/jpeg", QUALITE);
      }).catch(function () { ok(fichier); });
    });
  }
  function poser(input, fichiers) { var dt = new DataTransfer(); fichiers.forEach(function (f) { dt.items.add(f); }); input.files = dt.files; }
  document.addEventListener("change", function (e) {
    var input = e.target;
    if (!input.matches || !input.matches("input[type=file]")) return;
    var bloc = input.closest("[data-photos]"), max = bloc ? +bloc.getAttribute("data-photos") : 1, liste = bloc && bloc.querySelector(".photos-liste");
    var total = input.files.length, choisis = Array.prototype.slice.call(input.files, 0, max), form = input.form, bouton = form && form.querySelector("button[type=submit]");
    if (bouton) bouton.disabled = true;
    Promise.all(choisis.map(reduire)).then(function (petits) {
      try { poser(input, petits); } catch (err) {}
      if (liste) {
        liste.textContent = "";
        petits.forEach(function (f) {
          var li = document.createElement("li"), im = document.createElement("img");
          im.src = URL.createObjectURL(f); im.alt = "Photo choisie"; im.width = 96; im.height = 96;
          li.appendChild(im); li.appendChild(document.createTextNode(Math.max(1, Math.round(f.size / 1024)) + " ko")); liste.appendChild(li);
        });
        if (total > max) { var n = document.createElement("li"); n.className = "photos-trop"; n.textContent = "Seules les " + max + " premières photos sont gardées."; liste.appendChild(n); }
      }
      if (bouton) bouton.disabled = false;
    });
  });
})();
