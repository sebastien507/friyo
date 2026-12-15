/**
 * Accès au classeur, aux paramètres et aux dossiers Drive.
 */

function props_() {
  return PropertiesService.getScriptProperties();
}

function ss_() {
  const id = props_().getProperty(PROP.CLASSEUR);
  if (id) return SpreadsheetApp.openById(id);
  const actif = SpreadsheetApp.getActiveSpreadsheet();
  if (actif) return actif;
  throw new Error('Classeur introuvable : exécutez d\'abord la fonction « installer ».');
}

function feuille_(nom) {
  const sh = ss_().getSheetByName(nom);
  if (!sh) throw new Error('Onglet « ' + nom + ' » introuvable : relancez « installer ».');
  return sh;
}

let CACHE_PARAMS_ = null;

/** Lit l'onglet Paramètres (taux, règles, catégories). */
function lireParams_() {
  if (CACHE_PARAMS_) return CACHE_PARAMS_;
  const sh = feuille_(NOMS.PARAMS);
  const valeurs = {};
  sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 2).getValues().forEach(function (r) {
    if (r[0]) valeurs[String(r[0]).trim()] = r[1];
  });
  const categories = sh.getRange(PLAGE_CATEGORIES).getValues()
    .filter(function (r) { return String(r[0]).trim() !== ''; })
    .map(function (r) {
      return {
        nom: String(r[0]).trim(),
        pctDeductible: num_(r[1], 1),
        pctCti: num_(r[2], 1),
        usageDefaut: num_(r[3], 1),
        t2125: r[4],
        tp80: r[5],
        indice: String(r[6] || ''),
      };
    });
  CACHE_PARAMS_ = {
    tauxTps: num_(valeurs.TAUX_TPS, 0.05),
    tauxTvq: num_(valeurs.TAUX_TVQ, 0.09975),
    tolerance: num_(valeurs.TOLERANCE, 0.05),
    seuilConfiance: num_(valeurs.SEUIL_CONFIANCE, 0.75),
    delaiMois: num_(valeurs.DELAI_ECHEANCE_MOIS, 1),
    categorieDefaut: String(valeurs.CATEGORIE_DEFAUT || 'Autres dépenses'),
    categorieVehicule: String(valeurs.CATEGORIE_VEHICULE || '').trim(),
    confirmerChaque: String(valeurs.CONFIRMER_CHAQUE_FACTURE === undefined ? 'OUI' : valeurs.CONFIRMER_CHAQUE_FACTURE).trim().toUpperCase() !== 'NON',
    dossierClassement: String(valeurs.DOSSIER_CLASSEMENT || DOSSIERS.TRAITEES).trim(),
    modele: String(valeurs.MODELE_CLAUDE || 'claude-opus-5-5').trim(),
    effort: String(valeurs.EFFORT_CLAUDE || 'low').trim().toLowerCase(),
    moduleTaxes: String(valeurs.MODULE_TAXES_IMPOTS === undefined ? 'OUI' : valeurs.MODULE_TAXES_IMPOTS).trim().toUpperCase() !== 'NON',
    categories: categories,
    fiscal: {
      annee: num_(valeurs.IMPOT_ANNEE_PARAMETRES, 2026),
      fedPaliers: liste_(valeurs.IMPOT_FED_PALIERS, [58523, 117045, 181440, 258482]),
      fedTaux: liste_(valeurs.IMPOT_FED_TAUX, [14, 20.5, 26, 29, 33]).map(function (t) { return t / 100; }),
      fedMontantPersonnel: num_(valeurs.IMPOT_FED_MONTANT_PERSONNEL, 16452),
      abattementQc: num_(valeurs.IMPOT_ABATTEMENT_QC, 0.165),
      qcPaliers: liste_(valeurs.IMPOT_QC_PALIERS, [54345, 108680, 132245]),
      qcTaux: liste_(valeurs.IMPOT_QC_TAUX, [14, 19, 24, 25.75]).map(function (t) { return t / 100; }),
      qcMontantPersonnel: num_(valeurs.IMPOT_QC_MONTANT_PERSONNEL, 18952),
      rrqTauxBase: num_(valeurs.RRQ_TAUX_BASE, 0.106),
      rrqTauxSupp1: num_(valeurs.RRQ_TAUX_SUPP1, 0.02),
      rrqTauxSupp2: num_(valeurs.RRQ_TAUX_SUPP2, 0.08),
      rrqExemption: num_(valeurs.RRQ_EXEMPTION, 3500),
      rrqMga: num_(valeurs.RRQ_MGA, 74600),
      rrqMsga: num_(valeurs.RRQ_MSGA, 85000),
      rqapTaux: num_(valeurs.RQAP_TAUX_AUTONOME, 0.00764),
      rqapMax: num_(valeurs.RQAP_MAX, 103000),
      fssTaux: num_(valeurs.FSS_TAUX, 0),
    },
  };
  return CACHE_PARAMS_;
}

