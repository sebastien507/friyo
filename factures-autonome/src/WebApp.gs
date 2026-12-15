/**
 * Application web (téléphone + ordinateur). Une seule URL, réservée à votre compte.
 * Les fonctions « api… » sont appelées depuis le navigateur via google.script.run.
 */

function doGet() {
  try { verifierAcces_(); } catch (e) {
    const texte = String(e.message).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;max-width:520px;margin:40px auto;line-height:1.5">' + texte + '</p>').setTitle('Valmo Balance');
  }
  const page = HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Valmo Balance')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  // Balises permettant « Ajouter à l'écran d'accueil » en plein écran.
  [
    ['viewport', 'width=device-width, initial-scale=1, viewport-fit=cover'],
    ['mobile-web-app-capable', 'yes'],
    ['apple-mobile-web-app-capable', 'yes'],
    ['apple-mobile-web-app-title', 'Valmo Balance'],
    ['apple-mobile-web-app-status-bar-style', 'default'],
  ].forEach(function (m) {
    try { page.addMetaTag(m[0], m[1]); } catch (e) { /* balise non autorisée : ignorée */ }
  });
  const icone = props_().getProperty(PROP.ICONE) || ICONE_DEFAUT;
  if (icone) {
    try { page.setFaviconUrl(icone); } catch (e) { /* URL invalide */ }
  }
  return page;
}

function include(nom) {
  return HtmlService.createHtmlOutputFromFile(nom).getContent();
}

/** Résumé affiché en haut de l'app. */
function apiEtat() {
  verifierAcces_();
  const p = lireParams_();
  const t = feuille_(NOMS.TAXES).getRange('B15:B21').getValues().map(function (r) { return r[0]; });
  const enAttente = (function () {
    let n = 0;
    const it = dossierATraiter_().getFiles();
    while (it.hasNext() && n < 100) { it.next(); n++; }
    return n;
  })();
  return {
    trimestre: String(t[0] || ''),
    aMettreDeCote: Number(t[1]) || 0,
    echeance: formaterDate_(t[2]),
    trimestrePrecedent: String(t[4] || ''),
    montantPrecedent: Number(t[5]) || 0,
    echeancePrecedente: formaterDate_(t[6]),
    precedentAPayer: t[6] instanceof Date && t[6].getTime() >= new Date().setHours(0, 0, 0, 0),
    aVerifier: compterAVerifier_(),
    enAttente: enAttente,
    categories: p.categories.map(function (c) { return { nom: c.nom, usage: c.usageDefaut }; }),
    tauxTps: p.tauxTps,
    tauxTvq: p.tauxTvq,
    tolerance: p.tolerance,
    categorieVehicule: p.categorieVehicule,
    moduleTaxes: p.moduleTaxes,
    pctVehicule: lireKilometrage_(new Date().getFullYear()).pct,
    cleConfiguree: !!props_().getProperty(PROP.CLE_API),
    urlClasseur: ss_().getUrl(),
    urlDossier: dossierATraiter_().getUrl(),
    urlClassement: (function () { try { return dossierTraitees_().getUrl(); } catch (e) { return ''; } })(),
  };
}

function compterAVerifier_() {
  const sh = feuille_(NOMS.DEPENSES);
  const n = sh.getLastRow();
  if (n < 2) return 0;
  return sh.getRange(2, COL_DEP.STATUT, n - 1, 1).getValues()
    .filter(function (r) { return r[0] === STATUT.VERIFIER; }).length;
}

/**
 * Reçoit un fichier encodé en base64 et le dépose dans « Factures à traiter ».
 * @param {{nom:string, type:string, donnees:string}} f
 */
function apiTeleverser(f) {
  verifierAcces_();
  if (!f || !f.donnees) throw new Error('Fichier vide');
  const type = String(f.type || 'application/octet-stream');
  if (!estTypeSupporte_(type)) throw new Error('Format non supporté : ' + type + ' (JPG, PNG ou PDF)');
  const horodatage = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  const nom = horodatage + ' ' + String(f.nom || 'facture').replace(/[\\/]/g, '-').slice(0, 80);
  const blob = Utilities.newBlob(Utilities.base64Decode(f.donnees), type, nom);
  const fichier = dossierATraiter_().createFile(blob);
  return { id: fichier.getId(), nom: nom };
}

/**
 * Traite tout de suite un fichier envoyé. Si un traitement est déjà en cours
 * ou si la lecture échoue temporairement, le fichier reste en file d'attente
 * et le déclencheur s'en chargera.
 */
