// Tests des fonctions pures (Logique.gs) : node tests/logique.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const src = path.join(__dirname, '..', 'src');
const code = ['Config.gs', 'Logique.gs'].map((f) => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
const L = vm.runInNewContext(code + '\n;({ arrondir2_, versNombre_, parseDateIso_, trimestreDe_, aaaaMm_, nomFichierFacture_, normaliserExtraction_, evaluerExtraction_, ecartMontants_, calculerDepense_, taxesRevenu_, agregerAnnee_, depensesHabituelles_, kmComptes_, pctUsageVehicule_, appliquerConfirmation_, idDossierDrive_, impotParPaliers_, calculerImpots_, estimerImpots_, STATUT })');

const P = {
  tauxTps: 0.05, tauxTvq: 0.09975, tolerance: 0.05, seuilConfiance: 0.75, categorieDefaut: 'Autres dépenses',
  categories: [{ nom: 'Repas et représentation' }, { nom: 'Autres dépenses' }, { nom: 'Abonnements et logiciels' }],
};
const MAINTENANT = new Date(2026, 10, 20);
let n = 0;
const test = (nom, fn) => { fn(); n++; console.log('✓ ' + nom); };

const base = {
  est_facture: true, date: '2026-11-03', fournisseur: 'Bureau en Gros', sous_total: 100, tps: 5, tvq: 9.98, total: 114.98,
  devise: 'CAD', categorie: 'Autres dépenses', numeros_taxes: '123456789RT0001', confiance: 0.95, remarques: '',
};

test('versNombre_ accepte la virgule et le symbole $', () => {
  assert.strictEqual(L.versNombre_('12,50'), 12.5);
  assert.strictEqual(L.versNombre_('1 234.56 $'), 1234.56);
  assert.strictEqual(L.versNombre_(''), null);
  assert.strictEqual(L.versNombre_('abc'), null);
  assert.strictEqual(L.versNombre_(7), 7);
});

test('parseDateIso_ rejette les dates impossibles', () => {
  assert.ok(L.parseDateIso_('2026-02-28'));
  assert.strictEqual(L.parseDateIso_('2026-02-30'), null);
  assert.strictEqual(L.parseDateIso_('15/03/2026'), null);
  assert.strictEqual(L.parseDateIso_(''), null);
});

test('trimestre et AAAA-MM', () => {
  assert.strictEqual(L.trimestreDe_(new Date(2026, 0, 1)), 1);
  assert.strictEqual(L.trimestreDe_(new Date(2026, 3, 30)), 2);
  assert.strictEqual(L.trimestreDe_(new Date(2026, 11, 31)), 4);
  assert.strictEqual(L.aaaaMm_(new Date(2026, 2, 5)), '2026-03');
});

test('facture cohérente => OK', () => {
  const ex = L.normaliserExtraction_(base, P);
  const ev = L.evaluerExtraction_(ex, P, MAINTENANT);
  assert.strictEqual(ev.statut, 'OK', ev.raisons.join());
  assert.strictEqual(ev.infos.length, 0);
});

test('total ≠ sous-total + taxes => À vérifier', () => {
  const ex = L.normaliserExtraction_({ ...base, total: 120 }, P);
  const ev = L.evaluerExtraction_(ex, P, MAINTENANT);
  assert.strictEqual(ev.statut, 'À vérifier');
  assert.ok(ev.raisons.some((r) => r.includes('écart -5.02')), ev.raisons.join());
});

test('écart sous la tolérance => OK', () => {
  const ex = L.normaliserExtraction_({ ...base, total: 115.01 }, P);
  assert.strictEqual(L.evaluerExtraction_(ex, P, MAINTENANT).statut, 'OK');
});

test('confiance faible, devise étrangère, date future, catégorie inconnue', () => {
  const ex = L.normaliserExtraction_({ ...base, confiance: 0.5, devise: 'usd', date: '2027-01-15', categorie: 'Inventée' }, P);
  assert.strictEqual(ex.categorie, 'Autres dépenses');
  const ev = L.evaluerExtraction_(ex, P, MAINTENANT);
  assert.strictEqual(ev.statut, 'À vérifier');
  ['incertaine', 'USD', 'futur', 'Catégorie'].forEach((m) => assert.ok(ev.raisons.some((r) => r.includes(m)), m));
});

test('document qui n\'est pas une facture', () => {
  const ex = L.normaliserExtraction_({ ...base, est_facture: false }, P);
  assert.strictEqual(L.evaluerExtraction_(ex, P, MAINTENANT).statut, 'À vérifier');
});

test('infos non bloquantes : TPS atypique et n° TPS absent', () => {
  const ex = L.normaliserExtraction_({ ...base, sous_total: 100, tps: 2, tvq: 9.98, total: 111.98, numeros_taxes: '' }, P);
  const ev = L.evaluerExtraction_(ex, P, MAINTENANT);
  assert.strictEqual(ev.statut, 'OK');
  assert.strictEqual(ev.infos.length, 2);
});

test('pourboire inclus dans le sous-total reste cohérent', () => {
  // 40 $ repas + 6 $ pourboire ; taxes sur 40 $ seulement
  const ex = L.normaliserExtraction_({ ...base, categorie: 'Repas et représentation', sous_total: 46, tps: 2, tvq: 3.99, total: 51.99 }, P);
  assert.strictEqual(L.evaluerExtraction_(ex, P, MAINTENANT).statut, 'OK');
});

test('normalisation des montants en texte', () => {
  const ex = L.normaliserExtraction_({ ...base, sous_total: '100,004', confiance: 3 }, P);
  assert.strictEqual(ex.sous_total, 100);
  assert.strictEqual(ex.confiance, 1);
});

test('nom de fichier lisible et sûr', () => {
  assert.strictEqual(L.nomFichierFacture_(new Date(2026, 2, 5), 'A/B: Café*', 45.2, 'jpg'), '2026-03-05 A B Café 45.20$.jpg');
  assert.strictEqual(L.nomFichierFacture_(null, '', 0, 'pdf'), 'sans-date Inconnu.pdf');
});

test('ecartMontants_', () => {
  assert.strictEqual(L.ecartMontants_(100, 5, 9.98, 114.98), 0);
});

// --- Vérification des règles de calcul reproduites par les formules du classeur ---
// Montant déductible = (Total × %usage − CTI − RTI) × %déductible ; CTI = TPS × %CTI × %usage
function calcul(total, tps, tvq, pctDed, pctCti, usage) {
  const cti = L.arrondir2_(tps * pctCti * usage);
  const rti = L.arrondir2_(tvq * pctCti * usage);
  return { cti, rti, deductible: L.arrondir2_((total * usage - cti - rti) * pctDed) };
}
test('repas : 50 % déductible et CTI/RTI à 50 %', () => {
  const c = calcul(114.98, 5, 9.98, 0.5, 0.5, 1);
  assert.deepStrictEqual(c, { cti: 2.5, rti: 4.99, deductible: 53.75 });
});
test('cellulaire à 60 % d\'usage affaires', () => {
  const c = calcul(114.98, 5, 9.98, 1, 1, 0.6);
  assert.deepStrictEqual(c, { cti: 3, rti: 5.99, deductible: 60 });
});

test('agregerAnnee_ : totaux, mois, trimestres et catégories', () => {
  const p = { tauxTps: 0.05, tauxTvq: 0.09975, categories: [
    { nom: 'Repas et représentation', pctDeductible: 0.5, pctCti: 0.5, t2125: 8523 },
    { nom: 'Télécommunications', pctDeductible: 1, pctCti: 1, t2125: 9220 },
  ] };
  const dep = [
    { date: new Date(2026, 2, 4), categorie: 'Repas et représentation', sousTotal: 100, tps: 5, tvq: 9.98, total: 114.98, usage: 1 },
    { date: new Date(2026, 10, 2), categorie: 'Télécommunications', sousTotal: 100, tps: 5, tvq: 9.98, total: 114.98, usage: 0.6 },
    { date: new Date(2025, 10, 2), categorie: 'Télécommunications', sousTotal: 999, tps: 0, tvq: 0, total: 999, usage: 1 },
  ];
  const rev = [
    { date: new Date(2026, 0, 31), montant: 1000, taxes: 'TPS+TVQ' },
    { date: new Date(2026, 10, 15), montant: 2000, taxes: 'Aucune' },
  ];
  const a = L.agregerAnnee_(dep, rev, p, 2026);
  assert.strictEqual(a.totaux.revenus, 3000);
  assert.strictEqual(a.totaux.depenses, 200);
  assert.strictEqual(a.totaux.deductible, 53.75 + 60);
  assert.strictEqual(a.totaux.tpsPercue, 50);
  assert.strictEqual(a.totaux.tvqPercue, 99.75);
  assert.strictEqual(a.totaux.cti, 2.5 + 3);
  assert.strictEqual(a.mois[0].entrees, 1000);
  assert.strictEqual(a.mois[10].sorties, 100);
  assert.strictEqual(a.trimestres[0].net, 149.75 - 7.49);
  assert.strictEqual(a.trimestres[3].net, -8.99);
  assert.strictEqual(a.categories.length, 2);
});

test('depensesHabituelles_ : moyenne sans les grosses dépenses inhabituelles', () => {
  const p = { categories: [{ nom: 'Bureau', t2125: 8810 }, { nom: 'Équipement (amortissement)', t2125: 9936 }] };
  const dep = [];
  // mars à novembre 2026 : 2 dépenses courantes par mois (100 $ et 50 $)
  for (let m = 2; m <= 10; m++) {
    dep.push({ date: new Date(2026, m, 3), categorie: 'Bureau', sousTotal: 100 });
    dep.push({ date: new Date(2026, m, 20), categorie: 'Bureau', sousTotal: 50 });
  }
  dep.push({ date: new Date(2026, 5, 9), fournisseur: 'Apple', categorie: 'Équipement (amortissement)', sousTotal: 2400 });
  dep.push({ date: new Date(2026, 7, 9), fournisseur: 'Ikea', categorie: 'Bureau', sousTotal: 1800 });
  dep.push({ date: new Date(2026, 11, 2), categorie: 'Bureau', sousTotal: 999 });   // mois en cours : ignoré
  dep.push({ date: new Date(2025, 4, 2), categorie: 'Bureau', sousTotal: 999 });    // autre année
  const r = L.depensesHabituelles_(dep, p, 2026, new Date(2026, 11, 14));
  assert.strictEqual(r.nbMois, 9);
  assert.strictEqual(r.moisDebut, 2);
  assert.strictEqual(r.moisFin, 10);
  assert.strictEqual(r.moyenne, 150);
  assert.strictEqual(r.exclues.length, 2);
  assert.strictEqual(r.exclues[0].raison, 'equipement');
  assert.strictEqual(r.exclues[1].raison, 'montant');
  assert.strictEqual(r.totalExclu, 4200);
  assert.strictEqual(r.moyenneTout, 616.67);
  // année passée : jusqu'à décembre ; année future : rien
  assert.strictEqual(L.depensesHabituelles_(dep, p, 2025, new Date(2026, 11, 14)).nbMois, 8);
  assert.strictEqual(L.depensesHabituelles_(dep, p, 2027, new Date(2026, 11, 14)), null);
  // peu de dépenses : seul l'équipement est mis de côté
  const peu = L.depensesHabituelles_(dep.slice(0, 4).concat([dep[18]]), p, 2026, new Date(2026, 11, 14));
  assert.strictEqual(peu.seuil, null);
  assert.strictEqual(peu.exclues.length, 1);
});

test('kilométrage : aller-retour et % d\'usage affaires', () => {
  assert.strictEqual(L.kmComptes_(38, true), 76);
  assert.strictEqual(L.kmComptes_(38, 'Non'), 38);
  assert.strictEqual(L.pctUsageVehicule_(3000, 40000, 50000), 0.3);
  assert.strictEqual(L.pctUsageVehicule_(3000, 40000, ''), null);
  assert.strictEqual(L.pctUsageVehicule_(3000, 50000, 40000), null);
  assert.strictEqual(L.pctUsageVehicule_(12000, 40000, 50000), 1);
});

test('agregerAnnee_ applique le % du registre aux dépenses Véhicule', () => {
  const p = { tauxTps: 0.05, tauxTvq: 0.09975, categorieVehicule: 'Véhicule', categories: [
    { nom: 'Véhicule', pctDeductible: 1, pctCti: 1 }, { nom: 'Autres', pctDeductible: 1, pctCti: 1 }] };
  const dep = [
    { date: new Date(2026, 4, 1), categorie: 'Véhicule', sousTotal: 100, tps: 5, tvq: 9.98, total: 114.98, usage: 0.5 },
    { date: new Date(2026, 4, 2), categorie: 'Autres', sousTotal: 100, tps: 5, tvq: 9.98, total: 114.98, usage: 0.5 },
  ];
  const sans = L.agregerAnnee_(dep, [], p, 2026);
  const avec = L.agregerAnnee_(dep, [], p, 2026, 0.3);
  assert.strictEqual(sans.totaux.deductible, 100);   // 50 + 50
  assert.strictEqual(avec.totaux.deductible, 80);    // 30 (véhicule à 30 %) + 50
  assert.strictEqual(avec.totaux.cti, 1.5 + 2.5);
});

test('confirmation systématique des nouvelles factures', () => {
  const ok = { statut: 'OK', raisons: [], infos: ['x'] };
  assert.strictEqual(L.appliquerConfirmation_(ok, { confirmerChaque: true }).statut, 'À vérifier');
  assert.strictEqual(L.appliquerConfirmation_(ok, { confirmerChaque: false }).statut, 'OK');
  const douteuse = { statut: 'À vérifier', raisons: ['Date illisible'], infos: [] };
  assert.strictEqual(L.appliquerConfirmation_(douteuse, { confirmerChaque: true }).raisons[0], 'Date illisible');
});

test('dossier de classement : lien, ID ou nom', () => {
  assert.strictEqual(L.idDossierDrive_('https://drive.google.com/drive/folders/1vN9rBX81ssY23pTvco4Og2-1Y9Wb8666?usp=sharing'), '1vN9rBX81ssY23pTvco4Og2-1Y9Wb8666');
  assert.strictEqual(L.idDossierDrive_('1vN9rBX81ssY23pTvco4Og2-1Y9Wb8666'), '1vN9rBX81ssY23pTvco4Og2-1Y9Wb8666');
  assert.strictEqual(L.idDossierDrive_('Dépenses 2026'), null);
  assert.strictEqual(L.idDossierDrive_(''), null);
});

const F2026 = { fedPaliers: [58523, 117045, 181440, 258482], fedTaux: [0.14, 0.205, 0.26, 0.29, 0.33], fedMontantPersonnel: 16452, abattementQc: 0.165,
  qcPaliers: [54345, 108680, 132245], qcTaux: [0.14, 0.19, 0.24, 0.2575], qcMontantPersonnel: 18952, rrqTauxBase: 0.106, rrqTauxSupp1: 0.02,
  rrqTauxSupp2: 0.08, rrqExemption: 3500, rrqMga: 74600, rrqMsga: 85000, rqapTaux: 0.00764, rqapMax: 103000, fssTaux: 0 };

test('impôt progressif par paliers', () => {
  assert.strictEqual(Math.round(L.impotParPaliers_(50000, [54345, 108680, 132245], [0.14, 0.19, 0.24, 0.2575]) * 100) / 100, 7000);
  assert.strictEqual(Math.round(L.impotParPaliers_(60000, [54345, 108680, 132245], [0.14, 0.19, 0.24, 0.2575]) * 100) / 100, 7608.3 + 1074.45);
});

test('cotisations RRQ et RQAP du travailleur autonome (maximums 2026)', () => {
  const e = L.calculerImpots_(150000, F2026);
  assert.strictEqual(e.rrq, Math.round(((74600 - 3500) * 0.126 + (85000 - 74600) * 0.08) * 100) / 100); // 8 958,60 + 832
  assert.strictEqual(e.rqap, 786.92);
});

test('aucun impôt sous les montants personnels, mais des cotisations', () => {
  const e = L.calculerImpots_(15000, F2026);
  assert.strictEqual(e.federal, 0);
  assert.strictEqual(e.quebec, 0);
  assert.ok(e.rrq > 0);
});

test('estimation : plausible, croissante, et effet d\'une dépense ou d\'un REER', () => {
  const a = L.estimerImpots_(80000, 100000, F2026);
  const b = L.estimerImpots_(100000, 120000, F2026);
  assert.ok(b.total > a.total);
  assert.ok(b.tauxMoyen > 0.28 && b.tauxMoyen < 0.38, String(b.tauxMoyen)); // ordre de grandeur d'un autonome à 100 k$ au Québec
  assert.ok(a.tauxMarginal > 0.35 && a.tauxMarginal < 0.5);
  assert.ok(a.economieDepense1000 > a.economieReer1000); // une dépense réduit aussi le RRQ, pas le REER
  assert.strictEqual(a.palier.seuil, 58523);
  assert.strictEqual(a.pctAMettreDeCote, Math.round((a.total / 100000) * 1000) / 1000);
});

test('versements : le REER réduit l\'impôt, les acomptes réduisent le reste à payer', () => {
  const sans = L.estimerImpots_(80000, 100000, F2026);
  const avec = L.estimerImpots_(80000, 100000, F2026, { reer: 5000, acompteFed: 2000, acompteQc: 3000 });
  assert.ok(avec.impots < sans.impots);
  assert.strictEqual(avec.rrq, sans.rrq); // le REER ne change pas les cotisations
  assert.strictEqual(avec.versements.reste, Math.round((avec.total - 5000) * 100) / 100);
  assert.strictEqual(avec.versements.resteFed, Math.round((avec.federal - 2000) * 100) / 100);
  assert.strictEqual(sans.versements.reste, sans.total);
});

test('taxesRevenu_ selon l\'option', () => {
  const p = { tauxTps: 0.05, tauxTvq: 0.09975 };
  assert.strictEqual(L.taxesRevenu_(1000, 'TPS seulement', p).tvq, 0);
  assert.strictEqual(L.taxesRevenu_(1000, '', p).tvq, 99.75);
});

console.log('\n' + n + ' tests réussis');
