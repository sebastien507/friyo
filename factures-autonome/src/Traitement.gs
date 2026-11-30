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
