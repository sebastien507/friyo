/**
 * Configuration structurelle (noms d'onglets, colonnes, valeurs par défaut).
 * Les taux, catégories et règles fiscales ne sont PAS ici : ils vivent dans
 * l'onglet « Paramètres » du classeur et sont modifiables en tout temps.
 * Les valeurs ci-dessous ne servent qu'à remplir cet onglet lors de l'installation.
 */

const NOMS = {
  DEPENSES: 'Dépenses',
  REVENUS: 'Revenus',
  TAXES: 'Taxes par trimestre',
  PARAMS: 'Paramètres',
  DASH: 'Dashboard',
  KM: 'Kilométrage',
  VERSEMENTS: 'Impôts versés',
};

const DOSSIERS = {
  A_TRAITER: 'Factures à traiter',
  TRAITEES: 'Factures traitées',
};

const STATUT = {
  VERIFIER: 'À vérifier',
  OK: 'OK',
};

const PROP = {
  CLE_API: 'ANTHROPIC_API_KEY',
  CLASSEUR: 'SPREADSHEET_ID',
  DOSSIER_A_TRAITER: 'DOSSIER_A_TRAITER_ID',
  DOSSIER_TRAITEES: 'DOSSIER_TRAITEES_ID',
  FORMULAIRE: 'FORMULAIRE_REVENUS_ID',
  ICONE: 'ICONE_URL',
  JETON_MOBILE: 'JETON_MOBILE_SHA256',
  URL_API_MOBILE: 'URL_API_MOBILE',
};

const MAX_ESSAIS = 3;

// Favicon par défaut : la tuile Valmo Balance (brand/valmo-balance-180.png), servie par GitHub.
// La propriété ICONE_URL, si elle existe, a priorité.
const ICONE_DEFAUT = 'https://raw.githubusercontent.com/sebastien507/friyo/claude/quebec-invoice-expense-app-2rxgaz/factures-autonome/brand/valmo-balance-180.png';

// ---------- Onglet Dépenses ----------
// Colonnes A à N : saisies (par le script, l'app ou à la main).
// Colonnes O à X : calculées par formules (ne pas écrire dedans).
const COL_DEP = {
  DATE: 1, FOURNISSEUR: 2, CATEGORIE: 3, SOUS_TOTAL: 4, TPS: 5, TVQ: 6, TOTAL: 7,
  USAGE: 8, STATUT: 9, REMARQUES: 10, NUMEROS: 11, LIEN: 12, FICHIER_ID: 13, AJOUTE: 14,
};
const NB_COL_SAISIE_DEP = 14;
const ENTETES_SAISIE_DEP = [
  'Date', 'Fournisseur', 'Catégorie', 'Sous-total', 'TPS', 'TVQ', 'Total',
  '% usage affaires', 'Statut', 'Remarques', 'N° TPS/TVQ fournisseur', 'Facture', 'ID fichier', 'Ajouté le',
];

// ---------- Onglet Revenus ----------
// A à F : saisies. G à L : calculées.
const COL_REV = { DATE: 1, CLIENT: 2, DESCRIPTION: 3, MONTANT: 4, TAXES: 5, NO_FACTURE: 6 };
const NB_COL_SAISIE_REV = 6;
const ENTETES_SAISIE_REV = ['Date', 'Client', 'Description', 'Montant avant taxes', 'Taxes facturées', 'N° facture'];
const OPTIONS_TAXES_REVENU = ['TPS+TVQ', 'TPS seulement', 'Aucune'];

// ---------- Onglet Kilométrage (registre des trajets d'affaires) ----------
// A à E : saisies. G et H : calculées. J à O : odomètre par année (K, L saisis ; M à O calculés).
const COL_KM = { DATE: 1, DESTINATION: 2, MOTIF: 3, KM: 4, ALLER_RETOUR: 5 };
const NB_COL_SAISIE_KM = 5;
const ENTETES_SAISIE_KM = ['Date', 'Destination', 'Motif (client, projet)', 'Km (aller)', 'Aller-retour'];
const ENTETES_ODOMETRE = ['Année', 'Odomètre début', 'Odomètre fin (ou actuel)'];
const PLAGE_KM_ANNEES = 'J2:O50';

// ---------- Onglet Impôts versés (acomptes provisionnels et REER) ----------
const COL_VERS = { DATE: 1, TYPE: 2, MONTANT: 3, ANNEE_IMPOT: 4, NOTE: 5 };
const NB_COL_VERS = 5;
const ENTETES_VERS = ['Date', 'Type', 'Montant', 'Année d\'impôt', 'Note'];
const TYPES_VERSEMENT = { FED: 'Acompte fédéral (ARC)', QC: 'Acompte Québec (Revenu Québec)', REER: 'Cotisation REER' };

