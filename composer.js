/* Composer mon site : constructeur plein écran.
   Deux façons de l'utiliser : le départ rapide (trois questions, un site complet tout de suite), ou tout régler
   soi-même (blocs glissés dans la page, design, mise en page et fond de chaque section, photos, sections libres).
   La page est rendue par le moteur des vrais sites (POST /api/composer), dans deux cadres qui se relaient.
   Rien n'est enregistré chez Studio Atlas avant l'envoi : la composition et les photos restent dans ce navigateur. */
(function () {
  'use strict';
  var app = document.querySelector('.cpb'); if (!app) return;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function evt(l) { try { window.dispatchEvent(new CustomEvent('atlas:evt', { detail: { k: 'essai', l: 'Composer : ' + l, c: 'composer' } })); } catch (e) {} }
  function lireJson(id) { try { return JSON.parse($(id).textContent || 'null'); } catch (e) { return null; } }
  var LIB = lireJson('#cpb-photos') || {}, DZ = lireJson('#cpb-design') || { themes: {}, titres: {}, textes: {}, variantes: {}, fonds: [] };
  var stage = $('.cpb-stage'), F = $$('.cpb-stage iframe'), insp = $('#cpb-insp');
  var tb = $('.cpb-tb'), ligne = $('.cpb-line'), zone = $('.cpb-zone'), cardsEl = $('.cpb-cards'), catsEl = $('.cpb-cats');
  var prixBtn = $('.cpb-prix'), pop = $('#cpb-pop'), toastEl = $('.cpb-toast'), dlg = $('#cpb-envoi'), fichiers = $('#cpb-fichiers');
  var mq = window.matchMedia('(max-width: 899px)'), tiroir = window.matchMedia('(max-width: 1180px)'); // cellulaire ; réglages en tiroir
  var T0 = Date.now(), CLE = 'atlas-composer-3', MAX_PHOTOS = 10;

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
  // Départ rapide : un métier donne un style, des sections et des exemples de contenu. Rien de payant n'est ajouté.
  var RECETTES = [
    { id: 'restaurant', nom: 'Restaurant', theme: 'bistro', metier: 'Restaurant', blocs: ['services', 'apropos', 'galerie', 'coordonnees'] },
    { id: 'cafe', nom: 'Café', theme: 'bistro', metier: 'Café', accroche: 'Café, viennoiseries et soupes maison.', blocs: ['services', 'galerie', 'coordonnees'],
      services: [{ n: 'Espresso', d: '', p: '3 $' }, { n: 'Latté', d: '', p: '5 $' }, { n: 'Croissant', d: 'Cuit le matin', p: '4 $' }, { n: 'Soupe du jour', d: '', p: '7 $' }], horaire: semaine('07:00', '17:00', hh('08:00', '16:00'), hh('08:00', '15:00')), design: { palette: 'marine' } },
    { id: 'boulangerie', nom: 'Boulangerie', theme: 'bistro', metier: 'Boulangerie', accroche: 'Pains et viennoiseries cuits chaque matin.', blocs: ['services', 'apropos', 'galerie', 'coordonnees'],
      services: [{ n: 'Baguette', d: '', p: '3,50 $' }, { n: 'Pain de campagne', d: 'Au levain', p: '6 $' }, { n: 'Croissant', d: '', p: '2,75 $' }, { n: 'Tarte au sucre', d: '', p: '14 $' }], horaire: semaine('07:00', '18:00', hh('07:00', '17:00'), hh('08:00', '14:00'), false), design: { palette: 'noir' } },
    { id: 'coiffure', nom: 'Coiffure', theme: 'salon', metier: 'Salon de coiffure', blocs: ['services', 'galerie', 'apropos', 'coordonnees'] },
    { id: 'esthetique', nom: 'Esthétique', theme: 'salon', metier: 'Esthétique', accroche: 'Soins du visage, épilation et manucure, sur rendez-vous.', blocs: ['services', 'apropos', 'galerie', 'coordonnees'],
      services: [{ n: 'Soin du visage', d: '60 minutes', p: '85 $' }, { n: 'Manucure', d: '', p: '40 $' }, { n: 'Pédicure', d: '', p: '50 $' }, { n: 'Épilation des sourcils', d: '', p: '18 $' }], design: { palette: 'foret' } },
    { id: 'garage', nom: 'Garage', theme: 'atelier', metier: 'Garage', blocs: ['services', 'apropos', 'galerie', 'coordonnees'] },
    { id: 'boutique', nom: 'Boutique', theme: 'boutique', metier: 'Boutique', blocs: ['services', 'apropos', 'galerie', 'coordonnees'] },
    { id: 'construction', nom: 'Construction', theme: 'chantier', metier: 'Entrepreneur en rénovation', blocs: ['services', 'galerie', 'apropos', 'coordonnees'] },
    { id: 'clinique', nom: 'Clinique', theme: 'cabinet', metier: 'Clinique', blocs: ['services', 'apropos', 'coordonnees'] },
    { id: 'autre', nom: 'Autre', theme: 'cabinet', metier: '', blocs: ['services', 'apropos', 'coordonnees'] },
  ];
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
  // type : section (prend place dans la page), multi (section qu'on peut ajouter jusqu'à 3 fois), barre (tout en haut),
  // bouton (dans le haut de page), option ou service (sans place).
  var CAT = [
    { id: 'apropos', type: 'section', cat: 'sections', nom: 'À propos', desc: 'Qui vous êtes, en quelques phrases.' },
    { id: 'services', type: 'section', cat: 'sections', nom: 'Services et prix', desc: 'Votre liste, avec les prix si vous voulez.' },
    { id: 'galerie', type: 'section', cat: 'sections', nom: 'Galerie photos', desc: 'Vos plus belles photos.' },
    { id: 'promo', type: 'section', cat: 'sections', nom: 'Offre spéciale', desc: 'Une promo, avec sa date de fin.' },
    { id: 'faq', type: 'section', cat: 'sections', nom: 'Questions fréquentes', desc: 'Celles qu’on vous pose au comptoir.' },
    { id: 'libre', type: 'multi', cat: 'sections', nom: 'Section libre', desc: 'Votre titre, votre texte, un bouton.' },
    { id: 'mesure', type: 'multi', cat: 'sections', nom: 'Demande sur mesure', desc: 'Ce qui n’est pas ici : décrivez-le, on le construit.' },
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
  [1, 2, 3].forEach(function (n) {
    DEF['libre' + n] = { id: 'libre' + n, type: 'section', base: 'libre', nom: 'Section libre', desc: 'Votre titre, votre texte et un bouton, si vous voulez.' };
    DEF['mesure' + n] = { id: 'mesure' + n, type: 'section', base: 'mesure', nom: 'Demande sur mesure', desc: 'Décrivez ce que vous voulez : Studio Atlas le construit.', estimer: true };
  });
  DEF.hero = { id: 'hero', type: 'tete', nom: 'Haut de page', desc: 'Nom, phrase d’accroche et boutons.', fixe: true };
  var CATS = [['sections', 'Sections'], ['contact', 'Contact et ventes'], ['extras', 'Extras'], ['services', 'On s’en occupe']];
  var NOMS_V = {
    hero: { cote: 'Côte à côte', plein: 'Photo plein écran', bandeau: 'Bandeau photo', texte: 'Texte seul' },
    services: { colonnes: 'Deux colonnes', menu: 'Menu', cartes: 'Cartes', grand: 'Grand format' },
    galerie: { grille: 'Grille', mosaique: 'Mosaïque', bande: 'Défilante' },
    apropos: { texte: 'Texte', photo: 'Texte et photo', grand: 'Grande phrase' },
    promo: { boite: 'Encadré', bandeau: 'Bande de couleur' },
    faq: { liste: 'À déplier', ouvert: 'Tout visible' },
    libre: { texte: 'Texte', centre: 'Centré', encadre: 'Encadré' },
  };
  var NOMS_FOND = { clair: 'Normal', teinte: 'Teinté', fonce: 'Foncé', accent: 'Couleur' };
  var TITRES_DEF = { services: 'Nos services', galerie: 'En photos', apropos: 'À propos', faq: 'Questions fréquentes', rdv: 'Demander un rendez-vous', soumission: 'Demander une soumission', contact: 'Nous écrire', avis: 'Avis de nos clients', embauche: 'On embauche', coordonnees: 'Nous joindre' };
  function base(id) { return (DEF[id] && DEF[id].base) || id; }
  function nomBloc(id) {
    if (id === 'services' && S.theme === 'bistro') return 'Menu et prix';
    var d = DEF[id] || {};
    if (d.base) { var t = S.sec[id] && S.sec[id].titre; return t ? d.nom + ' : ' + t : d.nom; }
    return d.nom || id;
  }

  var N = '#123A6B', G = '#A9D9EC', L = '#C9DCEA', W = '#FFFFFF';
  var MINI = {
    apropos: '<rect x="14" y="12" width="52" height="7" rx="2" fill="' + N + '"/><rect x="14" y="25" width="92" height="4" rx="2" fill="' + L + '"/><rect x="14" y="33" width="86" height="4" rx="2" fill="' + L + '"/><rect x="14" y="41" width="64" height="4" rx="2" fill="' + L + '"/>',
    services: '<g fill="' + L + '"><rect x="14" y="11" width="56" height="5" rx="2"/><rect x="14" y="25" width="48" height="5" rx="2"/><rect x="14" y="39" width="60" height="5" rx="2"/></g><g fill="' + N + '"><rect x="86" y="9" width="20" height="9" rx="4"/><rect x="86" y="23" width="20" height="9" rx="4"/><rect x="86" y="37" width="20" height="9" rx="4"/></g>',
    galerie: '<g fill="' + N + '"><rect x="12" y="9" width="30" height="18" rx="3"/><rect x="45" y="9" width="30" height="18" rx="3" fill-opacity=".7"/><rect x="78" y="9" width="30" height="18" rx="3" fill-opacity=".45"/><rect x="12" y="31" width="30" height="18" rx="3" fill-opacity=".45"/><rect x="45" y="31" width="30" height="18" rx="3"/><rect x="78" y="31" width="30" height="18" rx="3" fill-opacity=".7"/></g>',
    promo: '<rect x="12" y="8" width="96" height="42" rx="6" fill="' + N + '"/><rect x="22" y="17" width="50" height="7" rx="2" fill="' + W + '"/><rect x="22" y="30" width="70" height="4" rx="2" fill="' + G + '"/><rect x="22" y="38" width="40" height="4" rx="2" fill="' + G + '"/>',
    faq: '<g fill="' + L + '"><rect x="14" y="11" width="70" height="5" rx="2"/><rect x="14" y="26" width="62" height="5" rx="2"/><rect x="14" y="41" width="74" height="5" rx="2"/></g><g stroke="' + N + '" stroke-width="2.4" stroke-linecap="round"><path d="M98 13.5h8M102 9.5v8M98 28.5h8M102 24.5v8M98 43.5h8M102 39.5v8"/></g>',
    libre: '<rect x="14" y="10" width="60" height="8" rx="2" fill="' + N + '"/><rect x="14" y="24" width="92" height="4" rx="2" fill="' + L + '"/><rect x="14" y="32" width="80" height="4" rx="2" fill="' + L + '"/><rect x="14" y="42" width="34" height="9" rx="2" fill="' + N + '"/>',
    mesure: '<rect x="16" y="9" width="88" height="40" rx="5" fill="none" stroke="' + N + '" stroke-width="2.4" stroke-dasharray="5 4"/><path d="M60 20v18M51 29h18" stroke="' + N + '" stroke-width="3" stroke-linecap="round"/>',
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
  function mini(id) { return '<svg viewBox="0 0 120 58" aria-hidden="true" focusable="false">' + (MINI[base(id)] || '') + '</svg>'; }
  // Miniatures des mises en page (pour choisir sans lire).
  var MV = {
    'hero-cote': '<rect x="8" y="14" width="44" height="7" rx="2" fill="#123A6B"/><rect x="8" y="25" width="34" height="4" rx="2" fill="#9FB6C8"/><rect x="8" y="34" width="18" height="7" rx="2" fill="#123A6B"/><rect x="64" y="8" width="48" height="38" rx="2" fill="#9FB6C8"/>',
    'hero-plein': '<rect x="2" y="2" width="116" height="50" rx="2" fill="#5E7486"/><rect x="10" y="26" width="52" height="8" rx="2" fill="#fff"/><rect x="10" y="38" width="20" height="6" rx="2" fill="#fff"/>',
    'hero-bandeau': '<rect x="2" y="2" width="116" height="26" rx="2" fill="#9FB6C8"/><rect x="8" y="22" width="60" height="22" fill="#fff"/><rect x="12" y="26" width="44" height="7" rx="2" fill="#123A6B"/><rect x="12" y="37" width="30" height="4" rx="2" fill="#9FB6C8"/>',
    'hero-texte': '<rect x="8" y="12" width="96" height="14" rx="2" fill="#123A6B"/><rect x="8" y="31" width="58" height="4" rx="2" fill="#9FB6C8"/><rect x="8" y="40" width="22" height="7" rx="2" fill="#123A6B"/>',
    'services-colonnes': '<g fill="#9FB6C8"><rect x="8" y="10" width="40" height="4" rx="2"/><rect x="8" y="24" width="34" height="4" rx="2"/><rect x="8" y="38" width="38" height="4" rx="2"/><rect x="64" y="10" width="40" height="4" rx="2"/><rect x="64" y="24" width="30" height="4" rx="2"/><rect x="64" y="38" width="36" height="4" rx="2"/></g><g fill="#123A6B"><rect x="50" y="9" width="8" height="6" rx="1"/><rect x="50" y="23" width="8" height="6" rx="1"/><rect x="106" y="9" width="8" height="6" rx="1"/><rect x="106" y="23" width="8" height="6" rx="1"/></g>',
    'services-menu': '<g fill="#123A6B"><rect x="14" y="10" width="26" height="5" rx="2"/><rect x="14" y="25" width="34" height="5" rx="2"/><rect x="14" y="40" width="22" height="5" rx="2"/><rect x="94" y="10" width="12" height="5" rx="2"/><rect x="94" y="25" width="12" height="5" rx="2"/><rect x="94" y="40" width="12" height="5" rx="2"/></g><g stroke="#9FB6C8" stroke-width="2" stroke-dasharray="2 3"><path d="M44 13h46M52 28h38M40 43h50"/></g>',
    'services-cartes': '<g fill="#fff" stroke="#9FB6C8" stroke-width="1.5"><rect x="6" y="10" width="32" height="36" rx="3"/><rect x="44" y="10" width="32" height="36" rx="3"/><rect x="82" y="10" width="32" height="36" rx="3"/></g><g fill="#123A6B"><rect x="6" y="10" width="32" height="3"/><rect x="44" y="10" width="32" height="3"/><rect x="82" y="10" width="32" height="3"/><rect x="11" y="18" width="20" height="4" rx="2"/><rect x="49" y="18" width="20" height="4" rx="2"/><rect x="87" y="18" width="20" height="4" rx="2"/><rect x="11" y="36" width="10" height="5" rx="1"/><rect x="49" y="36" width="10" height="5" rx="1"/><rect x="87" y="36" width="10" height="5" rx="1"/></g>',
    'services-grand': '<g fill="#123A6B"><rect x="8" y="8" width="58" height="9" rx="2"/><rect x="8" y="24" width="46" height="9" rx="2"/><rect x="8" y="40" width="52" height="9" rx="2"/><rect x="96" y="9" width="16" height="7" rx="2"/><rect x="96" y="25" width="16" height="7" rx="2"/><rect x="96" y="41" width="16" height="7" rx="2"/></g>',
    'galerie-grille': '<g fill="#9FB6C8"><rect x="8" y="8" width="32" height="19" rx="2"/><rect x="44" y="8" width="32" height="19" rx="2"/><rect x="80" y="8" width="32" height="19" rx="2"/><rect x="8" y="31" width="32" height="19" rx="2"/><rect x="44" y="31" width="32" height="19" rx="2"/><rect x="80" y="31" width="32" height="19" rx="2"/></g>',
    'galerie-mosaique': '<g fill="#9FB6C8"><rect x="8" y="8" width="50" height="42" rx="2"/><rect x="62" y="8" width="23" height="19" rx="2"/><rect x="89" y="8" width="23" height="19" rx="2"/><rect x="62" y="31" width="23" height="19" rx="2"/><rect x="89" y="31" width="23" height="19" rx="2"/></g>',
    'galerie-bande': '<g fill="#9FB6C8"><rect x="8" y="6" width="30" height="44" rx="2"/><rect x="42" y="6" width="30" height="44" rx="2"/><rect x="76" y="6" width="30" height="44" rx="2"/><rect x="110" y="6" width="10" height="44" rx="2"/></g>',
    'apropos-texte': '<rect x="8" y="10" width="44" height="7" rx="2" fill="#123A6B"/><g fill="#9FB6C8"><rect x="8" y="24" width="96" height="4" rx="2"/><rect x="8" y="32" width="90" height="4" rx="2"/><rect x="8" y="40" width="70" height="4" rx="2"/></g>',
    'apropos-photo': '<rect x="8" y="10" width="40" height="7" rx="2" fill="#123A6B"/><g fill="#9FB6C8"><rect x="8" y="24" width="52" height="4" rx="2"/><rect x="8" y="32" width="48" height="4" rx="2"/><rect x="8" y="40" width="40" height="4" rx="2"/><rect x="70" y="6" width="42" height="44" rx="2"/></g>',
    'apropos-grand': '<g fill="#123A6B"><rect x="8" y="9" width="100" height="9" rx="2"/><rect x="8" y="22" width="80" height="9" rx="2"/></g><g fill="#9FB6C8"><rect x="8" y="38" width="70" height="4" rx="2"/><rect x="8" y="45" width="56" height="4" rx="2"/></g>',
    'promo-boite': '<rect x="8" y="8" width="80" height="40" rx="4" fill="#123A6B"/><rect x="16" y="16" width="44" height="7" rx="2" fill="#fff"/><rect x="16" y="28" width="56" height="4" rx="2" fill="#A9D9EC"/>',
    'promo-bandeau': '<rect x="0" y="6" width="120" height="44" fill="#123A6B"/><rect x="10" y="16" width="70" height="10" rx="2" fill="#fff"/><rect x="10" y="32" width="56" height="4" rx="2" fill="#A9D9EC"/>',
    'faq-liste': '<g fill="#9FB6C8"><rect x="8" y="10" width="80" height="5" rx="2"/><rect x="8" y="26" width="70" height="5" rx="2"/><rect x="8" y="42" width="84" height="5" rx="2"/></g><g stroke="#123A6B" stroke-width="2.2" stroke-linecap="round"><path d="M100 12.5h8M104 8.5v8M100 28.5h8M104 24.5v8M100 44.5h8M104 40.5v8"/></g>',
    'faq-ouvert': '<g fill="#123A6B"><rect x="8" y="8" width="44" height="5" rx="2"/><rect x="64" y="8" width="44" height="5" rx="2"/><rect x="8" y="32" width="40" height="5" rx="2"/><rect x="64" y="32" width="40" height="5" rx="2"/></g><g fill="#9FB6C8"><rect x="8" y="17" width="48" height="3" rx="1.5"/><rect x="64" y="17" width="44" height="3" rx="1.5"/><rect x="8" y="41" width="44" height="3" rx="1.5"/><rect x="64" y="41" width="48" height="3" rx="1.5"/></g>',
    'libre-texte': '<rect x="8" y="10" width="50" height="8" rx="2" fill="#123A6B"/><g fill="#9FB6C8"><rect x="8" y="24" width="96" height="4" rx="2"/><rect x="8" y="32" width="80" height="4" rx="2"/></g><rect x="8" y="41" width="28" height="9" rx="2" fill="#123A6B"/>',
    'libre-centre': '<rect x="35" y="10" width="50" height="8" rx="2" fill="#123A6B"/><g fill="#9FB6C8"><rect x="12" y="24" width="96" height="4" rx="2"/><rect x="20" y="32" width="80" height="4" rx="2"/></g><rect x="46" y="41" width="28" height="9" rx="2" fill="#123A6B"/>',
    'libre-encadre': '<rect x="6" y="6" width="108" height="46" rx="4" fill="#fff" stroke="#9FB6C8" stroke-width="1.5"/><rect x="14" y="13" width="50" height="8" rx="2" fill="#123A6B"/><g fill="#9FB6C8"><rect x="14" y="27" width="88" height="4" rx="2"/><rect x="14" y="35" width="70" height="4" rx="2"/></g>',
  };
  function miniV(cle) { return '<svg viewBox="0 0 120 56" aria-hidden="true" focusable="false"><rect width="120" height="56" fill="#EEF4F8"/>' + (MV[cle] || '') + '</svg>'; }
  var GRIP = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><g fill="currentColor"><circle cx="7" cy="5" r="1.6"/><circle cx="13" cy="5" r="1.6"/><circle cx="7" cy="10" r="1.6"/><circle cx="13" cy="10" r="1.6"/><circle cx="7" cy="15" r="1.6"/><circle cx="13" cy="15" r="1.6"/></g></svg>';

  // ---------- État de la composition (gardé dans ce navigateur seulement) ----------
  function neuf(theme) {
    var md = MODELES[theme];
    return { v: 3, nom: '', metier: '', ville: 'Rimouski', telephone: '', adresse: '', accroche: '', theme: theme, themeChoisi: false,
      blocs: ['services', 'galerie', 'coordonnees'],
      on: { annonce: false, reservation: false, commande: false, anglais: false, sansMention: false, domaine: false, courrielNom: false, google: false, rapport: false },
      services: copie(md.services), svcTouche: false, horaire: copie(md.horaire), hTouche: false,
      faq: [{ q: '', a: '' }], apropos: { texte: '' }, promo: { titre: '', texte: '', fin: '' },
      infos: [], infoPerso: '', annonce: '', embauche: { poste: '', texte: '' }, reservationUrl: '', commandeUrl: '', annuel: false,
      design: {}, sec: {}, photos: [], logo: '', depart: true };
  }
  function valide(o) {
    if (!o || !DZ.themes[o.theme] || !Array.isArray(o.blocs)) return null;
    if (o.v === 2) { o.v = 3; o.sec = {}; if (o.apropos && o.apropos.titre) o.sec.apropos = { titre: o.apropos.titre }; o.design = {}; o.photos = []; o.logo = ''; o.depart = false; }
    if (o.v !== 3) return null;
    var b = neuf(o.theme);
    for (var k in b) if (o[k] === undefined || o[k] === null || typeof o[k] !== typeof b[k] || Array.isArray(o[k]) !== Array.isArray(b[k])) o[k] = b[k];
    o.blocs = o.blocs.filter(function (k, i, t) { return DEF[k] && DEF[k].type === 'section' && t.indexOf(k) === i; });
    if (o.blocs.indexOf('coordonnees') < 0) o.blocs.push('coordonnees');
    return o;
  }
  var S = null, nouveau = false, ancien = null;
  try { S = valide(JSON.parse(localStorage.getItem(CLE) || 'null')); } catch (e) { S = null; }
  if (!S) { try { ancien = valide(JSON.parse(localStorage.getItem('atlas-composer-2') || 'null')); } catch (e) {} if (ancien) S = ancien; }
  var q = new URLSearchParams(location.search);
  if (q.get('metier') && (!S || !S.nom)) {
    var mt = q.get('metier').slice(0, 60); S = neuf(themePour(mt) || 'bistro');
    S.metier = mt.charAt(0).toUpperCase() + mt.slice(1); S.depart = false;
  }
  if (!S) { S = neuf('bistro'); nouveau = true; }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) {} }
  function a(id) {
    var d = DEF[id]; if (!d) return false;
    if (d.type === 'multi') return S.blocs.filter(function (k) { return base(k) === id; }).length >= 3;
    return d.type === 'section' ? S.blocs.indexOf(id) >= 0 : !!S.on[id];
  }
  function sec(k) { if (!S.sec[k]) S.sec[k] = {}; return S.sec[k]; }
  function T() { return DZ.themes[S.theme] || DZ.themes.bistro; }
  function choixDesign(k) { return S.design[k] || T().defaut[k]; }
  function choixV(k) { return (S.sec[k] && S.sec[k].v) || T().defaut[base(k)] || (DZ.variantes[base(k)] || [])[0]; }
  function choixFond(k) { return (S.sec[k] && S.sec[k].fond) || (T().defaut.fonds || {})[k] || 'clair'; }

  // ---------- Photos du client : gardées dans ce navigateur (IndexedDB) jusqu'à l'envoi ----------
  var URLS = {}, idb = null;
  function base_() {
    if (idb) return idb;
    idb = new Promise(function (ok) {
      try {
        var r = indexedDB.open('atlas-composer', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('photos'); };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { ok(null); };
      } catch (e) { ok(null); }
    });
    return idb;
  }
  function stocker(id, blob) { return base_().then(function (db) { if (!db) return; return new Promise(function (ok) { var t = db.transaction('photos', 'readwrite'); t.objectStore('photos').put(blob, id); t.oncomplete = ok; t.onerror = ok; }); }); }
  function effacer(id) { if (URLS[id]) { URL.revokeObjectURL(URLS[id]); delete URLS[id]; } return base_().then(function (db) { if (!db) return; var t = db.transaction('photos', 'readwrite'); t.objectStore('photos').delete(id); }); }
  function lire(id) { return base_().then(function (db) { if (!db) return null; return new Promise(function (ok) { var r = db.transaction('photos').objectStore('photos').get(id); r.onsuccess = function () { ok(r.result || null); }; r.onerror = function () { ok(null); }; }); }); }
  function chargerPhotos() {
    var ids = S.photos.concat(S.logo ? [S.logo] : []);
    return Promise.all(ids.map(function (id) { return lire(id).then(function (b) { if (b) URLS[id] = URL.createObjectURL(b); }); })).then(function () {
      S.photos = S.photos.filter(function (id) { return URLS[id]; }); if (S.logo && !URLS[S.logo]) S.logo = '';
    });
  }
  function nouvelId() { var c = 'abcdefghijkmnopqrstuvwxyz23456789', s = ''; for (var i = 0; i < 12; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function reduire(file, max, type) {
    return new Promise(function (ok, ko) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
        var x = cv.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); }
        x.drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
        cv.toBlob(function (b) { if (b) ok(b); else ko(new Error('conversion')); }, type, 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(u); ko(new Error('lecture')); };
      im.src = u;
    });
  }
  var cibleFichiers = 'photos';
  function choisirFichiers(cible) { cibleFichiers = cible; fichiers.multiple = cible !== 'logo'; fichiers.value = ''; fichiers.click(); }
  fichiers.addEventListener('change', function () {
    var liste = [].slice.call(fichiers.files || []); if (!liste.length) return;
    var logo = cibleFichiers === 'logo', place = logo ? 1 : MAX_PHOTOS - S.photos.length, refus = 0;
    if (!logo && place <= 0) { toast('Vous avez déjà 10 photos. Retirez-en une pour en ajouter une autre.'); return; }
    liste = liste.slice(0, place);
    toast(logo ? 'Ajout du logo…' : 'Ajout de ' + liste.length + ' photo' + (liste.length > 1 ? 's' : '') + '…');
    commit();
    Promise.all(liste.map(function (f) {
      return reduire(f, logo ? 800 : 1800, logo ? 'image/png' : 'image/jpeg').then(function (b) {
        var id = nouvelId(); URLS[id] = URL.createObjectURL(b);
        return stocker(id, b).then(function () { return id; });
      }).catch(function () { refus++; return null; });
    })).then(function (ids) {
      ids = ids.filter(Boolean);
      if (logo) { if (ids[0]) { if (S.logo) effacer(S.logo); S.logo = ids[0]; } }
      else S.photos = S.photos.concat(ids).slice(0, MAX_PHOTOS);
      panneau(panneauActif, true); rendre({ vite: true, voir: logo ? 'hero' : (S.blocs.indexOf('galerie') >= 0 && S.photos.length > 1 ? 'galerie' : 'hero') });
      toast(refus ? refus + ' fichier' + (refus > 1 ? 's' : '') + ' n’a pas pu être lu. Essayez une photo JPEG ou PNG.' : logo ? 'Votre logo est en place.' : ids.length + ' photo' + (ids.length > 1 ? 's' : '') + ' ajoutée' + (ids.length > 1 ? 's' : '') + '.');
      evt(logo ? 'logo' : 'photos ' + ids.length);
    });
  });

  // ---------- Annuler / rétablir ----------
  var passe = [], futur = [], snapChamp = null;
  function commit() { var j = JSON.stringify(S); if (passe[passe.length - 1] !== j) { passe.push(j); if (passe.length > 80) passe.shift(); } futur = []; majHist(); }
  function majHist() { $('[data-undo]').disabled = !passe.length; $('[data-redo]').disabled = !futur.length; }
  function retour(de, vers) {
    if (!de.length) return;
    vers.push(JSON.stringify(S)); S = JSON.parse(de.pop()); snapChamp = null;
    S.photos = S.photos.filter(function (id) { return URLS[id]; }); if (S.logo && !URLS[S.logo]) S.logo = '';
    majHist();
    if (sel && sel !== 'hero' && !(DEF[sel] && DEF[sel].type === 'section' ? S.blocs.indexOf(sel) >= 0 : a(sel))) { sel = null; postSel(); }
    panneau(panneauActif, true); rendre({ vite: true }); majCartes(); majPrix(); dessiner();
  }

  // ---------- Prix (mêmes règles que la page Prix ; le client conçoit son site : création 0 $) ----------
  function prix() {
    var plan = a('rdv') || a('soumission') ? 'Rendez-vous' : 'Essentiel', b = plan === 'Rendez-vous' ? 45 : 30;
    var mois = b, unique = 0, lignes = [], nbF = ['rdv', 'soumission', 'contact'].filter(a).length;
    function add(l, m, u) { lignes.push([l, m, u || 0]); mois += m; unique += u || 0; }
    if (plan === 'Essentiel' && a('contact')) add('Formulaire de contact', 5);
    if (plan === 'Rendez-vous' && nbF > 2) add('Formulaire supplémentaire', 3);
    if (a('avis')) add('Avis clients', 5);
    if (a('embauche')) add('On embauche', 3);
    if (a('annonce')) add('Bannière d’annonce', 3);
    if (a('reservation')) add('Réservation en ligne', 10, 49);
    if (a('commande')) add('Commandes pour emporter', 15, 99);
    if (a('anglais')) add('Version anglaise', b / 2);
    if (a('sansMention')) add('Sans la mention Atlas', 5);
    if (a('domaine')) add('Domaine clé en main', 4);
    if (a('courrielNom')) add('Courriel à votre nom', 3);
    if (a('google')) add('Fiche Google entretenue', 15);
    if (a('rapport')) add('Rapport de visites', 5);
    return { plan: plan, base: b, mois: mois, unique: unique, lignes: lignes };
  }
  function argent(n) { n = Math.round(n * 100) / 100; return (n % 1 ? n.toFixed(2).replace('.', ',') : String(n)) + ' $'; }
  // Le prix d'un bloc est ce qu'il change vraiment au total, selon ce qui est déjà sur la page.
  function cout(id) {
    var d = DEF[id]; if (!d || d.type === 'tete' || d.fixe || d.type === 'multi' || d.base) return 0;
    var sur = a(id), avant = prix().mois, garde = S.blocs.slice();
    if (d.type === 'section') { if (sur) S.blocs.splice(S.blocs.indexOf(id), 1); else S.blocs.push(id); } else S.on[id] = !sur;
    var apres = prix().mois;
    if (d.type === 'section') S.blocs = garde; else S.on[id] = sur;
    return sur ? avant - apres : apres - avant;
  }
  function etiquette(b) {
    if (b.id === 'mesure' || b.estimer) return { court: 'Prix confirmé', long: 'Prix confirmé avant de commencer', cls: ' plan' };
    var m = cout(b.id);
    if (!m) return { court: 'Compris', long: 'Compris dans votre forfait', cls: ' in' };
    return { court: '+' + argent(m), long: '+' + argent(m) + ' par mois' + (b.plan ? ' (forfait ' + b.plan + ')' : '') + (b.u ? ', et ' + b.u + ' $ une fois pour l’installation' : ''), cls: b.plan ? ' plan' : '' };
  }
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
  function config(envoi, cles) {
    var md = MODELES[S.theme], ph = (LIB[PHOTOS[S.theme]] || []).slice();
    function ou(v, ex, manque) { return v ? v : envoi ? (manque || '') : ex; }
    var svc = S.services.filter(function (x) { return x.n; });
    var faq = S.faq.filter(function (x) { return x.q; }).map(function (x) { return { q: x.q, a: ou(x.a, 'Votre réponse ici.', 'À compléter.') }; });
    if (!svc.length) svc = envoi ? [{ n: 'À compléter', d: '', p: '' }] : [{ n: 'Votre premier service', d: 'Un détail, si vous voulez', p: '' }];
    if (!faq.length) faq = envoi ? [{ q: 'À compléter', a: 'À compléter.' }] : [{ q: 'Votre question ici', a: 'Votre réponse ici.' }];
    var photos;
    if (S.photos.length) photos = S.photos.map(function (id) { return envoi ? (cles && cles[id]) || '' : 'client:' + id; }).filter(Boolean);
    else photos = a('galerie') || choixV('apropos') === 'photo' ? ph.slice(0, 7) : ph.slice(0, 1);
    var sections = {};
    Object.keys(S.sec).forEach(function (k) {
      var o = S.sec[k]; if (!o || (DEF[k] && DEF[k].type === 'section' && S.blocs.indexOf(k) < 0 && k !== 'coordonnees')) return;
      var c = {}; ['v', 'fond', 'titre', 'intro', 'texte', 'bouton', 'lien'].forEach(function (x) { if (o[x]) c[x] = o[x]; });
      sections[k] = c;
    });
    S.blocs.forEach(function (k) {
      if (base(k) === 'libre') { var L = sections[k] = sections[k] || {}; if (!envoi && !L.titre && !L.texte) { L.titre = 'Votre titre'; L.texte = 'Votre texte : un événement, vos tarifs de groupe, votre territoire, ce que vous voulez.'; } }
      if (base(k) === 'mesure') { var M = sections[k] = sections[k] || {}; if (!envoi && !M.titre && !M.texte) M.texte = 'Décrivez ce que vous voulez ici : on s’occupe de le construire.'; }
    });
    return {
      concu: true, nom: ou(S.nom, 'Votre commerce', ''), metier: ou(S.metier, md.metier, ''), ville: S.ville || 'Rimouski', telephone: ou(S.telephone, '418 555-0123', ''),
      adresse: S.adresse, accroche: ou(S.accroche, S.accrocheEx || md.accroche, ''), theme: S.theme, ordre: S.blocs.slice(),
      services: a('services') ? svc : [], horaire: S.horaire, photos: photos,
      logo: S.logo ? (envoi ? (cles && cles[S.logo]) || '' : 'client:' + S.logo) : '',
      apropos: a('apropos') ? ou(S.apropos.texte, 'Quelques phrases sur vous : depuis quand vous êtes là, qui vous êtes, ce qui vous rend différent.', 'À compléter.') : '',
      faq: a('faq') ? faq : [],
      promo: a('promo') ? { titre: ou(S.promo.titre, 'Votre offre spéciale', 'Offre à préciser'), texte: ou(S.promo.texte, 'Décrivez votre offre ici.', ''), fin: S.promo.fin } : null,
      annonce: a('annonce') ? ou(S.annonce, 'Votre annonce ici : fermeture, promo ou nouveauté.', 'À compléter.') : '',
      embauche: a('embauche') ? { poste: ou(S.embauche.poste, 'Le poste à combler', 'Poste à préciser'), texte: S.embauche.texte } : null,
      formRdv: a('rdv'), formSoumission: a('soumission'), formContact: a('contact'), avis: a('avis'),
      reservation: a('reservation'), reservationUrl: S.reservationUrl, commande: a('commande'), commandeUrl: S.commandeUrl,
      anglais: a('anglais'), mention: !a('sansMention'), domaine: a('domaine'), courrielNom: a('courrielNom'), google: a('google'), rapport: a('rapport'),
      infos: (S.infos || []).concat(S.infoPerso ? [S.infoPerso] : []), annuel: !!S.annuel,
      design: S.design, sections: sections,
    };
  }

  // ---------- Rendu : deux cadres qui se relaient ----------
  var actif = 0, seq = 0, ctrl = null, timer = 0, geo = null, lastY = 0, voirA = null, flashA = null, pret = false;
  var noteEl = $('.cpb-note');
  function note() { noteEl.textContent = S.photos.length ? 'Vos photos restent sur votre appareil jusqu’à l’envoi. Rien n’est publié avant votre accord.' : 'Photos d’exemple générées par IA : ajoutez les vôtres dans Photos. Rien n’est publié avant votre accord.'; }
  function rendre(o) {
    o = o || {}; if (o.voir) voirA = o.voir; if (o.flash) flashA = o.flash; note();
    sauver(); if (!pret) return;
    clearTimeout(timer); timer = setTimeout(go, o.vite ? 0 : 200);
  }
  function go() {
    var mon = ++seq;
    if (ctrl) ctrl.abort();
    ctrl = window.AbortController ? new AbortController() : null;
    stage.classList.add('cpb-busy');
    fetch('/api/composer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(config(false)), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('rendu ' + r.status); return r.text(); })
      .then(function (html) {
        if (mon !== seq) return;
        html = html.replace(/cpb-client:([a-z0-9]{4,24})/g, function (m0, id) { return URLS[id] || ''; });
        var f = F[1 - actif]; f._seq = mon; f._voir = voirA; f.srcdoc = html;
      })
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
      var b = Math.max(1024, Math.min(1280, Wd)), k = Wd / b;
      F.forEach(function (f) { f.style.width = b + 'px'; f.style.height = (H / k) + 'px'; f.style.transform = k === 1 ? 'none' : 'scale(' + k + ')'; f.style.left = '0'; f.style.top = '0'; });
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
    var top = (b.t - geo.y) * vue.k, bas_ = top + b.h * vue.k;
    if (bas_ < 48 || top > vue.h - 48) { tb.hidden = true; return; }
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
    if (id === 'hero') { sel = 'hero'; panneau('hero'); }
    else if (id && DEF[id]) { sel = id; panneau(id); }
    else { sel = null; if (!tiroir.matches) panneau(['style', 'photos', 'depart'].indexOf(panneauActif) >= 0 ? panneauActif : 'infos'); }
    postSel(); dessiner();
    if (id && o.voir) { try { F[actif].contentWindow.postMessage({ voir: id }, '*'); } catch (e) {} }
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
  function valeur(k) { return k.split('.').reduce(function (x, y) { return x == null ? '' : x[y]; }, S); }
  function champ(lab, k, o) {
    o = o || {}; var v = valeur(k);
    var at = ' data-k="' + k + '" maxlength="' + (o.max || 120) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.list ? ' list="' + o.list + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + (o.auto ? ' autocomplete="' + o.auto + '"' : '');
    return '<label>' + lab + (o.aide ? '<small>' + o.aide + '</small>' : '') + (o.area ? '<textarea rows="' + (o.rows || 4) + '"' + at + '>' + esc(v == null ? '' : v) + '</textarea>' : '<input' + at + ' value="' + esc(v == null ? '' : v) + '">') + '</label>';
  }
  // Choix visuels : un groupe de boutons qui règle une valeur (mise en page, fond, palette, police…).
  function choix(titre, path, options, actuel, cls) {
    return '<fieldset class="cpb-choix ' + (cls || '') + '"><legend>' + esc(titre) + '</legend><div>' + options.map(function (o) {
      return '<button type="button" data-set="' + path + '" data-val="' + esc(o.val) + '" aria-pressed="' + (o.val === actuel) + '"' + (o.titre ? ' title="' + esc(o.titre) + '"' : '') + '>' + o.html + '</button>';
    }).join('') + '</div></fieldset>';
  }
  function choixMiseEnPage(k) {
    var fam = base(k), vs = DZ.variantes[fam]; if (!vs) return '';
    return choix('Mise en page', 'sec.' + k + '.v', vs.map(function (v) { return { val: v, html: miniV(fam + '-' + v) + '<span>' + esc(NOMS_V[fam][v]) + '</span>' }; }), choixV(k), 'cpb-choix-v');
  }
  function choixFonds(k) {
    return choix('Fond de la section', 'sec.' + k + '.fond', DZ.fonds.map(function (f) { return { val: f, html: '<i class="cpb-f cpb-f-' + f + '"></i><span>' + NOMS_FOND[f] + '</span>' }; }), choixFond(k), 'cpb-choix-f');
  }
  var AVEC_INTRO = ['services', 'galerie', 'apropos', 'faq', 'rdv', 'soumission', 'contact', 'avis'];
  function titreIntro(k, def) {
    var intro = AVEC_INTRO.indexOf(k) >= 0;
    return '<details class="cpb-plus-r"' + (S.sec[k] && (S.sec[k].titre || S.sec[k].intro) ? ' open' : '') + '><summary>' + (intro ? 'Titre et phrase d’intro' : 'Titre de la section') + '</summary>' +
      champ('Titre de la section', 'sec.' + k + '.titre', { max: 80, ph: def }) + (intro ? champ('Phrase sous le titre (facultatif)', 'sec.' + k + '.intro', { max: 300, area: true, rows: 2, ph: 'Une phrase pour présenter la section.' }) : '') + '</details>';
  }
  var INFOS = ['Stationnement gratuit', 'Débit et crédit acceptés', 'Paiement sans contact', 'Accessible en fauteuil roulant', 'Wi-Fi gratuit', 'Terrasse', 'Pour emporter', 'Livraison', 'Réservation conseillée', 'Service en anglais'];

  function gestionPhotos() {
    var h = '<div class="cpb-photos">' + S.photos.map(function (id, i) {
      return '<figure class="cpb-photo"><img src="' + (URLS[id] || '') + '" alt=""><figcaption>' + (i === 0 && choixDesign('hero') !== 'texte' ? 'Haut de page' : 'Photo ' + (i + 1)) + '</figcaption>' +
        '<span class="cpb-photo-b">' + (i > 0 ? '<button type="button" data-ph="avant" data-id="' + id + '" title="Mettre avant">' + '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sr">Mettre avant</span></button>' : '') +
        '<button type="button" data-ph="retirer" data-id="' + id + '" title="Retirer"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span class="sr">Retirer la photo ' + (i + 1) + '</span></button></span></figure>';
    }).join('') + (S.photos.length < MAX_PHOTOS ? '<button type="button" class="cpb-photo-add" data-ph="ajouter"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Ajouter des photos</button>' : '') + '</div>';
    return h + '<p class="cpb-aide">Jusqu’à 10 photos : la première va en haut de page, les autres dans la galerie. <b>Elles restent sur votre appareil</b> et nous parviennent seulement quand vous envoyez votre site. ' + (S.photos.length ? '' : 'D’ici là, des photos d’exemple remplissent votre page.') + '</p>';
  }

  function panneau(id, garder) {
    panneauActif = id;
    $$('.cpb-tools [data-panneau]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.panneau === id && !sel ? 'true' : 'false'); });
    var h = '', md = MODELES[S.theme], th = T();
    if (id === 'depart') {
      h = entete('Votre site en 30 secondes', 'Trois réponses et votre site est monté. Ensuite, tout se change : chaque section, les couleurs, les polices, les photos.') + '<div class="cpb-pb">' +
        '<fieldset class="cpb-choix cpb-choix-m"><legend>Votre métier</legend><div>' + RECETTES.map(function (r) { return '<button type="button" data-recette="' + r.id + '" aria-pressed="' + (S.recette === r.id) + '">' + esc(r.nom) + '</button>'; }).join('') + '</div></fieldset>' +
        (S.recette === 'autre' ? champ('Lequel?', 'metier', { max: 60, ph: 'Ex. Comptable, déneigement, gîte' }) : '') +
        champ('Nom du commerce', 'nom', { max: 80, ph: 'Ex. Café du Quai', auto: 'organization' }) +
        champ('Téléphone', 'telephone', { max: 30, ph: '418 555-0123', mode: 'tel', auto: 'tel' }) +
        '<button type="button" class="cpb-go cpb-go-d" data-depart>Voir mon site</button>' +
        '<p class="cpb-aide cpb-ou">Vous préférez tout faire vous-même? <button type="button" class="cpb-lien" data-zero>Partir d’une page vide</button></p>' +
        '<p class="cpb-aide">Pas le temps? On peut aussi tout faire pour vous : <a href="/#apercu">demandez votre aperçu gratuit</a>.</p></div>';
    } else if (id === 'infos' || id === 'hero') {
      h = entete(id === 'hero' ? 'Haut de page' : 'Votre commerce', 'Ce que les gens voient en premier. Les textes en gris sont des exemples : remplacez-les par les vôtres.') + '<div class="cpb-pb">' +
        (id === 'hero' ? choix('Mise en page', 'design.hero', DZ.variantes.hero.map(function (v) { return { val: v, html: miniV('hero-' + v) + '<span>' + esc(NOMS_V.hero[v]) + '</span>' }; }), choixDesign('hero'), 'cpb-choix-v') : '') +
        champ('Nom du commerce', 'nom', { max: 80, ph: 'Ex. Garage Boréal', auto: 'organization' }) +
        champ('Métier', 'metier', { max: 60, ph: 'Ex. ' + md.metier, list: 'cpb-metiers' }) +
        '<datalist id="cpb-metiers">' + ['Restaurant', 'Café', 'Boulangerie', 'Salon de coiffure', 'Esthétique', 'Barbier', 'Garage', 'Boutique', 'Fleuriste', 'Entrepreneur en construction', 'Rénovation', 'Plomberie', 'Clinique', 'Physiothérapie', 'Comptable', 'Gîte'].map(function (x) { return '<option value="' + x + '">'; }).join('') + '</datalist>' +
        champ('Phrase d’accroche', 'accroche', { max: 170, ph: S.accrocheEx || md.accroche, area: true, rows: 2 }) +
        '<div class="cpb-2">' + champ('Téléphone', 'telephone', { max: 30, ph: '418 555-0123', mode: 'tel', auto: 'tel' }) + champ('Ville', 'ville', { max: 60 }) + '</div>' +
        champ('Adresse (facultatif)', 'adresse', { max: 160, ph: 'Ex. 123, rue Saint-Germain Est' }) +
        '<div class="cpb-logo-up"><span class="cpb-logo-t">Votre logo (facultatif)</span>' + (S.logo && URLS[S.logo] ? '<img src="' + URLS[S.logo] + '" alt="Votre logo"><button type="button" class="cpb-btn" data-ph="logo">Changer</button><button type="button" class="cpb-btn danger" data-ph="sanslogo">Retirer</button>' : '<button type="button" class="cpb-btn" data-ph="logo">Ajouter mon logo</button><small>Sans logo, votre nom s’affiche en lettres.</small>') + '</div>' +
        (id === 'hero' ? '<p class="cpb-aide">La photo du haut est votre première photo : changez-la dans <button type="button" class="cpb-lien" data-ouvrir="photos">Photos</button>.</p>' : '<p class="cpb-aide">Couleurs, polices et formes : <button type="button" class="cpb-lien" data-ouvrir="style">Design</button>. Vos photos : <button type="button" class="cpb-lien" data-ouvrir="photos">Photos</button>. Pour ajouter des sections, glissez des blocs de la <b>bibliothèque</b>.</p>') +
        (id === 'infos' ? '<div class="cpb-acts"><button type="button" class="cpb-btn" data-ouvrir="depart">Départ rapide</button><button type="button" class="cpb-btn danger" data-p="zero">Recommencer à zéro</button></div>' : '') + '</div>';
    } else if (id === 'style') {
      var pal = S.design.palette || th.palettes[0].id, perso = S.design.palette === 'perso', P = S.design.perso || { fond: '#FFFFFF', accent: th.palettes[0].c.acc };
      h = entete('Design', 'Choisissez un style de départ, puis changez chaque détail. Tout se voit en direct, et rien n’est figé : on peut encore tout ajuster après l’envoi.') + '<div class="cpb-pb">' +
        '<fieldset class="cpb-choix cpb-styles"><legend>Style de départ</legend><div>' + Object.keys(DZ.themes).map(function (k) {
          var t = DZ.themes[k], c = t.palettes[0].c, f = DZ.titres[t.defaut.titre].f;
          return '<button type="button" data-theme="' + k + '" aria-pressed="' + (S.theme === k) + '"><span class="cpb-sty-v" aria-hidden="true" style="background:' + c.bg + '"><span class="cpb-aa" style="font-family:\'cpf-' + f + '\';color:' + c.fg + '">Aa</span><i style="background:' + c.acc + '"></i><i style="background:' + c.acc2 + '"></i></span><b>' + esc(t.nom) + '</b><small>' + esc(t.pour) + '</small></button>';
        }).join('') + '</div></fieldset>' +
        choix('Couleurs', 'design.palette', th.palettes.map(function (p) { return { val: p.id, html: '<span class="cpb-pal" aria-hidden="true"><i style="background:' + p.c.bg + '"></i><i style="background:' + p.c.acc + '"></i><i style="background:' + p.c.acc2 + '"></i></span><span>' + esc(p.nom) + '</span>' }; }).concat([{ val: 'perso', html: '<span class="cpb-pal" aria-hidden="true"><i style="background:' + P.fond + '"></i><i style="background:' + P.accent + '"></i><i class="cpb-pal-plus">+</i></span><span>Mes couleurs</span>' }]), perso ? 'perso' : pal, 'cpb-choix-p') +
        (perso ? '<div class="cpb-2 cpb-couleurs"><label>Fond<input type="color" data-k="design.perso.fond" value="' + esc(P.fond.toLowerCase()) + '"></label><label>Couleur principale<input type="color" data-k="design.perso.accent" value="' + esc(P.accent.toLowerCase()) + '"></label></div><p class="cpb-aide">La couleur des textes s’ajuste toute seule pour rester lisible.</p>' : '') +
        choix('Haut de page', 'design.hero', DZ.variantes.hero.map(function (v) { return { val: v, html: miniV('hero-' + v) + '<span>' + esc(NOMS_V.hero[v]) + '</span>' }; }), choixDesign('hero'), 'cpb-choix-v') +
        choix('Police des titres', 'design.titre', Object.keys(DZ.titres).map(function (k) { var p = DZ.titres[k]; return { val: k, html: '<span class="cpb-font" style="font-family:\'cpf-' + p.f + '\';font-weight:' + p.p + '">Aa</span><span>' + esc(p.nom) + '</span>' }; }), choixDesign('titre'), 'cpb-choix-font') +
        choix('Police du texte', 'design.texte', Object.keys(DZ.textes).map(function (k) { var p = DZ.textes[k]; return { val: k, html: '<span class="cpb-font cpb-font-t" style="font-family:\'cpf-' + p.f + '\'">Bonjour</span><span>' + esc(p.nom) + '</span>' }; }), choixDesign('texte'), 'cpb-choix-font') +
        choix('Coins des boutons et des photos', 'design.coins', [['droits', 'Droits'], ['doux', 'Doux'], ['ronds', 'Ronds']].map(function (x) { return { val: x[0], html: '<i class="cpb-coin-' + x[0] + '" aria-hidden="true"></i><span>' + x[1] + '</span>' }; }), choixDesign('coins'), 'cpb-choix-c') +
        choix('Titres', 'design.casse', [['normale', 'Normaux'], ['majuscules', 'EN MAJUSCULES']].map(function (x) { return { val: x[0], html: '<span>' + x[1] + '</span>' }; }), choixDesign('casse'), 'cpb-choix-c') +
        '<div class="cpb-acts"><button type="button" class="cpb-btn" data-p="design-defaut">Revenir au design du style</button></div></div>';
    } else if (id === 'photos') {
      h = entete('Vos photos', 'Rien ne vend mieux que vos vraies photos : votre devanture, votre équipe, vos produits.') + '<div class="cpb-pb">' + gestionPhotos() + '</div>';
    } else {
      var d = DEF[id] || {}, corps = '', fam = base(id), k = id;
      if (id === 'apropos') corps = champ('Votre texte', 'apropos.texte', { max: 1400, area: true, rows: 7, ph: 'Depuis quand vous êtes là, qui vous êtes, ce qui vous rend différent. Laissez une ligne vide entre deux paragraphes.' });
      else if (id === 'services') corps = '<p class="cpb-aide">Une ligne par service : le nom, le prix si vous voulez, et un détail.</p><div class="cpb-rows" id="cpb-svc"></div><button type="button" class="cpb-add" data-ajout="svc">+ Ajouter une ligne</button>';
      else if (id === 'galerie') corps = gestionPhotos();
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
      else if (fam === 'libre') corps = champ('Titre', 'sec.' + k + '.titre', { max: 80, ph: 'Ex. Nos tarifs de groupe' }) + champ('Texte', 'sec.' + k + '.texte', { max: 2000, area: true, rows: 6, ph: 'Ce que vous voulez dire. Laissez une ligne vide entre deux paragraphes.' }) +
        '<div class="cpb-2">' + champ('Bouton (facultatif)', 'sec.' + k + '.bouton', { max: 40, ph: 'Ex. Nous appeler' }) + champ('Lien du bouton', 'sec.' + k + '.lien', { max: 300, ph: 'https://… ou tel:4185550123', mode: 'url' }) + '</div>' +
        '<p class="cpb-aide">Le bouton s’affiche s’il a un texte et un lien qui commence par https://, tel: ou mailto:.</p>';
      else if (fam === 'mesure') corps = champ('Ce que vous voulez', 'sec.' + k + '.titre', { max: 80, ph: 'Ex. Un calendrier de nos événements' }) + champ('Décrivez-le', 'sec.' + k + '.texte', { max: 1500, area: true, rows: 6, ph: 'Ex. Une page avec nos soirées du mois, qu’on met à jour chaque semaine.' }) +
        '<p class="cpb-aide"><b>Vous n’êtes pas limité à ce que Composer offre.</b> Décrivez ce qu’il vous faut : Studio Atlas le construit et vous le montre avant la mise en ligne. Si c’est simple (un texte, une liste, des photos), c’est compris. Sinon, on vous donne un prix écrit avant de commencer.</p>';
      else corps = '<p class="cpb-aide">' + esc(d.desc || '') + ' Rien à régler ici : on s’en occupe pour vous.</p>';
      var idx = S.blocs.indexOf(id), section = d.type === 'section', present = section ? idx >= 0 : a(id);
      var apparence = section && fam !== 'mesure' ? choixFonds(k) + (TITRES_DEF[k] ? titreIntro(k, (k === 'services' && S.theme === 'bistro') ? 'Au menu' : TITRES_DEF[k]) : fam === 'libre' ? champ('Phrase sous le titre (facultatif)', 'sec.' + k + '.intro', { max: 300, area: true, rows: 2 }) : '') : '';
      var acts = present
        ? (section || !d.fixe ? '<div class="cpb-acts">' + (section ? '<button type="button" class="cpb-btn" data-p="haut"' + (idx <= 0 ? ' disabled' : '') + '>Monter</button><button type="button" class="cpb-btn" data-p="bas"' + (idx >= S.blocs.length - 1 ? ' disabled' : '') + '>Descendre</button>' : '') + (d.fixe ? '' : '<button type="button" class="cpb-btn danger" data-p="retirer">Retirer ce bloc</button>') + '</div>' : '')
        : '<div class="cpb-acts"><button type="button" class="cpb-btn" data-p="ajouter">Ajouter ce bloc</button></div>';
      h = entete(nomBloc(id), esc(d.desc || ''), d.fixe || d.type === 'tete' ? '' : etiquette(d).long) + '<div class="cpb-pb">' + (section ? choixMiseEnPage(k) : '') + corps + apparence + acts + '</div>';
    }
    var sc = garder ? insp.scrollTop : 0;
    var ouverts = garder ? $$('details[open]', insp).length : 0;
    insp.innerHTML = h; insp.scrollTop = sc;
    if (ouverts) $$('details', insp).forEach(function (x) { x.open = true; });
    if ($('#cpb-svc')) lignesSvc();
    if ($('#cpb-faq')) lignesFaq();
    if ($('#cpb-hrs')) lignesHoraire();
  }

  // Champs des réglages : une seule écoute pour tout le panneau
  function ecrire(path, v) {
    var parts = path.split('.'), o = S;
    for (var i = 0; i < parts.length - 1; i++) { if (o[parts[i]] == null || typeof o[parts[i]] !== 'object') o[parts[i]] = {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = v;
  }
  insp.addEventListener('focusin', function (e) { if (e.target.matches('input,textarea')) snapChamp = JSON.stringify(S); });
  insp.addEventListener('input', function (e) {
    var t = e.target, k = t.dataset.k;
    if (snapChamp) { if (passe[passe.length - 1] !== snapChamp) passe.push(snapChamp); futur = []; snapChamp = null; majHist(); }
    if (!k) return;
    ecrire(k, t.value);
    if (k === 'metier' && !S.themeChoisi) { var th = themePour(t.value); if (th && th !== S.theme) changerStyle(th, false); }
    if (k.indexOf('design.perso') === 0) S.design.palette = 'perso';
    if (/^sec\.(libre|mesure)\d\.titre$/.test(k)) { majCartes(); dessiner(); }
    if (panneauActif === 'depart') return; // le site se monte au clic sur « Voir mon site »
    rendre();
  });
  insp.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.info) { commit(); var v = t.dataset.info, i = S.infos.indexOf(v); if (t.checked && i < 0) S.infos.push(v); if (!t.checked && i >= 0) S.infos.splice(i, 1); rendre({ voir: 'coordonnees' }); }
  });
  insp.addEventListener('click', function (e) {
    var b = e.target.closest('button,a[data-ouvrir]'); if (!b) return;
    if (b.hasAttribute('data-fermer-p')) { fermerFeuille(); return; }
    if (b.dataset.ouvrir) { e.preventDefault(); ouvrirPanneau(b.dataset.ouvrir); return; }
    if (b.dataset.set) {
      commit(); ecrire(b.dataset.set, b.dataset.val);
      if (b.dataset.set === 'design.palette' && b.dataset.val === 'perso' && !S.design.perso) S.design.perso = { fond: '#FFFFFF', accent: T().palettes[0].c.acc };
      var m = /^sec\.([a-z0-9]+)\./.exec(b.dataset.set);
      panneau(panneauActif, true); rendre({ vite: true, voir: m ? m[1] : b.dataset.set === 'design.hero' ? 'hero' : null });
      evt('réglage ' + b.dataset.set + ' ' + b.dataset.val); return;
    }
    if (b.dataset.theme) { commit(); changerStyle(b.dataset.theme, true); panneau('style', true); rendre({ vite: true }); toast('Style ' + T().nom + ' appliqué. Vos textes restent.', true); evt('style ' + b.dataset.theme); return; }
    if (b.dataset.recette) { S.recette = b.dataset.recette; panneau('depart', true); var f = $('[data-k=nom]', insp); if (f && !tiroir.matches) f.focus(); return; }
    if (b.hasAttribute('data-depart')) { appliquerRecette(); return; }
    if (b.hasAttribute('data-zero')) { commit(); var t0 = S.theme; S = neuf(t0); S.blocs = ['coordonnees']; S.depart = false; panneau('infos'); rendre({ vite: true }); majCartes(); majPrix(); toast('Page vide : glissez des blocs de la bibliothèque.', true); evt('page vide'); return; }
    if (b.dataset.ph) { photoAction(b.dataset.ph, b.dataset.id); return; }
    var p = b.dataset.p, id = panneauActif;
    if (p === 'haut' || p === 'bas') { var i = S.blocs.indexOf(id); deplacer(id, p === 'haut' ? i - 1 : i + 2); }
    else if (p === 'retirer') retirer(id);
    else if (p === 'ajouter') ajouter(id, null, { depuis: centre(b) });
    else if (p === 'design-defaut') { commit(); S.design = {}; Object.keys(S.sec).forEach(function (k) { if (S.sec[k]) { delete S.sec[k].v; delete S.sec[k].fond; } }); panneau('style', true); rendre({ vite: true }); toast('Design du style rétabli.', true); }
    else if (p === 'zero') {
      commit(); var th = S.theme, an = S.annuel; var vieux = S.photos.concat(S.logo ? [S.logo] : []); S = neuf(th); S.annuel = an;
      vieux.forEach(function (x) { effacer(x); }); sel = null; postSel();
      panneau('depart'); rendre({ vite: true }); majCartes(); majPrix(); toast('Tout est effacé.', false); evt('recommencer');
    }
    else if (b.dataset.ajout === 'svc') { commit(); if (S.services.length < 15) S.services.push({ n: '', d: '', p: '' }); S.svcTouche = true; lignesSvc(); var ins = $$('#cpb-svc .cpb-row'); if (ins.length) $('input', ins[ins.length - 1]).focus(); rendre(); }
    else if (b.dataset.ajout === 'faq') { commit(); if (S.faq.length < 8) S.faq.push({ q: '', a: '' }); lignesFaq(); var fr = $$('#cpb-faq .cpb-row'); if (fr.length) $('input', fr[fr.length - 1]).focus(); rendre(); }
    else if (b.hasAttribute('data-copie-h')) { commit(); ['mar', 'mer', 'jeu', 'ven'].forEach(function (k) { S.horaire[k] = S.horaire.lun ? S.horaire.lun.slice() : null; }); S.hTouche = true; lignesHoraire(); rendre({ voir: 'coordonnees' }); }
  });
  function photoAction(act, id) {
    if (act === 'ajouter') { choisirFichiers('photos'); return; }
    if (act === 'logo') { choisirFichiers('logo'); return; }
    commit();
    if (act === 'sanslogo') { if (S.logo) effacer(S.logo); S.logo = ''; }
    else if (act === 'retirer') { S.photos = S.photos.filter(function (x) { return x !== id; }); effacer(id); }
    else if (act === 'avant') { var i = S.photos.indexOf(id); if (i > 0) { S.photos.splice(i, 1); S.photos.splice(i - 1, 0, id); } }
    panneau(panneauActif, true); rendre({ vite: true });
  }
  function appliquerRecette() {
    var r = RECETTES.filter(function (x) { return x.id === S.recette; })[0];
    if (!r) { toast('Choisissez d’abord votre métier.'); var m0 = $('.cpb-choix-m button', insp); if (m0) m0.focus(); return; }
    commit();
    var nom = S.nom, tel = S.telephone, metier = r.id === 'autre' ? S.metier : r.metier, photos = S.photos, logo = S.logo;
    var th = r.id === 'autre' ? themePour(metier) || 'cabinet' : r.theme;
    S = neuf(th); S.nom = nom; S.telephone = tel; S.metier = metier; S.photos = photos; S.logo = logo; S.recette = r.id; S.depart = false; S.themeChoisi = true;
    S.blocs = r.blocs.slice();
    if (r.services) { S.services = copie(r.services); S.svcTouche = true; }
    if (r.horaire) { S.horaire = copie(r.horaire); S.hTouche = true; }
    if (r.design) S.design = copie(r.design);
    S.accrocheEx = r.accroche || '';
    sel = null; panneau('infos'); rendre({ vite: true }); majCartes(); majPrix();
    if (tiroir.matches) fermerFeuille();
    toast('Voilà votre site. Cliquez sur une section pour la changer, ou glissez-en d’autres.', true);
    evt('départ rapide ' + r.id);
  }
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
  // Changer de style : couleurs, polices et mises en page reprennent celles du nouveau style. Les textes et les photos restent.
  function changerStyle(t, parClient) {
    var ancien_ = S.theme; S.theme = t; if (parClient) S.themeChoisi = true;
    if (ancien_ !== t) {
      var md = MODELES[t]; if (!S.svcTouche) S.services = copie(md.services); if (!S.hTouche) S.horaire = copie(md.horaire);
      S.design = {}; Object.keys(S.sec).forEach(function (k) { if (S.sec[k]) { delete S.sec[k].v; delete S.sec[k].fond; } });
    }
    majCartes();
  }

  // ---------- Ajouter, retirer, déplacer ----------
  function posDefaut() { if (sel && S.blocs.indexOf(sel) >= 0) return S.blocs.indexOf(sel) + 1; var c = S.blocs.indexOf('coordonnees'); return c < 0 ? S.blocs.length : c; }
  function libreSuivant(fam) { for (var n = 1; n <= 3; n++) if (S.blocs.indexOf(fam + n) < 0) return fam + n; return null; }
  function ajouter(id, idx, o) {
    o = o || {}; var d = DEF[id]; if (!d || d.type === 'tete') return;
    if (d.type === 'multi') {
      var nid = libreSuivant(id);
      if (!nid) { toast('Vous avez déjà 3 blocs « ' + d.nom + ' ». Pour plus, dites-le-nous dans votre envoi.'); return; }
      id = nid; d = DEF[id];
    }
    if (d.type === 'section' ? S.blocs.indexOf(id) >= 0 : a(id)) { choisir(d.type === 'bouton' ? 'hero' : id, { voir: true, ouvrir: true }); return; }
    commit();
    if (d.type === 'section') S.blocs.splice(idx == null ? posDefaut() : Math.max(0, Math.min(idx, S.blocs.length)), 0, id);
    else S.on[id] = true;
    var voir = d.type === 'section' ? id : d.type === 'barre' ? 'annonce' : d.type === 'bouton' ? 'hero' : null;
    rendre({ voir: voir, flash: voir, vite: true }); majCartes(); majPrix(o.depuis);
    sel = d.type === 'section' || d.type === 'barre' ? id : d.type === 'bouton' ? 'hero' : null;
    panneau(id); postSel(); dessiner();
    if (d.base && tiroir.matches) ouvrirFeuille();
    toast((voir ? 'Sur votre page : ' : 'Ajouté à votre forfait : ') + (d.base ? d.nom : nomBloc(id)) + '.', true);
    cacherAide(); evt('ajout ' + id);
  }
  function retirer(id) {
    var d = DEF[id]; if (!d || d.fixe) return;
    var present = d.type === 'section' ? S.blocs.indexOf(id) >= 0 : a(id); if (!present) return;
    commit();
    if (d.type === 'section') S.blocs.splice(S.blocs.indexOf(id), 1); else S.on[id] = false;
    if (d.base) delete S.sec[id];
    var r = prixBtn.getBoundingClientRect();
    rendre({ vite: true }); majCartes(); majPrix({ x: r.left - 60, y: r.top + 56 });
    sel = null; postSel(); dessiner(); panneau(tiroir.matches ? panneauActif : 'infos'); if (tiroir.matches) fermerFeuille();
    toast('Retiré : ' + (d.base ? d.nom : nomBloc(id)) + '.', true); evt('retrait ' + id);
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
  var ICO_PHOTOS = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><rect x="2.5" y="4" width="15" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7" cy="8.5" r="1.6" fill="currentColor"/></svg>';
  function cats() {
    catsEl.innerHTML = '<button type="button" class="cpb-cat-p" data-panneau="infos">' + ICO_INFOS + 'Votre commerce</button><button type="button" class="cpb-cat-p" data-panneau="style">' + ICO_STYLE + 'Design</button><button type="button" class="cpb-cat-p" data-panneau="photos">' + ICO_PHOTOS + 'Photos</button>' +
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
      var sur = a(b.id), et = etiquette(b), nom = b.id === 'services' && S.theme === 'bistro' ? 'Menu et prix' : b.nom;
      var n = b.type === 'multi' ? S.blocs.filter(function (k) { return base(k) === b.id; }).length : 0;
      var puce = sur ? (b.type === 'multi' ? '3 sur 3' : '✓ Sur votre page') : n ? n + ' sur 3' : et.court;
      return '<button type="button" class="cpb-card' + (sur ? ' sur' : '') + '" data-id="' + b.id + '" aria-label="' + esc(nom + ', ' + et.long + (sur ? (b.type === 'multi' ? '. Vous en avez déjà 3.' : '. Déjà sur votre page : cliquer pour le voir.') : '. Cliquer pour l’ajouter.')) + '">' +
        '<span class="cpb-card-v">' + mini(b.id) + '</span><b>' + esc(nom) + '</b><small>' + esc(b.desc) + '</small>' +
        '<span class="cpb-card-p' + (sur ? ' in' : n ? ' in' : et.cls) + '">' + esc(puce) + '</span>' +
        ((b.type === 'section' || b.type === 'multi') && !sur ? '<span class="cpb-card-h" data-poignee title="Glisser dans la page">' + GRIP + '</span>' : '') + '</button>';
    }).join('');
  }
  var ignorerClic = false;
  cardsEl.addEventListener('click', function (e) {
    var c = e.target.closest('.cpb-card'); if (!c) return;
    if (ignorerClic) { ignorerClic = false; return; }
    var id = c.dataset.id;
    if (a(id)) { if (DEF[id].type === 'multi') { toast('Vous avez déjà 3 blocs « ' + DEF[id].nom + ' ». Pour plus, dites-le-nous dans votre envoi.'); return; } ajouter(id); return; }
    voler(c, id, function () { ajouter(id, null, { depuis: centre(c) }); });
  });
  function centre(x) { var r = x.getBoundingClientRect(); return { x: r.left + r.width / 2 - 20, y: r.top + 10 }; }
  function voler(c, id, fini) {
    var d = DEF[id];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || (d.type !== 'section' && d.type !== 'multi')) { fini(); return; }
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
    g.innerHTML = '<span class="cpb-card-v">' + mini(id) + '</span><b>' + esc(DEF[id].base ? DEF[id].nom : nomBloc(id)) + '</b>';
    document.body.appendChild(g); return g;
  }

  // ---------- Glisser-déposer (de la bibliothèque vers la page, ou déplacer une section) ----------
  var drag = null, rafAuto = 0;
  function rendus() { return geo ? geo.b.filter(function (b) { return S.blocs.indexOf(b.id) >= 0; }) : []; }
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
    if (d.type !== 'section' && d.type !== 'multi') { zone.hidden = false; $('span', zone).textContent = 'Lâchez ici pour ajouter : ' + nomBloc(drag.id); return; }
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
      var t = DEF[dd.id].type;
      if (dd.from === 'lib') ajouter(dd.id, t === 'section' || t === 'multi' ? dd.index : null, { depuis: { x: dd.x, y: dd.y } });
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
      else { var f = $('input:not([type=checkbox]):not([type=radio]):not([type=color]),textarea', insp); if (f) f.focus(); else insp.focus(); }
    }
  });

  // ---------- Messages, aide de départ ----------
  var tt = 0;
  function toast(msg, annulable) {
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (annulable ? '<button type="button" data-annuler>Annuler</button>' : '');
    toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { toastEl.classList.remove('on'); }, 4600);
  }
  toastEl.addEventListener('click', function (e) { if (e.target.closest('[data-annuler]')) { retour(passe, futur); toastEl.classList.remove('on'); } });
  var aide = $('.cpb-hint');
  function cacherAide() { if (!aide.hidden) aide.hidden = true; try { localStorage.setItem('atlas-cpb-aide', '1'); } catch (e) {} }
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

  // ---------- Envoi : d'abord les photos (en privé), puis la composition ----------
  function recap() {
    var p = prix();
    $('.cpb-recap').innerHTML = '<p class="cpb-recap-p"><span>Forfait ' + p.plan + (S.annuel ? ', payé à l’année' : '') + '</span><b>' + argent(S.annuel ? p.mois * 10 : p.mois) + (S.annuel ? ' par année' : ' par mois') + '</b></p>' +
      '<p style="margin:0">Création : <b>0 $</b>, puisque vous avez conçu votre site.' + (p.unique ? ' Installation de vos outils en ligne : ' + argent(p.unique) + ' une fois.' : '') + '</p>' +
      (p.lignes.length ? '<ul>' + p.lignes.map(function (l) { return '<li>' + esc(l[0]) + ' : +' + argent(l[1]) + ' par mois</li>'; }).join('') + '</ul>' : '');
    var nb = S.photos.length + (S.logo ? 1 : 0), np = $('.cpb-photos-envoi', dlg);
    np.hidden = !nb; np.textContent = nb ? (S.photos.length ? S.photos.length + ' photo' + (S.photos.length > 1 ? 's' : '') : '') + (S.photos.length && S.logo ? ' et ' : '') + (S.logo ? 'votre logo' : '') + ' partiront avec votre site.' : '';
  }
  $$('[data-envoyer]').forEach(function (b) {
    b.addEventListener('click', function () {
      fermerPop(); recap(); $('.cpb-dlg-a', dlg).hidden = false; $('.cpb-dlg-ok', dlg).hidden = true; $('.cpb-msg', dlg).textContent = '';
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      setTimeout(function () { var f = $('[data-c=nom]', dlg); if (f) f.focus(); }, 50); evt('ouvrir envoi');
    });
  });
  $('[data-fermer]', dlg).addEventListener('click', function () { dlg.close(); });
  var clesEnvoyees = {};
  function envoyerPhotos(msg) {
    var ids = S.photos.concat(S.logo ? [S.logo] : []).filter(function (id) { return !clesEnvoyees[id]; }), fait = 0;
    return ids.reduce(function (p, id) {
      return p.then(function () {
        return lire(id).then(function (blob) {
          if (!blob) return;
          msg.textContent = 'Envoi des photos : ' + (++fait) + ' sur ' + ids.length + '…';
          var logo = id === S.logo;
          return fetch('/api/composer/photo' + (logo ? '?logo=1' : ''), { method: 'POST', headers: { 'content-type': blob.type || (logo ? 'image/png' : 'image/jpeg') }, body: blob })
            .then(function (r) { return r.json(); }).then(function (j) { if (j.ok) clesEnvoyees[id] = j.cle; else throw new Error(j.error || 'photo'); });
        });
      });
    }, Promise.resolve());
  }
  $('.cpb-form', dlg).addEventListener('submit', function (e) {
    e.preventDefault();
    var c = {}; $$('[data-c]', dlg).forEach(function (i) { c[i.dataset.c] = i.value.trim(); });
    var msg = $('.cpb-msg', dlg);
    if (!c.nom) { msg.textContent = 'Écrivez votre nom.'; $('[data-c=nom]', dlg).focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.courriel)) { msg.textContent = 'Votre adresse courriel semble incomplète (exemple : nom@domaine.com).'; $('[data-c=courriel]', dlg).focus(); return; }
    var btn = $('.cpb-go', dlg); btn.disabled = true; msg.textContent = 'Envoi…';
    envoyerPhotos(msg).then(function () {
      msg.textContent = 'Envoi de votre site…';
      return fetch('/api/composer/envoyer', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ config: config(true, clesEnvoyees), contact: { nom: c.nom, courriel: c.courriel, telephone: c.telephone, message: c.message }, site_web: c.site_web, duree: Date.now() - T0 }) });
    }).then(function (r) { return r.json(); })
      .then(function (j) {
        btn.disabled = false;
        if (!j.ok) { msg.textContent = j.error || 'L’envoi n’a pas fonctionné. Écrivez-nous à studioatlasrimouski@gmail.com.'; return; }
        msg.textContent = ''; $('.cpb-dlg-a', dlg).hidden = true; $('.cpb-dlg-ok', dlg).hidden = false; evt('composition envoyée');
      })
      .catch(function (er) { btn.disabled = false; msg.textContent = (er && er.message && er.message.length > 12 ? er.message + ' ' : '') + 'L’envoi n’a pas fonctionné. Réessayez, ou écrivez-nous à studioatlasrimouski@gmail.com.'; });
  });

  // ---------- Départ ----------
  cats(); majCartes(); majPrix(); majHist(); ajuster();
  panneau(S.depart ? 'depart' : 'infos');
  if (S.depart && tiroir.matches) ouvrirFeuille();
  try { if (!S.depart && !localStorage.getItem('atlas-cpb-aide')) setTimeout(function () { if (!drag) aide.hidden = false; }, 1200); } catch (e) {}
  chargerPhotos().then(function () { pret = true; if (ancien) sauver(); panneau(panneauActif, true); note(); go(); });
  evt(nouveau ? 'nouvelle composition' : 'reprise');
})();
