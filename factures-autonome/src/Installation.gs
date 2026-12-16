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