function apiTraiter(fichierId) {
  verifierAcces_();
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20000)) return { enFile: true, message: 'Traitement en cours, la facture sera lue sous peu.' };
  try {
    const fichier = DriveApp.getFileById(fichierId);
    if (!estDansDossier_(fichier, dossierATraiter_())) {
      const ligne = ligneParFichierId_(feuille_(NOMS.DEPENSES), fichierId);
      return ligne ? resultatLigne_(feuille_(NOMS.DEPENSES), ligne) : { enFile: true, message: 'Fichier déplacé.' };
    }
    return traiterUnFichier_(fichier);
  } catch (e) {
    return { enFile: true, message: e.message };
  } finally {
    verrou.releaseLock();
  }
}

/** Liste des dépenses « À vérifier », les plus récentes en premier. */
function apiAVerifier() {
  verifierAcces_();
  const sh = feuille_(NOMS.DEPENSES);
  const n = sh.getLastRow();
  if (n < 2) return [];
  const valeurs = sh.getRange(2, 1, n - 1, NB_COL_SAISIE_DEP).getValues();
  const liste = [];
  valeurs.forEach(function (v, i) {
    if (v[COL_DEP.STATUT - 1] !== STATUT.VERIFIER) return;
    liste.push(factureDeLigne_(v, i + 2));
  });
  return liste.reverse().slice(0, 100);
}

/** Enregistre une correction et passe la dépense à « OK ». */
function apiValider(d) {
  verifierAcces_();
  const sh = feuille_(NOMS.DEPENSES);
  const p = lireParams_();
  let no = d.fichierId ? ligneParFichierId_(sh, d.fichierId) : 0;
  if (!no) {
    no = Number(d.ligne);
    if (!(no >= 2) || sh.getRange(no, COL_DEP.FICHIER_ID).getValue() !== (d.fichierId || '')) {
      throw new Error('Dépense introuvable (la feuille a changé). Rechargez la liste.');
    }
  }
  const date = parseDateIso_(d.date);
  if (!date) throw new Error('Date invalide (AAAA-MM-JJ)');
  if (!categorieParNom_(p, d.categorie)) throw new Error('Catégorie inconnue');
  const m = {};
  ['sousTotal', 'tps', 'tvq', 'total', 'usage'].forEach(function (k) {
    const x = versNombre_(d[k]);
    if (x === null || x < 0) throw new Error('Montant invalide : ' + k);
    m[k] = k === 'usage' ? Math.min(1, x) : arrondir2_(x);
  });

  const ecart = ecartMontants_(m.sousTotal, m.tps, m.tvq, m.total);
  const note = 'Vérifié le ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') +
    (Math.abs(ecart) > p.tolerance ? ' (écart de ' + ecart.toFixed(2) + ' $ accepté)' : '');
  const anciennes = String(sh.getRange(no, COL_DEP.REMARQUES).getValue() || '');

  sh.getRange(no, 1, 1, COL_DEP.STATUT).setValues([[
    date, String(d.fournisseur || '').trim(), d.categorie, m.sousTotal, m.tps, m.tvq, m.total, m.usage, STATUT.OK,
  ]]);
  sh.getRange(no, COL_DEP.REMARQUES).setValue(note + (anciennes ? ' • ' + anciennes : ''));
  return { restantes: compterAVerifier_() };
}

/** Ajoute un revenu (facture émise à un client). */
function apiAjouterRevenu(d) {
  verifierAcces_();
  const date = parseDateIso_(d.date);
  if (!date) throw new Error('Date invalide');
  const montant = versNombre_(d.montant);
  if (montant === null || montant <= 0) throw new Error('Montant invalide');
  if (!String(d.client || '').trim()) throw new Error('Client manquant');
  if (!String(d.noFacture || '').trim()) throw new Error('N° de facture manquant');
  const taxes = OPTIONS_TAXES_REVENU.indexOf(d.taxes) !== -1 ? d.taxes : OPTIONS_TAXES_REVENU[0];
  ajouterRevenu_(date, d.client, d.description, montant, taxes, d.noFacture);
  return { ok: true };
}

function ajouterRevenu_(date, client, description, montant, taxes, noFacture) {
  const sh = feuille_(NOMS.REVENUS);
  const no = prochaineLigne_(sh);
  sh.getRange(no, 1, 1, NB_COL_SAISIE_REV).setValues([[
    date, String(client).trim(), String(description || '').trim(), arrondir2_(montant), taxes, String(noFacture || '').trim(),
  ]]);
}

