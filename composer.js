/* Composer mon site : le visiteur choisit un style et des modules, et voit son site et son prix changer en direct.
   Le rendu vient du même moteur que les vrais sites (POST /api/composer) ; rien n'est enregistré avant l'envoi. */
(function () {
  'use strict';
  var root = document.getElementById('composer'); if (!root) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var form = $('#cp-form'), frame = $('#cp-view'), box = $('.cp-frame', root), bar = $('#cp-bar');
  var LIB = {}; try { LIB = JSON.parse($('#cp-lib').textContent || '{}'); } catch (e) {}
  var T0 = Date.now(), CLE = 'atlas-composer-1';
  function evt(l) { try { window.dispatchEvent(new CustomEvent('atlas:evt', { detail: { k: 'essai', l: 'Composer : ' + l, c: 'composer' } })); } catch (e) {} }

  var JOURS = [['lun', 'Lun.'], ['mar', 'Mar.'], ['mer', 'Mer.'], ['jeu', 'Jeu.'], ['ven', 'Ven.'], ['sam', 'Sam.'], ['dim', 'Dim.']];
  var PHOTOS = { atelier: 'garage', salon: 'salon', bistro: 'bistro', boutique: 'fjord', chantier: 'nordet', cabinet: '' };
  function h(o, f) { return o && f ? [o, f] : null; }
  function semaine(o, f, sam, dim, lun) { return { lun: lun === false ? null : h(o, f), mar: h(o, f), mer: h(o, f), jeu: h(o, f), ven: h(o, f), sam: sam || null, dim: dim || null }; }
  // Contenu de départ par style : des exemples, à remplacer par le visiteur.
  var MODELES = {
    atelier: { metier: 'Garage', accroche: 'Mécanique générale, pneus et freins, avec ou sans rendez-vous.',
      services: [{ n: "Changement d'huile", d: 'Huile et filtre', p: '69,95 $' }, { n: 'Pneus', d: 'Pose et balancement', p: '' }, { n: 'Freins', d: 'Plaquettes et disques', p: '' }, { n: 'Diagnostic', d: 'Lecture des codes et essai routier', p: '' }],
      horaire: semaine('08:00', '17:30') },
    salon: { metier: 'Salon de coiffure', accroche: 'Coupe, couleur et coiffure, sur rendez-vous.',
      services: [{ n: 'Coupe', d: 'Lavage, coupe et coiffage', p: '45 $' }, { n: 'Couleur', d: 'Racines ou complète', p: 'dès 85 $' }, { n: 'Mèches', d: 'Selon la longueur', p: '' }, { n: 'Coupe enfant', d: '12 ans et moins', p: '22 $' }],
      horaire: semaine('09:00', '18:00', h('09:00', '16:00'), null, false) },
    bistro: { metier: 'Restaurant', accroche: 'Cuisine maison, midi et soir.',
      services: [{ n: 'Soupe du jour', d: '', p: '7 $' }, { n: 'Burger maison', d: 'Frites ou salade', p: '19 $' }, { n: 'Poisson du jour', d: "Selon l'arrivage", p: '27 $' }, { n: 'Dessert maison', d: '', p: '8 $' }],
      horaire: semaine('11:00', '21:00', h('11:00', '22:00'), h('11:00', '20:00'), false) },
    boutique: { metier: 'Boutique', accroche: "Des trouvailles d'ici, à Rimouski.",
      services: [{ n: 'Nouveautés', d: 'Des arrivages chaque semaine', p: '' }, { n: 'Cartes-cadeaux', d: 'Du montant de votre choix', p: '' }, { n: 'Emballage cadeau', d: 'Fait sur place', p: '' }],
      horaire: semaine('10:00', '17:30', h('10:00', '17:00'), h('12:00', '17:00')) },
    chantier: { metier: 'Entrepreneur en rénovation', accroche: 'Rénovation et construction à Rimouski et environs.',
      services: [{ n: 'Rénovation', d: 'Cuisines, salles de bain, sous-sols', p: '' }, { n: 'Toiture', d: 'Bardeaux et membrane', p: '' }, { n: 'Agrandissement', d: 'Des plans à la finition', p: '' }],
      horaire: semaine('07:00', '17:00') },
    cabinet: { metier: 'Clinique', accroche: 'Sur rendez-vous, du lundi au vendredi.',
      services: [{ n: 'Première consultation', d: '60 minutes', p: '' }, { n: 'Suivi', d: '30 minutes', p: '' }, { n: 'Reçus pour assurances', d: '', p: '' }],
      horaire: semaine('08:30', '17:00') },
  };
  function themePour(m) {
    m = String(m || '').toLowerCase();
    if (/garage|m[ée]cani|pneu|carross|auto|moto|machin|remorqu|d[ée]bosse/.test(m)) return 'atelier';
    if (/coiff|salon|barbi|esth[ée]ti|ongle|beaut|massoth|spa|cil|tatou/.test(m)) return 'salon';
    if (/resto|restaurant|caf[ée]|boulang|p[âa]tiss|bar\b|bistro|traiteur|pizz|cantine|cuisine|brasserie|[ée]picerie|boucherie|poissonn/.test(m)) return 'bistro';
    if (/boutique|fleur|librair|mode|v[êe]tement|cadeau|quincaill|d[ée]panneur|magasin|bijou|friperie|animal|artisan/.test(m)) return 'boutique';
    if (/construct|r[ée]nov|plomb|[ée]lectri|toit|couvreur|paysag|d[ée]neig|menuis|charpent|excavat|peintre|chauffage|entrepreneur|rbq/.test(m)) return 'chantier';
    return m ? 'cabinet' : '';
  }
  function copie(o) { return JSON.parse(JSON.stringify(o)); }
  function neuf(theme) {
    var md = MODELES[theme];
    return { v: 1, nom: '', metier: '', ville: 'Rimouski', telephone: '', adresse: '', accroche: '', apropos: '', theme: theme, themeChoisi: false,
      services: copie(md.services), svcTouche: false, horaire: copie(md.horaire), hTouche: false, faq: [{ q: '', a: '' }],
      annonce: '', emb_poste: '', emb_texte: '', infos: [], infoPerso: '',
      m: { services: true, horaire: true, galerie: true, apropos: false, faq: false, infos: false, avis: false, annonce: false, embauche: false, formRdv: false, formSoumission: false, formContact: false, reservation: false, commande: false, anglais: false, sansMention: false, domaine: false, courrielNom: false, google: false, rapport: false },
      annuel: false };
  }
  var S = null;
  try { var sv = JSON.parse(localStorage.getItem(CLE) || 'null'); if (sv && sv.v === 1 && MODELES[sv.theme]) S = sv; } catch (e) {}
  var q = new URLSearchParams(location.search);
  if (q.get('metier') && (!S || !S.nom)) { var th0 = themePour(q.get('metier')) || 'bistro'; S = neuf(th0); S.metier = q.get('metier').slice(0, 60); S.metier = S.metier.charAt(0).toUpperCase() + S.metier.slice(1); }
  if (!S) S = neuf('bistro');
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) {} }

  // ---------- Prix (mêmes règles que la page Prix et que le serveur) ----------
  var PLANS = { 'Essentiel': [30, 99], 'Rendez-vous': [45, 149] };
  function prix() {
    var m = S.m, lignes = [], nbF = (m.formRdv ? 1 : 0) + (m.formSoumission ? 1 : 0) + (m.formContact ? 1 : 0);
    var plan = m.formRdv || m.formSoumission ? 'Rendez-vous' : 'Essentiel', mois = PLANS[plan][0], creation = PLANS[plan][1], unique = 0;
    function add(l, x, u) { lignes.push([l, x, u || 0]); mois += x; unique += u || 0; }
    if (plan === 'Essentiel' && m.formContact) add('formulaire de contact', 5, 29);
    if (plan === 'Rendez-vous' && nbF > 2) add('formulaire supplémentaire', 3, 29);
    if (m.annonce) add("bannière d'annonce", 3);
    if (m.embauche) add('On embauche', 3);
    if (m.avis) add('avis clients', 5);
    if (m.reservation) add('réservations en ligne', 10, 49);
    if (m.commande) add('commandes pour emporter', 15, 99);
    if (m.anglais) { var e = PLANS[plan][0] / 2; lignes.push(['version anglaise', e, 0]); mois += e; creation += PLANS[plan][1] / 2; }
    if (m.sansMention) add('sans la mention', 5);
    if (m.domaine) add('domaine', 4);
    if (m.courrielNom) add('courriel à votre nom', 3);
    if (m.google) add('fiche Google', 15);
    if (m.rapport) add('rapport de visites', 5);
    return { plan: plan, mois: mois, creation: creation, unique: unique, lignes: lignes };
  }
  function argent(n) { return (Math.round(n * 100) / 100).toString().replace('.', ',') + ' $'; }
  function majPrix() {
    var p = prix();
    $('.cp-plan', bar).textContent = 'Forfait ' + p.plan;
    $('.cp-prix', bar).textContent = argent(S.annuel ? p.mois * 10 : p.mois);
    $('.cp-per', bar).textContent = S.annuel ? 'par année (10 mois pour 12)' : 'par mois';
    var det = S.annuel ? 'Création offerte.' : 'Création offerte aux 10 premiers commerces.';
    if (p.lignes.length) det += ' Options : ' + p.lignes.map(function (l) { return l[0] + ' (+' + argent(l[1]) + ')'; }).join(', ') + '.';
    if (p.unique) det += ' Frais uniques des options : ' + argent(p.unique) + '.';
    $('.cp-det', bar).textContent = det;
  }

  // ---------- Configuration envoyée au moteur ----------
  function config() {
    var md = MODELES[S.theme], m = S.m, ph = (LIB[PHOTOS[S.theme]] || []).slice();
    var photos = m.galerie ? ph.slice(0, 7) : ph.slice(0, 1);
    return {
      nom: S.nom || 'Votre commerce', metier: S.metier || md.metier, ville: S.ville || 'Rimouski', telephone: S.telephone || '418 555-0123',
      adresse: S.adresse, accroche: S.accroche || md.accroche, theme: S.theme,
      services: m.services ? S.services.filter(function (x) { return x.n; }) : [],
      horaire: m.horaire ? S.horaire : {}, photos: photos, apropos: m.apropos ? S.apropos || 'Quelques phrases sur vous : depuis quand vous êtes là, qui vous êtes, ce qui vous rend différent.' : '',
      faq: m.faq ? S.faq.filter(function (x) { return x.q; }).map(function (x) { return { q: x.q, a: x.a || 'Votre réponse ici.' }; }) : [],
      annonce: m.annonce ? (S.annonce || 'Votre annonce ici : fermeture, promo ou nouveauté.') : '',
      embauche: m.embauche ? { poste: S.emb_poste || 'Le poste à combler', texte: S.emb_texte } : null,
      infos: m.infos ? (S.infos || []).concat(S.infoPerso ? [S.infoPerso] : []) : [], avis: m.avis,
      formRdv: m.formRdv, formSoumission: m.formSoumission, formContact: m.formContact,
      reservation: m.reservation, commande: m.commande, anglais: m.anglais, mention: !m.sansMention,
      domaine: m.domaine, courrielNom: m.courrielNom, google: m.google, rapport: m.rapport,
    };
  }

  // ---------- Aperçu en direct ----------
  var timer = 0, ctrl = null, lastY = 0, voir = null, prets = 0;
  function rendre(section) { if (section) voir = section; clearTimeout(timer); timer = setTimeout(go, 260); sauver(); majPrix(); }
  function go() {
    if (ctrl && ctrl.abort) ctrl.abort();
    ctrl = window.AbortController ? new AbortController() : null;
    root.classList.add('cp-busy');
    fetch('/api/composer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(config()), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) { frame.srcdoc = html; })
      .catch(function (e) { if (!e || e.name !== 'AbortError') root.classList.remove('cp-busy'); });
  }
  frame.addEventListener('load', function () {
    root.classList.remove('cp-busy');
    var w = frame.contentWindow; if (!w) return;
    try { if (voir) w.postMessage({ voir: voir }, '*'); else if (lastY) w.postMessage({ y: lastY }, '*'); } catch (e) {}
    voir = null; prets++;
  });
  window.addEventListener('message', function (e) {
    if (e.source !== frame.contentWindow) return;
    var d = e.data || {}; if (typeof d.atlasY === 'number') lastY = d.atlasY;
  });

  // ---------- Taille de l'aperçu ----------
  var dev = 'ordi', mq = window.matchMedia('(max-width: 979px)');
  function ajuster() {
    var W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    if (dev === 'cell' || mq.matches) {
      var w = Math.min(400, W);
      frame.style.width = w + 'px'; frame.style.height = H + 'px'; frame.style.transform = 'none'; frame.style.marginLeft = (-w / 2) + 'px';
      box.classList.add('cp-cell');
    } else {
      var base = 1280, k = W / base;
      frame.style.width = base + 'px'; frame.style.height = (H / k) + 'px'; frame.style.transform = 'scale(' + k + ')'; frame.style.marginLeft = '0';
      box.classList.remove('cp-cell');
    }
  }
  $$('[data-dev]').forEach(function (b) {
    b.addEventListener('click', function () {
      dev = b.dataset.dev; $$('[data-dev]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      ajuster(); evt(dev === 'cell' ? 'cellulaire' : 'ordinateur');
    });
  });
  if (window.ResizeObserver) new ResizeObserver(ajuster).observe(box); else window.addEventListener('resize', ajuster);

  // ---------- Onglets (cellulaire) ----------
  function onglet(t) {
    root.classList.toggle('cp-show-view', t === 'voir');
    $$('.cp-tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === t ? 'true' : 'false'); });
    $$('.cp-voir-btn').forEach(function (b) { b.textContent = t === 'voir' ? 'Modifier' : 'Voir mon site'; b.dataset.tab = t === 'voir' ? 'regler' : 'voir'; });
    if (t === 'voir') { root.scrollIntoView({ block: 'start' }); setTimeout(ajuster, 30); evt('voir mon site'); }
  }
  $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { onglet(b.dataset.tab); }); });

  // ---------- Éditeurs ----------
  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  function lignesSvc() {
    var c = $('#cp-svc'); c.innerHTML = '';
    S.services.forEach(function (s, i) {
      var r = el('div', { class: 'cp-row cp-row3' });
      [['n', 'Nom', 90], ['d', 'Détail', 220], ['p', 'Prix', 30]].forEach(function (f) {
        var inp = el('input', { maxlength: f[2], 'aria-label': f[1] + ', ligne ' + (i + 1), placeholder: f[1] }); inp.value = s[f[0]] || '';
        inp.addEventListener('input', function () { s[f[0]] = inp.value; S.svcTouche = true; rendre('services'); });
        r.appendChild(inp);
      });
      var x = el('button', { type: 'button', class: 'cp-x', 'aria-label': 'Retirer la ligne ' + (i + 1) }, '×');
      x.addEventListener('click', function () { S.services.splice(i, 1); S.svcTouche = true; lignesSvc(); rendre('services'); });
      r.appendChild(x); c.appendChild(r);
    });
  }
  function lignesFaq() {
    var c = $('#cp-faq'); c.innerHTML = '';
    S.faq.forEach(function (s, i) {
      var r = el('div', { class: 'cp-row cp-row2' });
      var a = el('input', { maxlength: 160, 'aria-label': 'Question ' + (i + 1), placeholder: 'Question, ex. Faut-il prendre rendez-vous?' }); a.value = s.q || '';
      var b = el('input', { maxlength: 600, 'aria-label': 'Réponse ' + (i + 1), placeholder: 'Réponse' }); b.value = s.a || '';
      a.addEventListener('input', function () { s.q = a.value; rendre('faq'); });
      b.addEventListener('input', function () { s.a = b.value; rendre('faq'); });
      var x = el('button', { type: 'button', class: 'cp-x', 'aria-label': 'Retirer la question ' + (i + 1) }, '×');
      x.addEventListener('click', function () { S.faq.splice(i, 1); if (!S.faq.length) S.faq.push({ q: '', a: '' }); lignesFaq(); rendre('faq'); });
      r.appendChild(a); r.appendChild(b); r.appendChild(x); c.appendChild(r);
    });
  }
  function lignesHoraire() {
    var c = $('#cp-hrs'); c.innerHTML = '';
    JOURS.forEach(function (j) {
      var k = j[0], v = S.horaire[k];
      var r = el('div', { class: 'cp-hr' + (v ? '' : ' cp-ferme') });
      r.appendChild(el('span', { class: 'cp-hr-j' }, j[1]));
      var o = el('input', { type: 'time', 'aria-label': j[1] + ' ouverture' }), f = el('input', { type: 'time', 'aria-label': j[1] + ' fermeture' });
      o.value = v ? v[0] : ''; f.value = v ? v[1] : '';
      var lab = el('label', { class: 'cp-hr-f' }), cb = el('input', { type: 'checkbox' }); cb.checked = !v; lab.appendChild(cb); lab.appendChild(document.createTextNode(' Fermé'));
      function maj() { S.hTouche = true; S.horaire[k] = cb.checked || !o.value || !f.value ? null : [o.value, f.value]; r.classList.toggle('cp-ferme', cb.checked); rendre('horaire'); }
      o.addEventListener('change', maj); f.addEventListener('change', maj);
      cb.addEventListener('change', function () { if (!cb.checked && (!o.value || !f.value)) { o.value = o.value || '09:00'; f.value = f.value || '17:00'; } maj(); });
      r.appendChild(o); r.appendChild(el('span', { class: 'cp-hr-a', 'aria-hidden': 'true' }, 'à')); r.appendChild(f); r.appendChild(lab); c.appendChild(r);
    });
  }
  $$('[data-add]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.add === 'svc') { if (S.services.length < 12) S.services.push({ n: '', d: '', p: '' }); lignesSvc(); var ins = $$('#cp-svc input'); if (ins.length) ins[ins.length - 3].focus(); }
      else { if (S.faq.length < 6) S.faq.push({ q: '', a: '' }); lignesFaq(); var fi = $$('#cp-faq input'); if (fi.length) fi[fi.length - 2].focus(); }
    });
  });
  var ch = $('[data-copie-h]');
  if (ch) ch.addEventListener('click', function () { ['mar', 'mer', 'jeu', 'ven'].forEach(function (k) { S.horaire[k] = S.horaire.lun ? S.horaire.lun.slice() : null; }); S.hTouche = true; lignesHoraire(); rendre('horaire'); });

  // ---------- Champs, style, modules ----------
  function appliquerStyle(t, parUtilisateur) {
    var ancien = S.theme; S.theme = t; if (parUtilisateur) S.themeChoisi = true;
    if (ancien !== t) {
      var md = MODELES[t];
      if (!S.svcTouche) { S.services = copie(md.services); lignesSvc(); }
      if (!S.hTouche) { S.horaire = copie(md.horaire); lignesHoraire(); }
    }
    $$('input[name=theme]').forEach(function (r) { r.checked = r.value === t; });
    placeholders();
  }
  function placeholders() {
    var md = MODELES[S.theme];
    var a = $('[data-f=accroche]'); if (a) a.placeholder = md.accroche;
    var m = $('[data-f=metier]'); if (m) m.placeholder = 'Ex. ' + md.metier;
  }
  $$('[data-f]').forEach(function (inp) {
    var k = inp.dataset.f; if (S[k] != null && inp.type !== 'checkbox') inp.value = S[k];
    inp.addEventListener('input', function () {
      S[k] = inp.value;
      if (k === 'metier' && !S.themeChoisi) { var t = themePour(inp.value); if (t && t !== S.theme) appliquerStyle(t, false); }
      rendre({ annonce: 'haut', emb_poste: 'emploi', emb_texte: 'emploi', infoPerso: 'horaire', apropos: null }[k] || null);
    });
  });
  $$('input[name=theme]').forEach(function (r) {
    r.addEventListener('change', function () { if (r.checked) { appliquerStyle(r.value, true); rendre(); evt('style ' + r.value); } });
  });
  // Infos pratiques : cases à cocher
  $$('[data-info]').forEach(function (cb) {
    if (!S.infos) S.infos = [];
    cb.checked = S.infos.indexOf(cb.dataset.info) >= 0;
    cb.addEventListener('change', function () {
      var v = cb.dataset.info, i = S.infos.indexOf(v);
      if (cb.checked && i < 0) S.infos.push(v); if (!cb.checked && i >= 0) S.infos.splice(i, 1);
      rendre('horaire');
    });
  });
  var CIBLE = { infos: 'horaire', avis: 'avis', services: 'services', horaire: 'horaire', galerie: 'photos', faq: 'faq', annonce: 'haut', embauche: 'emploi', formRdv: 'rdv', formSoumission: 'soumission', formContact: 'ecrire', reservation: 'haut', commande: 'haut', apropos: null };
  $$('[data-m]').forEach(function (cb) {
    var k = cb.dataset.m, card = cb.closest('.cp-mod');
    cb.checked = !!S.m[k]; card.classList.toggle('cp-on', cb.checked);
    cb.addEventListener('change', function () {
      S.m[k] = cb.checked; card.classList.toggle('cp-on', cb.checked);
      rendre(cb.checked ? CIBLE[k] : null); evt(k + (cb.checked ? ' ajouté' : ' retiré'));
      if (cb.checked) { var f = $('.cp-mod-b input, .cp-mod-b textarea', card); if (f && !f.value) setTimeout(function () { f.focus(); }, 60); }
    });
  });
  var an = $('#cp-annuel'); an.checked = !!S.annuel; an.addEventListener('change', function () { S.annuel = an.checked; sauver(); majPrix(); });
  $('[data-reset]').addEventListener('click', function () {
    if (!confirm('Effacer votre composition et recommencer?')) return;
    try { localStorage.removeItem(CLE); } catch (e) {}
    location.href = location.pathname;
  });
  $$('[data-goto-envoi]').forEach(function (a) { a.addEventListener('click', function () { onglet('regler'); setTimeout(function () { var f = $('[data-c=nom]'); if (f) f.focus({ preventScroll: true }); }, 400); }); });

  // ---------- Envoi ----------
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var c = {}; $$('[data-c]').forEach(function (i) { c[i.dataset.c] = i.value.trim(); });
    var msg = $('.cp-msg');
    if (!c.nom) { msg.textContent = 'Il manque votre nom.'; $('[data-c=nom]').focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.courriel)) { msg.textContent = 'Votre adresse courriel semble incomplète (exemple : nom@domaine.com).'; $('[data-c=courriel]').focus(); return; }
    var btn = $('.cp-send button[type=submit]'); btn.disabled = true; msg.textContent = 'Envoi…';
    var cfg = config(); cfg.nom = S.nom || cfg.nom; cfg.telephone = S.telephone; cfg.annuel = S.annuel;
    fetch('/api/composer/envoyer', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ config: cfg, contact: { nom: c.nom, courriel: c.courriel, telephone: c.telephone, message: c.message }, site_web: c.site_web, duree: Date.now() - T0 }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { msg.textContent = j.error || "L'envoi n'a pas fonctionné. Écrivez-nous à studioatlasrimouski@gmail.com."; btn.disabled = false; return; }
        $('.cp-send').hidden = true; $('.cp-done').hidden = false; evt('composition envoyée');
      })
      .catch(function () { msg.textContent = "L'envoi n'a pas fonctionné. Écrivez-nous à studioatlasrimouski@gmail.com."; btn.disabled = false; });
  });

  // ---------- Départ ----------
  lignesSvc(); lignesFaq(); lignesHoraire(); appliquerStyle(S.theme, S.themeChoisi); majPrix(); ajuster();
  go();
  var vu = false;
  form.addEventListener('input', function () { if (!vu) { vu = true; evt('début'); } }, { once: true });
})();
