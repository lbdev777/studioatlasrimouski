/* Studio Atlas Rimouski : interactions du site public.
   Chaque bloc s'active seulement si la page le contient. Sans JavaScript, le site reste lisible et les formulaires s'envoient. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var Q = new URLSearchParams(location.search);
  function evt(k, l, c) { try { dispatchEvent(new CustomEvent('atlas:evt', { detail: { k: k, l: l, c: c || '' } })); } catch (e) {} }
  function donnees(id) { try { return JSON.parse($('#' + id).textContent); } catch (e) { return null; } }
  function argent(v) { return (Math.round(v * 100) / 100).toLocaleString('fr-CA', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0') + '\u00a0$'; }

  /* Menu du cellulaire */
  (function () {
    var b = $('.menu-b'), m = $('#menu'); if (!b || !m) return;
    function poser(ouvert) { m.classList.toggle('ouvert', ouvert); b.setAttribute('aria-expanded', ouvert); b.textContent = ouvert ? 'Fermer' : 'Menu'; }
    b.addEventListener('click', function () { poser(!m.classList.contains('ouvert')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('ouvert')) { poser(false); b.focus(); } });
  })();

  /* La scène de l'accueil : Rimouski en maquette, de jour ou de nuit selon le vrai soleil. On touche un bâtiment, il devient le vôtre. */
  (function () {
    var s = $('#scene'); if (!s) return;
    var tete = $('.tete-scene'), cadre = $('.scene-cadre', s), champ = $('input[name=commerce]', s), portrait = matchMedia('(max-aspect-ratio:1/1)');
    var pose = function () { tete.classList.toggle('pose', scrollY > 140); }; addEventListener('scroll', pose, { passive: true }); pose();

    /* Hauteur du soleil à Rimouski, en degrés (formules de l'Almanach nautique, au dixième près). */
    function soleil(d) {
      var r = Math.PI / 180, j = d / 864e5 - 10957.5, g = (357.529 + 0.98560028 * j) * r, L = (280.459 + 0.98564736 * j + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = 23.439 * r;
      var ad = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), de = Math.asin(Math.sin(e) * Math.sin(L)), H = ((18.697374558 + 24.06570982441908 * j) % 24 * 15 - 68.524) * r - ad, la = 48.449 * r;
      return Math.asin(Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H)) / r;
    }
    var bas = document.createElement('div'), b = document.createElement('button'), mot = document.createElement('span'), nuitImg = null;
    bas.className = 'scene-bas'; b.type = 'button'; mot.textContent = 'Touchez un bâtiment : c’est le vrai Rimouski.'; bas.appendChild(mot); bas.appendChild(b); s.appendChild(bas);
    function nuit(oui) {
      b.textContent = oui ? 'Voir de jour' : 'Voir de nuit';
      function poser() { s.classList.toggle('nuit', oui); }
      if (!oui) return poser();
      var src = '/vues/nuit-' + (portrait.matches ? 'm' : 'l') + '.webp';
      if (!nuitImg) { nuitImg = new Image(); nuitImg.className = 'scene-nuit'; nuitImg.alt = ''; $('picture', cadre).after(nuitImg); }
      if (nuitImg.getAttribute('src') !== src) nuitImg.src = src;
      if (nuitImg.decode) nuitImg.decode().then(function () { requestAnimationFrame(poser); }, poser); else poser();
    }
    b.addEventListener('click', function () { nuit(!s.classList.contains('nuit')); });
    nuit(soleil(Date.now()) < -2);

    /* Les silhouettes, chargées après le reste : la page est complète sans elles. */
    var enseigne = document.createElement('div'), nom = document.createElement('b'), adresse = document.createElement('span'), boite = document.createElement('div'), V = null, ici = null, svg = null;
    enseigne.className = 'enseigne'; boite.appendChild(nom); boite.appendChild(adresse); enseigne.appendChild(boite);
    function slug(x) { return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 30); }
    function placer() {
      if (!ici) return;
      var L = cadre.offsetWidth, x = ici.x / V.w * L, m = enseigne.offsetWidth / 2 + 12, xx = Math.max(m, Math.min(s.offsetWidth - m, x));
      enseigne.style.left = xx + 'px'; enseigne.style.top = ici.y / V.h * cadre.offsetHeight + 'px'; enseigne.style.setProperty('--tige', (x - xx) + 'px');
    }
    function ecrire() {
      var n = champ.value.trim();
      nom.textContent = ici && ici.lieu || n || 'Votre commerce';
      adresse.textContent = ici && ici.lieu ? 'Déjà sur la carte.' : (slug(n) || 'votrecommerce') + '.ca';
      placer();
    }
    function choisir(p) {
      if (ici) ici.p.classList.remove('ici');
      var o = V.b[+p.dataset.i]; ici = { p: p, x: o[1], y: o[2], lieu: o[3] };
      p.classList.add('ici'); ecrire();
    }
    function monter() {
      var v = portrait.matches ? 'm' : 'l';
      fetch('/vues/ville-' + v + '.json').then(function (r) { return r.json(); }).then(function (j) {
        V = j; ici = null; if (svg) svg.remove();
        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'scene-toits'); svg.setAttribute('viewBox', '0 0 ' + V.w + ' ' + V.h); svg.setAttribute('aria-hidden', 'true');
        V.b.forEach(function (o, i) { var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', o[0]); p.dataset.i = i; svg.appendChild(p); });
        cadre.appendChild(svg); cadre.appendChild(enseigne); choisir(svg.childNodes[V.i]);
        svg.addEventListener('click', function (e) { if (e.target.dataset.i) { choisir(e.target); evt('essai', 'Bâtiment touché', 'carte'); } });
      }).catch(function () {});
    }
    champ.addEventListener('input', function () { if (ici && ici.lieu) ici.lieu = ''; ecrire(); });
    addEventListener('resize', placer);
    portrait.addEventListener('change', function () { monter(); if (s.classList.contains('nuit')) nuit(true); });
    if (document.readyState === 'complete') monter(); else addEventListener('load', monter);
  })();

  /* L'inventaire du casse-croûte : chaque vente retire ses ingrédients. */
  (function () {
    var z = $('#stock'); if (!z) return;
    /* ingrédient : quantité, plein, seuil d'alerte, unité, à commander */
    var DEPART = { 'Patates': [46, 60, 12, 'kg', '4 sacs de patates'], 'Fromage en grains': [7.4, 12, 3, 'kg', '5 kg de fromage en grains'], 'Sauce brune': [9, 14, 3, 'L', '6 L de sauce brune'], 'Pains': [38, 60, 12, '', '4 paquets de pains'], 'Boulettes': [41, 60, 12, '', '1 boîte de boulettes'] };
    var RECETTES = { poutine: { 'Patates': 0.4, 'Fromage en grains': 0.12, 'Sauce brune': 0.15 }, frite: { 'Patates': 0.35 }, burger: { 'Pains': 1, 'Boulettes': 1 } };
    var liste = $('ul', z), avis = $('.stock-a', z), reste, ventes;
    function vendre(k, n) { Object.keys(RECETTES[k]).forEach(function (i) { reste[i] = Math.max(0, reste[i] - RECETTES[k][i] * n); }); ventes += n; }
    function montrer() {
      liste.textContent = '';
      var manque = Object.keys(DEPART).filter(function (i) {
        var d = DEPART[i], bas = reste[i] < d[2], li = document.createElement('li'), n = document.createElement('span'), q = document.createElement('span'), j = document.createElement('i'), u = document.createElement('u');
        n.textContent = i; q.textContent = (d[3] ? reste[i].toFixed(1).replace('.', ',') : Math.round(reste[i])) + (d[3] ? '\u00a0' + d[3] : ''); u.style.width = reste[i] / d[1] * 100 + '%'; j.style.setProperty('--s', d[2] / d[1] * 100 + '%');
        if (bas) li.className = 'bas'; j.appendChild(u); li.appendChild(n); li.appendChild(j); li.appendChild(q); liste.appendChild(li);
        return bas;
      });
      avis.textContent = !ventes ? 'Le trait blanc, c’est votre seuil : en dessous, le système vous avertit.' : manque.length ? 'À commander : ' + manque.map(function (i) { return DEPART[i][4]; }).join(', ') + '.' : ventes + (ventes > 1 ? ' ventes. ' : ' vente. ') + 'Rien à commander pour l’instant.';
    }
    function zero() { reste = {}; ventes = 0; Object.keys(DEPART).forEach(function (i) { reste[i] = DEPART[i][0]; }); montrer(); }
    z.addEventListener('click', function (e) {
      var k = e.target.dataset && e.target.dataset.vente; if (!k) return;
      if (k === 'zero') return zero();
      if (k === 'rush') { vendre('poutine', 18); vendre('frite', 12); vendre('burger', 14); } else vendre(k, 1);
      montrer(); evt('essai', 'Inventaire essayé', 'inventaire');
    });
    zero(); z.hidden = false;
  })();

  /* Calculateur : les prix viennent du bloc de données de la page, lui-même tiré de la source unique des forfaits. */
  (function () {
    var f = $('#calcul'), P = donnees('prix'); if (!f || !P) return;
    var touche = false;
    function calculer() {
      var k = f.elements.forfait.value, p = P.forfaits.filter(function (x) { return x.k === k; })[0] || P.forfaits[0];
      var annuel = f.elements.paiement.value === 'annuel', admis = P.apercu.forfaits.indexOf(p.k) >= 0 && !annuel;
      $('#l-apercu').hidden = !admis;
      var apercu = admis && f.elements.apercu.checked, opt = 0, noms = [];
      P.options.forEach(function (o) { if (f.elements['o-' + o.k].checked) { opt += o.m; noms.push(o.n); } });
      var depart = annuel ? p.m * P.annuel : (apercu ? P.apercu.creation : p.c), mois = annuel ? opt : p.m + opt;
      var an = annuel ? p.m * P.annuel + opt * 12 : depart + mois * 12;
      $('#t-forfait').textContent = 'Forfait ' + p.n + (noms.length ? ' avec ' + noms.length + (noms.length > 1 ? ' options' : ' option') : '') + (annuel ? ', payé à l\'année' : '');
      $('#t-depart-l').textContent = annuel ? 'À la signature, pour l\'année' : 'À la signature';
      $('#t-depart').textContent = argent(depart);
      $('#t-mois-l').textContent = annuel ? 'Ensuite, chaque mois (options)' : 'Ensuite, chaque mois';
      $('#t-mois').textContent = argent(mois);
      $('#t-an').textContent = argent(an);
      $('#t-preuve').textContent = annuel
        ? P.annuel + ' × ' + argent(p.m) + ' de forfait (12 mois pour le prix de ' + P.annuel + ', création offerte)' + (opt ? ' + 12 × ' + argent(opt) + ' d\'options' : '') + ' = ' + argent(an)
        : (depart ? argent(depart) + ' de création + ' : '') + '12 × ' + argent(mois) + ' = ' + argent(an) + (apercu ? ' (création offerte : vous gardez l\'aperçu préparé)' : '');
      $('#t-go').href = '/demande-apercu?forfait=' + encodeURIComponent(p.k);
      f.dataset.depart = depart; f.dataset.mois = mois; f.dataset.an = an;
    }
    f.addEventListener('change', function () { if (!touche) { touche = true; evt('essai', 'Calculateur utilisé', 'calculateur'); } calculer(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); });
    var voulu = Q.get('forfait'); if (voulu) $$('[name=forfait]', f).forEach(function (r) { if (r.value === voulu) r.checked = true; });
    calculer();
    addEventListener('pageshow', calculer); /* le navigateur peut remettre d'anciens choix après le chargement */
  })();

  /* Demande d'aperçu : ce que le visiteur a déjà dit (nom du commerce, secteur, forfait) le suit dans le formulaire. */
  (function () {
    var f = $('form[data-envoi="apercu"]'); if (!f) return;
    [['commerce', 160], ['secteur', 60], ['forfait', 40]].forEach(function (c) {
      var v = (Q.get(c[0]) || '').slice(0, c[1]), champ = f.elements[c[0]];
      if (v && champ && !champ.value) { champ.value = v; if (champ.value !== v && champ.tagName === 'SELECT') champ.value = ''; }
    });
  })();

  /* Formulaire en étapes : une question à la fois sur un petit écran. Sans JavaScript, toutes les étapes sont visibles. */
  $$('form[data-etapes]').forEach(function (f) {
    var etapes = $$('.etape', f), nav = $('.etapes-nav', f), compte = $('.etape-compte', f), retour = $('[data-pas="-1"]', nav), suivant = $('[data-pas="1"]', nav), i = 0;
    function montrer(n, focus) {
      i = Math.max(0, Math.min(etapes.length - 1, n));
      etapes.forEach(function (e, k) { e.hidden = k !== i; });
      compte.textContent = 'Étape ' + (i + 1) + ' de ' + etapes.length;
      retour.hidden = i === 0; suivant.hidden = i === etapes.length - 1;
      if (focus) { var c = $('input:not([type=hidden]),select,textarea', etapes[i]); if (c) c.focus(); f.scrollIntoView({ block: 'start', behavior: calme ? 'auto' : 'smooth' }); }
    }
    function valide(e) { return $$('input,select,textarea', e).every(function (c) { return c.checkValidity() || (c.reportValidity(), false); }); }
    f.dataset.actif = '1';
    f.montrerInvalide = function () { for (var k = 0; k < etapes.length; k++) if ($(':invalid', etapes[k])) { montrer(k); return; } };
    nav.addEventListener('click', function (e) {
      var pas = +(e.target.dataset && e.target.dataset.pas); if (!pas) return;
      if (pas > 0 && !valide(etapes[i])) return;
      montrer(i + pas, true);
    });
    /* Entrée dans un champ avance d'une étape au lieu d'envoyer un formulaire incomplet. */
    f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.type !== 'submit' && i < etapes.length - 1) { e.preventDefault(); suivant.click(); } });
    /* Arrivé avec le nom du commerce déjà écrit : le visiteur continue où il en est, sans rien sauter d'obligatoire. */
    montrer(0);
  });

  /* Page Nous écrire : un commerçant qui arrive de son aperçu (« Je veux ce site ») retrouve son commerce. */
  (function () {
    var f = $('form[data-envoi="question"]'), rappel = $('#rappel'); if (!f) return;
    var commerce = (Q.get('entreprise') || '').slice(0, 160), apercu = (Q.get('apercu') || '').replace(/[^a-z0-9-]/g, '').slice(0, 60);
    if (commerce && !f.elements.entreprise.value) f.elements.entreprise.value = commerce;
    if (apercu && rappel) {
      rappel.textContent = 'Vous arrivez de votre aperçu. Dites-nous que vous le voulez, ou ce qu\'il faut y changer : on vous répond en un jour ouvrable.'; rappel.hidden = false;
      f.elements.sujet.value = 'site';
      if (!f.elements.message.value) f.elements.message.value = 'Bonjour, j\'ai vu l\'aperçu de mon site (' + apercu + ') et j\'aimerais aller de l\'avant.\n\n';
    }
  })();

  /* Envoi des formulaires : la réponse s'affiche dans la page. Sans JavaScript, le formulaire s'envoie quand même. */
  $$('form[data-envoi]').forEach(function (f) {
    var retour = $('.retour', f), debut = Date.now(), bouton = $('button[type=submit]', f), libelle = bouton.textContent, commence = false, apercu = f.dataset.envoi === 'apercu';
    var ESSAI = 'Demande d\'essai reçue. Environnement d\'essai : elle est gardée dans la console, et aucun courriel n\'est parti. ';
    var MERCI = f.dataset.merci || (apercu ? 'On vous répond en un jour ouvrable, par le moyen que vous avez donné, pour confirmer ce qu\'il nous faut et le moment où votre aperçu sera prêt. Il est préparé à la main : il n\'existe pas encore.' : 'On vous répond en un jour ouvrable.');
    function dire(ok, t) { retour.textContent = t; retour.classList.toggle('rate', !ok); retour.hidden = false; retour.focus({ preventScroll: true }); retour.scrollIntoView({ block: 'center', behavior: calme ? 'auto' : 'smooth' }); }
    function fini(essai) {
      $$('fieldset,.rang,.etapes-nav,.etape-compte,.petit,label,button', f).forEach(function (x) { x.hidden = true; });
      dire(true, (essai ? ESSAI : 'C\'est reçu. ') + MERCI);
    }
    retour.tabIndex = -1;
    if (Q.get('envoye')) fini(!!Q.get('essai'));
    if (Q.get('erreur')) dire(false, apercu ? 'La demande n\'est pas partie. Il faut votre nom, le nom de votre commerce, et un téléphone ou un courriel. Vous pouvez aussi écrire à studioatlasrimouski@gmail.com.' : 'Le message n\'est pas parti. Vérifiez votre nom, votre courriel et votre message, ou écrivez à studioatlasrimouski@gmail.com.');
    f.addEventListener('input', function () { if (!commence) { commence = true; evt('formulaire', 'Formulaire commencé', f.dataset.envoi); } });
    f.addEventListener('submit', function (e) {
      if (!window.fetch || !window.FormData) return;
      e.preventDefault();
      /* Demande d'aperçu : un téléphone ou un courriel, au choix. Le serveur vérifie la même règle. */
      if (apercu) f.elements.telephone.setCustomValidity(f.elements.telephone.value.trim() || f.elements.courriel.value.trim() ? '' : 'Donnez un téléphone ou un courriel : il nous en faut un pour vous répondre.');
      if (!f.checkValidity()) { if (f.montrerInvalide) f.montrerInvalide(); f.reportValidity(); return; }
      f.elements.duree.value = Date.now() - debut;
      bouton.disabled = true; bouton.textContent = 'Envoi en cours…'; retour.hidden = true;
      fetch(f.action, { method: 'POST', body: new URLSearchParams(new FormData(f)), headers: { accept: 'application/json' } })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j.ok, j: j, s: r.status }; }); })
        .then(function (r) {
          bouton.disabled = false; bouton.textContent = libelle;
          if (!r.ok) return dire(false, r.s === 429 ? 'Trop d\'envois en peu de temps. Attendez une minute, puis réessayez.' : (r.j.error || 'L\'envoi n\'a pas fonctionné. Réessayez, ou écrivez à studioatlasrimouski@gmail.com.'));
          evt('formulaire', 'Formulaire envoyé', f.dataset.envoi);
          fini(!!r.j.essai);
        })
        .catch(function () { bouton.disabled = false; bouton.textContent = libelle; dire(false, 'Pas de connexion pour l\'instant. Ce que vous avez écrit est toujours là : réessayez dans un moment.'); });
    });
    if (apercu) $$('[name=telephone],[name=courriel]', f).forEach(function (c) { c.addEventListener('input', function () { f.elements.telephone.setCustomValidity(''); }); });
  });
})();
