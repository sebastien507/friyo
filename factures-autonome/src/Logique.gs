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
  });

  Object.keys(r).forEach(function (k) { r[k] = arrondir2_(r[k]); });
  mois.forEach(function (m) { m.entrees = arrondir2_(m.entrees); m.sorties = arrondir2_(m.sorties); });
  trimestres.forEach(function (t) { t.net = arrondir2_(t.percues - t.payees); t.percues = arrondir2_(t.percues); t.payees = arrondir2_(t.payees); });
  const categories = Object.keys(cats).map(function (k) {
    return { nom: cats[k].nom, total: arrondir2_(cats[k].total), deductible: arrondir2_(cats[k].deductible), t2125: cats[k].t2125 };
  }).sort(function (a, b) { return b.total - a.total; });

  r.net = arrondir2_(r.tpsPercue + r.tvqPercue - r.cti - r.rti);
  r.benefice = arrondir2_(r.revenus - r.deductible);
  return { annee: annee, totaux: r, mois: mois, trimestres: trimestres, categories: categories };
}
