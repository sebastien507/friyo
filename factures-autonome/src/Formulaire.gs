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