/** Lignes brutes des dépenses (colonnes A à N). */
function lireDepenses_() {
  const sh = feuille_(NOMS.DEPENSES);
  const n = prochaineLigne_(sh) - 2;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, NB_COL_SAISIE_DEP).getValues().map(function (v, i) {
    return {
      ligne: i + 2,
      date: v[COL_DEP.DATE - 1],
      fournisseur: String(v[COL_DEP.FOURNISSEUR - 1] || ''),
      categorie: String(v[COL_DEP.CATEGORIE - 1] || ''),
      sousTotal: v[COL_DEP.SOUS_TOTAL - 1],
      tps: v[COL_DEP.TPS - 1],
      tvq: v[COL_DEP.TVQ - 1],
      total: v[COL_DEP.TOTAL - 1],
      usage: v[COL_DEP.USAGE - 1],
      statut: v[COL_DEP.STATUT - 1],
      fichierId: v[COL_DEP.FICHIER_ID - 1],
      ajoute: v[COL_DEP.AJOUTE - 1],
    };
  });
}

function lireRevenus_() {
  const sh = feuille_(NOMS.REVENUS);
  const n = prochaineLigne_(sh) - 2;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, NB_COL_SAISIE_REV).getValues().map(function (v) {
    return { date: v[COL_REV.DATE - 1], client: v[COL_REV.CLIENT - 1], montant: v[COL_REV.MONTANT - 1], taxes: v[COL_REV.TAXES - 1] };
  });
}

/** Données de l'écran Dashboard pour une année. */
function apiDashboard(annee) {
  verifierAcces_();
  const p = lireParams_();
  annee = Number(annee) || new Date().getFullYear();
  const depenses = lireDepenses_();
  const res = agregerAnnee_(depenses, lireRevenus_(), p, annee, lireKilometrage_(annee).pct);
  res.aVerifier = depenses.filter(function (d) { return d.statut === STATUT.VERIFIER; }).length;
  res.habituelles = depensesHabituelles_(depenses, p, annee, new Date());
  res.echeances = res.trimestres.map(function (t) {
    const fin = new Date(annee, t.q * 3, 0);
    return formaterDate_(new Date(fin.getFullYear(), fin.getMonth() + 1 + p.delaiMois, 0));
  });
  ajouterImpots_(res, p.fiscal, new Date());
  return res;
}

/** Ajoute l'estimation d'impôt à ce jour et, pour l'année en cours, une projection à la fin de l'année. */
function ajouterImpots_(res, fiscal, maintenant) {
  const v = totauxVersements_(lireVersements_(), res.annee);
  res.impots = estimerImpots_(res.totaux.benefice, res.totaux.revenus, fiscal, v);
  res.impots.anneeParametres = fiscal.annee;
  if (res.annee === maintenant.getFullYear()) {
    const debut = new Date(res.annee, 0, 1);
    const fraction = (maintenant - debut) / (new Date(res.annee + 1, 0, 1) - debut);
    if (fraction >= 0.2 && fraction < 0.98) {
      res.impotsProjection = estimerImpots_(res.totaux.benefice / fraction, res.totaux.revenus / fraction, fiscal, v);
      res.impotsProjection.fraction = Math.round(fraction * 100) / 100;
    }
  }
}

/** Les dernières dépenses ajoutées (colonne de droite). */
function apiRecentes() {
  verifierAcces_();
  return lireDepenses_()
    .sort(function (a, b) { return (b.ajoute instanceof Date ? b.ajoute.getTime() : 0) - (a.ajoute instanceof Date ? a.ajoute.getTime() : 0) || b.ligne - a.ligne; })
    .slice(0, 6)
    .map(function (d) {
      return { date: formaterDate_(d.date), fournisseur: d.fournisseur, categorie: d.categorie, total: d.total === '' ? '' : Number(d.total), statut: d.statut };
    });
}

// ---------------------------------------------------------------- Kilométrage

