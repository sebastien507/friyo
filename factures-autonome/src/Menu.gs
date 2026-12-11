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
