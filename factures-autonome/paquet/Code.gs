/**
 * Factures & dépenses – travailleur autonome (Québec, TPS/TVQ)
 * Fichier unique généré à partir de src/ (node tools/construire-paquet.js).
 * Collez-le en entier dans Code.gs de l'éditeur Apps Script.
 */

// ======================================================== Installation.gs

/**
 * Installation (idempotente) : onglets, formules, dossiers Drive et déclencheur.
 * Relancer « installer » répare la structure sans effacer vos données.
 */

const COULEUR_ENTETE = '#E8EEF7';
const FORMAT_ARGENT = '#,##0.00" $"';
const FORMAT_DATE = 'yyyy-mm-dd';

function installer() {
  const ss = obtenirOuCreerClasseur_();
  ss.setSpreadsheetTimeZone(Session.getScriptTimeZone());

  // Créer d'abord tous les onglets pour que les formules croisées se résolvent.
  ORDRE_ONGLETS_().forEach(function (nom) {
    if (!ss.getSheetByName(nom)) ss.insertSheet(nom);
  });

  configurerParametres_(ss);
  configurerKilometrage_(ss); // avant Dépenses : crée la plage nommée KM_ANNEES
  configurerDepenses_(ss);
  configurerRevenus_(ss);
  configurerVersements_(ss);
  configurerTaxes_(ss);
  configurerDashboard_(ss);
  ordonnerOnglets_(ss);

  dossierATraiter_();
  dossierTraitees_();
  installerDeclencheur_();

  // Le message dit ce qui est déjà en place (une réinstallation ne touche ni à la clé ni au déploiement).
  const cleOk = !!props_().getProperty(PROP.CLE_API);
  let urlApp = '';
  try { urlApp = ScriptApp.getService().getUrl() || ''; } catch (e) { /* pas encore déployée */ }
  const msg = 'Installation terminée. Vos données n\'ont pas été modifiées.\n\n' +
    (cleOk ? '✓ Clé API Claude : déjà configurée.\n'
      : '1. Définissez la clé API Claude (menu Valmo Balance › Définir la clé API Claude).\n') +
    (urlApp ? '✓ App web : déjà déployée. Après une mise à jour du code : Déployer › Gérer les déploiements › ✏️ › Nouvelle version (jamais « Nouveau déploiement »).\n'
      : '2. Déployez l\'app web : Déployer › Nouveau déploiement › Application Web.\n') +
    '• Déposez vos factures dans le dossier Drive « ' + DOSSIERS.A_TRAITER + ' » ou via l\'app.\n\n' +
    'Classeur : ' + ss.getUrl();
  informer_(msg, ss);
}

function ORDRE_ONGLETS_() {
  return [NOMS.DASH, NOMS.DEPENSES, NOMS.REVENUS, NOMS.KM, NOMS.VERSEMENTS, NOMS.TAXES, NOMS.PARAMS];
}

function obtenirOuCreerClasseur_() {
  const id = props_().getProperty(PROP.CLASSEUR);
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* supprimé : on continue */ }
  }
  let ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) ss = SpreadsheetApp.create('Comptabilité – travailleur autonome');
  props_().setProperty(PROP.CLASSEUR, ss.getId());
  return ss;
}

function installerDeclencheur_() {
  const existe = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'traiterNouvellesFactures';
  });
  if (!existe) ScriptApp.newTrigger('traiterNouvellesFactures').timeBased().everyMinutes(5).create();
}

function ordonnerOnglets_(ss) {
  ORDRE_ONGLETS_().forEach(function (nom, i) {
    ss.setActiveSheet(ss.getSheetByName(nom));
    ss.moveActiveSheet(i + 1);
  });
  // Supprimer la feuille vide créée par défaut (« Feuille 1 », « Sheet1 »…)
  ss.getSheets().forEach(function (sh) {
    const nom = sh.getName();
    const connu = Object.keys(NOMS).some(function (k) { return NOMS[k] === nom; });
    if (!connu && sh.getLastRow() === 0 && ss.getSheets().length > ORDRE_ONGLETS_().length) ss.deleteSheet(sh);
  });
  ss.setActiveSheet(ss.getSheetByName(NOMS.DASH));
}

function styliserEntete_(sh, nbCol) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, nbCol).setFontWeight('bold').setBackground(COULEUR_ENTETE).setWrap(true).setVerticalAlignment('middle');
}

// ---------------------------------------------------------------- Paramètres

function configurerParametres_(ss) {
  const sh = ss.getSheetByName(NOMS.PARAMS);

  if (sh.getRange('A2').isBlank()) {
    sh.getRange(1, 1, 1, 3).setValues([['Clé', 'Valeur', 'Description']]);
    sh.getRange(2, 1, PARAMS_DEFAUT.length, 3).setValues(PARAMS_DEFAUT.map(function (r) { return [r[0], r[1], r[2]]; }));
    PARAMS_DEFAUT.forEach(function (r, i) { sh.getRange(i + 2, 2).setNumberFormat(r[3]); });
  }
  // Ajoute les paramètres apparus dans une version plus récente, sans toucher aux autres.
  const presentes = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(function (r) { return r[0]; });
  PARAMS_DEFAUT.forEach(function (r) {
    if (presentes.indexOf(r[0]) !== -1) return;
    let ligne = 2;
    while (!sh.getRange(ligne, 1).isBlank()) ligne++;
    sh.getRange(ligne, 1, 1, 3).setValues([[r[0], r[1], r[2]]]);
    sh.getRange(ligne, 2).setNumberFormat(r[3]);
  });
  if (sh.getRange('E2').isBlank()) {
    sh.getRange(1, 5, 1, ENTETES_CATEGORIES.length).setValues([ENTETES_CATEGORIES]);
    sh.getRange(2, 5, CATEGORIES_DEFAUT.length, ENTETES_CATEGORIES.length).setValues(CATEGORIES_DEFAUT);
  }
  sh.getRange('F2:H100').setNumberFormat('0%');
  styliserEntete_(sh, 11);
  sh.setColumnWidth(1, 170); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 320);
  sh.setColumnWidth(4, 24);
  sh.setColumnWidth(5, 220); sh.setColumnWidths(6, 3, 90); sh.setColumnWidth(9, 80); sh.setColumnWidth(10, 220); sh.setColumnWidth(11, 360);
  sh.getRange('C:C').setWrap(true);
  sh.getRange('K:K').setWrap(true);

  // Plages nommées utilisées par les formules
  const cles = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(function (r) { return r[0]; });
  PARAMS_NOMMES.forEach(function (cle) {
    const i = cles.indexOf(cle);
    if (i !== -1) ss.setNamedRange(cle, sh.getRange(i + 2, 2));
  });
  ss.setNamedRange('CATEGORIES', sh.getRange(PLAGE_CATEGORIES));
  ss.setNamedRange('CAT_NOMS', sh.getRange(PLAGE_CAT_NOMS));

  sh.getRange('F2:H100').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireNumberBetween(0, 1).setAllowInvalid(false).setHelpText('Pourcentage entre 0 % et 100 %').build());

  const noteRow = Math.max(sh.getLastRow(), CATEGORIES_DEFAUT.length + 1) + 2;
  if (sh.getRange(noteRow, 5).isBlank() && sh.getRange(noteRow - 1, 5).isBlank()) {
    sh.getRange(noteRow, 5).setValue(
      'Notes : % CTI/RTI = part des taxes payées récupérable (50 % pour les repas, 0 % pour assurances et frais bancaires, exonérés). ' +
      '% usage affaires (défaut) = valeur proposée pour les nouvelles factures, modifiable facture par facture dans Dépenses. ' +
      'Vérifiez les postes TP-80-V et lignes T2125 avec votre comptable.'
    ).setWrap(true).setFontStyle('italic');
  }
}

// ---------------------------------------------------------------- Dépenses

function configurerDepenses_(ss) {
  const sh = ss.getSheetByName(NOMS.DEPENSES);
  sh.getRange(1, 1, 1, NB_COL_SAISIE_DEP).setValues([ENTETES_SAISIE_DEP]);

  // Colonnes calculées : la formule est dans l'en-tête et couvre toute la colonne.
  const u = 'Y2:Y';
  const calc = [
    ['O', '% déductible', 'IFERROR(VLOOKUP(C2:C,CATEGORIES,2,FALSE),1)'],
    ['P', '% CTI/RTI', 'IFERROR(VLOOKUP(C2:C,CATEGORIES,3,FALSE),1)'],
    ['Q', 'Montant déductible', 'ROUND((G2:G*' + u + '-R2:R-S2:S)*O2:O,2)'],
    ['R', 'CTI (TPS à réclamer)', 'ROUND(E2:E*P2:P*' + u + ',2)'],
    ['S', 'RTI (TVQ à réclamer)', 'ROUND(F2:F*P2:P*' + u + ',2)'],
    ['T', 'Année', 'IFERROR(YEAR(A2:A),"")'],
    ['U', 'Trimestre', 'IFERROR(ROUNDUP(MONTH(A2:A)/3,0),"")'],
    ['V', 'Mois', 'IFERROR(MONTH(A2:A),"")'],
    ['W', 'Ligne T2125', 'IFERROR(VLOOKUP(C2:C,CATEGORIES,5,FALSE),"")'],
    ['X', 'Poste TP-80-V', 'IFERROR(VLOOKUP(C2:C,CATEGORIES,6,FALSE),"")'],
    // Véhicule : % du registre kilométrique de l'année s'il est connu, sinon la colonne H.
    ['Y', '% usage appliqué', 'IFERROR(IF((C2:C=CATEGORIE_VEHICULE)*ISNUMBER(VLOOKUP(YEAR(A2:A),KM_ANNEES,6,FALSE)),' +
      'VLOOKUP(YEAR(A2:A),KM_ANNEES,6,FALSE),NA()),IF(H2:H="",1,H2:H))'],
  ];
  calc.forEach(function (c) {
    sh.getRange(c[0] + '1').setFormula('={"' + c[1] + '";ARRAYFORMULA(IF(A2:A="",,' + c[2] + '))}');
  });
  styliserEntete_(sh, 25);
  sh.getRange('O1:Y1').setBackground('#F1F3F4').setFontColor('#5F6368');

  sh.getRange('A2:A').setNumberFormat(FORMAT_DATE);
  sh.getRange('D2:G').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('H2:H').setNumberFormat('0%');
  sh.getRange('N2:N').setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange('O2:P').setNumberFormat('0%');
  sh.getRange('Q2:S').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('Y2:Y').setNumberFormat('0%');

  sh.getRange('C2:C').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(ss.getRange('\'' + NOMS.PARAMS + '\'!' + PLAGE_CAT_NOMS), true).setAllowInvalid(false).build());
  sh.getRange('I2:I').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList([STATUT.VERIFIER, STATUT.OK], true).build());
  sh.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireNumberBetween(0, 1).setAllowInvalid(false).setHelpText('% usage affaires entre 0 % et 100 %').build());

  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$I2="' + STATUT.VERIFIER + '"')
      .setBackground('#FFF4CE').setRanges([sh.getRange('A2:N')]).build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($G2<>"",ABS($D2+$E2+$F2-$G2)>INDIRECT("TOLERANCE"))')
      .setFontColor('#C5221F').setBold(true).setRanges([sh.getRange('G2:G')]).build(),
  ]);

  sh.setColumnWidth(1, 90); sh.setColumnWidth(2, 160); sh.setColumnWidth(3, 170);
  sh.setColumnWidths(4, 4, 85); sh.setColumnWidth(8, 70); sh.setColumnWidth(9, 85);
  sh.setColumnWidth(10, 260); sh.setColumnWidth(11, 140); sh.setColumnWidth(12, 55);
  sh.setColumnWidth(13, 80); sh.setColumnWidth(14, 115);
  sh.setColumnWidths(15, 11, 85);
  sh.hideColumns(COL_DEP.FICHIER_ID);
  sh.setFrozenColumns(2);
}

