// Test de l'interface avec un faux google.script.run : node tests/ui.test.js [dossier-captures]
// Nécessite Playwright (préinstallé dans certains environnements : require('playwright')).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { chromium, devices } = require('playwright');

const src = path.join(__dirname, '..', 'src');
const lire = (f) => fs.readFileSync(path.join(src, f), 'utf8');
const html = lire('Index.html').replace(/<\?!= include\('(\w+)'\); \?>/g, (_, nom) => lire(nom + '.html'));
const captures = process.argv[2];

// Le faux serveur réutilise la vraie logique d'agrégation (Config.gs + Logique.gs).
const faux = lire('Config.gs') + '\n' + lire('Logique.gs') + `
window.__appels = [];
const AV = [{ ligne: 5, fichierId: 'abc', date: '2026-11-03', fournisseur: 'Resto Le Coin', categorie: 'Repas et représentation',
  sousTotal: 40, tps: 2, tvq: 3.99, total: 52.5, usage: 1, remarques: 'Total ≠ sous-total + taxes (écart -6.51 $)' }];
const P = { tauxTps: 0.05, tauxTvq: 0.09975, categories: CATEGORIES_DEFAUT.map((c) => ({ nom: c[0], pctDeductible: c[1], pctCti: c[2], usageDefaut: c[3], t2125: c[4] })) };
const D = (m, j) => new Date(2026, m - 1, j);
const DEPENSES = [
  { date: D(1, 12), categorie: 'Abonnements et logiciels', sousTotal: 60, tps: 3, tvq: 5.99, total: 68.99, usage: 1 },
  { date: D(3, 4), categorie: 'Repas et représentation', sousTotal: 80, tps: 4, tvq: 7.98, total: 91.98, usage: 1 },
  { date: D(5, 20), categorie: 'Télécommunications', sousTotal: 75, tps: 3.75, tvq: 7.48, total: 86.23, usage: 0.5 },
  { date: D(9, 2), categorie: 'Fournitures et frais de bureau', sousTotal: 240, tps: 12, tvq: 23.94, total: 275.94, usage: 1 },
  { date: D(11, 3), categorie: 'Véhicule', sousTotal: 520, tps: 26, tvq: 51.87, total: 597.87, usage: 0.5 },
];
const REVENUS = [D(1, 30), D(3, 15), D(4, 30), D(6, 30), D(8, 31), D(10, 15), D(11, 15)].map((d, i) => ({ date: d, montant: 2500 + i * 400, taxes: 'TPS+TVQ' }));
const TRAJETS = [{ date: '2026-11-20', destination: 'Taktik Manufacturing, Laval', motif: 'Suivi', km: 76, allerRetour: true }];
const KM = (a) => ({ annee: Number(a), kmAffaires: 2140, odoDebut: 48210, odoFin: 55100, kmTotaux: 6890, pct: 0.3106, nbTrajets: TRAJETS.length,
  mois: Array(12).fill(0), trajets: TRAJETS.slice(), destinations: [{ destination: 'Taktik Manufacturing, Laval', motif: 'Suivi de production', km: 38, allerRetour: true }] });
const VERS = [{ ligne: 2, date: '2026-09-15', type: 'Acompte Québec (Revenu Québec)', montant: 1800, anneeImpot: 2026, note: '' }];
const REV = [
  { ligne: 3, date: '2026-11-09', client: 'Taktik', description: 'Dernier paiement', montant: 4875, taxes: 'TPS+TVQ', noFacture: '#0036', tps: 243.75, tvq: 486.28, total: 5605.03 },
  { ligne: 2, date: '2026-10-28', client: 'SAT', description: 'Matériaux', montant: 516.01, taxes: 'Aucune', noFacture: '#0033', tps: 0, tvq: 0, total: 516.01 },
];
const LISTE_REV = (a) => ({ annee: Number(a), liste: REV.map((r) => ({ ...r })), montant: REV.reduce((s, r) => s + r.montant, 0), tps: 243.75, tvq: 486.28, total: 6121.04 });
const API = {
  apiEtat: () => ({ trimestre: 'T4 2026', aMettreDeCote: 1234.5, echeance: '2027-01-31', trimestrePrecedent: 'T3 2026',
    montantPrecedent: 980.12, echeancePrecedente: '2026-10-31', precedentAPayer: false, aVerifier: AV.length, enAttente: 0,
    categories: P.categories.map((c) => ({ nom: c.nom, usage: c.usageDefaut })),
    tauxTps: 0.05, tauxTvq: 0.09975, tolerance: 0.05, cleConfiguree: true, urlClasseur: '#', urlDossier: '#',
    categorieVehicule: 'Véhicule', pctVehicule: 0.3106 }),
  apiRecentes: () => [
    { date: '2026-11-27', fournisseur: 'Bureau en Gros', categorie: 'Fournitures et frais de bureau', total: 45.2, statut: 'OK' },
    { date: '2026-11-26', fournisseur: 'Resto Le Coin', categorie: 'Repas et représentation', total: 52.5, statut: 'À vérifier' },
    { date: '2026-11-25', fournisseur: 'Vidéotron', categorie: 'Télécommunications', total: 86.23, statut: 'OK' },
  ],
  apiDashboard: (annee) => {
    const r = Object.assign(agregerAnnee_(DEPENSES, REVENUS, P, annee), { aVerifier: AV.length, echeances: ['2026-04-30', '2026-07-31', '2026-10-31', '2027-01-31'] });
    r.impots = Object.assign(estimerImpots_(r.totaux.benefice, r.totaux.revenus, { annee: 2026, fedPaliers: [58523, 117045, 181440, 258482], fedTaux: [0.14, 0.205, 0.26, 0.29, 0.33], fedMontantPersonnel: 16452, abattementQc: 0.165,
    qcPaliers: [54345, 108680, 132245], qcTaux: [0.14, 0.19, 0.24, 0.2575], qcMontantPersonnel: 18952, rrqTauxBase: 0.106, rrqTauxSupp1: 0.02,
    rrqTauxSupp2: 0.08, rrqExemption: 3500, rrqMga: 74600, rrqMsga: 85000, rqapTaux: 0.00764, rqapMax: 103000, fssTaux: 0 }), { anneeParametres: 2026 });
    return r;
  },
  apiTeleverser: (f) => ({ id: 'id-' + f.nom, nom: f.nom }),
  apiTraiter: () => ({ statut: 'À vérifier', depense: { fournisseur: 'Bureau en Gros', total: 45.2 },
    facture: { ligne: 9, fichierId: 'f9', date: '2026-11-28', fournisseur: 'Bureau en Gros', categorie: 'Fournitures et frais de bureau',
      sousTotal: 39.31, tps: 1.97, tvq: 3.92, total: 45.2, usage: 1, remarques: 'À confirmer (catégorie proposée par l’IA)' } }),
  apiAVerifier: () => AV.slice(),
  apiValider: (d) => { window.__valide = d; const i = AV.findIndex((x) => x.ligne === d.ligne); if (i !== -1) AV.splice(i, 1); return { restantes: AV.length }; },
  apiAjouterRevenu: (d) => { window.__revenu = d; return { ok: true }; },
  apiKilometrage: (a) => KM(a),
  apiRevenus: (a) => LISTE_REV(a),
  apiVersements: (a) => ({ annee: Number(a), liste: VERS.slice(), totaux: { reer: 0, acompteFed: 0, acompteQc: 0 } }),
  apiAjouterVersement: (d) => { window.__versement = d; VERS.push({ ligne: 9, date: d.date, type: d.type, montant: Number(String(d.montant).replace(',', '.')), anneeImpot: d.anneeImpot, note: d.note }); return {}; },
  apiSupprimerVersement: (d) => { window.__supprVers = d; return {}; },
  apiModifierRevenu: (d) => { window.__modif = d; const r = REV.find((x) => x.ligne === d.ligne); Object.assign(r, { montant: Number(String(d.montant).replace(',', '.')), client: d.client }); return LISTE_REV(2026); },
  apiSupprimerRevenu: (d) => { window.__suppr = d; REV.splice(REV.findIndex((x) => x.ligne === d.ligne), 1); return LISTE_REV(2026); },
  apiAjouterTrajet: (d) => { window.__trajet = d; TRAJETS.unshift({ date: d.date, destination: d.destination, motif: d.motif, km: kmComptes_(versNombre_(d.km), d.allerRetour), allerRetour: d.allerRetour }); return KM(2026); },
  apiOdometre: (d) => { window.__odo = d; return KM(2026); },
};
window.google = { script: { get run() {
  const ctx = { ok: () => {}, ko: () => {} };
  const p = new Proxy({}, { get(_, k) {
    if (k === 'withSuccessHandler') return (f) => { ctx.ok = f; return p; };
    if (k === 'withFailureHandler') return (f) => { ctx.ko = f; return p; };
    return (...a) => { window.__appels.push(k); setTimeout(() => { try { ctx.ok(API[k](...a)); } catch (e) { ctx.ko(e); } }, 20); };
  } });
  return p;
} } };`;

