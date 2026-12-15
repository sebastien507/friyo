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