// ---------------------------------------------------------------- Revenus

function configurerRevenus_(ss) {
  const sh = ss.getSheetByName(NOMS.REVENUS);
  sh.getRange(1, 1, 1, NB_COL_SAISIE_REV).setValues([ENTETES_SAISIE_REV]);
  const calc = [
    ['G', 'TPS perçue', 'IF(E2:E="Aucune",0,ROUND(D2:D*TAUX_TPS,2))'],
    ['H', 'TVQ perçue', 'IF((E2:E="")+(E2:E="TPS+TVQ"),ROUND(D2:D*TAUX_TVQ,2),0)'],
    ['I', 'Total', 'ROUND(D2:D+G2:G+H2:H,2)'],
    ['J', 'Trimestre', 'IFERROR(ROUNDUP(MONTH(A2:A)/3,0),"")'],
    ['K', 'Année', 'IFERROR(YEAR(A2:A),"")'],
    ['L', 'Mois', 'IFERROR(MONTH(A2:A),"")'],
  ];
  calc.forEach(function (c) {
    sh.getRange(c[0] + '1').setFormula('={"' + c[1] + '";ARRAYFORMULA(IF(A2:A="",,' + c[2] + '))}');
  });
  styliserEntete_(sh, 12);
  sh.getRange('G1:L1').setBackground('#F1F3F4').setFontColor('#5F6368');
  sh.getRange('A2:A').setNumberFormat(FORMAT_DATE);
  sh.getRange('D2:D').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('G2:I').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('A2:A').setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  sh.getRange('E2:E').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(OPTIONS_TAXES_REVENU, true).setHelpText('Vide = TPS+TVQ. « Aucune » pour un client hors Canada.').build());
  sh.setColumnWidth(1, 90); sh.setColumnWidth(2, 150); sh.setColumnWidth(3, 200);
  sh.setColumnWidth(4, 100); sh.setColumnWidth(5, 110); sh.setColumnWidth(6, 80);
  sh.setColumnWidths(7, 3, 90); sh.setColumnWidths(10, 3, 70);
  sh.setFrozenColumns(2);
}

// ---------------------------------------------------------------- Kilométrage

function configurerKilometrage_(ss) {
  const sh = ss.getSheetByName(NOMS.KM);
  sh.getRange(1, 1, 1, NB_COL_SAISIE_KM).setValues([ENTETES_SAISIE_KM]);
  sh.getRange('G1').setFormula('={"Km comptés";ARRAYFORMULA(IF(A2:A="",,D2:D*IF(E2:E="Oui",2,1)))}');
  sh.getRange('H1').setFormula('={"Année";ARRAYFORMULA(IF(A2:A="",,IFERROR(YEAR(A2:A),"")))}');

  // Odomètre par année : début et fin saisis, le reste calculé.
  sh.getRange('J1:L1').setValues([ENTETES_ODOMETRE]);
  sh.getRange('M1').setFormula('={"Km totaux";ARRAYFORMULA(IF(J2:J="",,IF((K2:K<>"")*(L2:L>K2:K),L2:L-K2:K,"")))}');
  sh.getRange('N1').setFormula('={"Km affaires";ARRAYFORMULA(IF(J2:J="",,SUMIF(H2:H,J2:J,G2:G)))}');
  sh.getRange('O1').setFormula('={"% usage affaires";ARRAYFORMULA(IF(J2:J="",,IF(ISNUMBER(M2:M),IF(N2:N/M2:M>1,1,N2:N/M2:M),"")))}');
  const annee = new Date().getFullYear();
  const annees = sh.getRange('J2:J50').getValues().map(function (r) { return Number(r[0]); });
  if (annees.indexOf(annee) === -1) {
    const libre = annees.indexOf(0);
    if (libre !== -1) sh.getRange(libre + 2, 10).setValue(annee);
  }
  ss.setNamedRange('KM_ANNEES', sh.getRange(PLAGE_KM_ANNEES));

  styliserEntete_(sh, 15);
  sh.getRange('G1:H1').setBackground('#F1F3F4').setFontColor('#5F6368');
  sh.getRange('M1:O1').setBackground('#F1F3F4').setFontColor('#5F6368');
  sh.getRange('I1').setBackground(null);
  sh.getRange('A2:A').setNumberFormat(FORMAT_DATE);
  sh.getRange('A2:A').setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  sh.getRange('D2:D').setNumberFormat('0.0').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireNumberGreaterThan(0).setAllowInvalid(false).setHelpText('Distance en km, aller seulement').build());
  sh.getRange('E2:E').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Oui', 'Non'], true).build());
  sh.getRange('G2:G').setNumberFormat('0.0');
  sh.getRange('J2:J50').setNumberFormat('0');
  sh.getRange('K2:N50').setNumberFormat('#,##0');
  sh.getRange('O2:O50').setNumberFormat('0%');
  sh.setColumnWidth(1, 90); sh.setColumnWidth(2, 170); sh.setColumnWidth(3, 190);
  sh.setColumnWidths(4, 2, 80); sh.setColumnWidth(6, 16); sh.setColumnWidths(7, 2, 80); sh.setColumnWidth(9, 16);
  sh.setColumnWidth(10, 60); sh.setColumnWidths(11, 2, 120); sh.setColumnWidths(13, 3, 95);
  sh.setFrozenColumns(0);
  if (sh.getRange('J52').isBlank()) {
    sh.getRange('J52').setValue('Notez l\'odomètre au début et à la fin de chaque année (ou la lecture actuelle en cours d\'année). ' +
      'Le % d\'usage affaires = km affaires ÷ km totaux. Il s\'applique aux dépenses de la catégorie « Véhicule ».')
      .setWrap(false).setFontStyle('italic').setFontColor('#5F6368');
  }
}

// ---------------------------------------------------------------- Taxes par trimestre

/** Formule : TPS+TVQ perçues − CTI − RTI pour une année et un trimestre (expressions). */
function formuleNette_(annee, trimestre) {
  const rev = function (col) {
    return 'SUMIFS(\'' + NOMS.REVENUS + '\'!$' + col + ':$' + col + ',\'' + NOMS.REVENUS + '\'!$K:$K,' + annee + ',\'' + NOMS.REVENUS + '\'!$J:$J,' + trimestre + ')';
  };
  const dep = function (col) {
    return 'SUMIFS(\'' + NOMS.DEPENSES + '\'!$' + col + ':$' + col + ',\'' + NOMS.DEPENSES + '\'!$T:$T,' + annee + ',\'' + NOMS.DEPENSES + '\'!$U:$U,' + trimestre + ')';
  };
  return { tpsPercue: rev('G'), tvqPercue: rev('H'), cti: dep('R'), rti: dep('S') };
}

function configurerTaxes_(ss) {
  const sh = ss.getSheetByName(NOMS.TAXES);
  sh.clear();
  sh.getRange('A1:B1').setValues([['Année', '']]);
  sh.getRange('B1').setFormula('=\'' + NOMS.DASH + '\'!B2');
  sh.getRange('C1').setValue('← suit le filtre du Dashboard').setFontStyle('italic').setFontColor('#5F6368');

  sh.getRange('A3:F4').setValues([
    ['', 'T1', 'T2', 'T3', 'T4', 'Année'],
    ['Période', 'janv.–mars', 'avr.–juin', 'juil.–sept.', 'oct.–déc.', ''],
  ]);
  const libelles = ['TPS perçue', 'TVQ perçue', 'CTI (TPS payée)', 'RTI (TVQ payée)', 'TPS nette', 'TVQ nette', 'À remettre', 'Échéance', 'État'];
  sh.getRange(5, 1, libelles.length, 1).setValues(libelles.map(function (l) { return [l]; }));

  const cols = ['B', 'C', 'D', 'E'];
  cols.forEach(function (c, i) {
    const q = i + 1;
    const f = formuleNette_('$B$1', q);
    sh.getRange(c + '5').setFormula('=' + f.tpsPercue);
    sh.getRange(c + '6').setFormula('=' + f.tvqPercue);
    sh.getRange(c + '7').setFormula('=' + f.cti);
    sh.getRange(c + '8').setFormula('=' + f.rti);
    sh.getRange(c + '9').setFormula('=' + c + '5-' + c + '7');
    sh.getRange(c + '10').setFormula('=' + c + '6-' + c + '8');
    sh.getRange(c + '11').setFormula('=' + c + '9+' + c + '10');
    sh.getRange(c + '12').setFormula('=EOMONTH(DATE($B$1,' + (q * 3) + ',1),DELAI_ECHEANCE_MOIS)');
    sh.getRange(c + '13').setFormula(
      '=IF(DATE($B$1,' + (q * 3 - 2) + ',1)>TODAY(),"À venir",' +
      'IF(DATE($B$1,' + (q * 3) + '+1,1)>TODAY(),"En cours",' +
      'IF(TODAY()<=' + c + '12,"À payer","Échéance passée")))');
  });
  for (let r = 5; r <= 11; r++) sh.getRange('F' + r).setFormula('=SUM(B' + r + ':E' + r + ')');

  // Trimestre en cours et précédent (indépendants du filtre d'année)
  const qc = 'ROUNDUP(MONTH(TODAY())/3,0)';
  const ac = 'YEAR(TODAY())';
  const qp = 'IF(' + qc + '=1,4,' + qc + '-1)';
  const ap = 'IF(' + qc + '=1,' + ac + '-1,' + ac + ')';
  const net = function (a, q) {
    const f = formuleNette_(a, q);
    return '=' + f.tpsPercue + '+' + f.tvqPercue + '-' + f.cti + '-' + f.rti;
  };
  sh.getRange('A15:A21').setValues([
    ['Trimestre en cours'], ['À mettre de côté (à ce jour)'], ['Échéance'], [''],
    ['Trimestre précédent'], ['Montant à remettre'], ['À payer au plus tard le'],
  ]);
  sh.getRange('B15').setFormula('="T"&' + qc + '&" "&' + ac);
  sh.getRange('B16').setFormula(net(ac, qc));
  sh.getRange('B17').setFormula('=EOMONTH(DATE(' + ac + ',' + qc + '*3,1),DELAI_ECHEANCE_MOIS)');
  sh.getRange('B19').setFormula('="T"&' + qp + '&" "&' + ap);
  sh.getRange('B20').setFormula(net(ap, qp));
  sh.getRange('B21').setFormula('=EOMONTH(DATE(' + ap + ',' + qp + '*3,1),DELAI_ECHEANCE_MOIS)');

  sh.getRange('A23').setValue(
    'Montant négatif = remboursement à demander. Calcul selon la méthode ordinaire (pas la méthode rapide). ' +
    'Les CTI/RTI tiennent compte du % admissible de la catégorie et du % d\'usage affaires.'
  ).setWrap(true).setFontStyle('italic').setFontColor('#5F6368');

  sh.getRange('B5:F11').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('B12:E12').setNumberFormat(FORMAT_DATE);
  sh.getRange('B16').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('B17').setNumberFormat(FORMAT_DATE);
  sh.getRange('B20').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('B21').setNumberFormat(FORMAT_DATE);
  sh.getRange('A1:A21').setFontWeight('bold');
  sh.getRange('A3:F3').setFontWeight('bold').setBackground(COULEUR_ENTETE);
  sh.getRange('A11:F11').setFontWeight('bold').setBackground('#FCE8E6');
  sh.getRange('A16:B16').setFontWeight('bold').setBackground('#E6F4EA');
  sh.getRange('A20:B20').setFontWeight('bold');
  sh.setColumnWidth(1, 170); sh.setColumnWidths(2, 5, 90);
  sh.setFrozenColumns(1);
}

