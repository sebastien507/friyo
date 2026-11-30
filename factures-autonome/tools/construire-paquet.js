// Assemble un paquet d'installation simple : un seul Code.gs + 3 fichiers HTML + le manifeste.
// Usage : node tools/construire-paquet.js   (écrit dans paquet/)
const fs = require('fs');
const path = require('path');

const racine = path.join(__dirname, '..');
const src = path.join(racine, 'src');
const sortie = path.join(racine, 'paquet');
const lire = (f) => fs.readFileSync(path.join(src, f), 'utf8');

// Config en premier : les autres fichiers utilisent ses constantes.
// Installation en premier : Apps Script propose par défaut la première fonction publique du fichier (installer).
const ordre = ['Installation.gs', 'Config.gs', 'Logique.gs', 'Commun.gs', 'Claude.gs', 'Traitement.gs', 'WebApp.gs', 'Formulaire.gs', 'Menu.gs'];
const autres = fs.readdirSync(src).filter((f) => f.endsWith('.gs') && !ordre.includes(f));
if (autres.length) throw new Error('Fichiers .gs non listés : ' + autres.join(', '));

const code = [
  '/**',
  ' * Factures & dépenses – travailleur autonome (Québec, TPS/TVQ)',
  ' * Fichier unique généré à partir de src/ (node tools/construire-paquet.js).',
  ' * Collez-le en entier dans Code.gs de l\'éditeur Apps Script.',
  ' */',
  '',
  ...ordre.map((f) => '// ======================================================== ' + f + '\n\n' + lire(f).trim() + '\n'),
].join('\n');

fs.mkdirSync(sortie, { recursive: true });
fs.writeFileSync(path.join(sortie, 'Code.gs'), code);
['Index.html', 'Styles.html', 'App.html', 'appsscript.json'].forEach((f) => fs.copyFileSync(path.join(src, f), path.join(sortie, f)));
console.log('Paquet écrit dans ' + sortie);
