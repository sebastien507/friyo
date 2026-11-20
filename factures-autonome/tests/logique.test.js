// Tests des fonctions pures (Logique.gs) : node tests/logique.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const src = path.join(__dirname, '..', 'src');
const code = ['Config.gs', 'Logique.gs'].map((f) => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
const L = vm.runInNewContext(code + '\n;({ arrondir2_, versNombre_, parseDateIso_, trimestreDe_, aaaaMm_, nomFichierFacture_, normaliserExtraction_, evaluerExtraction_, ecartMontants_, STATUT })');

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

console.log('\n' + n + ' tests réussis');