// ---------------------------------------------------------------- Dashboard

function configurerDashboard_(ss) {
  const sh = ss.getSheetByName(NOMS.DASH);
  const anneeCourante = new Date().getFullYear();
  const anneePrecedente = Number(sh.getRange('B2').getValue()) || anneeCourante;
  sh.getCharts().forEach(function (c) { sh.removeChart(c); });
  sh.clear();
  sh.getRange('A:C').clearDataValidations();

  const D = '\'' + NOMS.DEPENSES + '\'';
  const R = '\'' + NOMS.REVENUS + '\'';
  const T = '\'' + NOMS.TAXES + '\'';

  sh.getRange('A1').setValue('Tableau de bord').setFontSize(14).setFontWeight('bold');
  sh.getRange('A2').setValue('Année ▼').setFontWeight('bold');
  const annees = [];
  for (let a = anneeCourante + 1; a >= 2020; a--) annees.push(String(a));
  sh.getRange('B2').setValue(anneePrecedente).setBackground('#FFF8E1').setFontWeight('bold')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(annees, true).build());

  const kpis = [
    ['Revenus (avant taxes)', '=SUMIFS(' + R + '!$D:$D,' + R + '!$K:$K,$B$2)', FORMAT_ARGENT],
    ['Dépenses (avant taxes)', '=SUMIFS(' + D + '!$D:$D,' + D + '!$T:$T,$B$2)', FORMAT_ARGENT],
    ['Dépenses déductibles', '=SUMIFS(' + D + '!$Q:$Q,' + D + '!$T:$T,$B$2)', FORMAT_ARGENT],
    ['Bénéfice net estimé', '=B4-B6', FORMAT_ARGENT],
    ['Taxes trim. en cours', '=' + T + '!B16', FORMAT_ARGENT],
    ['Taxes nettes (année)', '=' + T + '!F11', FORMAT_ARGENT],
    ['Factures à vérifier', '=COUNTIF(' + D + '!$I:$I,"' + STATUT.VERIFIER + '")', '0'],
    ['Usage auto (km)', '=IFERROR(VLOOKUP($B$2,KM_ANNEES,6,FALSE),"")', '0%'],
  ];
  kpis.forEach(function (k, i) {
    sh.getRange(4 + i, 1).setValue(k[0]);
    sh.getRange(4 + i, 2).setFormula(k[1]).setNumberFormat(k[2]).setFontWeight('bold');
  });
  sh.getRange('C8').setFormula('="échéance "&TEXT(' + T + '!B17,"yyyy-mm-dd")').setFontColor('#5F6368');
  sh.getRange('A7:B7').setBackground('#E6F4EA');
  sh.getRange('A8:B8').setBackground('#FCE8E6');

  // Entrées vs sorties par mois
  sh.getRange('A12').setValue('Entrées vs sorties par mois (avant taxes)').setFontWeight('bold');
  sh.getRange('A13:C13').setValues([['Mois', 'Entrées', 'Sorties']]).setFontWeight('bold').setBackground(COULEUR_ENTETE);
  const mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  mois.forEach(function (m, i) {
    const r = 14 + i;
    sh.getRange(r, 1).setValue(m);
    sh.getRange(r, 2).setFormula('=SUMIFS(' + R + '!$D:$D,' + R + '!$K:$K,$B$2,' + R + '!$L:$L,' + (i + 1) + ')');
    sh.getRange(r, 3).setFormula('=SUMIFS(' + D + '!$D:$D,' + D + '!$T:$T,$B$2,' + D + '!$V:$V,' + (i + 1) + ')');
  });
  sh.getRange('B14:C25').setNumberFormat('#,##0" $"');

  const graphique = sh.newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange('A13:C25'))
    .setNumHeaders(1)
    .setPosition(27, 1, 0, 0)
    .setOption('title', 'Entrées vs sorties')
    .setOption('legend', { position: 'bottom' })
    .setOption('colors', ['#1E8E3E', '#D93025'])
    .setOption('width', 380)
    .setOption('height', 300)
    .build();
  sh.insertChart(graphique);

  // Dépenses par catégorie
  sh.getRange('A44').setValue('Dépenses par catégorie').setFontWeight('bold');
  sh.getRange('A45').setFormula('=IFERROR(QUERY(' + D + '!A2:X,"select C, sum(G), sum(Q) where T = "&$B$2&" and C is not null ' +
    'group by C order by sum(Q) desc label C \'Catégorie\', sum(G) \'Total payé\', sum(Q) \'Déductible\'",0),"Aucune dépense")');
  sh.getRange('B46:C70').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('A45:C45').setFontWeight('bold').setBackground(COULEUR_ENTETE);

  // Résumé à déclarer
  sh.getRange('A72').setValue('À déclarer en dépenses (T2125 / TP-80-V)').setFontWeight('bold');
  sh.getRange('A73').setFormula('=IFERROR(QUERY(' + D + '!A2:X,"select W, X, sum(Q) where T = "&$B$2&" and Q > 0 ' +
    'group by W, X order by W label W \'Ligne T2125\', X \'Poste TP-80-V\', sum(Q) \'Montant\'",0),"Aucune dépense déductible")');
  sh.getRange('C74:C96').setNumberFormat(FORMAT_ARGENT);
  sh.getRange('A73:C73').setFontWeight('bold').setBackground(COULEUR_ENTETE);
  sh.getRange('A97').setValue('Total déductible').setFontWeight('bold');
  sh.getRange('C97').setFormula('=B6').setNumberFormat(FORMAT_ARGENT).setFontWeight('bold');

  sh.getRange('A99').setValue('Texte prêt à copier (touchez la cellule ci-dessous, puis Copier)').setFontWeight('bold');
  sh.getRange('A100').setFormula('=TEXTJOIN(CHAR(10),TRUE,' +
    '"Année "&$B$2,' +
    '"Revenus bruts (avant taxes) : "&FIXED(B4,2)&" $",' +
    'ARRAYFORMULA(IF(ISNUMBER(C74:C96),A74:A96&" – "&B74:B96&" : "&FIXED(C74:C96,2)&" $","")),' +
    '"Total des dépenses déductibles : "&FIXED(B6,2)&" $",' +
    '"Revenu net estimé : "&FIXED(B7,2)&" $",' +
    '"Équipement : déduction pour amortissement (DPA) à calculer séparément.")')
    .setWrap(true).setVerticalAlignment('top').setBackground('#F8F9FA');

  sh.setColumnWidth(1, 170);
  sh.setColumnWidth(2, 105);
  sh.setColumnWidth(3, 105);
  sh.getRange('A:A').setWrap(true);
  sh.setFrozenRows(2);
}

// ======================================================== Config.gs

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

// ======================================================== Logique.gs

/**
 * Fonctions pures (sans appel aux services Google) : validation des extractions,
 * dates, arrondis. Testées localement avec Node (voir tests/).
 */

function arrondir2_(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** Convertit un nombre saisi (« 12,50 », « 12.50 $ », 12.5) en nombre, ou null. */
function versNombre_(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = String(v).replace(/\s|\$| /g, '').replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d+$/.test(s)) return null;
  return Number(s);
}

/** « 2026-03-15 » -> Date locale (minuit), ou null si invalide. */
function parseDateIso_(s) {
  if (s instanceof Date) return isNaN(s.getTime()) ? null : s;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const a = Number(m[1]), mo = Number(m[2]), j = Number(m[3]);
  const d = new Date(a, mo - 1, j);
  if (d.getFullYear() !== a || d.getMonth() !== mo - 1 || d.getDate() !== j) return null;
  return d;
}

function trimestreDe_(date) {
  return Math.floor(date.getMonth() / 3) + 1;
}

function deuxChiffres_(n) {
  return (n < 10 ? '0' : '') + n;
}

function aaaaMm_(date) {
  return date.getFullYear() + '-' + deuxChiffres_(date.getMonth() + 1);
}

function aaaaMmJj_(date) {
  return aaaaMm_(date) + '-' + deuxChiffres_(date.getDate());
}

/** Nom de fichier lisible : « 2026-03-15 Bureau en Gros 45.20$.jpg ». */
function nomFichierFacture_(date, fournisseur, total, extension) {
  const f = String(fournisseur || 'Inconnu').replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const t = total ? ' ' + arrondir2_(total).toFixed(2) + '$' : '';
  return (date ? aaaaMmJj_(date) : 'sans-date') + ' ' + f + t + (extension ? '.' + extension : '');
}