// setContent n'exécute pas les scripts d'initialisation : on insère le faux serveur dans <head>.
// (En production, Apps Script ajoute la balise viewport via addMetaTag.)
const avecFaux = html.replace('<head>', () => '<head><meta name="viewport" content="width=device-width, initial-scale=1"><script>' + faux + '</script>');
const sansEspaces = (s) => s.replace(/\s/g, '');

(async () => {
  const navigateur = await chromium.launch();
  const erreurs = [];

  // --- Téléphone ---
  const tel = await navigateur.newContext({ ...devices['iPhone 13'] });
  const page = await tel.newPage();
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.setContent(avecFaux);
  await page.waitForFunction(() => document.querySelector('#rMontant').textContent.includes('1'));
  assert.ok(sansEspaces(await page.textContent('#rMontant')).includes('1234,50'));
  assert.ok(await page.isVisible('label.gros-bouton'), 'bouton photo visible sur téléphone');
  assert.ok(!(await page.isVisible('#zoneDepot')), 'zone de dépôt masquée sur téléphone');
  assert.ok(!(await page.isVisible('.laterale')), 'barre latérale masquée sur téléphone');
  assert.ok(await page.isVisible('.onglets'), 'barre du bas visible sur téléphone');
  assert.strictEqual(await page.getAttribute('#inputPhoto', 'capture'), 'environment');
  assert.strictEqual(await page.textContent('.onglets [data-badge]'), '1');
  await page.waitForSelector('#listeRecentes .recente');
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-entree.png') });

  // Envoi d'un PDF
  await page.setInputFiles('#inputFichiers', { name: 'facture.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await page.waitForSelector('#listeConfirmer article');
  assert.ok((await page.textContent('#fileAttente')).includes('Bureau en Gros'));
  // Confirmation immédiate : on change la catégorie proposée puis on valide.
  await page.selectOption('#listeConfirmer select[name=categorie]', 'Abonnements et logiciels');
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-confirmer.png') });
  await page.click('#listeConfirmer >> text=✓ Valider');
  await page.waitForFunction(() => window.__valide);
  const conf = await page.evaluate(() => window.__valide);
  assert.strictEqual(conf.categorie, 'Abonnements et logiciels');
  assert.strictEqual(conf.fichierId, 'f9');
  await page.waitForFunction(() => document.querySelector('#zoneConfirmer').hidden);
  await page.evaluate(() => { window.__valide = null; });

  // Dashboard
  await page.click('.onglet[data-vue=dashboard]');
  await page.waitForSelector('#dashContenu .grille-dash');
  assert.strictEqual(await page.locator('#dashContenu svg rect').count() > 5, true);
  assert.ok((await page.textContent('#dashContenu')).includes('Véhicule'));
  // Le Dashboard ne montre plus ce qui relève du gouvernement
  assert.ok(!(await page.textContent('#dashContenu')).includes('Impôt estimé 2026'));
  assert.ok(!(await page.textContent('#dashContenu')).includes('non cumulatif'));
  // Catégories par mois
  await page.click('#dashContenu .segment >> text=Mois');
  await page.waitForSelector('#dashContenu select.choix-mois');
  await page.click('#dashContenu .segment >> text=Année');
  assert.strictEqual(await page.locator('#dashContenu select.choix-mois').count(), 0);
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-dashboard.png') });

  // Taxes et impôts (supplément)
  await page.click('.onglet[data-vue=taxes]');
  await page.waitForSelector('#taxesContenu .grille-dash');
  assert.ok((await page.textContent('#taxesContenu')).includes('Impôt estimé 2026'));
  assert.ok((await page.textContent('#taxesContenu')).includes('non cumulatif'));
  // Versements d'impôt : liste, puis ajout d'une cotisation REER
  await page.waitForSelector('text=Acompte Québec (Revenu Québec)');
  await page.selectOption('#taxesContenu select[name=type]', 'Cotisation REER');
  await page.fill('#taxesContenu input[name=montant]', '2500');
  await page.click('#taxesContenu >> text=Ajouter pour 2026');
  await page.waitForFunction(() => window.__versement);
  const vers = await page.evaluate(() => window.__versement);
  assert.strictEqual(vers.type, 'Cotisation REER');
  assert.strictEqual(vers.anneeImpot, 2026);
  assert.strictEqual(vers.montant, '2500');
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-taxes.png') });

  // À vérifier : écart détecté puis corrigé en un clic
  await page.click('.onglet[data-vue=verifier]');
  await page.waitForSelector('#listeVerifier article');
  assert.ok((await page.textContent('.ecart')).includes('Écart'));
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-verifier.png') });
  await page.click('text=Taxes incluses dans total');
  assert.ok((await page.textContent('.ecart')).includes('✓'));
  await page.fill('input[name=usage]', '60');
  await page.click('text=✓ Valider');
  await page.waitForFunction(() => window.__valide);
  const v = await page.evaluate(() => window.__valide);
  assert.strictEqual(v.total, 52.5);
  assert.strictEqual(Math.round((v.sousTotal + v.tps + v.tvq) * 100), 5250);
  assert.strictEqual(v.usage, 0.6);
  assert.strictEqual(v.fichierId, 'abc');
  await page.waitForSelector('text=Rien à vérifier');

  // Kilométrage : destination connue => distance reprise, aller-retour compté double
  await page.click('.onglet[data-vue=km]');
  await page.waitForSelector('#listeTrajets .recente');
  assert.ok((await page.textContent('#kmBandeauTitre')).includes('31 %'));
  await page.fill('#kmDestination', 'Taktik Manufacturing, Laval');
  await page.dispatchEvent('#kmDestination', 'change');
  assert.strictEqual(await page.inputValue('#kmKm'), '38');
  assert.ok(sansEspaces(await page.textContent('#apercuTrajet')).includes('76km'));
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-km.png') });
  await page.click('text=Enregistrer le trajet');
  await page.waitForFunction(() => window.__trajet);
  const tr = await page.evaluate(() => window.__trajet);
  assert.strictEqual(tr.allerRetour, true);
  assert.strictEqual(tr.motif, 'Suivi de production');
  await page.fill('#odoFin', '56000');
  await page.click('text=Enregistrer l\'odomètre');
  await page.waitForFunction(() => window.__odo);
  assert.strictEqual((await page.evaluate(() => window.__odo)).fin, '56000');

  // Revenu
  await page.click('.onglet[data-vue=revenu]');
  await page.fill('input[name=client]', 'Client inc.');
  await page.fill('#formRevenu input[name=montant]', '1000,00');
  await page.fill('#formRevenu input[name=noFacture]', '2026-040');
  assert.ok(sansEspaces(await page.textContent('#apercuRevenu')).includes('1149,75'));
  await page.click('#segTaxes button[data-valeur=Aucune]');
  assert.ok(sansEspaces(await page.textContent('#apercuRevenu')).includes('Total1000,00'));
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-revenu.png') });
  await page.click('text=Enregistrer le revenu');
  await page.waitForFunction(() => window.__revenu);
  const rev = await page.evaluate(() => window.__revenu);
  assert.strictEqual(rev.montant, '1000,00');
  assert.strictEqual(rev.taxes, 'Aucune');
  assert.strictEqual(rev.noFacture, '2026-040');

  // Liste des revenus : modifier un montant, puis supprimer
  await page.waitForSelector('#listeRevenus tbody tr');
  assert.strictEqual(await page.locator('#listeRevenus tbody tr').count(), 2);
  await page.click('#listeRevenus tbody tr >> nth=1');
  assert.strictEqual(await page.textContent('#revTitre'), 'Modifier le revenu');
  assert.strictEqual(await page.inputValue('#formRevenu input[name=client]'), 'Taktik');
  await page.fill('#formRevenu input[name=montant]', '4900,50');
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-revenu-edition.png'), fullPage: true });
  await page.click('#revEnregistrer');
  await page.waitForFunction(() => window.__modif);
  const modif = await page.evaluate(() => window.__modif);
  assert.strictEqual(modif.ligne, 3);
  assert.strictEqual(modif.montant, '4900,50');
  assert.strictEqual(modif.avant.montant, 4875);
  await page.waitForFunction(() => document.querySelector('#revTitre').textContent === 'Nouveau revenu');
  await page.click('#listeRevenus tbody tr >> nth=0');
  await page.click('#revSupprimer');
  assert.strictEqual(await page.evaluate(() => window.__suppr), undefined, 'un seul toucher ne supprime pas');
  await page.click('#revSupprimer');
  await page.waitForFunction(() => window.__suppr);
  assert.strictEqual((await page.evaluate(() => window.__suppr)).ligne, 2);
  await page.waitForFunction(() => document.querySelectorAll('#listeRevenus tbody tr').length === 1);

  // --- Ordinateur ---
  const pc = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await pc.newPage();
  p2.on('pageerror', (e) => erreurs.push(e.message));
  await p2.setContent(avecFaux);
  await p2.waitForFunction(() => document.querySelector('#rMontant').textContent.includes('1'));
  assert.ok(await p2.isVisible('#zoneDepot'), 'zone de dépôt visible sur ordinateur');
  assert.ok(await p2.isVisible('.laterale'), 'barre latérale visible sur ordinateur');
  assert.ok(!(await p2.isVisible('.onglets')), 'barre du bas masquée sur ordinateur');
  await p2.waitForSelector('#listeRecentes .recente');
  if (captures) await p2.screenshot({ path: path.join(captures, 'ordinateur-entree.png') });
  await p2.click('.laterale [data-vue=dashboard]');
  await p2.waitForSelector('#dashContenu .grille-dash');
  if (captures) await p2.screenshot({ path: path.join(captures, 'ordinateur-dashboard.png'), fullPage: true });

  await navigateur.close();
  assert.deepStrictEqual(erreurs, []);
  console.log('✓ Interface : téléphone, envoi, dashboard, vérification, revenu, ordinateur');
})().catch((e) => { console.error(e); process.exit(1); });
