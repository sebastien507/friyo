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

const faux = `
window.__appels = [];
const AV = [{ ligne: 5, fichierId: 'abc', date: '2026-11-03', fournisseur: 'Resto Le Coin', categorie: 'Repas et représentation',
  sousTotal: 40, tps: 2, tvq: 3.99, total: 52.5, usage: 1, remarques: 'Total ≠ sous-total + taxes (écart -6.51 $)' }];
const API = {
  apiEtat: () => ({ trimestre: 'T4 2026', aMettreDeCote: 1234.5, echeance: '2027-01-31', trimestrePrecedent: 'T3 2026',
    montantPrecedent: 980.12, echeancePrecedente: '2026-10-31', precedentAPayer: false, aVerifier: AV.length, enAttente: 0,
    categories: [{ nom: 'Repas et représentation', usage: 1 }, { nom: 'Télécommunications', usage: 0.5 }],
    tauxTps: 0.05, tauxTvq: 0.09975, tolerance: 0.05, cleConfiguree: true, urlClasseur: '#', urlDossier: '#' }),
  apiTeleverser: (f) => ({ id: 'id-' + f.nom, nom: f.nom }),
  apiTraiter: () => ({ statut: 'OK', depense: { fournisseur: 'Bureau en Gros', total: 45.2 } }),
  apiAVerifier: () => AV.slice(),
  apiValider: (d) => { window.__valide = d; AV.length = 0; return { restantes: 0 }; },
  apiAjouterRevenu: (d) => { window.__revenu = d; return { ok: true }; },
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
const avecFaux = html.replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1"><script>' + faux + '</script>');

(async () => {
  const navigateur = await chromium.launch();
  const erreurs = [];

  // --- Téléphone ---
  const tel = await navigateur.newContext({ ...devices['iPhone 13'] });
  const page = await tel.newPage();
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.setContent(avecFaux);
  await page.waitForFunction(() => document.querySelector('#rMontant').textContent.includes('1'));
  assert.ok((await page.textContent('#rMontant')).includes('234,50'));
  assert.ok(await page.isVisible('label.gros-bouton'), 'bouton photo visible sur téléphone');
  assert.ok(!(await page.isVisible('#zoneDepot')), 'zone de dépôt masquée sur téléphone');
  assert.strictEqual(await page.getAttribute('#inputPhoto', 'capture'), 'environment');
  assert.strictEqual(await page.textContent('#badge'), '1');
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-ajouter.png'), fullPage: true });

  // Envoi d'un PDF
  await page.setInputFiles('#inputFichiers', { name: 'facture.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await page.waitForSelector('.etat.ok');
  assert.ok((await page.textContent('#file')).includes('Bureau en Gros'));

  // À vérifier : écart détecté puis corrigé en un clic
  await page.click('.onglet[data-vue=verifier]');
  await page.waitForSelector('#listeVerifier article');
  assert.ok((await page.textContent('.ecart')).includes('Écart'));
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-verifier.png'), fullPage: true });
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

  // Revenu
  await page.click('.onglet[data-vue=revenu]');
  await page.fill('input[name=client]', 'Client inc.');
  await page.fill('input[name=montant]', '1000,00');
  assert.ok((await page.textContent('#apercuRevenu')).replace(/\s/g, '').includes('1149,75'));
  if (captures) await page.screenshot({ path: path.join(captures, 'mobile-revenu.png'), fullPage: true });
  await page.click('text=Ajouter le revenu');
  await page.waitForFunction(() => window.__revenu);
  assert.strictEqual((await page.evaluate(() => window.__revenu)).montant, '1000,00');

  // --- Ordinateur ---
  const pc = await navigateur.newContext({ viewport: { width: 1280, height: 800 } });
  const p2 = await pc.newPage();
  p2.on('pageerror', (e) => erreurs.push(e.message));
  await p2.setContent(avecFaux);
  await p2.waitForFunction(() => document.querySelector('#rMontant').textContent.includes('1'));
  assert.ok(await p2.isVisible('#zoneDepot'), 'zone de dépôt visible sur ordinateur');
  if (captures) await p2.screenshot({ path: path.join(captures, 'ordinateur.png') });

  await navigateur.close();
  assert.deepStrictEqual(erreurs, []);
  console.log('✓ Interface : téléphone, envoi, vérification, revenu, ordinateur');
})().catch((e) => { console.error(e); process.exit(1); });