/**
 * Normalise la réponse brute de Claude (types, arrondis, catégorie connue).
 * @param {Object} brut  Objet JSON renvoyé par Claude.
 * @param {Object} p     Paramètres ({categories:[{nom,...}], categorieDefaut}).
 */
function normaliserExtraction_(brut, p) {
  const noms = p.categories.map(function (c) { return c.nom; });
  const ex = {
    est_facture: brut.est_facture !== false,
    date: String(brut.date || '').trim(),
    fournisseur: String(brut.fournisseur || '').trim(),
    sous_total: arrondir2_(versNombre_(brut.sous_total) || 0),
    tps: arrondir2_(versNombre_(brut.tps) || 0),
    tvq: arrondir2_(versNombre_(brut.tvq) || 0),
    total: arrondir2_(versNombre_(brut.total) || 0),
    devise: String(brut.devise || 'CAD').trim().toUpperCase() || 'CAD',
    categorie: String(brut.categorie || '').trim(),
    numeros_taxes: String(brut.numeros_taxes || '').trim(),
    confiance: Math.max(0, Math.min(1, versNombre_(brut.confiance) === null ? 0 : versNombre_(brut.confiance))),
    remarques: String(brut.remarques || '').trim(),
    categorie_inconnue: false,
  };
  if (noms.indexOf(ex.categorie) === -1) {
    ex.categorie_inconnue = true;
    ex.categorie = noms.indexOf(p.categorieDefaut) !== -1 ? p.categorieDefaut : (noms[0] || '');
  }
  return ex;
}

/**
 * Décide si une dépense est « OK » ou « À vérifier ».
 * @return {{statut:string, raisons:string[], infos:string[]}}
 */
function evaluerExtraction_(ex, p, maintenant) {
  const raisons = [];
  const infos = [];
  maintenant = maintenant || new Date();

  if (!ex.est_facture) raisons.push('Ne semble pas être une facture ou un reçu');
  const d = parseDateIso_(ex.date);
  if (!d) raisons.push('Date illisible');
  else if (d.getTime() > maintenant.getTime() + 2 * 86400000) raisons.push('Date dans le futur');
  else if (maintenant.getFullYear() - d.getFullYear() > 2) raisons.push('Date de plus de 2 ans');
  if (!ex.fournisseur) raisons.push('Fournisseur manquant');
  if (!(ex.total > 0)) raisons.push('Total manquant ou nul');

  const ecart = arrondir2_(ex.sous_total + ex.tps + ex.tvq - ex.total);
  if (Math.abs(ecart) > p.tolerance) {
    raisons.push('Total ≠ sous-total + taxes (écart ' + ecart.toFixed(2) + ' $)');
  }
  if (ex.devise !== 'CAD') raisons.push('Devise ' + ex.devise + ' : convertir en $ CA');
  if (ex.confiance < p.seuilConfiance) {
    raisons.push('Lecture incertaine (confiance ' + Math.round(ex.confiance * 100) + ' %)');
  }
  if (ex.categorie_inconnue) raisons.push('Catégorie à confirmer');

  // Informations non bloquantes
  if (ex.sous_total > 0 && ex.tps > 0) {
    const attendu = ex.sous_total * p.tauxTps;
    if (Math.abs(ex.tps - attendu) > Math.max(0.05, attendu * 0.1)) {
      infos.push('TPS différente de ' + (p.tauxTps * 100) + ' % du sous-total (articles non taxables ou TVH ?)');
    }
  }
  if (ex.tps > 0 && ex.total >= 30 && !ex.numeros_taxes) {
    infos.push('N° de TPS du fournisseur absent (requis pour réclamer le CTI à partir de 30 $)');
  }

  return { statut: raisons.length ? STATUT.VERIFIER : STATUT.OK, raisons: raisons, infos: infos };
}

function categorieParNom_(p, nom) {
  for (let i = 0; i < p.categories.length; i++) if (p.categories[i].nom === nom) return p.categories[i];
  return null;
}

/**
 * Si chaque facture doit être confirmée, une facture sans problème passe quand même « À vérifier ».
 * @return {{statut:string, raisons:string[], infos:string[]}}
 */
function appliquerConfirmation_(ev, p) {
  if (ev.statut === STATUT.OK && p.confirmerChaque) {
    return { statut: STATUT.VERIFIER, raisons: ['À confirmer (catégorie proposée par l\'IA)'], infos: ev.infos };
  }
  return ev;
}

/** Extrait l'ID d'un dossier Drive d'un lien ou d'un ID brut, sinon null (c'est un nom). */
function idDossierDrive_(valeur) {
  const s = String(valeur || '').trim();
  const m = /\/folders\/([A-Za-z0-9_-]{10,})/.exec(s) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(s);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{25,}$/.test(s) ? s : null;
}

/** Écart total vs sous-total + taxes, pour une correction manuelle. */
function ecartMontants_(sousTotal, tps, tvq, total) {
  return arrondir2_((sousTotal || 0) + (tps || 0) + (tvq || 0) - (total || 0));
}

// ---------------------------------------------------------------- Agrégats (Dashboard de l'app)

/**
 * Calcule CTI, RTI et montant déductible d'une dépense (mêmes règles que les
 * formules de l'onglet Dépenses).
 * @param {{tps:number,tvq:number,total:number,usage:number}} d
 * @param {{pctDeductible:number,pctCti:number}|null} cat
 */
function calculerDepense_(d, cat) {
  const pctDed = cat ? cat.pctDeductible : 1;
  const pctCti = cat ? cat.pctCti : 1;
  const usage = (d.usage === '' || d.usage === null || d.usage === undefined) ? 1 : Number(d.usage);
  const cti = arrondir2_((Number(d.tps) || 0) * pctCti * usage);
  const rti = arrondir2_((Number(d.tvq) || 0) * pctCti * usage);
  const deductible = arrondir2_(((Number(d.total) || 0) * usage - cti - rti) * pctDed);
  return { cti: cti, rti: rti, deductible: deductible };
}

function estDate_(v) {
  return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime());
}

/** TPS/TVQ perçues sur un revenu selon l'option de taxes. */
function taxesRevenu_(montant, option, p) {
  const m = Number(montant) || 0;
  const tps = option === 'Aucune' ? 0 : arrondir2_(m * p.tauxTps);
  const tvq = (!option || option === 'TPS+TVQ') ? arrondir2_(m * p.tauxTvq) : 0;
  return { tps: tps, tvq: tvq };
}

// ---------------------------------------------------------------- Kilométrage

/** Km comptés pour un trajet (doublés si aller-retour). */
function kmComptes_(km, allerRetour) {
  const n = Number(km) || 0;
  return allerRetour === true || allerRetour === 'Oui' ? n * 2 : n;
}

/**
 * % d'usage affaires du véhicule pour l'année, ou null si l'odomètre est incomplet.
 * Plafonné à 100 %.
 */
function pctUsageVehicule_(kmAffaires, odoDebut, odoFin) {
  const debut = versNombre_(odoDebut), fin = versNombre_(odoFin);
  if (debut === null || fin === null || fin <= debut) return null;
  return Math.min(1, Math.round(((Number(kmAffaires) || 0) / (fin - debut)) * 10000) / 10000);
}

/**
 * Agrège une année : totaux, mois, catégories, taxes par trimestre.
 * @param {Array<{date:Date,categorie:string,sousTotal:number,tps:number,tvq:number,total:number,usage:number}>} depenses
 * @param {Array<{date:Date,montant:number,taxes:string}>} revenus
 */
function agregerAnnee_(depenses, revenus, p, annee, pctVehicule) {
  const mois = [];
  for (let i = 0; i < 12; i++) mois.push({ entrees: 0, sorties: 0 });
  const trimestres = [1, 2, 3, 4].map(function (q) { return { q: q, percues: 0, payees: 0 }; });
  const cats = {};
  const catsMois = [];
  for (let i = 0; i < 12; i++) catsMois.push({});
  const r = { revenus: 0, depenses: 0, deductible: 0, tpsPercue: 0, tvqPercue: 0, cti: 0, rti: 0 };

  revenus.forEach(function (v) {
    if (!estDate_(v.date) || v.date.getFullYear() !== annee) return;
    const t = taxesRevenu_(v.montant, v.taxes, p);
    const m = Number(v.montant) || 0;
    r.revenus += m; r.tpsPercue += t.tps; r.tvqPercue += t.tvq;
    mois[v.date.getMonth()].entrees += m;
    trimestres[trimestreDe_(v.date) - 1].percues += t.tps + t.tvq;
  });

  depenses.forEach(function (d) {
    if (!estDate_(d.date) || d.date.getFullYear() !== annee) return;
    const cat = categorieParNom_(p, d.categorie);
    const vehicule = p.categorieVehicule && d.categorie === p.categorieVehicule && typeof pctVehicule === 'number';
    const c = calculerDepense_(vehicule ? Object.assign({}, d, { usage: pctVehicule }) : d, cat);
    const st = Number(d.sousTotal) || 0;
    r.depenses += st; r.deductible += c.deductible; r.cti += c.cti; r.rti += c.rti;
    mois[d.date.getMonth()].sorties += st;
    trimestres[trimestreDe_(d.date) - 1].payees += c.cti + c.rti;
    const nom = d.categorie || 'Sans catégorie';
    if (!cats[nom]) cats[nom] = { nom: nom, total: 0, deductible: 0, t2125: cat ? cat.t2125 : '' };
    cats[nom].total += Number(d.total) || 0;
    cats[nom].deductible += c.deductible;
    const cm = catsMois[d.date.getMonth()];
    if (!cm[nom]) cm[nom] = { nom: nom, total: 0, deductible: 0, t2125: cat ? cat.t2125 : '' };
    cm[nom].total += Number(d.total) || 0;
    cm[nom].deductible += c.deductible;
  });

  Object.keys(r).forEach(function (k) { r[k] = arrondir2_(r[k]); });
  mois.forEach(function (m) { m.entrees = arrondir2_(m.entrees); m.sorties = arrondir2_(m.sorties); });
  trimestres.forEach(function (t) { t.net = arrondir2_(t.percues - t.payees); t.percues = arrondir2_(t.percues); t.payees = arrondir2_(t.payees); });
  const listeCats = function (o) {
    return Object.keys(o).map(function (k) {
      return { nom: o[k].nom, total: arrondir2_(o[k].total), deductible: arrondir2_(o[k].deductible), t2125: o[k].t2125 };
    }).sort(function (a, b) { return b.total - a.total; });
  };
  const categories = listeCats(cats);
  const categoriesMois = catsMois.map(listeCats);

  r.net = arrondir2_(r.tpsPercue + r.tvqPercue - r.cti - r.rti);
  r.benefice = arrondir2_(r.revenus - r.deductible);
  return { annee: annee, totaux: r, mois: mois, trimestres: trimestres, categories: categories, categoriesMois: categoriesMois };
}