/** Trajets et odomètre d'une année. */
function lireKilometrage_(annee) {
  const sh = feuille_(NOMS.KM);
  const n = prochaineLigne_(sh) - 2;
  const trajets = n < 1 ? [] : sh.getRange(2, 1, n, NB_COL_SAISIE_KM).getValues().map(function (v, i) {
    return {
      ligne: i + 2,
      date: v[COL_KM.DATE - 1],
      destination: String(v[COL_KM.DESTINATION - 1] || ''),
      motif: String(v[COL_KM.MOTIF - 1] || ''),
      km: Number(v[COL_KM.KM - 1]) || 0,
      allerRetour: v[COL_KM.ALLER_RETOUR - 1] === 'Oui',
    };
  });
  const odo = sh.getRange('J2:L50').getValues();
  let debut = '', fin = '';
  odo.forEach(function (r) { if (Number(r[0]) === annee) { debut = r[1]; fin = r[2]; } });
  const deLAnnee = trajets.filter(function (t) { return estDate_(t.date) && t.date.getFullYear() === annee; });
  const kmAffaires = deLAnnee.reduce(function (s, t) { return s + kmComptes_(t.km, t.allerRetour); }, 0);
  return { trajets: trajets, deLAnnee: deLAnnee, debut: debut, fin: fin, kmAffaires: kmAffaires, pct: pctUsageVehicule_(kmAffaires, debut, fin) };
}

/** Données de l'écran Kilométrage. */
function apiKilometrage(annee) {
  verifierAcces_();
  annee = Number(annee) || new Date().getFullYear();
  const k = lireKilometrage_(annee);
  // Destinations déjà utilisées (la plus récente d'abord) pour la saisie rapide.
  const vues = {};
  const destinations = [];
  k.trajets.slice().reverse().forEach(function (t) {
    const cle = t.destination.toLowerCase();
    if (!t.destination || vues[cle]) return;
    vues[cle] = true;
    destinations.push({ destination: t.destination, motif: t.motif, km: t.km, allerRetour: t.allerRetour });
  });
  const mois = [];
  for (let i = 0; i < 12; i++) mois.push(0);
  k.deLAnnee.forEach(function (t) { mois[t.date.getMonth()] += kmComptes_(t.km, t.allerRetour); });
  return {
    annee: annee,
    kmAffaires: Math.round(k.kmAffaires * 10) / 10,
    odoDebut: k.debut === '' ? '' : Number(k.debut),
    odoFin: k.fin === '' ? '' : Number(k.fin),
    kmTotaux: (k.debut !== '' && k.fin !== '' && Number(k.fin) > Number(k.debut)) ? Number(k.fin) - Number(k.debut) : '',
    pct: k.pct,
    nbTrajets: k.deLAnnee.length,
    mois: mois.map(function (m) { return Math.round(m * 10) / 10; }),
    trajets: k.deLAnnee.slice().sort(function (a, b) { return b.date - a.date || b.ligne - a.ligne; }).slice(0, 8).map(function (t) {
      return { date: formaterDate_(t.date), destination: t.destination, motif: t.motif, km: kmComptes_(t.km, t.allerRetour), allerRetour: t.allerRetour };
    }),
    destinations: destinations.slice(0, 20),
  };
}

/** Ajoute un trajet d'affaires. */
function apiAjouterTrajet(d) {
  verifierAcces_();
  const date = parseDateIso_(d.date);
  if (!date) throw new Error('Date invalide');
  const km = versNombre_(d.km);
  if (km === null || km <= 0 || km > 5000) throw new Error('Distance invalide');
  if (!String(d.destination || '').trim()) throw new Error('Destination manquante');
  const sh = feuille_(NOMS.KM);
  const no = prochaineLigne_(sh);
  sh.getRange(no, 1, 1, NB_COL_SAISIE_KM).setValues([[
    date, String(d.destination).trim(), String(d.motif || '').trim(), Math.round(km * 10) / 10, d.allerRetour ? 'Oui' : 'Non',
  ]]);
  return apiKilometrage(date.getFullYear());
}

/** Enregistre les lectures d'odomètre d'une année. */
function apiOdometre(d) {
  verifierAcces_();
  const annee = Number(d.annee);
  if (!(annee >= 2000 && annee <= 2100)) throw new Error('Année invalide');
  const debut = versNombre_(d.debut), fin = versNombre_(d.fin);
  if (debut !== null && debut < 0) throw new Error('Odomètre de début invalide');
  if (debut !== null && fin !== null && fin <= debut) throw new Error('L\'odomètre de fin doit dépasser celui du début');
  const sh = feuille_(NOMS.KM);
  const annees = sh.getRange('J2:J50').getValues().map(function (r) { return Number(r[0]); });
  let i = annees.indexOf(annee);
  if (i === -1) i = annees.indexOf(0);
  if (i === -1) throw new Error('Tableau des odomètres plein');
  sh.getRange(i + 2, 10, 1, 3).setValues([[annee, debut === null ? '' : debut, fin === null ? '' : fin]]);
  return apiKilometrage(annee);
}

// ---------------------------------------------------------------- Revenus : liste, modification, suppression