// ---------- Onglet Paramètres (valeurs initiales) ----------
// [clé, valeur, description, format]
const PARAMS_DEFAUT = [
  ['TAUX_TPS', 0.05, 'Taux de la TPS', '0.000%'],
  ['TAUX_TVQ', 0.09975, 'Taux de la TVQ', '0.000%'],
  ['TOLERANCE', 0.05, 'Écart maximal ($) accepté entre le total et sous-total + taxes', '0.00'],
  ['SEUIL_CONFIANCE', 0.75, 'Sous ce niveau de confiance de lecture, la facture passe « À vérifier »', '0%'],
  ['DELAI_ECHEANCE_MOIS', 1, 'Mois après la fin du trimestre pour remettre la TPS/TVQ', '0'],
  ['CATEGORIE_DEFAUT', 'Autres dépenses', 'Catégorie utilisée si la catégorie proposée est inconnue', '@'],
  ['CONFIRMER_CHAQUE_FACTURE', 'OUI', 'OUI : chaque nouvelle facture reste « À vérifier » jusqu\'à ce que vous la validiez. NON : seules les factures douteuses', '@'],
  ['DOSSIER_CLASSEMENT', 'Factures traitées', 'Dossier Drive où ranger les factures lues (nom, lien ou ID du dossier), avec sous-dossiers AAAA-MM', '@'],
  ['CATEGORIE_VEHICULE', 'Véhicule', 'Catégorie dont le % d\'usage affaires vient du registre kilométrique (si l\'odomètre de l\'année est saisi)', '@'],
  ['MODELE_CLAUDE', 'claude-opus-5-5', 'Modèle Claude utilisé pour lire les factures', '@'],
  ['EFFORT_CLAUDE', 'low', 'Effort de réflexion de Claude : low, medium ou high', '@'],
  ['MODULE_TAXES_IMPOTS', 'OUI', 'Onglet « Taxes et impôts » (supplément) : OUI pour l\'afficher, NON pour le masquer', '@'],
  // --- Estimation de l'impôt (paramètres 2026 ; à mettre à jour chaque année) ---
  ['IMPOT_ANNEE_PARAMETRES', 2026, 'Année des paramètres d\'impôt ci-dessous (vérifiez-les chaque janvier : ARC et Revenu Québec)', '0'],
  ['IMPOT_FED_PALIERS', '58523;117045;181440;258482', 'Fédéral : seuils des paliers d\'imposition ($), séparés par ;', '@'],
  ['IMPOT_FED_TAUX', '14;20.5;26;29;33', 'Fédéral : taux (%) de chaque palier, du plus bas au plus haut', '@'],
  ['IMPOT_FED_MONTANT_PERSONNEL', 16452, 'Fédéral : montant personnel de base', '#,##0'],
  ['IMPOT_ABATTEMENT_QC', 0.165, 'Abattement du Québec sur l\'impôt fédéral de base', '0.0%'],
  ['IMPOT_QC_PALIERS', '54345;108680;132245', 'Québec : seuils des paliers d\'imposition ($)', '@'],
  ['IMPOT_QC_TAUX', '14;19;24;25.75', 'Québec : taux (%) de chaque palier', '@'],
  ['IMPOT_QC_MONTANT_PERSONNEL', 18952, 'Québec : montant personnel de base', '#,##0'],
  ['RRQ_TAUX_BASE', 0.106, 'RRQ travailleur autonome : taux de base (parts employé + employeur)', '0.00%'],
  ['RRQ_TAUX_SUPP1', 0.02, 'RRQ : première cotisation supplémentaire (parts employé + employeur)', '0.00%'],
  ['RRQ_TAUX_SUPP2', 0.08, 'RRQ : deuxième cotisation supplémentaire (entre MGA et MSGA)', '0.00%'],
  ['RRQ_EXEMPTION', 3500, 'RRQ : exemption générale', '#,##0'],
  ['RRQ_MGA', 74600, 'RRQ : maximum des gains admissibles (MGA)', '#,##0'],
  ['RRQ_MSGA', 85000, 'RRQ : maximum supplémentaire des gains admissibles (MSGA)', '#,##0'],
  ['RQAP_TAUX_AUTONOME', 0.00764, 'RQAP : taux du travailleur autonome', '0.000%'],
  ['RQAP_MAX', 103000, 'RQAP : maximum du revenu assurable', '#,##0'],
  ['FSS_TAUX', 0, 'Cotisation santé (FSS, ligne 446) : laissée à 0 %, à compléter avec votre comptable', '0.00%'],
];
// Paramètres exposés comme plages nommées (utilisés dans les formules).
const PARAMS_NOMMES = ['TAUX_TPS', 'TAUX_TVQ', 'TOLERANCE', 'DELAI_ECHEANCE_MOIS', 'CATEGORIE_VEHICULE'];