// ---------------------------------------------------------------- Dépenses habituelles (moyenne mensuelle)

/** Seuil minimal sous lequel une dépense n'est jamais « inhabituelle » ($ avant taxes). */
const SEUIL_INHABITUEL_MIN = 500;

/** Quantile (interpolation linéaire) d'un tableau trié. */
function quantile_(tri, q) {
  if (!tri.length) return 0;
  const pos = (tri.length - 1) * q, i = Math.floor(pos), f = pos - i;
  return tri[i] + (i + 1 < tri.length ? (tri[i + 1] - tri[i]) * f : 0);
}

/**
 * Moyenne mensuelle des dépenses habituelles (avant taxes), grosses dépenses inhabituelles exclues.
 * Inhabituelle = équipement amorti (ligne T2125 9936), ou montant au-dessus de
 * max(500 $, Q3 + 3 × écart interquartile) des dépenses de l'année (règle appliquée dès 8 dépenses).
 * Mois comptés : du premier mois avec une dépense jusqu'au dernier mois complet
 * (le mois en cours seulement s'il n'y a encore aucun mois complet).
 * @return {null|{moyenne:number, moyenneTout:number, nbMois:number, moisDebut:number, moisFin:number,
 *   seuil:number|null, totalHabituel:number, totalExclu:number, exclues:Array}}
 */
function depensesHabituelles_(depenses, p, annee, maintenant) {
  maintenant = maintenant || new Date();
  const anneeCourante = maintenant.getFullYear();
  if (annee > anneeCourante) return null;
  const items = depenses.filter(function (d) {
    return estDate_(d.date) && d.date.getFullYear() === annee && (Number(d.sousTotal) || 0) > 0;
  });
  if (!items.length) return null;

  const moisDebut = Math.min.apply(null, items.map(function (d) { return d.date.getMonth(); }));
  const moisFin = annee < anneeCourante ? 11 : Math.max(moisDebut, maintenant.getMonth() - 1);
  const periode = items.filter(function (d) { const m = d.date.getMonth(); return m >= moisDebut && m <= moisFin; });
  if (!periode.length) return null;

  const tri = periode.map(function (d) { return Number(d.sousTotal); }).sort(function (a, b) { return a - b; });
  let seuil = null;
  if (tri.length >= 8) {
    const q1 = quantile_(tri, 0.25), q3 = quantile_(tri, 0.75);
    seuil = arrondir2_(Math.max(SEUIL_INHABITUEL_MIN, q3 + 3 * (q3 - q1)));
  }
  let totalHabituel = 0, totalExclu = 0;
  const exclues = [];
  periode.forEach(function (d) {
    const montant = Number(d.sousTotal);
    const cat = categorieParNom_(p, d.categorie);
    const equipement = !!cat && Number(cat.t2125) === 9936;
    if (equipement || (seuil !== null && montant > seuil)) {
      totalExclu += montant;
      exclues.push({ date: aaaaMmJj_(d.date), fournisseur: d.fournisseur || '', categorie: d.categorie || '',
        montant: arrondir2_(montant), raison: equipement ? 'equipement' : 'montant' });
    } else {
      totalHabituel += montant;
    }
  });
  exclues.sort(function (a, b) { return b.montant - a.montant; });
  const nbMois = moisFin - moisDebut + 1;
  return {
    moyenne: arrondir2_(totalHabituel / nbMois),
    moyenneTout: arrondir2_((totalHabituel + totalExclu) / nbMois),
    nbMois: nbMois, moisDebut: moisDebut, moisFin: moisFin, seuil: seuil,
    totalHabituel: arrondir2_(totalHabituel), totalExclu: arrondir2_(totalExclu), exclues: exclues,
  };
}

// ---------------------------------------------------------------- Estimation de l'impôt (Québec + fédéral)

/** Impôt progressif : paliers = seuils croissants, taux = un de plus que de seuils. */
function impotParPaliers_(revenu, paliers, taux) {
  let total = 0;
  let bas = 0;
  for (let i = 0; i < taux.length; i++) {
    const haut = i < paliers.length ? paliers[i] : Infinity;
    if (revenu > bas) total += (Math.min(revenu, haut) - bas) * taux[i];
    bas = haut;
  }
  return total;
}

/**
 * Estimation de l'impôt d'un travailleur autonome au Québec, à partir du revenu net d'entreprise.
 * Simplifications : aucun autre revenu ni crédit que le montant personnel de base et les
 * cotisations RRQ/RQAP ; pas de DPA ; pas d'acomptes déjà versés.
 * @param {number} revenuNet  Revenus − dépenses déductibles.
 * @param {Object} f          Paramètres fiscaux (lireParams_().fiscal).
 * @param {number=} reductionImposable  Déduction supplémentaire (ex. REER), qui ne change pas les cotisations.
 */
function calculerImpots_(revenuNet, f, reductionImposable) {
  const r = Math.max(0, Number(revenuNet) || 0);
  const gainsCotisables = Math.max(0, Math.min(r, f.rrqMga) - f.rrqExemption);
  const rrqBase = gainsCotisables * f.rrqTauxBase;
  const rrqSupp1 = gainsCotisables * f.rrqTauxSupp1;
  const rrqSupp2 = Math.max(0, Math.min(r, f.rrqMsga) - f.rrqMga) * f.rrqTauxSupp2;
  const rrq = rrqBase + rrqSupp1 + rrqSupp2;
  const rqap = Math.min(r, f.rqapMax) * f.rqapTaux;

  // Part « employeur » et cotisations supplémentaires : déduites du revenu.
  // Part « employé » de base : crédit d'impôt au taux le plus bas.
  const deductionCotisations = rrqBase / 2 + rrqSupp1 + rrqSupp2 + rqap / 2;
  const creditCotisations = rrqBase / 2 + rqap / 2;
  const imposable = Math.max(0, r - deductionCotisations - (reductionImposable || 0));

  const fedBase = Math.max(0, impotParPaliers_(imposable, f.fedPaliers, f.fedTaux) - (f.fedMontantPersonnel + creditCotisations) * f.fedTaux[0]);
  const federal = fedBase * (1 - f.abattementQc);
  const quebec = Math.max(0, impotParPaliers_(imposable, f.qcPaliers, f.qcTaux) - (f.qcMontantPersonnel + creditCotisations) * f.qcTaux[0]);
  const fss = r * (f.fssTaux || 0);

  // Total = somme des parties arrondies, pour que les montants affichés s'additionnent exactement.
  const p = { federal: arrondir2_(federal), quebec: arrondir2_(quebec), fss: arrondir2_(fss), rrq: arrondir2_(rrq), rqap: arrondir2_(rqap) };
  const impots = arrondir2_(p.federal + p.quebec + p.fss);
  return {
    revenuNet: arrondir2_(r), imposable: arrondir2_(imposable),
    federal: p.federal, quebec: p.quebec, fss: p.fss, rrq: p.rrq, rqap: p.rqap,
    impots: impots, total: arrondir2_(impots + p.rrq + p.rqap),
  };
}

/**
 * Estimation complète pour le Dashboard : montants, taux marginal, effet d'une dépense ou d'un REER,
 * distance au palier inférieur.
 * @param {number} revenuNet
 * @param {number} revenusBruts  Revenus avant taxes (pour le % à mettre de côté).
 */
function estimerImpots_(revenuNet, revenusBruts, f, versements) {
  const v = versements || { reer: 0, acompteFed: 0, acompteQc: 0 };
  const reer = Math.max(0, Number(v.reer) || 0);
  const e = calculerImpots_(revenuNet, f, reer);
  const total = function (rn, plusReer) { return calculerImpots_(rn, f, reer + (plusReer || 0)).total; };
  const r = e.revenuNet;

  // Taux marginal combiné (impôts + cotisations) sur les 100 prochains dollars.
  const marginal = (total(r + 100) - e.total) / 100;
  const economieDepense1000 = arrondir2_(e.total - total(Math.max(0, r - 1000)));
  const economieReer1000 = arrondir2_(e.total - total(r, Math.min(1000, e.imposable)));

  // Ce qui est dû à chaque gouvernement, moins les acomptes déjà versés.
  // Revenu Québec perçoit l'impôt du Québec, le RRQ, le RQAP et le FSS ; l'ARC, l'impôt fédéral.
  const duFed = e.federal;
  const duQc = e.quebec + e.rrq + e.rqap + e.fss;
  const acompteFed = Math.max(0, Number(v.acompteFed) || 0);
  const acompteQc = Math.max(0, Number(v.acompteQc) || 0);
  e.versements = {
    reer: arrondir2_(reer),
    acompteFed: arrondir2_(acompteFed),
    acompteQc: arrondir2_(acompteQc),
    resteFed: arrondir2_(duFed - acompteFed),
    resteQc: arrondir2_(duQc - acompteQc),
    reste: arrondir2_(duFed + duQc - acompteFed - acompteQc),
  };

  // Palier inférieur le plus proche (fédéral ou Québec) sous le revenu imposable.
  const seuils = f.fedPaliers.concat(f.qcPaliers).filter(function (s) { return s < e.imposable; });
  let palier = null;
  if (seuils.length) {
    const seuil = Math.max.apply(null, seuils);
    palier = { seuil: seuil, ecart: arrondir2_(e.imposable - seuil) };
  }

  e.tauxMarginal = Math.round(marginal * 1000) / 1000;
  e.tauxMoyen = r > 0 ? Math.round((e.total / r) * 1000) / 1000 : 0;
  e.pctAMettreDeCote = revenusBruts > 0 ? Math.round((e.total / revenusBruts) * 1000) / 1000 : 0;
  e.economieDepense1000 = economieDepense1000;
  e.economieReer1000 = economieReer1000;
  e.palier = palier;
  e.acomptesProbables = e.quebec + e.rrq + e.rqap > 1800 || e.federal > 1800;
  return e;
}

// ======================================================== Commun.gs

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

// ======================================================== Claude.gs

/**
 * Lecture des factures avec l'API Claude (vision + sorties structurées).
 * La clé API est lue dans les propriétés du script (ANTHROPIC_API_KEY).
 */

const URL_API_CLAUDE = 'https://api.anthropic.com/v1/messages';
const TYPES_IMAGE_CLAUDE = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const TAILLE_MAX_IMAGE = 3.5 * 1024 * 1024; // au-delà, on demande une version réduite à Drive
const TAILLE_MAX_PDF = 30 * 1024 * 1024;