function revenuDeLigne_(v, no, p) {
  const t = taxesRevenu_(v[COL_REV.MONTANT - 1], v[COL_REV.TAXES - 1], p);
  const montant = arrondir2_(v[COL_REV.MONTANT - 1]);
  return {
    ligne: no,
    date: formaterDate_(v[COL_REV.DATE - 1]),
    client: String(v[COL_REV.CLIENT - 1] || ''),
    description: String(v[COL_REV.DESCRIPTION - 1] || ''),
    montant: montant,
    taxes: String(v[COL_REV.TAXES - 1] || OPTIONS_TAXES_REVENU[0]),
    noFacture: String(v[COL_REV.NO_FACTURE - 1] || ''),
    tps: t.tps,
    tvq: t.tvq,
    total: arrondir2_(montant + t.tps + t.tvq),
  };
}

/** Revenus d'une année, les plus récents en premier. */
function apiRevenus(annee) {
  verifierAcces_();
  const p = lireParams_();
  annee = Number(annee) || new Date().getFullYear();
  const sh = feuille_(NOMS.REVENUS);
  const n = prochaineLigne_(sh) - 2;
  const liste = n < 1 ? [] : sh.getRange(2, 1, n, NB_COL_SAISIE_REV).getValues()
    .map(function (v, i) { return { v: v, no: i + 2 }; })
    .filter(function (x) { return estDate_(x.v[COL_REV.DATE - 1]) && x.v[COL_REV.DATE - 1].getFullYear() === annee; })
    .map(function (x) { return revenuDeLigne_(x.v, x.no, p); })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.ligne - a.ligne; });
  const somme = function (k) { return arrondir2_(liste.reduce(function (s, r) { return s + r[k]; }, 0)); };
  return { annee: annee, liste: liste, montant: somme('montant'), tps: somme('tps'), tvq: somme('tvq'), total: somme('total') };
}

/**
 * Retrouve la ligne d'un revenu et vérifie qu'elle n'a pas changé depuis l'affichage
 * (évite de modifier ou supprimer la mauvaise ligne si le classeur a bougé entre-temps).
 */
function ligneRevenuVerifiee_(sh, d) {
  const no = Number(d.ligne);
  if (!(no >= 2) || no > sh.getLastRow()) throw new Error('Revenu introuvable : rechargez la liste.');
  const v = sh.getRange(no, 1, 1, NB_COL_SAISIE_REV).getValues()[0];
  const a = d.avant || {};
  const identique = formaterDate_(v[COL_REV.DATE - 1]) === a.date &&
    String(v[COL_REV.CLIENT - 1] || '').trim() === String(a.client || '').trim() &&
    arrondir2_(v[COL_REV.MONTANT - 1]) === arrondir2_(a.montant);
  if (!identique) throw new Error('Ce revenu a été modifié ailleurs : rechargez la liste.');
  return no;
}

/** Modifie un revenu existant. d = { ligne, avant:{date,client,montant}, date, client, description, montant, taxes, noFacture } */
function apiModifierRevenu(d) {
  verifierAcces_();
  const date = parseDateIso_(d.date);
  if (!date) throw new Error('Date invalide');
  const montant = versNombre_(d.montant);
  if (montant === null || montant <= 0) throw new Error('Montant invalide');
  if (!String(d.client || '').trim()) throw new Error('Client manquant');
  if (!String(d.noFacture || '').trim()) throw new Error('N° de facture manquant');
  const taxes = OPTIONS_TAXES_REVENU.indexOf(d.taxes) !== -1 ? d.taxes : OPTIONS_TAXES_REVENU[0];
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const sh = feuille_(NOMS.REVENUS);
    const no = ligneRevenuVerifiee_(sh, d);
    sh.getRange(no, 1, 1, NB_COL_SAISIE_REV).setValues([[
      date, String(d.client).trim(), String(d.description || '').trim(), arrondir2_(montant), taxes, String(d.noFacture || '').trim(),
    ]]);
  } finally {
    verrou.releaseLock();
  }
  return apiRevenus(date.getFullYear());
}

/** Supprime un revenu. d = { ligne, avant:{date,client,montant} } */
function apiSupprimerRevenu(d) {
  verifierAcces_();
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try {
    const sh = feuille_(NOMS.REVENUS);
    sh.deleteRow(ligneRevenuVerifiee_(sh, d));
  } finally {
    verrou.releaseLock();
  }
  return apiRevenus(Number(String((d.avant || {}).date || '').slice(0, 4)) || new Date().getFullYear());
}