// Catégories : [nom, % déductible, % CTI/RTI admissible, % usage affaires par défaut,
//               ligne T2125, poste TP-80-V, indice pour la lecture automatique]
// Les % d'usage des dépenses mixtes (véhicule, cellulaire, bureau à domicile)
// sont des valeurs de départ prudentes : ajustez-les selon votre registre.
const ENTETES_CATEGORIES = [
  'Catégorie', '% déductible', '% CTI/RTI', '% usage affaires (défaut)', 'Ligne T2125', 'Poste TP-80-V', 'Indice pour la lecture',
];
const CATEGORIES_DEFAUT = [
  ['Publicité et promotion', 1, 1, 1, 8521, 'Publicité', 'Publicité, cartes d\'affaires, promotion, commandites, publicités en ligne'],
  ['Repas et représentation', 0.5, 0.5, 1, 8523, 'Frais de repas et de représentation', 'Restaurant, café, traiteur, divertissement de clients'],
  ['Assurances', 1, 0, 1, 8690, 'Assurances', 'Assurance responsabilité professionnelle, assurance entreprise (pas l\'auto)'],
  ['Intérêts et frais bancaires', 1, 0, 1, 8710, 'Intérêts et frais bancaires', 'Frais de compte, frais de carte, intérêts sur prêt d\'entreprise'],
  ['Taxes, permis et cotisations', 1, 1, 1, 8760, 'Taxes d\'affaires, permis et cotisations', 'Ordre professionnel, permis, cotisations, associations'],
  ['Fournitures et frais de bureau', 1, 1, 1, 8810, 'Frais de bureau et fournitures', 'Papeterie, encre, petit matériel de bureau de moins de 500 $'],
  ['Abonnements et logiciels', 1, 1, 1, 8810, 'Frais de bureau – logiciels et abonnements', 'Logiciels, SaaS, hébergement web, nom de domaine, abonnements professionnels'],
  ['Honoraires professionnels', 1, 1, 1, 8860, 'Honoraires professionnels', 'Comptable, avocat, notaire, consultants'],
  ['Frais de gestion et d\'administration', 1, 1, 1, 8871, 'Frais de gestion et d\'administration', 'Services administratifs, tenue de livres externe'],
  ['Loyer (local d\'affaires)', 1, 1, 1, 8910, 'Loyer', 'Loyer d\'un bureau ou espace de travail partagé (cotravail)'],
  ['Entretien et réparations', 0.2, 1, 1, 8960, 'Entretien et réparations', 'Réparation d\'équipement ou du local d\'affaires'],
  ['Frais de déplacement', 1, 1, 1, 9200, 'Frais de déplacement', 'Avion, train, autobus, taxi, hôtel, stationnement hors véhicule personnel'],
  ['Télécommunications', 1, 1, 0.5, 9220, 'Téléphone et services publics', 'Cellulaire, forfait mobile, Internet (usage mixte)'],
  ['Livraison et frais postaux', 1, 1, 1, 9275, 'Livraison, transport et messagerie', 'Postes Canada, messagerie, frais d\'expédition'],
  ['Véhicule', 1, 1, 0.4, 9281, 'Frais relatifs à un véhicule à moteur', 'Essence, entretien auto, immatriculation, assurance auto, location auto (usage mixte)'],
  ['Bureau à domicile', 1, 1, 0.2, 9945, 'Frais d\'utilisation de la résidence', 'Électricité, chauffage, loyer ou intérêts hypothécaires, assurance habitation (usage mixte)'],
  ['Formation', 1, 1, 1, 9270, 'Autres dépenses – formation', 'Cours, conférences, livres professionnels'],
  ['Équipement (amortissement)', 0, 1, 1, 9936, 'Déduction pour amortissement', 'Ordinateur, téléphone, mobilier, appareils de plus de 500 $ (amortis, pas déduits d\'un coup)'],
  ['Autres dépenses', 1, 1, 1, 9270, 'Autres dépenses', 'Toute dépense d\'entreprise qui n\'entre dans aucune autre catégorie'],
  ['Personnel (non déductible)', 0, 0, 0, '', '', 'Achat personnel, sans lien avec l\'entreprise'],
];

// Plages nommées des catégories (assez grandes pour en ajouter).
const PLAGE_CATEGORIES = 'E2:K100';
const PLAGE_CAT_NOMS = 'E2:E100';
