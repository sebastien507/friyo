// Sécurité de l'API mobile (Mobile.gs) avec des services Apps Script simulés : node tests/mobile.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const assert = require('assert');

const src = path.join(__dirname, '..', 'src');
const code = ['Config.gs', 'Mobile.gs'].map((f) => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');

function contexte(utilisateurActif) {
  const props = {};
  const ctx = {
    console,
    props_: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }),
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_a, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()),
      base64Encode: (o) => Buffer.from(o.map((b) => (b + 256) % 256)).toString('base64'),
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => ({ texte: t }) }) },
    Session: { getActiveUser: () => ({ getEmail: () => utilisateurActif }), getEffectiveUser: () => ({ getEmail: () => 'moi@exemple.com' }) },
    // Fausses fonctions api* : vérifient l'accès comme les vraies (WebApp.gs).
    apiEtat: () => { ctx.verifierAcces_(); return { ok: 'etat' }; },
  };
  ['apiRecentes', 'apiDashboard', 'apiTeleverser', 'apiTraiter', 'apiAVerifier', 'apiValider', 'apiAjouterRevenu', 'apiKilometrage', 'apiAjouterTrajet', 'apiOdometre', 'apiRevenus', 'apiModifierRevenu', 'apiSupprimerRevenu', 'apiVersements', 'apiAjouterVersement', 'apiSupprimerVersement']
    .forEach((n) => { ctx[n] = () => n; });
  vm.createContext(ctx);
  vm.runInContext(code + ';this.verifierAcces_=verifierAcces_;this.doPost=doPost;this.hacherJeton_=hacherJeton_;', ctx);
  return { ctx, props };
}
const post = (ctx, corps) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(corps) } }).texte);

let n = 0;
const test = (nom, fn) => { fn(); n++; console.log('✓ ' + nom); };
const JETON = 'a'.repeat(64);

test('sans appairage : refus', () => {
  const { ctx } = contexte('');
  assert.strictEqual(post(ctx, { jeton: JETON, action: 'etat' }).code, 'NON_AUTORISE');
});

test('bon code : accès, et l\'action voit l\'accès mobile', () => {
  const { ctx, props } = contexte('');
  props.JETON_MOBILE_SHA256 = ctx.hacherJeton_(JETON);
  const r = post(ctx, { jeton: JETON, action: 'etat' });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.resultat, { ok: 'etat' });
});

test('mauvais code ou code vide : refus', () => {
  const { ctx, props } = contexte('');
  props.JETON_MOBILE_SHA256 = ctx.hacherJeton_(JETON);
  assert.strictEqual(post(ctx, { jeton: 'b'.repeat(64), action: 'etat' }).code, 'NON_AUTORISE');
  assert.strictEqual(post(ctx, { action: 'etat' }).code, 'NON_AUTORISE');
});

test('action inconnue refusée (pas d\'appel arbitraire de fonctions)', () => {
  const { ctx, props } = contexte('');
  props.JETON_MOBILE_SHA256 = ctx.hacherJeton_(JETON);
  assert.strictEqual(post(ctx, { jeton: JETON, action: 'installer' }).code, 'ACTION_INCONNUE');
  assert.strictEqual(post(ctx, { jeton: JETON, action: 'constructor' }).code, 'ACTION_INCONNUE');
});

test('l\'accès mobile ne persiste pas après la requête', () => {
  const { ctx, props } = contexte('');
  props.JETON_MOBILE_SHA256 = ctx.hacherJeton_(JETON);
  post(ctx, { jeton: JETON, action: 'etat' });
  assert.throws(() => ctx.verifierAcces_(), /Accès refusé/);
});

test('interface web : propriétaire accepté, anonyme ou autre compte refusé', () => {
  assert.doesNotThrow(() => contexte('moi@exemple.com').ctx.verifierAcces_());
  assert.throws(() => contexte('').ctx.verifierAcces_(), /Accès refusé/);
  assert.throws(() => contexte('autre@exemple.com').ctx.verifierAcces_(), /Accès refusé/);
});

test('seule l\'empreinte du code est conservée', () => {
  const { ctx, props } = contexte('');
  props.JETON_MOBILE_SHA256 = ctx.hacherJeton_(JETON);
  assert.ok(!JSON.stringify(props).includes(JETON));
});

console.log('\n' + n + ' tests réussis');