function cleApi_() {
  const cle = props_().getProperty(PROP.CLE_API);
  if (!cle) {
    const e = new Error('Clé API Claude absente. Menu Valmo Balance › Définir la clé API Claude, ou propriété de script ANTHROPIC_API_KEY.');
    e.code = 'CLE_MANQUANTE';
    throw e;
  }
  return cle;
}

function estTypeSupporte_(mime) {
  return mime === 'application/pdf' || mime.indexOf('image/') === 0;
}

/** Bloc de contenu (image ou PDF) à envoyer à Claude pour un fichier Drive. */
function blocContenu_(fichier) {
  const mime = fichier.getMimeType();
  if (mime === 'application/pdf') {
    const blob = fichier.getBlob();
    if (blob.getBytes().length > TAILLE_MAX_PDF) throw new Error('PDF trop volumineux (max. 30 Mo)');
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: Utilities.base64Encode(blob.getBytes()) } };
  }
  let blob = fichier.getBlob();
  if (TYPES_IMAGE_CLAUDE.indexOf(mime) === -1 || blob.getBytes().length > TAILLE_MAX_IMAGE) {
    // HEIC, TIFF, photo très lourde… : Drive fournit une version JPEG/PNG réduite.
    blob = vignetteDrive_(fichier.getId(), 2000);
  }
  let type = blob.getContentType();
  if (TYPES_IMAGE_CLAUDE.indexOf(type) === -1) type = 'image/jpeg';
  return { type: 'image', source: { type: 'base64', media_type: type, data: Utilities.base64Encode(blob.getBytes()) } };
}

function vignetteDrive_(fichierId, taille) {
  const auth = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const meta = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + fichierId + '?fields=thumbnailLink', { headers: auth, muteHttpExceptions: true });
  const lien = meta.getResponseCode() === 200 ? JSON.parse(meta.getContentText()).thumbnailLink : null;
  if (!lien) throw new Error('Aperçu Drive pas encore disponible pour ce format, nouvel essai plus tard');
  const rep = UrlFetchApp.fetch(lien.replace(/=s\d+$/, '=s' + taille), { headers: auth, muteHttpExceptions: true });
  if (rep.getResponseCode() !== 200) throw new Error('Téléchargement de l\'aperçu Drive impossible (' + rep.getResponseCode() + ')');
  return rep.getBlob();
}

function schemaExtraction_(p) {
  return {
    type: 'object',
    properties: {
      est_facture: { type: 'boolean', description: 'true si le document est une facture ou un reçu d\'achat' },
      date: { type: 'string', description: 'Date de la facture au format AAAA-MM-JJ, ou chaîne vide si illisible' },
      fournisseur: { type: 'string', description: 'Nom commercial du fournisseur' },
      sous_total: { type: 'number', description: 'Montant avant TPS/TVQ (inclut pourboire et frais non taxables)' },
      tps: { type: 'number', description: 'TPS (ou TVH) payée, 0 si aucune' },
      tvq: { type: 'number', description: 'TVQ payée, 0 si aucune' },
      total: { type: 'number', description: 'Total payé' },
      devise: { type: 'string', description: 'Code ISO de la devise, ex. CAD, USD, EUR' },
      categorie: { type: 'string', enum: p.categories.map(function (c) { return c.nom; }) },
      numeros_taxes: { type: 'string', description: 'Numéros de TPS/TVH et de TVQ du fournisseur s\'ils sont imprimés, sinon chaîne vide' },
      confiance: { type: 'number', description: 'Confiance globale dans la lecture, de 0 à 1' },
      remarques: { type: 'string', description: 'Courte note en français sur toute ambiguïté, sinon chaîne vide' },
    },
    required: ['est_facture', 'date', 'fournisseur', 'sous_total', 'tps', 'tvq', 'total', 'devise', 'categorie', 'numeros_taxes', 'confiance', 'remarques'],
    additionalProperties: false,
  };
}

function consigneSysteme_(p) {
  const pct = function (x) { return (Math.round(x * 100000) / 1000) + ' %'; };
  const cats = p.categories.map(function (c) { return '- ' + c.nom + (c.indice ? ' : ' + c.indice : ''); }).join('\n');
  return [
    'Tu lis des factures et reçus d\'achat pour un travailleur autonome au Québec inscrit à la TPS et à la TVQ.',
    'Extrais les champs demandés à partir de l\'image ou du PDF. Rapporte les montants tels qu\'imprimés, en nombres avec un point décimal.',
    '',
    'Règles :',
    '- sous_total = montant avant TPS/TVQ. Inclus le pourboire et les frais non taxables dans sous_total pour que sous_total + tps + tvq = total, et signale-le dans remarques.',
    '- Taux en vigueur : TPS ' + pct(p.tauxTps) + ', TVQ ' + pct(p.tauxTvq) + '.',
    '- Si la facture indique « taxes incluses » sans les détailler, calcule TPS et TVQ à partir du total avec ces taux, mets confiance à 0.6 au plus et explique-le dans remarques.',
    '- TVH d\'une autre province : mets-la dans tps et tvq = 0, et précise-le dans remarques.',
    '- Facture en devise étrangère : rapporte les montants dans cette devise et indique le code dans devise.',
    '- Plusieurs reçus sur une même image : lis le principal et signale-le dans remarques avec une confiance faible.',
    '- La date doit être au format AAAA-MM-JJ. En cas d\'ambiguïté jour/mois, privilégie le format québécois (AAAA-MM-JJ ou JJ/MM/AAAA) et baisse la confiance.',
    '- Abaisse confiance si un montant est flou, coupé ou deviné.',
    '',
    'Choisis la catégorie la plus juste parmi :',
    cats,
  ].join('\n');
}

/**
 * Envoie un fichier Drive à Claude et renvoie l'extraction normalisée.
 */
function extraireFacture_(fichier, p) {
  const cle = cleApi_();
  const bloc = blocContenu_(fichier);
  const corps = {
    model: p.modele,
    max_tokens: 16000,
    system: consigneSysteme_(p),
    output_config: {
      effort: p.effort,
      format: { type: 'json_schema', schema: schemaExtraction_(p) },
    },
    // Si le modèle principal décline la demande, l'API la relance sur un modèle de repli.
    fallbacks: 'default',
    messages: [{
      role: 'user',
      content: [bloc, { type: 'text', text: 'Fichier : ' + fichier.getName() + '\nExtrais les informations de cette facture.' }],
    }],
  };
  const reponse = appelerClaude_(cle, corps);

  if (reponse.stop_reason === 'refusal') throw new Error('Lecture refusée par le modèle');
  if (reponse.stop_reason === 'max_tokens') throw new Error('Réponse tronquée (max_tokens)');
  const texte = (reponse.content || [])
    .filter(function (b) { return b.type === 'text'; })
    .map(function (b) { return b.text; })
    .join('');
  let brut;
  try {
    brut = JSON.parse(texte);
  } catch (e) {
    throw new Error('Réponse illisible du modèle');
  }
  return normaliserExtraction_(brut, p);
}

