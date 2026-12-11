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
