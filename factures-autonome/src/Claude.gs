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