/** « 58523;117045 » -> [58523, 117045] ; sinon la valeur par défaut. */
function liste_(v, defaut) {
  if (v === '' || v === null || v === undefined) return defaut;
  const l = String(v).split(/[;|]/).map(function (x) { return versNombre_(x.trim()); });
  return l.length && l.every(function (x) { return x !== null; }) ? l : defaut;
}

function num_(v, defaut) {
  const n = versNombre_(v);
  return n === null ? defaut : n;
}

// ---------- Dossiers Drive ----------

function dossierParPropriete_(cle, nom) {
  const id = props_().getProperty(cle);
  if (id) {
    try {
      const d = DriveApp.getFolderById(id);
      if (!d.isTrashed()) return d;
    } catch (e) { /* dossier supprimé : on le recrée */ }
  }
  const existants = DriveApp.getRootFolder().getFoldersByName(nom);
  const dossier = existants.hasNext() ? existants.next() : DriveApp.getRootFolder().createFolder(nom);
  props_().setProperty(cle, dossier.getId());
  return dossier;
}

function dossierATraiter_() {
  return dossierParPropriete_(PROP.DOSSIER_A_TRAITER, DOSSIERS.A_TRAITER);
}

/** Dossier de classement : paramètre DOSSIER_CLASSEMENT (nom, lien ou ID), sinon « Factures traitées ». */
function dossierTraitees_() {
  let reglage = DOSSIERS.TRAITEES;
  try { reglage = lireParams_().dossierClassement || DOSSIERS.TRAITEES; } catch (e) { /* classeur pas encore installé */ }
  const id = idDossierDrive_(reglage);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {
      throw new Error('Dossier de classement inaccessible (paramètre DOSSIER_CLASSEMENT) : ' + reglage);
    }
  }
  if (reglage === DOSSIERS.TRAITEES) return dossierParPropriete_(PROP.DOSSIER_TRAITEES, DOSSIERS.TRAITEES);
  const it = DriveApp.getRootFolder().getFoldersByName(reglage);
  return it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(reglage);
}

/** « Factures traitées/AAAA-MM » (créé au besoin). */
function sousDossierMois_(date) {
  const parent = dossierTraitees_();
  const nom = aaaaMm_(date);
  const it = parent.getFoldersByName(nom);
  return it.hasNext() ? it.next() : parent.createFolder(nom);
}

function estDansDossier_(fichier, dossier) {
  const parents = fichier.getParents();
  while (parents.hasNext()) if (parents.next().getId() === dossier.getId()) return true;
  return false;
}

// ---------- Lignes ----------

/** Première ligne libre selon la colonne A (les colonnes calculées sont ignorées). */
function prochaineLigne_(sh) {
  const n = sh.getMaxRows();
  if (n < 2) return 2;
  const col = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = col.length - 1; i >= 0; i--) {
    if (col[i][0] !== '' && col[i][0] !== null) return i + 3;
  }
  return 2;
}

/** Numéro de ligne d'une dépense selon l'ID de fichier Drive, ou 0. */
function ligneParFichierId_(sh, fichierId) {
  if (!fichierId) return 0;
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const ids = sh.getRange(2, COL_DEP.FICHIER_ID, n - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === fichierId) return i + 2;
  return 0;
}

function formaterDate_(d) {
  return d instanceof Date ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(d || '');
}

/**
 * Message non bloquant : journal d'exécution + notification dans le classeur.
 * (Une boîte alert() lancée depuis l'éditeur met le script en pause jusqu'au clic sur OK.)
 */
function informer_(msg, ss) {
  console.log(msg);
  try { (ss || ss_()).toast(String(msg).slice(0, 300), 'Valmo Balance', 15); } catch (e) { /* pas de classeur ouvert */ }
}