/** POST /v1/messages avec nouvelles tentatives sur 429/5xx. */
function appelerClaude_(cle, corps) {
  let avecRepli = true;
  for (let essai = 0; essai < 4; essai++) {
    const charge = JSON.parse(JSON.stringify(corps));
    const entetes = { 'x-api-key': cle, 'anthropic-version': '2023-06-01' };
    if (avecRepli) entetes['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    else delete charge.fallbacks;

    const rep = UrlFetchApp.fetch(URL_API_CLAUDE, {
      method: 'post',
      contentType: 'application/json',
      headers: entetes,
      payload: JSON.stringify(charge),
      muteHttpExceptions: true,
    });
    const code = rep.getResponseCode();
    const texte = rep.getContentText();
    if (code === 200) return JSON.parse(texte);

    if (code === 400 && avecRepli && /fallback/i.test(texte)) {
      // Modèle choisi sans repli serveur (ex. Haiku) : on réessaie sans.
      avecRepli = false;
      continue;
    }
    if (code === 401 || code === 403) throw new Error('Clé API Claude refusée (' + code + ')');
    if (code === 429 || code >= 500) {
      Utilities.sleep(2000 * Math.pow(2, essai));
      continue;
    }
    let msg = texte;
    try { msg = JSON.parse(texte).error.message; } catch (e) { /* texte brut */ }
    throw new Error('API Claude ' + code + ' : ' + String(msg).slice(0, 300));
  }
  throw new Error('API Claude indisponible, nouvel essai au prochain passage');
}

/** Vérifie la clé API avec une requête minimale. */
function testerCleApi() {
  const p = lireParams_();
  const rep = appelerClaude_(cleApi_(), {
    model: p.modele,
    max_tokens: 2000,
    output_config: { effort: 'low' },
    fallbacks: 'default',
    messages: [{ role: 'user', content: 'Réponds seulement : OK' }],
  });
  const texte = (rep.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  const msg = 'Connexion à Claude réussie (' + rep.model + ') : ' + texte;
  console.log(msg);
  return msg;
}

// ======================================================== Traitement.gs

/**
 * Traitement des factures déposées dans « Factures à traiter ».
 * Appelé par le déclencheur (aux 5 min), par le menu, ou par l'app web après un envoi.
 */

const DUREE_MAX_MS = 4.5 * 60 * 1000; // limite Apps Script : 6 min par exécution

/** Point d'entrée du déclencheur. */
function traiterNouvellesFactures() {
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(2000)) return; // une autre exécution est en cours
  const debut = Date.now();
  let n = 0;
  try {
    const it = dossierATraiter_().getFiles();
    while (it.hasNext() && Date.now() - debut < DUREE_MAX_MS) {
      const fichier = it.next();
      try {
        traiterUnFichier_(fichier);
        n++;
      } catch (e) {
        console.error('Échec pour « ' + fichier.getName() + ' » : ' + e.message);
        if (e.code === 'CLE_MANQUANTE') break;
      }
    }
  } finally {
    verrou.releaseLock();
  }
  return n;
}

/**
 * Traite un fichier : extraction, écriture dans Dépenses, renommage, classement.
 * Lève une erreur si l'extraction a échoué et doit être retentée plus tard.
 * @return {{statut:string, raisons:string[], ligne:number, depense:Object}}
 */
function traiterUnFichier_(fichier) {
  const p = lireParams_();
  const sh = feuille_(NOMS.DEPENSES);
  const id = fichier.getId();

  // Déjà inscrit (ex. classement interrompu) : on termine le classement.
  const existante = ligneParFichierId_(sh, id);
  if (existante) {
    const d = sh.getRange(existante, COL_DEP.DATE).getValue();
    fichier.moveTo(sousDossierMois_(d instanceof Date ? d : new Date()));
    return resultatLigne_(sh, existante);
  }

  const mime = fichier.getMimeType();
  let ex = null;
  let erreur = '';
  if (mime.indexOf('application/vnd.google-apps') === 0) {
    erreur = 'Document Google (pas une image ni un PDF)';
  } else if (!estTypeSupporte_(mime)) {
    erreur = 'Format non supporté (' + mime + ')';
  } else {
    try {
      ex = extraireFacture_(fichier, p);
      props_().deleteProperty('essais_' + id);
    } catch (e) {
      if (e.code === 'CLE_MANQUANTE') throw e;
      const essais = Number(props_().getProperty('essais_' + id) || 0) + 1;
      props_().setProperty('essais_' + id, String(essais));
      if (essais < MAX_ESSAIS) throw e; // on réessaiera au prochain passage
      props_().deleteProperty('essais_' + id);
      erreur = 'Lecture automatique impossible : ' + e.message;
    }
  }

  const ev = ex ? appliquerConfirmation_(evaluerExtraction_(ex, p), p) : { statut: STATUT.VERIFIER, raisons: [erreur], infos: [] };
  const date = ex ? parseDateIso_(ex.date) : null;
  const cat = ex ? categorieParNom_(p, ex.categorie) : null;

  // Renommage lisible + classement dans Factures traitées/AAAA-MM
  const extension = (fichier.getName().match(/\.([a-z0-9]{2,5})$/i) || [])[1] || '';
  if (ex) fichier.setName(nomFichierFacture_(date, ex.fournisseur, ex.total, extension));

  const remarques = ev.raisons.concat(ev.infos);
  if (ex && ex.remarques) remarques.push('Lecture : ' + ex.remarques);

  const ligne = new Array(NB_COL_SAISIE_DEP).fill('');
  ligne[COL_DEP.DATE - 1] = date || '';
  ligne[COL_DEP.FOURNISSEUR - 1] = ex ? ex.fournisseur : fichier.getName();
  ligne[COL_DEP.CATEGORIE - 1] = ex ? ex.categorie : '';
  ligne[COL_DEP.SOUS_TOTAL - 1] = ex ? ex.sous_total : '';
  ligne[COL_DEP.TPS - 1] = ex ? ex.tps : '';
  ligne[COL_DEP.TVQ - 1] = ex ? ex.tvq : '';
  ligne[COL_DEP.TOTAL - 1] = ex ? ex.total : '';
  ligne[COL_DEP.USAGE - 1] = cat ? cat.usageDefaut : 1;
  ligne[COL_DEP.STATUT - 1] = ev.statut;
  ligne[COL_DEP.REMARQUES - 1] = remarques.join(' • ');
  ligne[COL_DEP.NUMEROS - 1] = ex ? ex.numeros_taxes : '';
  ligne[COL_DEP.LIEN - 1] = '=HYPERLINK("' + fichier.getUrl() + '","Voir")';
  ligne[COL_DEP.FICHIER_ID - 1] = id;
  ligne[COL_DEP.AJOUTE - 1] = new Date();

  const no = prochaineLigne_(sh);
  sh.getRange(no, 1, 1, NB_COL_SAISIE_DEP).setValues([ligne]);
  SpreadsheetApp.flush();

  fichier.moveTo(sousDossierMois_(date || new Date()));
  return resultatLigne_(sh, no);
}

/** Résumé d'une ligne de dépense pour l'app web. */
function resultatLigne_(sh, no) {
  const v = sh.getRange(no, 1, 1, NB_COL_SAISIE_DEP).getValues()[0];
  return {
    ligne: no,
    facture: factureDeLigne_(v, no),
    statut: v[COL_DEP.STATUT - 1],
    raisons: String(v[COL_DEP.REMARQUES - 1] || ''),
    depense: {
      date: formaterDate_(v[COL_DEP.DATE - 1]),
      fournisseur: v[COL_DEP.FOURNISSEUR - 1],
      categorie: v[COL_DEP.CATEGORIE - 1],
      total: v[COL_DEP.TOTAL - 1],
    },
  };
}

/** Fiche d'une dépense pour l'écran de vérification de l'app. */
function factureDeLigne_(v, no) {
  const n = function (x) { return x === '' ? '' : Number(x); };
  return {
    ligne: no,
    fichierId: v[COL_DEP.FICHIER_ID - 1] || '',
    date: formaterDate_(v[COL_DEP.DATE - 1]),
    fournisseur: String(v[COL_DEP.FOURNISSEUR - 1] || ''),
    categorie: String(v[COL_DEP.CATEGORIE - 1] || ''),
    sousTotal: n(v[COL_DEP.SOUS_TOTAL - 1]),
    tps: n(v[COL_DEP.TPS - 1]),
    tvq: n(v[COL_DEP.TVQ - 1]),
    total: n(v[COL_DEP.TOTAL - 1]),
    usage: v[COL_DEP.USAGE - 1] === '' ? 1 : Number(v[COL_DEP.USAGE - 1]),
    remarques: String(v[COL_DEP.REMARQUES - 1] || ''),
  };
}

/** Menu : traiter immédiatement. */
function traiterMaintenant() {
  const n = traiterNouvellesFactures();
  const msg = n === undefined ? 'Un traitement est déjà en cours.' : n + ' facture(s) traitée(s).';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { console.log(msg); }
}

// ======================================================== WebApp.gs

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

// ======================================================== Formulaire.gs

/**
 * Google Form optionnel pour saisir un revenu. Chaque réponse est ajoutée
 * à l'onglet « Revenus » (le formulaire n'a pas d'onglet de réponses séparé).
 */

function creerFormulaireRevenus() {
  const existant = props_().getProperty(PROP.FORMULAIRE);
  if (existant) {
    try {
      const f = FormApp.openById(existant);
      afficher_('Le formulaire existe déjà :\n' + f.getPublishedUrl());
      return f.getPublishedUrl();
    } catch (e) { /* supprimé : on le recrée */ }
  }
  const form = FormApp.create('Nouveau revenu (facture émise)')
    .setDescription('Ajoute une ligne à l\'onglet Revenus. TPS et TVQ sont calculées automatiquement.')
    .setCollectEmail(false);
  form.addDateItem().setTitle('Date de la facture').setRequired(true);
  form.addTextItem().setTitle('Client').setRequired(true);
  form.addTextItem().setTitle('Description');
  form.addTextItem().setTitle('Montant avant taxes').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireNumber().setHelpText('Nombre, ex. 1250.00').build());
  form.addMultipleChoiceItem().setTitle('Taxes facturées').setChoiceValues(OPTIONS_TAXES_REVENU).setRequired(true);
  form.addTextItem().setTitle('N° de facture');

  ScriptApp.newTrigger('surReponseFormulaireRevenus').forForm(form).onFormSubmit().create();
  props_().setProperty(PROP.FORMULAIRE, form.getId());
  afficher_('Formulaire créé. Ajoutez ce lien à l\'écran d\'accueil de votre téléphone :\n' + form.getPublishedUrl());
  return form.getPublishedUrl();
}

function surReponseFormulaireRevenus(e) {
  const r = {};
  e.response.getItemResponses().forEach(function (ir) { r[ir.getItem().getTitle()] = ir.getResponse(); });
  const date = parseDateIso_(r['Date de la facture']) || new Date();
  const montant = versNombre_(r['Montant avant taxes']);
  if (montant === null) throw new Error('Montant invalide dans la réponse du formulaire');
  ajouterRevenu_(date, r['Client'] || '', r['Description'] || '', montant, r['Taxes facturées'] || OPTIONS_TAXES_REVENU[0], r['N° de facture'] || '');
}

function afficher_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { console.log(msg); }
}

// ======================================================== Versements.gs

/**
 * Versements d'impôt : acomptes provisionnels (ARC, Revenu Québec) et cotisations REER.
 * Onglet « Impôts versés », créé au premier usage. Une ligne par versement.
 */

function feuilleVersements_() {
  const ss = ss_();
  let sh = ss.getSheetByName(NOMS.VERSEMENTS);
  if (!sh) {
    sh = ss.insertSheet(NOMS.VERSEMENTS);
    configurerVersements_(ss);
  }
  return sh;
}

function configurerVersements_(ss) {
  const sh = ss.getSheetByName(NOMS.VERSEMENTS) || ss.insertSheet(NOMS.VERSEMENTS);
  sh.getRange(1, 1, 1, NB_COL_VERS).setValues([ENTETES_VERS]);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, NB_COL_VERS).setFontWeight('bold').setBackground('#E8EEF7');
  sh.getRange('A2:A').setNumberFormat('yyyy-mm-dd').setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  sh.getRange('B2:B').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList([TYPES_VERSEMENT.FED, TYPES_VERSEMENT.QC, TYPES_VERSEMENT.REER], true).setAllowInvalid(false).build());
  sh.getRange('C2:C').setNumberFormat('#,##0.00" $"');
  sh.getRange('D2:D').setNumberFormat('0');
  sh.setColumnWidth(1, 95); sh.setColumnWidth(2, 220); sh.setColumnWidth(3, 110); sh.setColumnWidth(4, 110); sh.setColumnWidth(5, 280);
}

function lireVersements_() {
  const ss = ss_();
  const sh = ss.getSheetByName(NOMS.VERSEMENTS);
  if (!sh) return [];
  const n = prochaineLigne_(sh) - 2;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, NB_COL_VERS).getValues().map(function (v, i) {
    const date = v[COL_VERS.DATE - 1];
    const annee = Number(v[COL_VERS.ANNEE_IMPOT - 1]) || (estDate_(date) ? date.getFullYear() : 0);
    return {
      ligne: i + 2,
      date: formaterDate_(date),
      type: String(v[COL_VERS.TYPE - 1] || ''),
      montant: arrondir2_(v[COL_VERS.MONTANT - 1]),
      anneeImpot: annee,
      note: String(v[COL_VERS.NOTE - 1] || ''),
    };
  });
}

function totauxVersements_(liste, annee) {
  const t = { reer: 0, acompteFed: 0, acompteQc: 0 };
  liste.forEach(function (v) {
    if (v.anneeImpot !== annee) return;
    if (v.type === TYPES_VERSEMENT.REER) t.reer += v.montant;
    else if (v.type === TYPES_VERSEMENT.FED) t.acompteFed += v.montant;
    else if (v.type === TYPES_VERSEMENT.QC) t.acompteQc += v.montant;
  });
  Object.keys(t).forEach(function (k) { t[k] = arrondir2_(t[k]); });
  return t;
}

