/* Studio Atlas Rimouski : interactions du site public (phase 3).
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
