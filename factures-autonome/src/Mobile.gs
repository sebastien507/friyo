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