/** Versements rattachés à une année d'impôt, les plus récents en premier. */
function apiVersements(annee) {
  verifierAcces_();
  annee = Number(annee) || new Date().getFullYear();
  const tous = lireVersements_();
  return {
    annee: annee,
    liste: tous.filter(function (v) { return v.anneeImpot === annee; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.ligne - a.ligne; }),
    totaux: totauxVersements_(tous, annee),
    types: [TYPES_VERSEMENT.FED, TYPES_VERSEMENT.QC, TYPES_VERSEMENT.REER],
  };
}

/** d = { date, type, montant, anneeImpot, note } */
function apiAjouterVersement(d) {
  verifierAcces_();
  const date = parseDateIso_(d.date);
  if (!date) throw new Error('Date invalide');
  const montant = versNombre_(d.montant);
  if (montant === null || montant <= 0) throw new Error('Montant invalide');
  const types = [TYPES_VERSEMENT.FED, TYPES_VERSEMENT.QC, TYPES_VERSEMENT.REER];
  if (types.indexOf(d.type) === -1) throw new Error('Type de versement inconnu');
  const annee = Number(d.anneeImpot) || date.getFullYear();
  if (annee < date.getFullYear() - 1 || annee > date.getFullYear()) throw new Error('Année d\'impôt invalide pour cette date');
  const sh = feuilleVersements_();
  sh.getRange(prochaineLigne_(sh), 1, 1, NB_COL_VERS).setValues([[date, d.type, arrondir2_(montant), annee, String(d.note || '').trim()]]);
  return apiVersements(annee);
}

/** d = { ligne, avant: { date, type, montant } } */
function apiSupprimerVersement(d) {
  verifierAcces_();
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  let annee;
  try {
    const sh = feuilleVersements_();
    const no = Number(d.ligne);
    if (!(no >= 2) || no > sh.getLastRow()) throw new Error('Versement introuvable : rechargez la liste.');
    const v = sh.getRange(no, 1, 1, NB_COL_VERS).getValues()[0];
    const a = d.avant || {};
    if (formaterDate_(v[0]) !== a.date || String(v[1]) !== a.type || arrondir2_(v[2]) !== arrondir2_(a.montant)) {
      throw new Error('Ce versement a été modifié ailleurs : rechargez la liste.');
    }
    annee = Number(v[COL_VERS.ANNEE_IMPOT - 1]) || new Date().getFullYear();
    sh.deleteRow(no);
  } finally {
    verrou.releaseLock();
  }
  return apiVersements(annee);
}

// ======================================================== Mobile.gs

/**
 * API de l'app iPhone (Expo).
 *
 * L'app native ne peut pas réutiliser la connexion Google du navigateur. Elle passe donc par un
 * déploiement séparé de ce script (« API mobile », accès : Anyone) et prouve son identité avec
 * un code secret appairé une fois par code QR. Seule l'empreinte SHA-256 du code est conservée.
 *
 * L'interface web (doGet + google.script.run) reste réservée au propriétaire : voir verifierAcces_.
 */

let ACCES_MOBILE_ = false;

/** Refuse tout appel de l'interface web qui ne vient pas du propriétaire du script. */
function verifierAcces_() {
  if (ACCES_MOBILE_) return;
  const actif = Session.getActiveUser().getEmail();
  const proprietaire = Session.getEffectiveUser().getEmail();
  if (!proprietaire) {
    // Sans l'autorisation userinfo.email (appsscript.json), Google renvoie une adresse vide.
    throw new Error('Accès refusé : autorisation « adresse courriel » manquante. Mettez à jour appsscript.json, ' +
      'exécutez une fonction depuis l\'éditeur pour accepter la nouvelle autorisation, puis publiez une nouvelle version.');
  }
  if (!actif || actif !== proprietaire) throw new Error('Accès refusé');
}

function hacherJeton_(jeton) {
  const octets = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(jeton), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(octets);
}

/** Comparaison en temps constant (évite de deviner le code caractère par caractère). */
function egalConstant_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function actionsMobile_() {
  return {
    etat: apiEtat,
    recentes: apiRecentes,
    dashboard: apiDashboard,
    televerser: apiTeleverser,
    traiter: apiTraiter,
    aVerifier: apiAVerifier,
    valider: apiValider,
    ajouterRevenu: apiAjouterRevenu,
    revenus: apiRevenus,
    modifierRevenu: apiModifierRevenu,
    supprimerRevenu: apiSupprimerRevenu,
    versements: apiVersements,
    ajouterVersement: apiAjouterVersement,
    supprimerVersement: apiSupprimerVersement,
    kilometrage: apiKilometrage,
    ajouterTrajet: apiAjouterTrajet,
    odometre: apiOdometre,
  };
}

/** Point d'entrée de l'app iPhone : POST { jeton, action, args }. */
function doPost(e) {
  let reponse;
  try {
    const requete = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const attendu = props_().getProperty(PROP.JETON_MOBILE);
    if (!attendu || !requete.jeton || !egalConstant_(hacherJeton_(requete.jeton), attendu)) {
      reponse = { ok: false, code: 'NON_AUTORISE', erreur: 'Appareil non autorisé : appairez l\'app depuis le classeur.' };
    } else {
      const actions = actionsMobile_();
      // hasOwnProperty : refuse les propriétés héritées (constructor, toString…).
      const action = Object.prototype.hasOwnProperty.call(actions, requete.action) ? actions[requete.action] : null;
      if (typeof action !== 'function') {
        reponse = { ok: false, code: 'ACTION_INCONNUE', erreur: 'Action inconnue : ' + requete.action };
      } else {
        ACCES_MOBILE_ = true;
        reponse = { ok: true, resultat: action.apply(null, Array.isArray(requete.args) ? requete.args : []) };
      }
    }
  } catch (err) {
    reponse = { ok: false, code: 'ERREUR', erreur: String(err && err.message || err) };
  } finally {
    ACCES_MOBILE_ = false;
  }
  return ContentService.createTextOutput(JSON.stringify(reponse)).setMimeType(ContentService.MimeType.JSON);
}

/** Menu : génère un nouveau code secret et l'affiche en code QR à scanner avec l'app. */
function appairerIphone() {
  const ui = SpreadsheetApp.getUi();
  let url = props_().getProperty(PROP.URL_API_MOBILE) || '';
  const r = ui.prompt(
    'Appairer l\'app iPhone',
    'Collez l\'adresse du déploiement « API mobile » (Deploy › New deployment › Web app, ' +
    'Execute as : Me, Who has access : Anyone).' + (url ? '\n\nLaissez vide pour garder : ' + url : ''),
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const saisie = r.getResponseText().trim();
  if (saisie) url = saisie;
  if (!/^https:\/\/script\.google\.com\/\S+\/exec$/.test(url)) {
    ui.alert('Adresse invalide : elle doit commencer par https://script.google.com/ et se terminer par /exec.');
    return;
  }

  // ~244 bits d'aléa ; un seul appareil à la fois (un nouvel appairage révoque l'ancien).
  const jeton = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  props_().setProperty(PROP.URL_API_MOBILE, url);
  props_().setProperty(PROP.JETON_MOBILE, hacherJeton_(jeton));

  const charge = JSON.stringify({ v: 1, url: url, jeton: jeton });
  const pourHtml = JSON.stringify(charge).replace(/</g, '\\u003c');
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:system-ui,sans-serif;text-align:center">' +
    '<p style="margin:0 0 12px">Dans l\'app <b>Factures</b> de l\'iPhone, touchez <b>Scanner le code</b>.</p>' +
    '<div id="qr" style="display:inline-block;padding:12px;background:#fff"></div>' +
    '<p style="font-size:12px;color:#626975;margin:12px 0 4px">Pas de caméra ? Copiez ce code dans l\'app :</p>' +
    '<textarea id="txt" readonly style="width:100%;height:64px;font-size:11px"></textarea>' +
    '<p style="font-size:12px;color:#9B9FA5">Fermez cette fenêtre après l\'appairage : le code ne sera plus affiché.</p></div>' +
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>' +
    '<script>var c=' + pourHtml + ';document.getElementById("txt").value=c;' +
    'new QRCode(document.getElementById("qr"),{text:c,width:240,height:240,correctLevel:QRCode.CorrectLevel.M});</script>'
  ).setWidth(360).setHeight(470);
  ui.showModalDialog(html, 'Appairer l\'app iPhone');
}

/** Menu : coupe l'accès de l'app iPhone (par exemple si le téléphone est perdu). */
function revoquerIphone() {
  props_().deleteProperty(PROP.JETON_MOBILE);
  afficher_('Accès de l\'app iPhone révoqué. Appairez de nouveau pour le rétablir.');
}

// ======================================================== Menu.gs

/**
 * Menu « Factures » dans Google Sheets (script lié au classeur).
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Valmo Balance')
    .addItem('Traiter les factures maintenant', 'traiterMaintenant')
    .addItem('Ouvrir l\'application web', 'ouvrirApp')
    .addSeparator()
    .addItem('Définir la clé API Claude', 'definirCleApi')
    .addItem('Tester la connexion à Claude', 'testerCleApiMenu')
    .addItem('Créer le formulaire de revenus (Google Forms)', 'creerFormulaireRevenus')
    .addSeparator()
    .addItem('Appairer l\'app iPhone', 'appairerIphone')
    .addItem('Révoquer l\'app iPhone', 'revoquerIphone')
    .addSeparator()
    .addItem('Installer / réparer', 'installer')
    .addToUi();
}

function definirCleApi() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Clé API Claude', 'Collez votre clé (commence par sk-ant-). Elle est stockée dans les propriétés du script, pas dans le classeur.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const cle = r.getResponseText().trim();
  if (!/^sk-ant-/.test(cle)) {
    ui.alert('Cette clé ne ressemble pas à une clé API Claude (sk-ant-…).');
    return;
  }
  props_().setProperty(PROP.CLE_API, cle);
  ui.alert('Clé enregistrée. Utilisez « Tester la connexion à Claude » pour vérifier.');
}

function testerCleApiMenu() {
  let msg;
  try { msg = testerCleApi(); } catch (e) { msg = 'Échec : ' + e.message; }
  SpreadsheetApp.getUi().alert(msg);
}

function ouvrirApp() {
  const url = ScriptApp.getService().getUrl();
  const html = url
    ? '<p style="font-family:sans-serif">Ouvrez cette adresse sur votre téléphone et votre ordinateur (même compte Google) :</p>' +
      '<p style="font-family:sans-serif;word-break:break-all"><a href="' + url + '" target="_blank">' + url + '</a></p>'
    : '<p style="font-family:sans-serif">L\'app n\'est pas encore déployée : dans l\'éditeur Apps Script, ' +
      'Déployer › Nouveau déploiement › Application Web (exécuter en tant que : moi, accès : moi uniquement).</p>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(460).setHeight(170), 'Application web');
}
