/* Composer mon site : constructeur plein écran.
   Le client glisse des blocs de la bibliothèque dans sa page (ou clique dessus), les déplace, les règle,
   et voit le prix changer comme un compteur. La page est rendue par le moteur des vrais sites (POST /api/composer),
   dans deux cadres qui se relaient pour éviter tout clignotement. Rien n'est enregistré avant l'envoi. */
(function () {
  'use strict';
  var app = document.querySelector('.cpb'); if (!app) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function evt(l) { try { window.dispatchEvent(new CustomEvent('atlas:evt', { detail: { k: 'essai', l: 'Composer : ' + l, c: 'composer' } })); } catch (e) {} }
  function lireJson(id) { try { return JSON.parse($(id).textContent || 'null'); } catch (e) { return null; } }
  var LIB = lireJson('#cpb-photos') || {}, STYLES = lireJson('#cpb-styles') || [];
  var stage = $('.cpb-stage'), F = $$('.cpb-stage iframe'), insp = $('#cpb-insp');
  var tb = $('.cpb-tb'), ligne = $('.cpb-line'), zone = $('.cpb-zone'), cardsEl = $('.cpb-cards'), catsEl = $('.cpb-cats');
  var prixBtn = $('.cpb-prix'), pop = $('#cpb-pop'), toastEl = $('.cpb-toast'), dlg = $('#cpb-envoi');
  var mq = window.matchMedia('(max-width: 899px)'), tiroir = window.matchMedia('(max-width: 1180px)'); // cellulaire ; réglages en tiroir (tablette et cellulaire)
  var T0 = Date.now(), CLE = 'atlas-composer-2';

  // ---------- Contenu de départ par style (des exemples, que le client remplace) ----------
  var JOURS = [['lun', 'Lun.'], ['mar', 'Mar.'], ['mer', 'Mer.'], ['jeu', 'Jeu.'], ['ven', 'Ven.'], ['sam', 'Sam.'], ['dim', 'Dim.']];
  var PHOTOS = { atelier: 'garage', salon: 'salon', bistro: 'bistro', boutique: 'fjord', chantier: 'nordet', cabinet: '' };
  function hh(o, f) { return o && f ? [o, f] : null; }
  function semaine(o, f, sam, dim, lun) { return { lun: lun === false ? null : hh(o, f), mar: hh(o, f), mer: hh(o, f), jeu: hh(o, f), ven: hh(o, f), sam: sam || null, dim: dim || null }; }
  var MODELES = {
    atelier: { metier: 'Garage', accroche: 'Mécanique générale, pneus et freins, avec ou sans rendez-vous.',
      services: [{ n: "Changement d'huile", d: 'Huile et filtre', p: '69,95 $' }, { n: 'Pneus', d: 'Pose et balancement', p: '' }, { n: 'Freins', d: 'Plaquettes et disques', p: '' }, { n: 'Diagnostic', d: 'Lecture des codes et essai routier', p: '' }],
      horaire: semaine('08:00', '17:30') },
    salon: { metier: 'Salon de coiffure', accroche: 'Coupe, couleur et coiffure, sur rendez-vous.',
      services: [{ n: 'Coupe', d: 'Lavage, coupe et coiffage', p: '45 $' }, { n: 'Couleur', d: 'Racines ou complète', p: 'dès 85 $' }, { n: 'Mèches', d: 'Selon la longueur', p: '' }, { n: 'Coupe enfant', d: '12 ans et moins', p: '22 $' }],
      horaire: semaine('09:00', '18:00', hh('09:00', '16:00'), null, false) },
    bistro: { metier: 'Restaurant', accroche: 'Cuisine maison, midi et soir.',
      services: [{ n: 'Soupe du jour', d: '', p: '7 $' }, { n: 'Burger maison', d: 'Frites ou salade', p: '19 $' }, { n: 'Poisson du jour', d: "Selon l'arrivage", p: '27 $' }, { n: 'Dessert maison', d: '', p: '8 $' }],
      horaire: semaine('11:00', '21:00', hh('11:00', '22:00'), hh('11:00', '20:00'), false) },
    boutique: { metier: 'Boutique', accroche: "Des trouvailles d'ici, à Rimouski.",
      services: [{ n: 'Nouveautés', d: 'Des arrivages chaque semaine', p: '' }, { n: 'Cartes-cadeaux', d: 'Du montant de votre choix', p: '' }, { n: 'Emballage cadeau', d: 'Fait sur place', p: '' }],
      horaire: semaine('10:00', '17:30', hh('10:00', '17:00'), hh('12:00', '17:00')) },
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

  // ---------- La bibliothèque : chaque bloc, son prix, sa miniature ----------
  // type : section (prend place dans la page), barre (tout en haut), bouton (dans le haut de page), option ou service (sans place).
  var CAT = [
    { id: 'apropos', type: 'section', cat: 'sections', nom: 'À propos', desc: 'Qui vous êtes, en quelques phrases.' },
    { id: 'services', type: 'section', cat: 'sections', nom: 'Services et prix', desc: 'Votre liste, avec les prix si vous voulez.' },
    { id: 'galerie', type: 'section', cat: 'sections', nom: 'Galerie photos', desc: 'Vos plus belles photos.' },
    { id: 'promo', type: 'section', cat: 'sections', nom: 'Offre spéciale', desc: 'Une promo, avec sa date de fin.' },
    { id: 'faq', type: 'section', cat: 'sections', nom: 'Questions fréquentes', desc: 'Celles qu’on vous pose au comptoir.' },
    { id: 'coordonnees', type: 'section', cat: '', nom: 'Horaire et coordonnées', desc: 'Horaire, adresse, carte et infos pratiques.', fixe: true },
    { id: 'rdv', type: 'section', cat: 'contact', nom: 'Demande de rendez-vous', desc: 'Le client demande, vous confirmez.', plan: 'Rendez-vous' },
    { id: 'soumission', type: 'section', cat: 'contact', nom: 'Demande de soumission', desc: 'Type de travaux, adresse, description.', plan: 'Rendez-vous' },
    { id: 'contact', type: 'section', cat: 'contact', nom: 'Formulaire de contact', desc: 'Un message, reçu par courriel.', m: 5 },
    { id: 'avis', type: 'section', cat: 'contact', nom: 'Avis clients', desc: 'Une note, vérifiée avant d’être publiée.', m: 5 },
    { id: 'reservation', type: 'bouton', cat: 'contact', nom: 'Réservation en ligne', desc: 'Un bouton Réserver vers votre agenda.', m: 10, u: 49 },
    { id: 'commande', type: 'bouton', cat: 'contact', nom: 'Commandes pour emporter', desc: 'Un bouton Commander en ligne.', m: 15, u: 99 },
    { id: 'embauche', type: 'section', cat: 'extras', nom: 'On embauche', desc: 'Une section pour recruter.', m: 3 },
    { id: 'annonce', type: 'barre', cat: 'extras', nom: 'Bannière d’annonce', desc: 'Tout en haut : fermeture, promo.', m: 3 },
    { id: 'anglais', type: 'option', cat: 'extras', nom: 'Version anglaise', desc: 'On traduit et on entretient les deux.', pct: 50 },
    { id: 'sansMention', type: 'option', cat: 'extras', nom: 'Sans la mention Atlas', desc: 'Retire « Site par Studio Atlas ».', m: 5 },
    { id: 'domaine', type: 'service', cat: 'services', nom: 'Domaine clé en main', desc: 'On réserve votrecommerce.ca.', m: 4 },
    { id: 'courrielNom', type: 'service', cat: 'services', nom: 'Courriel à votre nom', desc: 'info@votrecommerce.ca, dans votre boîte.', m: 3 },
    { id: 'google', type: 'service', cat: 'services', nom: 'Fiche Google entretenue', desc: 'Horaire, fériés, photos, une publication par mois.', m: 15 },
    { id: 'rapport', type: 'service', cat: 'services', nom: 'Rapport de visites', desc: 'Combien de gens ont vu votre site, chaque mois.', m: 5 },
  ];
  var DEF = {}; CAT.forEach(function (b) { DEF[b.id] = b; });
  DEF.hero = { id: 'hero', type: 'tete', nom: 'Haut de page', desc: 'Nom, phrase d’accroche et boutons.', fixe: true };
  var CATS = [['sections', 'Sections'], ['contact', 'Contact et ventes'], ['extras', 'Extras'], ['services', 'On s’en occupe']];
  function nomBloc(id) { return id === 'services' && S.theme === 'bistro' ? 'Menu et prix' : (DEF[id] || {}).nom || id; }
  // Le prix affiché sur un bloc est ce qu'il change vraiment au total, selon ce qui est déjà sur la page
  // (ex. le 2e formulaire est compris dans le forfait Rendez-vous ; la version anglaise vaut la moitié du forfait).
  function cout(id) {
    var d = DEF[id]; if (!d || d.type === 'tete' || d.fixe) return 0;
    var sur = a(id), avant = prix().mois;
    var garde = S.blocs.slice();
    if (d.type === 'section') { if (sur) S.blocs.splice(S.blocs.indexOf(id), 1); else S.blocs.push(id); } else S.on[id] = !sur;
    var apres = prix().mois;
    if (d.type === 'section') S.blocs = garde; else S.on[id] = sur;
    return sur ? avant - apres : apres - avant;
  }
  function etiquette(b) {
    var m = cout(b.id);
    if (!m) return { court: 'Compris', long: 'Compris dans votre forfait', cls: ' in' };
    return { court: '+' + argent(m), long: '+' + argent(m) + ' par mois' + (b.plan ? ' (forfait ' + b.plan + ')' : '') + (b.u ? ', et ' + b.u + ' $ une fois pour l’installation' : ''), cls: b.plan ? ' plan' : '' };
  }

  var N = '#123A6B', G = '#A9D9EC', L = '#C9DCEA', W = '#FFFFFF';
  var MINI = {
    apropos: '<rect x="14" y="12" width="52" height="7" rx="2" fill="' + N + '"/><rect x="14" y="25" width="92" height="4" rx="2" fill="' + L + '"/><rect x="14" y="33" width="86" height="4" rx="2" fill="' + L + '"/><rect x="14" y="41" width="64" height="4" rx="2" fill="' + L + '"/>',
    services: '<g fill="' + L + '"><rect x="14" y="11" width="56" height="5" rx="2"/><rect x="14" y="25" width="48" height="5" rx="2"/><rect x="14" y="39" width="60" height="5" rx="2"/></g><g fill="' + N + '"><rect x="86" y="9" width="20" height="9" rx="4"/><rect x="86" y="23" width="20" height="9" rx="4"/><rect x="86" y="37" width="20" height="9" rx="4"/></g>',
    galerie: '<g fill="' + N + '"><rect x="12" y="9" width="30" height="18" rx="3"/><rect x="45" y="9" width="30" height="18" rx="3" fill-opacity=".7"/><rect x="78" y="9" width="30" height="18" rx="3" fill-opacity=".45"/><rect x="12" y="31" width="30" height="18" rx="3" fill-opacity=".45"/><rect x="45" y="31" width="30" height="18" rx="3"/><rect x="78" y="31" width="30" height="18" rx="3" fill-opacity=".7"/></g>',
    promo: '<rect x="12" y="8" width="96" height="42" rx="6" fill="' + N + '"/><rect x="22" y="17" width="50" height="7" rx="2" fill="' + W + '"/><rect x="22" y="30" width="70" height="4" rx="2" fill="' + G + '"/><rect x="22" y="38" width="40" height="4" rx="2" fill="' + G + '"/>',
    faq: '<g fill="' + L + '"><rect x="14" y="11" width="70" height="5" rx="2"/><rect x="14" y="26" width="62" height="5" rx="2"/><rect x="14" y="41" width="74" height="5" rx="2"/></g><g stroke="' + N + '" stroke-width="2.4" stroke-linecap="round"><path d="M98 13.5h8M102 9.5v8M98 28.5h8M102 24.5v8M98 43.5h8M102 39.5v8"/></g>',
    rdv: '<rect x="30" y="8" width="60" height="42" rx="5" fill="' + W + '" stroke="' + N + '" stroke-width="2.4"/><rect x="30" y="8" width="60" height="11" rx="5" fill="' + N + '"/><g fill="' + L + '"><rect x="37" y="25" width="9" height="7" rx="1.5"/><rect x="50" y="25" width="9" height="7" rx="1.5"/><rect x="63" y="25" width="9" height="7" rx="1.5" fill="' + N + '"/><rect x="76" y="25" width="9" height="7" rx="1.5"/><rect x="37" y="37" width="9" height="7" rx="1.5"/><rect x="50" y="37" width="9" height="7" rx="1.5"/><rect x="63" y="37" width="9" height="7" rx="1.5"/></g>',
    soumission: '<rect x="36" y="9" width="48" height="42" rx="5" fill="' + W + '" stroke="' + N + '" stroke-width="2.4"/><rect x="50" y="5" width="20" height="8" rx="3" fill="' + N + '"/><g fill="' + L + '"><rect x="44" y="22" width="32" height="4" rx="2"/><rect x="44" y="31" width="26" height="4" rx="2"/><rect x="44" y="40" width="30" height="4" rx="2"/></g>',
    contact: '<rect x="28" y="12" width="64" height="36" rx="5" fill="' + W + '" stroke="' + N + '" stroke-width="2.4"/><path d="M30 15l30 20 30-20" fill="none" stroke="' + N + '" stroke-width="2.4" stroke-linejoin="round"/>',
    avis: '<g fill="#D99A00"><path d="M30 13l2 5.5h6l-5 3.6 2 5.9-5-3.8-5 3.8 2-5.9-5-3.6h6z"/><path d="M45 13l2 5.5h6l-5 3.6 2 5.9-5-3.8-5 3.8 2-5.9-5-3.6h6z"/><path d="M60 13l2 5.5h6l-5 3.6 2 5.9-5-3.8-5 3.8 2-5.9-5-3.6h6z"/><path d="M75 13l2 5.5h6l-5 3.6 2 5.9-5-3.8-5 3.8 2-5.9-5-3.6h6z"/></g><path d="M90 13l2 5.5h6l-5 3.6 2 5.9-5-3.8-5 3.8 2-5.9-5-3.6h6z" fill="' + L + '"/><g fill="' + L + '"><rect x="22" y="36" width="76" height="4" rx="2"/><rect x="22" y="44" width="54" height="4" rx="2"/></g>',
    reservation: '<rect x="30" y="8" width="60" height="42" rx="5" fill="' + W + '" stroke="' + N + '" stroke-width="2.4"/><rect x="30" y="8" width="60" height="11" rx="5" fill="' + N + '"/><path d="M48 34l8 7 15-14" fill="none" stroke="#2F6B45" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>',
    commande: '<path d="M40 22h40l-4 26H44z" fill="' + N + '"/><path d="M50 22v-5a10 10 0 0 1 20 0v5" fill="none" stroke="' + N + '" stroke-width="3"/>',
    embauche: '<circle cx="46" cy="22" r="9" fill="' + N + '"/><path d="M30 48a16 16 0 0 1 32 0z" fill="' + N + '"/><rect x="70" y="18" width="30" height="9" rx="4" fill="#2F6B45"/><rect x="70" y="32" width="24" height="5" rx="2" fill="' + L + '"/>',
    annonce: '<rect x="12" y="8" width="96" height="11" rx="2" fill="' + N + '"/><rect x="40" y="12" width="40" height="3" rx="1.5" fill="' + G + '"/><rect x="12" y="23" width="96" height="27" rx="3" fill="' + W + '" stroke="' + L + '" stroke-width="2"/><rect x="20" y="30" width="44" height="5" rx="2" fill="' + L + '"/>',
    anglais: '<rect x="34" y="12" width="52" height="34" rx="7" fill="' + N + '"/><text x="60" y="35.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="17" fill="' + W + '">EN</text>',
    sansMention: '<rect x="20" y="8" width="80" height="42" rx="4" fill="' + W + '" stroke="' + L + '" stroke-width="2"/><rect x="28" y="38" width="46" height="5" rx="2" fill="' + L + '"/><path d="M24 46l72-34" stroke="#C63D24" stroke-width="3" stroke-linecap="round"/>',
    domaine: '<circle cx="60" cy="29" r="19" fill="none" stroke="' + N + '" stroke-width="2.6"/><path d="M41 29h38M60 10c-8 10-8 28 0 38M60 10c8 10 8 28 0 38" fill="none" stroke="' + N + '" stroke-width="2.2"/>',
    courrielNom: '<text x="60" y="41" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="34" fill="' + N + '">@</text>',
    google: '<path d="M60 50s-16-14-16-25a16 16 0 0 1 32 0c0 11-16 25-16 25z" fill="' + N + '"/><circle cx="60" cy="25" r="6" fill="' + W + '"/>',
    rapport: '<g fill="' + N + '"><rect x="30" y="32" width="10" height="16" rx="2" fill-opacity=".45"/><rect x="45" y="24" width="10" height="24" rx="2" fill-opacity=".65"/><rect x="60" y="16" width="10" height="32" rx="2"/><rect x="75" y="26" width="10" height="22" rx="2" fill-opacity=".8"/></g>',
  };
  function mini(id) { return '<svg viewBox="0 0 120 58" aria-hidden="true" focusable="false">' + (MINI[id] || '') + '</svg>'; }
  var GRIP = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><g fill="currentColor"><circle cx="7" cy="5" r="1.6"/><circle cx="13" cy="5" r="1.6"/><circle cx="7" cy="10" r="1.6"/><circle cx="13" cy="10" r="1.6"/><circle cx="7" cy="15" r="1.6"/><circle cx="13" cy="15" r="1.6"/></g></svg>';

  // ---------- État de la composition (gardé dans ce navigateur seulement) ----------
  function neuf(theme) {
    var md = MODELES[theme];
    return { v: 2, nom: '', metier: '', ville: 'Rimouski', telephone: '', adresse: '', accroche: '', theme: theme, themeChoisi: false,
      blocs: ['services', 'galerie', 'coordonnees'],
      on: { annonce: false, reservation: false, commande: false, anglais: false, sansMention: false, domaine: false, courrielNom: false, google: false, rapport: false },
      services: copie(md.services), svcTouche: false, horaire: copie(md.horaire), hTouche: false,
      faq: [{ q: '', a: '' }], apropos: { titre: '', texte: '' }, promo: { titre: '', texte: '', fin: '' },
      infos: [], infoPerso: '', annonce: '', embauche: { poste: '', texte: '' }, reservationUrl: '', commandeUrl: '', annuel: false };
  }
  function valide(o) {
    if (!o || o.v !== 2 || !MODELES[o.theme] || !Array.isArray(o.blocs)) return null;
    var b = neuf(o.theme);
    for (var k in b) if (o[k] === undefined || typeof o[k] !== typeof b[k]) o[k] = b[k];
    o.blocs = o.blocs.filter(function (k, i, t) { return DEF[k] && DEF[k].type === 'section' && t.indexOf(k) === i; });
    if (o.blocs.indexOf('coordonnees') < 0) o.blocs.push('coordonnees');
    return o;
  }
  var S = null, nouveau = false;
  try { S = valide(JSON.parse(localStorage.getItem(CLE) || 'null')); } catch (e) { S = null; }
  var q = new URLSearchParams(location.search);
  if (q.get('metier') && (!S || !S.nom)) {
    var mt = q.get('metier').slice(0, 60); S = neuf(themePour(mt) || 'bistro');
    S.metier = mt.charAt(0).toUpperCase() + mt.slice(1);
  }
  if (!S) { S = neuf('bistro'); nouveau = true; }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) {} }
  function a(id) { var d = DEF[id]; return !!d && (d.type === 'section' ? S.blocs.indexOf(id) >= 0 : !!S.on[id]); }

  // ---------- Annuler / rétablir ----------
  var passe = [], futur = [];
  function commit() { var j = JSON.stringify(S); if (passe[passe.length - 1] !== j) { passe.push(j); if (passe.length > 80) passe.shift(); } futur = []; majHist(); }
  function majHist() { $('[data-undo]').disabled = !passe.length; $('[data-redo]').disabled = !futur.length; }
  function retour(de, vers) {
    if (!de.length) return;
    vers.push(JSON.stringify(S)); S = JSON.parse(de.pop()); snapChamp = null;
    majHist();
    if (sel && sel !== 'hero' && !a(sel)) { sel = null; postSel(); }
    panneau(panneauActif, true); rendre({ vite: true }); majCartes(); majPrix(); dessiner();
  }

  // ---------- Prix (mêmes règles que la page Prix ; le client conçoit son site : création 0 $) ----------
  function prix() {
    var plan = a('rdv') || a('soumission') ? 'Rendez-vous' : 'Essentiel', base = plan === 'Rendez-vous' ? 45 : 30;
    var mois = base, unique = 0, lignes = [], nbF = ['rdv', 'soumission', 'contact'].filter(a).length;
    function add(l, m, u) { lignes.push([l, m, u || 0]); mois += m; unique += u || 0; }
    if (plan === 'Essentiel' && a('contact')) add('Formulaire de contact', 5);
    if (plan === 'Rendez-vous' && nbF > 2) add('Formulaire supplémentaire', 3);
    if (a('avis')) add('Avis clients', 5);
    if (a('embauche')) add('On embauche', 3);
    if (a('annonce')) add('Bannière d’annonce', 3);
    if (a('reservation')) add('Réservation en ligne', 10, 49);
    if (a('commande')) add('Commandes pour emporter', 15, 99);
    if (a('anglais')) add('Version anglaise', base / 2);
    if (a('sansMention')) add('Sans la mention Atlas', 5);
    if (a('domaine')) add('Domaine clé en main', 4);
    if (a('courrielNom')) add('Courriel à votre nom', 3);
    if (a('google')) add('Fiche Google entretenue', 15);
    if (a('rapport')) add('Rapport de visites', 5);
    return { plan: plan, base: base, mois: mois, unique: unique, lignes: lignes };
  }
  function argent(n) { n = Math.round(n * 100) / 100; return (n % 1 ? n.toFixed(2).replace('.', ',') : String(n)) + ' $'; }
  var affiche = null, animP = 0;
  function majPrix(depuis) {
    var p = prix(), cible = S.annuel ? p.mois * 10 : p.mois, nEl = $('.cpb-prix-n');
    $('.cpb-prix-p').textContent = S.annuel ? 'par année' : 'par mois';
    prixBtn.setAttribute('aria-label', 'Prix : ' + argent(cible) + (S.annuel ? ' par année' : ' par mois') + '. Voir le détail.');
    if (affiche === null) { affiche = cible; nEl.textContent = argent(cible); }
    else if (cible !== affiche) {
      var d0 = affiche, t0 = performance.now(), dif = cible - d0;
      cancelAnimationFrame(animP);
      (function pas(t) { var k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); nEl.textContent = k < 1 ? argent(Math.round(d0 + dif * e)) : argent(cible); if (k < 1) animP = requestAnimationFrame(pas); })(t0);
      prixBtn.classList.remove('bump'); void prixBtn.offsetWidth; prixBtn.classList.add('bump');
      if (depuis && !S.annuel) bulle(dif, depuis);
      affiche = cible;
    }
    $('.cpb-pop-l').innerHTML = '<li><span>Forfait ' + p.plan + '</span><b>' + argent(p.base) + '</b></li>' +
      p.lignes.map(function (l) { return '<li><span>' + esc(l[0]) + (l[2] ? ' (installation ' + argent(l[2]) + ' une fois)' : '') + '</span><b>+' + argent(l[1]) + '</b></li>'; }).join('') +
      '<li><span><b>Total par mois</b></span><b>' + argent(p.mois) + '</b></li>';
    $('.cpb-pop-plan').textContent = S.annuel ? 'À l’année : ' + argent(p.mois * 10) + ', soit 10 mois pour 12' : 'Votre site : ' + argent(p.mois) + ' par mois';
    $('[data-annuel]').checked = !!S.annuel;
  }
  function bulle(dif, depuis) {
    if (!dif || !depuis || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var b = document.createElement('div'); b.className = 'cpb-plus' + (dif < 0 ? ' moins' : ''); b.setAttribute('aria-hidden', 'true');
    b.textContent = (dif > 0 ? '+' : '−') + argent(Math.abs(dif));
    document.body.appendChild(b);
    var r = prixBtn.getBoundingClientRect();
    b.style.transform = 'translate(' + depuis.x + 'px,' + depuis.y + 'px)';
    requestAnimationFrame(function () { requestAnimationFrame(function () { b.style.transform = 'translate(' + (r.left + 24) + 'px,' + (r.top + 8) + 'px) scale(.8)'; b.style.opacity = '0'; }); });
    setTimeout(function () { b.remove(); }, 800);
  }

  // ---------- Ce qu'on envoie au moteur ----------
  // Aperçu : les champs vides montrent des exemples. Envoi : on garde ce que le client a écrit, et « À compléter » là où il manque un texte.
  function config(envoi) {
    var md = MODELES[S.theme], ph = (LIB[PHOTOS[S.theme]] || []).slice();
    function ou(v, ex, manque) { return v ? v : envoi ? (manque || '') : ex; }
    var svc = S.services.filter(function (x) { return x.n; });
    var faq = S.faq.filter(function (x) { return x.q; }).map(function (x) { return { q: x.q, a: ou(x.a, 'Votre réponse ici.', 'À compléter.') }; });
    if (!svc.length) svc = envoi ? [{ n: 'À compléter', d: '', p: '' }] : [{ n: 'Votre premier service', d: 'Un détail, si vous voulez', p: '' }];
    if (!faq.length) faq = envoi ? [{ q: 'À compléter', a: 'À compléter.' }] : [{ q: 'Votre question ici', a: 'Votre réponse ici.' }];
    return {
      concu: true, nom: ou(S.nom, 'Votre commerce', ''), metier: ou(S.metier, md.metier, ''), ville: S.ville || 'Rimouski', telephone: ou(S.telephone, '418 555-0123', ''),
      adresse: S.adresse, accroche: ou(S.accroche, md.accroche, ''), theme: S.theme, ordre: S.blocs.slice(),
      services: a('services') ? svc : [], horaire: S.horaire, photos: a('galerie') ? ph.slice(0, 7) : ph.slice(0, 1),
      aproposTitre: S.apropos.titre,
      apropos: a('apropos') ? ou(S.apropos.texte, 'Quelques phrases sur vous : depuis quand vous êtes là, qui vous êtes, ce qui vous rend différent.', 'À compléter.') : '',
      faq: a('faq') ? faq : [],
      promo: a('promo') ? { titre: ou(S.promo.titre, 'Votre offre spéciale', 'Offre à préciser'), texte: ou(S.promo.texte, 'Décrivez votre offre ici.', ''), fin: S.promo.fin } : null,
      annonce: a('annonce') ? ou(S.annonce, 'Votre annonce ici : fermeture, promo ou nouveauté.', 'À compléter.') : '',
      embauche: a('embauche') ? { poste: ou(S.embauche.poste, 'Le poste à combler', 'Poste à préciser'), texte: S.embauche.texte } : null,
      formRdv: a('rdv'), formSoumission: a('soumission'), formContact: a('contact'), avis: a('avis'),
      reservation: a('reservation'), reservationUrl: S.reservationUrl, commande: a('commande'), commandeUrl: S.commandeUrl,
      anglais: a('anglais'), mention: !a('sansMention'), domaine: a('domaine'), courrielNom: a('courrielNom'), google: a('google'), rapport: a('rapport'),
      infos: (S.infos || []).concat(S.infoPerso ? [S.infoPerso] : []), annuel: !!S.annuel,
    };
  }

  // ---------- Rendu : deux cadres qui se relaient ----------
  // On prépare la nouvelle page dans le cadre du dessous ; on l'échange quand elle est chargée et placée au même endroit.
  var actif = 0, seq = 0, ctrl = null, timer = 0, geo = null, lastY = 0, voirA = null, flashA = null;
  function rendre(o) {
    o = o || {}; if (o.voir) voirA = o.voir; if (o.flash) flashA = o.flash;
    clearTimeout(timer); timer = setTimeout(go, o.vite ? 0 : 200); sauver();
  }
  function go() {
    var mon = ++seq;
    if (ctrl) ctrl.abort();
    ctrl = window.AbortController ? new AbortController() : null;
    stage.classList.add('cpb-busy');
    fetch('/api/composer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(config(false)), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('rendu ' + r.status); return r.text(); })
      .then(function (html) { if (mon !== seq) return; var f = F[1 - actif]; f._seq = mon; f._voir = voirA; f.srcdoc = html; })
      .catch(function (e) { if (!e || e.name !== 'AbortError') { stage.classList.remove('cpb-busy'); toast('L’aperçu ne répond pas. Vérifiez votre connexion : vos choix sont gardés.'); } });
  }
  F.forEach(function (f) {
    f.addEventListener('load', function () {
      if (!f._seq || f._seq !== seq) return;
      var m = f._voir ? { voir: f._voir } : { y: lastY };
      m.sel = sel; m.jeton = f._seq;
      try { f.contentWindow.postMessage(m, '*'); } catch (e) {}
    });
  });
  function bascule(i) {
    F[actif].classList.remove('on'); F[actif].setAttribute('aria-hidden', 'true'); F[actif].tabIndex = -1;
    F[i].classList.add('on'); F[i].removeAttribute('aria-hidden'); F[i].removeAttribute('tabindex');
    actif = i; stage.classList.remove('cpb-busy');
    if (F[i]._voir && voirA === F[i]._voir) voirA = null;
    if (flashA) { try { F[i].contentWindow.postMessage({ flash: flashA }, '*'); } catch (e) {} flashA = null; }
  }
  window.addEventListener('message', function (e) {
    var i = F[0].contentWindow === e.source ? 0 : F[1].contentWindow === e.source ? 1 : -1; if (i < 0) return;
    var m = e.data || {};
    if (m.atlasGeo) {
      if (i !== actif && F[i]._seq === seq && m.j === seq) bascule(i);
      if (i === actif) { geo = m; lastY = m.y; dessiner(); }
    } else if (i === actif && 'atlasSelect' in m) {
      if (drag) return;
      if (m.atlasSelect) choisir(m.atlasSelect); else choisir(null);
    } else if (i === actif && m.atlasKey) retour(m.atlasKey === 'redo' ? futur : passe, m.atlasKey === 'redo' ? passe : futur);
  });

  // ---------- Taille de l'aperçu ----------
  var dev = 'ordi', vue = { k: 1, ox: 0, oy: 0, w: 0, h: 0 };
  function ajuster() {
    var Wd = stage.clientWidth, H = stage.clientHeight; if (!Wd || !H) return;
    var cell = dev === 'cell' || mq.matches;
    stage.classList.toggle('cell', cell);
    if (cell) {
      var mob = mq.matches, w = mob ? Wd : Math.min(390, Wd - 40), ox = Math.round((Wd - w) / 2), oy = mob ? 0 : 16, fh = H - 2 * oy;
      F.forEach(function (f) { f.style.width = w + 'px'; f.style.height = fh + 'px'; f.style.transform = 'none'; f.style.left = ox + 'px'; f.style.top = oy + 'px'; });
      vue = { k: 1, ox: ox, oy: oy, w: w, h: fh };
    } else {
      var base = Math.max(1024, Math.min(1280, Wd)), k = Wd / base;
      F.forEach(function (f) { f.style.width = base + 'px'; f.style.height = (H / k) + 'px'; f.style.transform = k === 1 ? 'none' : 'scale(' + k + ')'; f.style.left = '0'; f.style.top = '0'; });
      vue = { k: k, ox: 0, oy: 0, w: Wd, h: H };
    }
    dessiner();
  }
  $$('[data-dev]').forEach(function (b) {
    b.addEventListener('click', function () {
      dev = b.dataset.dev; $$('[data-dev]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      ajuster(); evt(dev === 'cell' ? 'cellulaire' : 'ordinateur');
    });
  });
  var libEl = $('#cpb-lib');
  function bas() { document.documentElement.style.setProperty('--cpb-bas', (mq.matches ? libEl.offsetHeight : 0) + 'px'); }
  if (window.ResizeObserver) { new ResizeObserver(ajuster).observe(stage); new ResizeObserver(bas).observe(libEl); } else window.addEventListener('resize', function () { ajuster(); bas(); });
  function mqChange() { ajuster(); fermerFeuille(); cats(); bas(); panneau(panneauActif, true); }
  [mq, tiroir].forEach(function (m) { if (m.addEventListener) m.addEventListener('change', mqChange); else if (m.addListener) m.addListener(mqChange); });

  // ---------- Barre d'outils de la section choisie ----------
  function boite(id) { if (!geo) return null; for (var i = 0; i < geo.b.length; i++) if (geo.b[i].id === id) return geo.b[i]; return null; }
  function dessiner() {
    var b = sel && boite(sel);
    if (!b || drag) { tb.hidden = true; return; }
    var top = (b.t - geo.y) * vue.k, bas = top + b.h * vue.k;
    if (bas < 48 || top > vue.h - 48) { tb.hidden = true; return; }
    var d = DEF[sel] || {}, idx = S.blocs.indexOf(sel), section = d.type === 'section';
    $('.cpb-tb-n', tb).textContent = nomBloc(sel);
    ['glisser', 'haut', 'bas'].forEach(function (k) { $('[data-tb=' + k + ']', tb).hidden = !section; });
    $('[data-tb=haut]', tb).disabled = idx <= 0; $('[data-tb=bas]', tb).disabled = idx < 0 || idx >= S.blocs.length - 1;
    $('[data-tb=retirer]', tb).hidden = !!d.fixe;
    tb.hidden = false;
    var tw = tb.offsetWidth, th = tb.offsetHeight;
    tb.style.left = Math.max(vue.ox + 6, vue.ox + vue.w - tw - 10) + 'px';
    tb.style.top = vue.oy + Math.min(Math.max(top + 10, 8), vue.h - th - 8) + 'px';
  }

  // ---------- Choisir une section, ouvrir ses réglages ----------
  var sel = null, panneauActif = 'infos';
  function postSel() { try { F[actif].contentWindow.postMessage({ sel: sel }, '*'); } catch (e) {} }
  function choisir(id, o) {
    o = o || {};
    if (id === 'hero') { sel = 'hero'; panneau('infos'); }
    else if (id && DEF[id]) { sel = id; panneau(id); }
    else { sel = null; if (!tiroir.matches) panneau(panneauActif === 'style' ? 'style' : 'infos'); }
    postSel(); dessiner();
    if (id && o.voir) { try { F[actif].contentWindow.postMessage({ voir: id === 'hero' ? 'hero' : id }, '*'); } catch (e) {} }
    if (id && o.ouvrir && tiroir.matches) ouvrirFeuille();
  }
  function ouvrirPanneau(p) {
    sel = null; postSel(); dessiner(); panneau(p);
    if (tiroir.matches) ouvrirFeuille(); else insp.focus({ preventScroll: true });
  }
  $$('.cpb-tools [data-panneau]').forEach(function (b) { b.addEventListener('click', function () { ouvrirPanneau(b.dataset.panneau); }); });
  function ouvrirFeuille() { insp.classList.add('ouvert'); }
  function fermerFeuille() { insp.classList.remove('ouvert'); }

  function entete(titre, texte, tag) {
    return '<div class="cpb-ph"><div class="cpb-ph-t"><h2>' + esc(titre) + '</h2>' + (tiroir.matches ? '<button type="button" class="cpb-x" data-fermer-p aria-label="Fermer les réglages">×</button>' : '') + '</div>' +
      (texte ? '<p>' + texte + '</p>' : '') + (tag ? '<span class="cpb-tag' + (tag.indexOf('Compris') === 0 ? ' in' : '') + '">' + esc(tag) + '</span>' : '') + '</div>';
  }
  function champ(lab, k, o) {
    o = o || {}; var v = k.split('.').reduce(function (x, y) { return x == null ? '' : x[y]; }, S);
    var at = ' data-k="' + k + '" maxlength="' + (o.max || 120) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.list ? ' list="' + o.list + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + (o.auto ? ' autocomplete="' + o.auto + '"' : '');
    return '<label>' + lab + (o.area ? '<textarea rows="' + (o.rows || 4) + '"' + at + '>' + esc(v) + '</textarea>' : '<input' + at + ' value="' + esc(v) + '">') + '</label>';
  }
  var INFOS = ['Stationnement gratuit', 'Débit et crédit acceptés', 'Paiement sans contact', 'Accessible en fauteuil roulant', 'Wi-Fi gratuit', 'Terrasse', 'Pour emporter', 'Livraison', 'Réservation conseillée', 'Service en anglais'];
  function panneau(id, garder) {
    panneauActif = id;
    $$('.cpb-tools [data-panneau]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.panneau === id && !sel ? 'true' : 'false'); });
    var h = '', md = MODELES[S.theme];
    if (id === 'infos') {
      h = entete(sel === 'hero' ? 'Haut de page' : 'Votre commerce', 'Ce que les gens voient en premier. Les textes en gris sont des exemples : remplacez-les par les vôtres.') + '<div class="cpb-pb">' +
        champ('Nom du commerce', 'nom', { max: 80, ph: 'Ex. Garage Boréal', auto: 'organization' }) +
        champ('Métier', 'metier', { max: 60, ph: 'Ex. ' + md.metier, list: 'cpb-metiers' }) +
        '<datalist id="cpb-metiers">' + ['Restaurant', 'Café', 'Boulangerie', 'Salon de coiffure', 'Esthétique', 'Barbier', 'Garage', 'Boutique', 'Fleuriste', 'Entrepreneur en construction', 'Rénovation', 'Plomberie', 'Clinique', 'Physiothérapie', 'Comptable', 'Gîte'].map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist>' +
        champ('Phrase d’accroche', 'accroche', { max: 170, ph: md.accroche, area: true, rows: 2 }) +
        '<div class="cpb-2">' + champ('Téléphone', 'telephone', { max: 30, ph: '418 555-0123', mode: 'tel', auto: 'tel' }) + champ('Ville', 'ville', { max: 60 }) + '</div>' +
        champ('Adresse (facultatif)', 'adresse', { max: 160, ph: 'Ex. 123, rue Saint-Germain Est' }) +
        '<p class="cpb-aide">Les couleurs et les polices se choisissent dans <b>Style</b>. Pour ajouter des sections, glissez des blocs de la <b>bibliothèque</b> dans votre page.</p>' +
        '<div class="cpb-acts"><button type="button" class="cpb-btn danger" data-p="zero">Recommencer à zéro</button></div></div>';
    } else if (id === 'style') {
      h = entete('Style', 'Chaque style a ses couleurs et ses polices, pensées pour un type de commerce. Essayez-les : vos textes restent.') + '<div class="cpb-pb"><div class="cpb-styles" role="radiogroup" aria-label="Style">' +
        STYLES.map(function (st) { return '<label class="cpb-sty"><input type="radio" name="cpb-theme" value="' + st.id + '"' + (S.theme === st.id ? ' checked' : '') + '><span class="cpb-sty-v" aria-hidden="true" style="background:' + st.c + '"><span class="cpb-aa" style="font-family:\'cp-' + st.id + '\';color:' + st.a + '">Aa</span><i style="background:' + st.a + '"></i><i style="background:' + st.b + '"></i></span><b>' + esc(st.nom) + '</b><small>' + esc(st.pour) + '</small></label>'; }).join('') + '</div></div>';
    } else {
      var d = DEF[id] || {}, corps = '';
      if (id === 'apropos') corps = champ('Titre', 'apropos.titre', { max: 60, ph: 'À propos' }) + champ('Votre texte', 'apropos.texte', { max: 1400, area: true, rows: 7, ph: 'Depuis quand vous êtes là, qui vous êtes, ce qui vous rend différent. Laissez une ligne vide entre deux paragraphes.' });
      else if (id === 'services') corps = '<p class="cpb-aide">Une ligne par service : le nom, le prix si vous voulez, et un détail.</p><div class="cpb-rows" id="cpb-svc"></div><button type="button" class="cpb-add" data-ajout="svc">+ Ajouter une ligne</button>';
      else if (id === 'galerie') corps = '<p class="cpb-aide">Ici, ce sont des <b>photos d’exemple</b>. Après l’envoi, vous nous envoyez les vôtres (jusqu’à 15) : on choisit les meilleures et on les place pour vous.</p>';
      else if (id === 'promo') corps = champ('Titre de l’offre', 'promo.titre', { max: 90, ph: 'Ex. 2 pour 1 sur les cafés, le lundi' }) + champ('Détails', 'promo.texte', { max: 400, area: true, rows: 3, ph: 'Ce qui est compris, les conditions.' }) + champ('Jusqu’au (facultatif)', 'promo.fin', { type: 'date', max: 10 }) + '<p class="cpb-aide">Après la date de fin, l’offre disparaît toute seule de votre site.</p>';
      else if (id === 'faq') corps = '<p class="cpb-aide">Les questions qu’on vous pose le plus, avec vos réponses.</p><div class="cpb-rows" id="cpb-faq"></div><button type="button" class="cpb-add" data-ajout="faq">+ Ajouter une question</button>';
      else if (id === 'coordonnees') corps = '<div class="cpb-2">' + champ('Téléphone', 'telephone', { max: 30, ph: '418 555-0123', mode: 'tel', auto: 'tel' }) + champ('Ville', 'ville', { max: 60 }) + '</div>' + champ('Adresse', 'adresse', { max: 160, ph: 'Ex. 123, rue Saint-Germain Est' }) +
        '<p class="cpb-aide">Avec l’adresse, on ajoute la carte et le bouton Itinéraire.</p><p class="cpb-aide"><b>Horaire</b></p><div class="cpb-hrs" id="cpb-hrs"></div><button type="button" class="cpb-add" data-copie-h>Mettre l’horaire du lundi du mardi au vendredi</button>' +
        '<p class="cpb-aide" style="margin-top:18px"><b>Bon à savoir</b> : cochez ce qui est vrai chez vous.</p><div class="cpb-chks">' + INFOS.map(function (x) { return '<label class="cpb-chk"><input type="checkbox" data-info="' + esc(x) + '"' + (S.infos.indexOf(x) >= 0 ? ' checked' : '') + '>' + esc(x) + '</label>'; }).join('') + '</div>' + champ('Autre chose à savoir', 'infoPerso', { max: 60, ph: 'Ex. Chiens bienvenus' });
      else if (id === 'rdv') corps = '<p class="cpb-aide">Le client écrit son nom, son téléphone, le service voulu et le moment qui lui convient. La demande arrive dans vos courriels et vous le rappelez pour confirmer.</p><p class="cpb-aide">Ce bloc fait passer votre site au <b>forfait Rendez-vous</b> (45 $ par mois), qui comprend jusqu’à 2 formulaires.</p>';
      else if (id === 'soumission') corps = '<p class="cpb-aide">Le client décrit ses travaux, l’adresse et ses coordonnées. La demande arrive dans vos courriels.</p><p class="cpb-aide">Ce bloc fait passer votre site au <b>forfait Rendez-vous</b> (45 $ par mois), qui comprend jusqu’à 2 formulaires.</p>';
      else if (id === 'contact') corps = '<p class="cpb-aide">Un formulaire simple : nom, courriel et message. Chaque message arrive dans vos courriels.</p>';
      else if (id === 'avis') corps = '<p class="cpb-aide">Vos clients donnent une note de 1 à 5 et un commentaire. <b>Rien n’est publié avant d’être vérifié</b> : de vrais avis seulement, jamais d’avis inventés.</p>';
      else if (id === 'embauche') corps = champ('Le poste', 'embauche.poste', { max: 80, ph: 'Ex. Commis, temps partiel' }) + champ('Détails', 'embauche.texte', { max: 600, area: true, rows: 4, ph: 'Horaire, conditions, ce que vous cherchez.' }) + '<p class="cpb-aide">Les candidats vous appellent ou vous écrivent avec les coordonnées de votre site.</p>';
      else if (id === 'annonce') corps = champ('Texte de la bannière', 'annonce', { max: 120, ph: 'Ex. Fermé le 24 décembre. Joyeuses Fêtes!' }) + '<p class="cpb-aide">Elle s’affiche tout en haut du site. On la change ou on la retire sur un simple texto.</p>';
      else if (id === 'reservation') corps = champ('Lien vers votre agenda en ligne (facultatif)', 'reservationUrl', { max: 300, ph: 'https://…', mode: 'url' }) + '<p class="cpb-aide">Un bouton <b>Réserver en ligne</b> en haut de votre site. Pas encore d’agenda en ligne? On vous en conseille un et on l’installe (49 $ une fois).</p>';
      else if (id === 'commande') corps = champ('Lien vers votre outil de commande (facultatif)', 'commandeUrl', { max: 300, ph: 'https://…', mode: 'url' }) + '<p class="cpb-aide">Un bouton <b>Commander en ligne</b> en haut de votre site, relié à votre menu (99 $ une fois pour l’installation).</p>';
      else corps = '<p class="cpb-aide">' + esc(d.desc || '') + ' Rien à régler ici : on s’en occupe pour vous.</p>';
      var idx = S.blocs.indexOf(id), section = d.type === 'section', present = id === 'hero' || a(id);
      var acts = present
        ? (section || !d.fixe ? '<div class="cpb-acts">' + (section ? '<button type="button" class="cpb-btn" data-p="haut"' + (idx <= 0 ? ' disabled' : '') + '>Monter</button><button type="button" class="cpb-btn" data-p="bas"' + (idx >= S.blocs.length - 1 ? ' disabled' : '') + '>Descendre</button>' : '') + (d.fixe ? '' : '<button type="button" class="cpb-btn danger" data-p="retirer">Retirer ce bloc</button>') + '</div>' : '')
        : '<div class="cpb-acts"><button type="button" class="cpb-btn" data-p="ajouter">Ajouter ce bloc</button></div>';
      h = entete(nomBloc(id), esc(d.desc || ''), d.fixe || d.type === 'tete' ? '' : etiquette(d).long) + '<div class="cpb-pb">' + corps + acts + '</div>';
    }
    var sc = garder ? insp.scrollTop : 0;
    insp.innerHTML = h; insp.scrollTop = sc;
    if ($('#cpb-svc')) lignesSvc();
    if ($('#cpb-faq')) lignesFaq();
    if ($('#cpb-hrs')) lignesHoraire();
  }

  // Champs des réglages : une seule écoute pour tout le panneau
  var snapChamp = null;
  insp.addEventListener('focusin', function (e) { if (e.target.matches('input,textarea')) snapChamp = JSON.stringify(S); });
  insp.addEventListener('input', function (e) {
    var t = e.target, k = t.dataset.k;
    if (snapChamp) { if (passe[passe.length - 1] !== snapChamp) passe.push(snapChamp); futur = []; snapChamp = null; majHist(); }
    if (!k) return;
    var parts = k.split('.'), o = S; for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = t.value;
    if (k === 'metier' && !S.themeChoisi) { var th = themePour(t.value); if (th && th !== S.theme) changerStyle(th, false); }
    rendre();
  });
  insp.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'cpb-theme') { commit(); changerStyle(t.value, true); rendre(); evt('style ' + t.value); return; }
    if (t.dataset.info) { commit(); var v = t.dataset.info, i = S.infos.indexOf(v); if (t.checked && i < 0) S.infos.push(v); if (!t.checked && i >= 0) S.infos.splice(i, 1); rendre({ voir: 'coordonnees' }); }
  });
  insp.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-fermer-p')) { fermerFeuille(); return; }
    var p = b.dataset.p, id = panneauActif;
    if (p === 'haut' || p === 'bas') { var i = S.blocs.indexOf(id); deplacer(id, p === 'haut' ? i - 1 : i + 2); }
    else if (p === 'retirer') retirer(id);
    else if (p === 'ajouter') ajouter(id, null, { depuis: centre(b) });
    else if (p === 'zero') {
      commit(); var th = S.theme, an = S.annuel; S = neuf(th); S.annuel = an; sel = null; postSel();
      panneau('infos'); rendre({ vite: true }); majCartes(); majPrix(); toast('Tout est effacé.', true); evt('recommencer');
    }
    else if (b.dataset.ajout === 'svc') { commit(); if (S.services.length < 15) S.services.push({ n: '', d: '', p: '' }); S.svcTouche = true; lignesSvc(); var ins = $$('#cpb-svc .cpb-row'); if (ins.length) $('input', ins[ins.length - 1]).focus(); rendre(); }
    else if (b.dataset.ajout === 'faq') { commit(); if (S.faq.length < 8) S.faq.push({ q: '', a: '' }); lignesFaq(); var fr = $$('#cpb-faq .cpb-row'); if (fr.length) $('input', fr[fr.length - 1]).focus(); rendre(); }
    else if (b.hasAttribute('data-copie-h')) { commit(); ['mar', 'mer', 'jeu', 'ven'].forEach(function (k) { S.horaire[k] = S.horaire.lun ? S.horaire.lun.slice() : null; }); S.hTouche = true; lignesHoraire(); rendre({ voir: 'coordonnees' }); }
  });
  function el(tag, at, html) { var x = document.createElement(tag); for (var k in at) x.setAttribute(k, at[k]); if (html != null) x.innerHTML = html; return x; }
  function lignesSvc() {
    var c = $('#cpb-svc'); if (!c) return; c.innerHTML = '';
    S.services.forEach(function (s, i) {
      var r = el('div', { class: 'cpb-row cpb-row3' });
      var n = el('input', { maxlength: 90, placeholder: 'Nom du service', 'aria-label': 'Service ' + (i + 1) + ', nom' }); n.value = s.n || '';
      var p = el('input', { maxlength: 30, placeholder: 'Prix', 'aria-label': 'Service ' + (i + 1) + ', prix' }); p.value = s.p || '';
      var x = el('button', { type: 'button', class: 'cpb-rx', 'aria-label': 'Retirer le service ' + (i + 1) }, '×');
      var dd = el('input', { maxlength: 220, placeholder: 'Détail (facultatif)', 'aria-label': 'Service ' + (i + 1) + ', détail', class: 'cpb-row-d' }); dd.value = s.d || '';
      [[n, 'n'], [p, 'p'], [dd, 'd']].forEach(function (z) { z[0].addEventListener('input', function () { s[z[1]] = z[0].value; S.svcTouche = true; rendre(); }); });
      x.addEventListener('click', function () { commit(); S.services.splice(i, 1); S.svcTouche = true; lignesSvc(); rendre(); });
      r.appendChild(n); r.appendChild(p); r.appendChild(x); r.appendChild(dd); c.appendChild(r);
    });
  }
  function lignesFaq() {
    var c = $('#cpb-faq'); if (!c) return; c.innerHTML = '';
    S.faq.forEach(function (s, i) {
      var r = el('div', { class: 'cpb-row cpb-row2' });
      var qq = el('input', { maxlength: 160, placeholder: 'Ex. Faut-il prendre rendez-vous?', 'aria-label': 'Question ' + (i + 1) }); qq.value = s.q || '';
      var x = el('button', { type: 'button', class: 'cpb-rx', 'aria-label': 'Retirer la question ' + (i + 1) }, '×');
      var aa = el('textarea', { maxlength: 600, rows: 2, placeholder: 'Votre réponse', 'aria-label': 'Réponse ' + (i + 1) }); aa.value = s.a || '';
      qq.addEventListener('input', function () { s.q = qq.value; rendre(); });
      aa.addEventListener('input', function () { s.a = aa.value; rendre(); });
      x.addEventListener('click', function () { commit(); S.faq.splice(i, 1); if (!S.faq.length) S.faq.push({ q: '', a: '' }); lignesFaq(); rendre(); });
      r.appendChild(qq); r.appendChild(x); r.appendChild(aa); c.appendChild(r);
    });
  }
  function lignesHoraire() {
    var c = $('#cpb-hrs'); if (!c) return; c.innerHTML = '';
    JOURS.forEach(function (j) {
      var k = j[0], v = S.horaire[k];
      var r = el('div', { class: 'cpb-hr' + (v ? '' : ' ferme') });
      r.appendChild(el('span', { class: 'cpb-hr-j' }, j[1]));
      var o = el('input', { type: 'time', 'aria-label': j[1] + ', ouverture' }), f = el('input', { type: 'time', 'aria-label': j[1] + ', fermeture' });
      o.value = v ? v[0] : ''; f.value = v ? v[1] : '';
      var lab = el('label', { class: 'cpb-hr-f' }), cb = el('input', { type: 'checkbox' }); cb.checked = !v; lab.appendChild(cb); lab.appendChild(document.createTextNode('Fermé'));
      function maj() { S.hTouche = true; S.horaire[k] = cb.checked || !o.value || !f.value ? null : [o.value, f.value]; r.classList.toggle('ferme', !S.horaire[k]); rendre({ voir: 'coordonnees' }); }
      o.addEventListener('change', function () { commit(); if (o.value) cb.checked = false; maj(); });
      f.addEventListener('change', function () { commit(); if (f.value) cb.checked = false; maj(); });
      cb.addEventListener('change', function () { commit(); if (!cb.checked && (!o.value || !f.value)) { o.value = o.value || '09:00'; f.value = f.value || '17:00'; } maj(); });
      r.appendChild(o); r.appendChild(el('span', { class: 'cpb-hr-a', 'aria-hidden': 'true' }, 'à')); r.appendChild(f); r.appendChild(lab); c.appendChild(r);
    });
  }
  function changerStyle(t, parClient) {
    var ancien = S.theme; S.theme = t; if (parClient) S.themeChoisi = true;
    if (ancien !== t) { var md = MODELES[t]; if (!S.svcTouche) S.services = copie(md.services); if (!S.hTouche) S.horaire = copie(md.horaire); }
    if (panneauActif === 'style') $$('input[name=cpb-theme]').forEach(function (r) { r.checked = r.value === t; });
    majCartes();
  }

  // ---------- Ajouter, retirer, déplacer ----------
  function posDefaut() { if (sel && S.blocs.indexOf(sel) >= 0) return S.blocs.indexOf(sel) + 1; var c = S.blocs.indexOf('coordonnees'); return c < 0 ? S.blocs.length : c; }
  function ajouter(id, idx, o) {
    o = o || {}; var d = DEF[id]; if (!d || d.type === 'tete') return;
    if (a(id)) { choisir(d.type === 'bouton' ? 'hero' : id, { voir: true, ouvrir: true }); return; }
    commit();
    if (d.type === 'section') S.blocs.splice(idx == null ? posDefaut() : Math.max(0, Math.min(idx, S.blocs.length)), 0, id);
    else S.on[id] = true;
    var voir = d.type === 'section' ? id : d.type === 'barre' ? 'annonce' : d.type === 'bouton' ? 'hero' : null;
    rendre({ voir: voir, flash: voir, vite: true }); majCartes(); majPrix(o.depuis);
    sel = d.type === 'section' || d.type === 'barre' ? id : d.type === 'bouton' ? 'hero' : null;
    panneau(id); postSel(); dessiner();
    toast((voir ? 'Sur votre page : ' : 'Ajouté à votre forfait : ') + nomBloc(id) + '.', true);
    cacherAide(); evt('ajout ' + id);
  }
  function retirer(id) {
    var d = DEF[id]; if (!d || d.fixe || !a(id)) return;
    commit();
    if (d.type === 'section') S.blocs.splice(S.blocs.indexOf(id), 1); else S.on[id] = false;
    var r = prixBtn.getBoundingClientRect();
    rendre({ vite: true }); majCartes(); majPrix({ x: r.left - 60, y: r.top + 56 });
    sel = null; postSel(); dessiner(); panneau(tiroir.matches ? panneauActif : 'infos'); if (tiroir.matches) fermerFeuille();
    toast('Retiré : ' + nomBloc(id) + '.', true); evt('retrait ' + id);
  }
  function deplacer(id, idx) {
    var from = S.blocs.indexOf(id); if (from < 0 || idx == null) return;
    if (idx > from) idx--;
    idx = Math.max(0, Math.min(idx, S.blocs.length - 1));
    if (idx === from) return;
    commit(); S.blocs.splice(from, 1); S.blocs.splice(idx, 0, id);
    rendre({ voir: id, flash: id, vite: true }); if (panneauActif === id) panneau(id, true);
    evt('déplacement ' + id);
  }

  // ---------- La bibliothèque ----------
  var catActive = 'sections';
  var ICO_INFOS = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M3 17V8l7-5 7 5v9h-5v-5H8v5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  var ICO_STYLE = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 3a7 7 0 0 0 0 14z" fill="currentColor"/></svg>';
  function cats() {
    catsEl.innerHTML = '<button type="button" class="cpb-cat-p" data-panneau="infos">' + ICO_INFOS + 'Votre commerce</button><button type="button" class="cpb-cat-p" data-panneau="style">' + ICO_STYLE + 'Style</button>' +
      CATS.map(function (c) { return '<button type="button" aria-pressed="' + (c[0] === catActive) + '" data-cat="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join('');
  }
  catsEl.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.panneau) { ouvrirPanneau(b.dataset.panneau); return; }
    catActive = b.dataset.cat; cats(); majCartes(); cardsEl.scrollLeft = 0; cardsEl.scrollTop = 0;
    var nb = $('[data-cat="' + catActive + '"]', catsEl); if (nb) nb.focus();
  });
  function majCartes() {
    cardsEl.innerHTML = CAT.filter(function (b) { return b.cat === catActive; }).map(function (b) {
      var sur = a(b.id), et = etiquette(b), nom = nomBloc(b.id);
      return '<button type="button" class="cpb-card' + (sur ? ' sur' : '') + '" data-id="' + b.id + '" aria-label="' + esc(nom + ', ' + et.long + (sur ? '. Déjà sur votre page : cliquer pour le voir.' : '. Cliquer pour l’ajouter.')) + '">' +
        '<span class="cpb-card-v">' + mini(b.id) + '</span><b>' + esc(nom) + '</b><small>' + esc(b.desc) + '</small>' +
        (sur ? '<span class="cpb-card-p in">✓ Sur votre page</span>' : '<span class="cpb-card-p' + et.cls + '">' + esc(et.court) + '</span>') +
        (b.type === 'section' && !sur ? '<span class="cpb-card-h" data-poignee title="Glisser dans la page">' + GRIP + '</span>' : '') + '</button>';
    }).join('');
  }
  var ignorerClic = false;
  cardsEl.addEventListener('click', function (e) {
    var c = e.target.closest('.cpb-card'); if (!c) return;
    if (ignorerClic) { ignorerClic = false; return; }
    var id = c.dataset.id;
    if (a(id)) { ajouter(id); return; } // déjà sur la page : on la montre
    voler(c, id, function () { ajouter(id, null, { depuis: centre(c) }); });
  });
  function centre(x) { var r = x.getBoundingClientRect(); return { x: r.left + r.width / 2 - 20, y: r.top + 10 }; }
  // Au clic, la carte « vole » jusqu'à l'endroit de la page où le bloc va s'ajouter.
  function voler(c, id, fini) {
    var d = DEF[id];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || d.type !== 'section') { fini(); return; }
    var g = fantome(id), r = c.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    var cy = gap(posDefaut()), cx = sr.left + sr.width / 2 - 84;
    var ty = cy === null ? sr.top + sr.height / 2 - 40 : Math.min(Math.max(sr.top + cy - 30, sr.top + 20), sr.bottom - 90);
    g.style.transform = 'translate(' + r.left + 'px,' + r.top + 'px)';
    g.classList.add('vole');
    requestAnimationFrame(function () { requestAnimationFrame(function () { g.style.transform = 'translate(' + cx + 'px,' + ty + 'px) scale(.6)'; g.style.opacity = '0'; }); });
    setTimeout(function () { g.remove(); fini(); }, 360);
  }
  function fantome(id) {
    var g = document.createElement('div'); g.className = 'cpb-ghost'; g.setAttribute('aria-hidden', 'true');
    g.innerHTML = '<span class="cpb-card-v">' + mini(id) + '</span><b>' + esc(nomBloc(id)) + '</b>';
    document.body.appendChild(g); return g;
  }

  // ---------- Glisser-déposer (de la bibliothèque vers la page, ou déplacer une section) ----------
  var drag = null, rafAuto = 0;
  function rendus() { return geo ? geo.b.filter(function (b) { return S.blocs.indexOf(b.id) >= 0; }) : []; }
  // Les espaces où l'on peut déposer : avant chaque section affichée, et après la dernière (indices de S.blocs).
  function espaces() {
    var r = rendus(), e = [];
    r.forEach(function (b) { e.push({ i: S.blocs.indexOf(b.id), y: b.t }); });
    if (r.length) { var l = r[r.length - 1]; e.push({ i: S.blocs.indexOf(l.id) + 1, y: l.t + l.h }); }
    return e;
  }
  function gap(i) {
    var e = espaces(); if (!e.length) return null;
    for (var k = 0; k < e.length; k++) if (e[k].i >= i) return vue.oy + (e[k].y - geo.y) * vue.k;
    return vue.oy + (e[e.length - 1].y - geo.y) * vue.k;
  }
  // Pendant un glissement, de fins pointillés montrent tous les endroits où le bloc peut aller.
  var marquesEl = [];
  function marques(e, from) {
    var over = $('.cpb-over');
    while (marquesEl.length < e.length) { var m = document.createElement('div'); m.className = 'cpb-gap'; m.hidden = true; over.insertBefore(m, over.firstChild); marquesEl.push(m); }
    marquesEl.forEach(function (m, k) {
      var it = e[k], py = it ? (it.y - geo.y) * vue.k : -1;
      if (!it || py < 3 || py > vue.h - 3 || it.i === drag.index || (from >= 0 && (it.i === from || it.i === from + 1))) { m.hidden = true; return; }
      m.hidden = false; m.style.top = (vue.oy + py) + 'px'; m.style.left = (vue.ox + 12) + 'px'; m.style.width = (vue.w - 24) + 'px';
    });
  }
  function sansMarques() { marquesEl.forEach(function (m) { m.hidden = true; }); }
  function cible(x, y) {
    var r = stage.getBoundingClientRect(), dans = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    drag.dans = dans; drag.index = null; ligne.hidden = true; zone.hidden = true;
    if (!dans) { sansMarques(); return; }
    var d = DEF[drag.id];
    if (d.type !== 'section') { zone.hidden = false; $('span', zone).textContent = 'Lâchez ici pour ajouter : ' + nomBloc(drag.id); return; }
    var e = espaces(); if (!e.length) return;
    var fy = (y - r.top - vue.oy) / vue.k + geo.y, best = e[0], bd = Infinity;
    e.forEach(function (g) { var dist = Math.abs(fy - g.y); if (dist < bd) { bd = dist; best = g; } });
    var from = drag.from === 'page' ? S.blocs.indexOf(drag.id) : -1;
    if (from >= 0 && (best.i === from || best.i === from + 1)) { marques(e, from); return; }
    drag.index = best.i; marques(e, from);
    var py = (best.y - geo.y) * vue.k;
    ligne.style.top = vue.oy + Math.min(Math.max(py, 4), vue.h - 4) + 'px';
    ligne.style.left = (vue.ox + 10) + 'px'; ligne.style.width = (vue.w - 20) + 'px'; ligne.style.right = 'auto';
    $('span', ligne).textContent = drag.from === 'page' ? 'Déplacer ici' : 'Déposer ici';
    ligne.hidden = false;
  }
  function autoDefile() {
    cancelAnimationFrame(rafAuto);
    if (!drag || !drag.started) return;
    var r = stage.getBoundingClientRect(), dy = 0;
    if (drag.dans === true && drag.y < r.top + 72) dy = -Math.ceil((r.top + 72 - drag.y) / 3);
    else if (drag.dans === true && drag.y > r.bottom - 72) dy = Math.ceil((drag.y - (r.bottom - 72)) / 3);
    if (dy) { try { F[actif].contentWindow.postMessage({ scrollBy: dy / vue.k }, '*'); } catch (e) {} }
    rafAuto = requestAnimationFrame(function () { if (drag && drag.started) { cible(drag.x, drag.y); autoDefile(); } });
  }
  function debut(e, id, from, src) {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: id, from: from, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, started: false, src: src, pid: e.pointerId, immediat: from === 'page' || !!e.target.closest('[data-poignee]') };
    try { src.setPointerCapture(e.pointerId); } catch (er) {}
    window.addEventListener('pointermove', bouge, true); window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', annule, true);
  }
  function bouge(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < (drag.immediat ? 3 : 7)) return;
      if (e.pointerType !== 'mouse' && !drag.immediat) { annule(); return; } // au doigt, la carte fait défiler ; on glisse par sa poignée
      drag.started = true; document.body.classList.add('cpb-glisse'); drag.g = fantome(drag.id);
      if (drag.from === 'lib') drag.src.classList.add('tire');
      tb.hidden = true; cacherAide(); autoDefile();
    }
    e.preventDefault();
    drag.g.style.transform = 'translate(' + (e.clientX - 34) + 'px,' + (e.clientY - 28) + 'px) rotate(-3deg)';
    cible(e.clientX, e.clientY);
    drag.g.classList.toggle('hors', !drag.dans);
  }
  function nettoie() {
    if (!drag) return;
    window.removeEventListener('pointermove', bouge, true); window.removeEventListener('pointerup', fin, true); window.removeEventListener('pointercancel', annule, true);
    try { drag.src.releasePointerCapture(drag.pid); } catch (er) {}
    if (drag.g) drag.g.remove(); if (drag.from === 'lib') drag.src.classList.remove('tire');
    document.body.classList.remove('cpb-glisse'); ligne.hidden = true; zone.hidden = true; sansMarques(); cancelAnimationFrame(rafAuto);
  }
  function fin(e) {
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    var dd = drag; nettoie(); drag = null;
    if (!dd.started) { dessiner(); return; }
    ignorerClic = true; setTimeout(function () { ignorerClic = false; }, 80);
    if (dd.dans) {
      if (dd.from === 'lib') ajouter(dd.id, DEF[dd.id].type === 'section' ? dd.index : null, { depuis: { x: dd.x, y: dd.y } });
      else if (dd.index != null) deplacer(dd.id, dd.index);
    }
    dessiner();
  }
  function annule() { if (!drag) return; nettoie(); drag = null; dessiner(); }
  cardsEl.addEventListener('pointerdown', function (e) {
    var c = e.target.closest('.cpb-card'); if (!c || a(c.dataset.id) || DEF[c.dataset.id].type === 'tete') return;
    if (e.target.closest('[data-poignee]')) e.preventDefault();
    debut(e, c.dataset.id, 'lib', c);
  });
  $('[data-tb=glisser]').addEventListener('pointerdown', function (e) {
    if (sel && DEF[sel] && DEF[sel].type === 'section') { e.preventDefault(); debut(e, sel, 'page', e.currentTarget); }
  });
  tb.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tb]'); if (!b || !sel) return;
    var i = S.blocs.indexOf(sel), t = b.dataset.tb;
    if (t === 'haut') deplacer(sel, i - 1);
    else if (t === 'bas') deplacer(sel, i + 2);
    else if (t === 'retirer') retirer(sel);
    else if (t === 'modifier') {
      if (tiroir.matches) { ouvrirFeuille(); insp.focus({ preventScroll: true }); }
      else { var f = $('input:not([type=checkbox]):not([type=radio]),textarea', insp); if (f) f.focus(); else insp.focus(); }
    }
  });

  // ---------- Messages, aide de départ ----------
  var tt = 0;
  function toast(msg, annulable) {
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (annulable ? '<button type="button" data-annuler>Annuler</button>' : '');
    toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { toastEl.classList.remove('on'); }, 4200);
  }
  toastEl.addEventListener('click', function (e) { if (e.target.closest('[data-annuler]')) { retour(passe, futur); toastEl.classList.remove('on'); } });
  var aide = $('.cpb-hint');
  function cacherAide() { if (!aide.hidden) aide.hidden = true; try { localStorage.setItem('atlas-cpb-aide', '1'); } catch (e) {} }
  try { if (!localStorage.getItem('atlas-cpb-aide')) setTimeout(function () { if (!drag) aide.hidden = false; }, 1200); } catch (e) {}
  $('[data-hint-ok]').addEventListener('click', cacherAide);

  // ---------- Prix : le détail ----------
  function fermerPop() { pop.hidden = true; prixBtn.setAttribute('aria-expanded', 'false'); }
  prixBtn.addEventListener('click', function (e) { e.stopPropagation(); var o = pop.hidden; pop.hidden = !o; prixBtn.setAttribute('aria-expanded', String(o)); if (o) evt('détail du prix'); });
  document.addEventListener('click', function (e) { if (!pop.hidden && !pop.contains(e.target) && !prixBtn.contains(e.target)) fermerPop(); });
  $('[data-annuel]').addEventListener('change', function (e) { S.annuel = e.target.checked; sauver(); majPrix(); });

  // ---------- Annuler, rétablir, clavier ----------
  $('[data-undo]').addEventListener('click', function () { retour(passe, futur); });
  $('[data-redo]').addEventListener('click', function () { retour(futur, passe); });
  document.addEventListener('keydown', function (e) {
    var tape = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') || e.target.isContentEditable;
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !tape && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) retour(futur, passe); else retour(passe, futur); }
    else if (e.key === 'Escape' && !dlg.open) { if (drag) annule(); else if (!pop.hidden) fermerPop(); else if (insp.classList.contains('ouvert')) fermerFeuille(); else if (sel) choisir(null); }
  });

  // ---------- Envoi ----------
  function recap() {
    var p = prix();
    $('.cpb-recap').innerHTML = '<p class="cpb-recap-p"><span>Forfait ' + p.plan + (S.annuel ? ', payé à l’année' : '') + '</span><b>' + argent(S.annuel ? p.mois * 10 : p.mois) + (S.annuel ? ' par année' : ' par mois') + '</b></p>' +
      '<p style="margin:0">Création : <b>0 $</b>, puisque vous avez conçu votre site.' + (p.unique ? ' Installation de vos outils en ligne : ' + argent(p.unique) + ' une fois.' : '') + '</p>' +
      (p.lignes.length ? '<ul>' + p.lignes.map(function (l) { return '<li>' + esc(l[0]) + ' : +' + argent(l[1]) + ' par mois</li>'; }).join('') + '</ul>' : '');
  }
  $$('[data-envoyer]').forEach(function (b) {
    b.addEventListener('click', function () {
      fermerPop(); recap(); $('.cpb-dlg-a', dlg).hidden = false; $('.cpb-dlg-ok', dlg).hidden = true; $('.cpb-msg', dlg).textContent = '';
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      setTimeout(function () { var f = $('[data-c=nom]', dlg); if (f) f.focus(); }, 50); evt('ouvrir envoi');
    });
  });
  $('[data-fermer]', dlg).addEventListener('click', function () { dlg.close(); });
  $('.cpb-form', dlg).addEventListener('submit', function (e) {
    e.preventDefault();
    var c = {}; $$('[data-c]', dlg).forEach(function (i) { c[i.dataset.c] = i.value.trim(); });
    var msg = $('.cpb-msg', dlg);
    if (!c.nom) { msg.textContent = 'Écrivez votre nom.'; $('[data-c=nom]', dlg).focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.courriel)) { msg.textContent = 'Votre adresse courriel semble incomplète (exemple : nom@domaine.com).'; $('[data-c=courriel]', dlg).focus(); return; }
    var btn = $('.cpb-go', dlg); btn.disabled = true; msg.textContent = 'Envoi…';
    fetch('/api/composer/envoyer', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ config: config(true), contact: { nom: c.nom, courriel: c.courriel, telephone: c.telephone, message: c.message }, site_web: c.site_web, duree: Date.now() - T0 }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        btn.disabled = false;
        if (!j.ok) { msg.textContent = j.error || 'L’envoi n’a pas fonctionné. Écrivez-nous à studioatlasrimouski@gmail.com.'; return; }
        msg.textContent = ''; $('.cpb-dlg-a', dlg).hidden = true; $('.cpb-dlg-ok', dlg).hidden = false; evt('composition envoyée');
      })
      .catch(function () { btn.disabled = false; msg.textContent = 'L’envoi n’a pas fonctionné. Écrivez-nous à studioatlasrimouski@gmail.com.'; });
  });

  // ---------- Départ ----------
  cats(); majCartes(); panneau('infos'); majPrix(); majHist(); ajuster(); go();
  evt(nouveau ? 'nouvelle composition' : 'reprise');
})();
