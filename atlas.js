/* Studio Atlas Rimouski : interactions du site public (phase 2).
   Chaque bloc s'active seulement si la page le contient. Sans JavaScript, le site reste lisible (voir les styles <noscript>). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function evt(k, l, c) { try { dispatchEvent(new CustomEvent('atlas:evt', { detail: { k: k, l: l, c: c || '' } })); } catch (e) {} }
  function donnees(id) { try { return JSON.parse($('#' + id).textContent); } catch (e) { return null; } }
  function el(nom, classe, texte) { var e = document.createElement(nom); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; }
  function argent(v) { return (Math.round(v * 100) / 100).toLocaleString('fr-CA', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0') + '\u00a0$'; }

  /* Menu du cellulaire */
  (function () {
    var b = $('.menu-b'), m = $('#menu'); if (!b || !m) return;
    function poser(ouvert) { m.classList.toggle('ouvert', ouvert); b.setAttribute('aria-expanded', ouvert); b.textContent = ouvert ? 'Fermer' : 'Menu'; }
    b.addEventListener('click', function () { poser(!m.classList.contains('ouvert')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('ouvert')) { poser(false); b.focus(); } });
  })();

  /* Démonstration de l'accueil : un vrai site d'exemple dans un cadre, et des textos qui le changent.
     Rien n'est enregistré : le cadre reçoit le changement, l'applique et le surligne. */
  (function () {
    var boite = $('.essai'), d = donnees('essai-donnees'); if (!boite || !d) return;
    var cadre = $('.essai-cadre', boite), fil = $('.essai-fil', boite), textos = $('.essai-textos div', boite), lien = $('.essai-pied a', boite), boutons = $$('.essai-metiers button', boite);
    var iframe = null, pret = false, attente = null, courant = null, vu = false;
    function charger() {
      if (!vu || !courant) return;
      pret = false; cadre.textContent = '';
      iframe = el('iframe'); iframe.title = 'Site de démonstration : ' + courant.nom; iframe.src = courant.adresse + '?cadre'; cadre.appendChild(iframe);
    }
    function choisir(m) {
      courant = m; attente = null; fil.textContent = ''; textos.textContent = '';
      boutons.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.metier === m.id); });
      lien.href = m.adresse; lien.textContent = 'Ouvrir le site de ' + m.nom;
      m.textos.forEach(function (t) {
        var b = el('button', '', t.message); b.type = 'button';
        b.addEventListener('click', function () {
          b.disabled = true;
          fil.appendChild(el('p', 'bulle bulle-moi', t.message));
          if (cadre.getBoundingClientRect().bottom > innerHeight) cadre.scrollIntoView({ block: 'end', behavior: calme ? 'auto' : 'smooth' });
          var envoi = function () {
            iframe.contentWindow.postMessage({ atlas: 'texto', cible: t.cible, texte: t.texte }, location.origin);
            var r = el('p', 'bulle bulle-atlas', t.reponse); r.appendChild(el('small', '', 'Studio Atlas')); fil.appendChild(r);
          };
          if (pret) setTimeout(envoi, calme ? 0 : 500); else attente = envoi;
          evt('essai', 'Texto de démonstration : ' + m.nom, 'demonstration');
        });
        textos.appendChild(b);
      });
      charger();
    }
    addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data || e.data.atlas !== 'cadre-pret' || !iframe || e.source !== iframe.contentWindow) return;
      pret = true; if (attente) { attente(); attente = null; }
    });
    boutons.forEach(function (b) { b.addEventListener('click', function () { choisir(d.filter(function (m) { return m.id === b.dataset.metier; })[0]); }); });
    /* Le site d'exemple se charge quand la démonstration approche de l'écran, pas avant. */
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { vu = true; o.disconnect(); charger(); } }, { threshold: 0.1 }).observe(boite); else vu = true;
    choisir(d[0]);
  })();

  /* Comparateur : sur un cellulaire, deux forfaits côte à côte, au choix */
  (function () {
    var t = $('.compare'), a = $('#compare-a'), b = $('#compare-b'); if (!t || !a || !b) return;
    function poser() { t.dataset.a = a.value; t.dataset.b = b.value; }
    a.addEventListener('change', poser); b.addEventListener('change', poser); poser();
  })();

  /* Calculateur : les prix viennent du bloc de données de la page, les mêmes que ceux du tableau. */
  (function () {
    var f = $('#calcul'), P = donnees('prix'); if (!f || !P) return;
    var sortie = $('#total'), touche = false;
    function plan() { var k = f.elements.forfait.value; return P.forfaits.filter(function (p) { return p.k === k; })[0] || P.forfaits[0]; }
    function calculer() {
      var p = plan(), i = P.forfaits.indexOf(p), annuel = f.elements.paiement.value === 'annuel', apercu = f.elements.apercu.checked && p.k === 'essentiel';
      $('#l-apercu').hidden = p.k !== 'essentiel' || annuel;
      /* Courriel à votre nom : seulement avec le domaine clé en main */
      var dom = f.elements['o-domaine'], cour = f.elements['o-courriel'];
      if (cour.checked && !dom.checked) dom.checked = true;
      var mens = p.m, instal = 0, noms = [];
      P.options.forEach(function (o) {
        var c = f.elements['o-' + o.k], compris = o.compris && o.compris.indexOf(i) >= 0, offert = !o.seulement || o.seulement.indexOf(i) >= 0;
        c.disabled = compris || !offert; if (c.disabled) c.checked = false;
        var note = $('[data-etat="' + o.k + '"]'); if (note) note.textContent = compris ? 'Compris dans ce forfait' : (!offert ? 'Pas offert avec ce forfait' : '');
        if (!c.checked) return;
        noms.push(o.n);
        if (o.pct) { mens += p.m * o.pct / 100; instal += p.c * o.pct / 100; } else { mens += o.m; instal += o.c; }
      });
      var creation = annuel || apercu ? 0 : p.c, depart = creation + instal, opt = mens - p.m;
      var an = annuel ? p.m * 10 + opt * 12 + instal : depart + mens * 12;
      $('#t-forfait').textContent = 'Forfait ' + p.n + (noms.length ? ' avec ' + noms.length + (noms.length > 1 ? ' options' : ' option') : '');
      $('#t-depart-l').textContent = annuel ? 'À la signature, pour l\'année' : 'À la signature';
      $('#t-depart').textContent = argent(annuel ? p.m * 10 + instal : depart);
      $('#t-mois-l').textContent = annuel ? 'Ensuite, chaque mois (options)' : 'Ensuite, chaque mois';
      $('#t-mois').textContent = argent(annuel ? opt : mens);
      $('#t-an').textContent = argent(an);
      $('#m-depart').textContent = $('#t-depart').textContent; $('#m-mois').textContent = $('#t-mois').textContent; $('#m-an').textContent = argent(an);
      var preuve = annuel
        ? '10 × ' + argent(p.m) + ' de forfait (12 mois pour le prix de 10, création offerte)' + (opt ? ' + 12 × ' + argent(opt) + ' d\'options' : '') + (instal ? ' + ' + argent(instal) + ' d\'installation' : '') + ' = ' + argent(an)
        : (depart ? argent(depart) + ' au départ + ' : '') + '12 × ' + argent(mens) + ' = ' + argent(an) + (apercu ? ' (création à 0 $ : vous gardez l\'aperçu préparé)' : '');
      $('#t-preuve').textContent = preuve;
      var q = 'sujet=forfait&forfait=' + encodeURIComponent(p.n) + (noms.length ? '&options=' + encodeURIComponent(noms.join(', ')) : '') + '&paiement=' + (annuel ? 'annuel' : 'mensuel') + '&depart=' + (annuel ? p.m * 10 + instal : depart) + '&mois=' + (annuel ? opt : mens) + '&an=' + an;
      $('#t-go').href = '/contact?' + q + '#apercu';
      sortie.dataset.an = an; sortie.dataset.depart = depart; sortie.dataset.mois = mens;
    }
    /* « Je ne suis pas certain » : le plus petit forfait qui couvre les besoins cochés */
    $$('[data-besoin]', f).forEach(function (b) {
      b.addEventListener('change', function () {
        var n = 0; $$('[data-besoin]:checked', f).forEach(function (x) { n = Math.max(n, +x.dataset.besoin); });
        f.elements.forfait.value = P.forfaits[n].k; $('#conseil').textContent = 'Le plus petit forfait qui fait tout ça : ' + P.forfaits[n].n + ', ' + argent(P.forfaits[n].m) + ' par mois.';
      });
    });
    f.addEventListener('change', function () { if (!touche) { touche = true; evt('essai', 'Calculateur utilisé', 'calculateur'); } calculer(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); });
    var voulu = new URLSearchParams(location.search).get('forfait');
    if (voulu) P.forfaits.forEach(function (p) { if (p.k === voulu) f.elements.forfait.value = p.k; });
    calculer();
    addEventListener('pageshow', calculer); /* le navigateur peut remettre d'anciens choix après le chargement */
  })();

  /* Page de demande : rappelle le forfait ou l'exemple choisi, et prépare le message */
  (function () {
    var f = $('form[data-envoi]'), rappel = $('#rappel'); if (!f) return;
    var q = new URLSearchParams(location.search), msg = f.elements.message, sujet = f.elements.sujet;
    var forfait = (q.get('forfait') || '').slice(0, 40), options = (q.get('options') || '').slice(0, 300), exemple = (q.get('exemple') || '').slice(0, 60), metier = (q.get('metier') || '').slice(0, 40);
    function nombre(n) { var v = parseFloat(q.get(n)); return isFinite(v) && v >= 0 && v < 100000 ? v : null; }
    if (forfait && rappel) {
      var annuel = q.get('paiement') === 'annuel', dep = nombre('depart'), mois = nombre('mois'), an = nombre('an');
      var t = 'Votre sélection : forfait ' + forfait + (options ? ', avec ' + options.toLowerCase() : '') + (annuel ? ', payé à l\'année' : '') + '.';
      if (an != null) t += ' ' + (dep ? argent(dep) + ' à la signature' : 'Rien à la signature') + (mois ? ', puis ' + argent(mois) + ' par mois' : '') + ' ; ' + argent(an) + ' pour les 12 premiers mois, avant taxes.';
      rappel.textContent = t + ' Ces chiffres sont un calcul : le prix exact est écrit dans votre contrat avant que vous signiez.'; rappel.hidden = false;
      if (sujet) sujet.value = 'forfait';
      if (msg && !msg.value) msg.value = 'Bonjour, le forfait ' + forfait + ' m\'intéresse' + (options ? ', avec : ' + options : '') + (annuel ? ', payé à l\'année' : '') + '.\n\nMon commerce : ';
    } else if (exemple && rappel) {
      rappel.textContent = 'Vous venez du site d\'exemple ' + exemple + '. Dites-nous ce qui vous a plu : on part de là pour votre aperçu.'; rappel.hidden = false;
      if (msg && !msg.value) msg.value = 'Bonjour, j\'aimerais un site dans le genre de l\'exemple ' + exemple + '.\n\nMon commerce : ';
    } else if (metier && msg && !msg.value) msg.value = 'Bonjour, j\'ai un commerce (' + metier + ') et j\'aimerais voir un aperçu de mon site.\n\nMon commerce : ';
    if (q.get('entreprise') && f.elements.entreprise && !f.elements.entreprise.value) f.elements.entreprise.value = q.get('entreprise').slice(0, 160);
  })();

  /* Envoi des formulaires : la réponse s'affiche dans la page. Sans JavaScript, le formulaire s'envoie quand même. */
  $$('form[data-envoi]').forEach(function (f) {
    var retour = $('.retour', f), debut = Date.now(), bouton = $('button[type=submit]', f), libelle = bouton.textContent, commence = false;
    function dire(ok, t) { retour.textContent = t; retour.classList.toggle('rate', !ok); retour.hidden = false; retour.focus({ preventScroll: true }); retour.scrollIntoView({ block: 'center', behavior: calme ? 'auto' : 'smooth' }); }
    retour.tabIndex = -1;
    var q = new URLSearchParams(location.search);
    if (q.get('envoye')) dire(true, q.get('essai') ? 'Demande d\'essai reçue. Environnement d\'essai : elle est gardée dans la console, et aucun courriel n\'est parti.' : 'Merci ! Votre demande est bien partie. On vous répond en un jour ouvrable.');
    if (q.get('erreur')) dire(false, 'La demande n\'est pas partie. Vérifiez votre nom, votre courriel et votre message, ou écrivez à studioatlasrimouski@gmail.com.');
    f.addEventListener('input', function () { if (!commence) { commence = true; evt('formulaire', 'Formulaire commencé', f.dataset.envoi); } });
    f.addEventListener('submit', function (e) {
      if (!window.fetch || !window.FormData) return;
      e.preventDefault();
      if (!f.checkValidity()) { f.reportValidity(); return; }
      f.elements.duree.value = Date.now() - debut;
      bouton.disabled = true; bouton.textContent = 'Envoi en cours…'; retour.hidden = true;
      fetch(f.action, { method: 'POST', body: new URLSearchParams(new FormData(f)), headers: { accept: 'application/json' } })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j.ok, j: j, s: r.status }; }); })
        .then(function (r) {
          bouton.disabled = false; bouton.textContent = libelle;
          if (!r.ok) return dire(false, r.s === 429 ? 'Trop d\'envois en peu de temps. Attendez une minute, puis réessayez.' : (r.j.error || 'La demande n\'est pas partie. Réessayez, ou écrivez à studioatlasrimouski@gmail.com.'));
          evt('formulaire', 'Formulaire envoyé', f.dataset.envoi);
          $$('input:not([type=hidden]),textarea,select,button,label', f).forEach(function (x) { if (x !== retour) x.hidden = true; });
          $$('.rang,.petit', f).forEach(function (x) { x.hidden = true; });
          dire(true, (r.j.essai ? 'Demande d\'essai reçue. Environnement d\'essai : elle est gardée dans la console, et aucun courriel n\'est parti. ' : 'Merci ! Votre demande est bien partie. ') + (f.dataset.merci || 'On vous répond en un jour ouvrable.'));
        })
        .catch(function () { bouton.disabled = false; bouton.textContent = libelle; dire(false, 'Pas de connexion pour l\'instant. Votre texte est toujours là : réessayez dans un moment.'); });
    });
  });
})();
