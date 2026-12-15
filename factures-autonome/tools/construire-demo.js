// Génère une démo autonome de l'app (interface réelle + faux serveur en mémoire).
// Usage : node tools/construire-demo.js [fichier-sortie]   (défaut : demo/index.html)
// La démo n'appelle ni Google ni Claude : les « lectures » de factures sont simulées.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'src');
const lire = (f) => fs.readFileSync(path.join(src, f), 'utf8');
const sortie = process.argv[2] || path.join(__dirname, '..', 'demo', 'index.html');

const serveurDemo = `
${lire('Config.gs')}
${lire('Logique.gs')}
(function () {
  const P = {
    tauxTps: 0.05, tauxTvq: 0.09975, tolerance: 0.05, delaiMois: 1, categorieVehicule: 'Véhicule',
    categories: CATEGORIES_DEFAUT.map((c) => ({ nom: c[0], pctDeductible: c[1], pctCti: c[2], usageDefaut: c[3], t2125: c[4] })),
  };
  const auj = new Date();
  const annee = auj.getFullYear();
  const iso = (d) => aaaaMmJj_(d);
  const jour = (m, j) => new Date(annee, m - 1, j);
  const taxes = (st) => ({ tps: arrondir2_(st * 0.05), tvq: arrondir2_(st * 0.09975) });
  let compteur = 0;
  const dep = (m, j, fournisseur, categorie, st, extra) => {
    const t = taxes(st);
    const cat = categorieParNom_(P, categorie);
    return Object.assign({ id: ++compteur, date: jour(m, j), fournisseur, categorie, sousTotal: st, tps: t.tps, tvq: t.tvq,
      total: arrondir2_(st + t.tps + t.tvq), usage: cat ? cat.usageDefaut : 1, statut: 'OK', remarques: '', ajoute: jour(m, j) }, extra || {});
  };
  const DEPENSES = [
    dep(1, 8, 'Adobe', 'Abonnements et logiciels', 34.49),
    dep(1, 22, 'Bureau en Gros', 'Fournitures et frais de bureau', 87.4),
    dep(2, 5, 'Vidéotron', 'Télécommunications', 95),
    dep(2, 19, 'Ordre des ingénieurs', 'Taxes, permis et cotisations', 410),
    dep(3, 12, 'Restaurant Le Petit Bistro', 'Repas et représentation', 68.2),
    dep(3, 28, 'Esso', 'Véhicule', 74.1),
    dep(4, 15, 'Apple', 'Équipement (amortissement)', 2199),
    dep(5, 6, 'Vidéotron', 'Télécommunications', 95),
    dep(5, 21, 'Air Canada', 'Frais de déplacement', 486),
    dep(6, 10, 'Hydro-Québec', 'Bureau à domicile', 142.3, { tps: 7.12, tvq: 14.19, total: 163.61 }),
    dep(7, 3, 'Google Workspace', 'Abonnements et logiciels', 21),
    dep(8, 14, 'Cabinet Comptable Tremblay', 'Honoraires professionnels', 650),
    dep(9, 9, 'Shell', 'Véhicule', 81.6),
    dep(9, 25, 'Postes Canada', 'Livraison et frais postaux', 23.5),
    dep(10, 7, 'Vidéotron', 'Télécommunications', 95),
    dep(10, 30, 'Café Olimpico', 'Repas et représentation', 24.6),
    dep(11, 4, 'Esso', 'Véhicule', 77.3),
    dep(11, 18, 'Bureau en Gros', 'Fournitures et frais de bureau', 46.95),
    dep(11, 26, 'Brasserie Le Coin', 'Repas et représentation', 92.5,
      { tps: 4.63, tvq: 9.23, total: 121.36, statut: 'À vérifier', ajoute: new Date(auj.getTime() - 86400000),
        remarques: 'Total ≠ sous-total + taxes (écart -15.00 $) • Lecture : pourboire de 15 $ écrit à la main' }),
    dep(11, 27, 'Uber', 'Frais de déplacement', 31.4,
      { statut: 'À vérifier', ajoute: auj, remarques: 'Lecture incertaine (confiance 62 %) • Date illisible, déduite du courriel' }),
  ].filter((d) => d.date <= auj);
  const REVENUS = [
    [1, 31, 'Lumen Design inc.', 4800], [2, 28, 'Lumen Design inc.', 5200], [3, 31, 'Groupe Axis', 3150],
    [4, 30, 'Lumen Design inc.', 4950], [5, 30, 'Taktik Manufacturing', 6200], [6, 30, 'Groupe Axis', 2800],
    [7, 31, 'Taktik Manufacturing', 5400], [8, 29, 'Lumen Design inc.', 3900], [9, 30, 'Taktik Manufacturing', 6800],
    [10, 31, 'Groupe Axis', 4100], [11, 15, 'Client Boston LLC', 3000, 'Aucune'], [11, 28, 'Taktik Manufacturing', 5750],
  ].map((r, i) => ({ id: i + 1, date: jour(r[0], r[1]), client: r[2], description: '', noFacture: '#00' + (24 + i), montant: r[3], taxes: r[4] || 'TPS+TVQ' })).filter((r) => r.date <= auj);

  // Registre kilométrique : trajets types répétés pendant l'année.
  const TYPES_TRAJETS = [
    ['Taktik Manufacturing, Laval', 'Suivi de production', 38],
    ['Groupe Axis, Longueuil', 'Revue de conception', 27],
    ['Lumen Design, Montréal', 'Atelier client', 14],
    ['Laboratoire CSA, Pointe-Claire', 'Essais de certification', 31],
    ['Bureau en Gros, Brossard', 'Achat de fournitures', 9],
  ];
  const TRAJETS = [];
  for (let m = 1; m <= 12; m++) {
    [4, 11, 17, 24].forEach((j, i) => {
      const t = TYPES_TRAJETS[(m + i) % TYPES_TRAJETS.length];
      const d = jour(m, j);
      if (d <= auj && !(m % 3 === 0 && i === 3)) TRAJETS.push({ id: TRAJETS.length + 1, date: d, destination: t[0], motif: t[1], km: t[2], allerRetour: t[2] > 10 });
    });
  }
  const ODOMETRE = { [annee]: { debut: 48210, fin: 48210 + Math.round(600 * (auj.getMonth() + auj.getDate() / 31)) } };
  const km1 = (n) => Math.round(n * 10) / 10;
  const kmAnnee = (a) => {
    const de = TRAJETS.filter((t) => t.date.getFullYear() === a);
    const aff = de.reduce((s, t) => s + kmComptes_(t.km, t.allerRetour), 0);
    const o = ODOMETRE[a] || { debut: '', fin: '' };
    return { de, aff, o, pct: pctUsageVehicule_(aff, o.debut, o.fin) };
  };

  const VERSEMENTS = [
    { ligne: 2, date: annee + '-06-15', type: 'Acompte fédéral (ARC)', montant: 900, anneeImpot: annee, note: 'acompte du 15 juin' },
    { ligne: 3, date: annee + '-06-15', type: 'Acompte Québec (Revenu Québec)', montant: 1800, anneeImpot: annee, note: 'acompte du 15 juin' },
    { ligne: 4, date: annee + '-09-15', type: 'Acompte fédéral (ARC)', montant: 900, anneeImpot: annee, note: 'acompte du 15 septembre' },
    { ligne: 5, date: annee + '-09-15', type: 'Acompte Québec (Revenu Québec)', montant: 1800, anneeImpot: annee, note: 'acompte du 15 septembre' },
    { ligne: 6, date: annee + '-02-20', type: 'Cotisation REER', montant: 3000, anneeImpot: annee, note: '' },
  ].filter((v) => v.date <= aaaaMmJj_(auj));
  const LECTURES = [
    { fournisseur: 'Bureau en Gros', categorie: 'Fournitures et frais de bureau', st: 39.99 },
    { fournisseur: 'Tim Hortons', categorie: 'Repas et représentation', st: 18.4, verifier: 'Lecture incertaine (confiance 58 %)' },
    { fournisseur: 'Canva Pty Ltd', categorie: 'Abonnements et logiciels', st: 16.99 },
    { fournisseur: 'Stationnement Indigo', categorie: 'Frais de déplacement', st: 14.78 },
  ];

  const trimestreCourant = () => {
    const q = trimestreDe_(auj);
    const ag = agregerAnnee_(DEPENSES, REVENUS, P, annee, kmAnnee(annee).pct);
    const prec = q === 1 ? agregerAnnee_(DEPENSES, REVENUS, P, annee - 1, kmAnnee(annee - 1).pct).trimestres[3] : ag.trimestres[q - 2];
    const echeance = (a, t) => iso(new Date(a, t * 3 + 1, 0));
    const ap = q === 1 ? annee - 1 : annee, qp = q === 1 ? 4 : q - 1;
    return { q, net: ag.trimestres[q - 1].net, ech: echeance(annee, q), prec: prec.net, ap, qp, echPrec: echeance(ap, qp) };
  };

  const API = {
    apiEtat() {
      const t = trimestreCourant();
      return {
        trimestre: 'T' + t.q + ' ' + annee, aMettreDeCote: t.net, echeance: t.ech,
        trimestrePrecedent: 'T' + t.qp + ' ' + t.ap, montantPrecedent: t.prec, echeancePrecedente: t.echPrec,
        precedentAPayer: t.echPrec >= iso(auj), aVerifier: DEPENSES.filter((d) => d.statut === STATUT.VERIFIER).length, enAttente: 0,
        categories: P.categories.map((c) => ({ nom: c.nom, usage: c.usageDefaut })),
        tauxTps: P.tauxTps, tauxTvq: P.tauxTvq, tolerance: P.tolerance, cleConfiguree: true, urlClasseur: '#', urlDossier: '#', urlClassement: '#',
        categorieVehicule: P.categorieVehicule, moduleTaxes: true, pctVehicule: kmAnnee(annee).pct,
      };
    },
    apiRecentes() {
      return DEPENSES.slice().sort((a, b) => b.ajoute - a.ajoute || b.id - a.id).slice(0, 6)
        .map((d) => ({ date: iso(d.date), fournisseur: d.fournisseur, categorie: d.categorie, total: d.total, statut: d.statut }));
    },
    apiDashboard(a) {
      const res = agregerAnnee_(DEPENSES, REVENUS, P, Number(a), kmAnnee(Number(a)).pct);
      res.aVerifier = DEPENSES.filter((d) => d.statut === STATUT.VERIFIER).length;
      res.habituelles = depensesHabituelles_(DEPENSES, P, Number(a), auj);
      res.echeances = [1, 2, 3, 4].map((q) => iso(new Date(Number(a), q * 3 + 1, 0)));
      const fiscal = { annee: 2026, fedPaliers: [58523, 117045, 181440, 258482], fedTaux: [0.14, 0.205, 0.26, 0.29, 0.33], fedMontantPersonnel: 16452, abattementQc: 0.165,
    qcPaliers: [54345, 108680, 132245], qcTaux: [0.14, 0.19, 0.24, 0.2575], qcMontantPersonnel: 18952, rrqTauxBase: 0.106, rrqTauxSupp1: 0.02,
    rrqTauxSupp2: 0.08, rrqExemption: 3500, rrqMga: 74600, rrqMsga: 85000, rqapTaux: 0.00764, rqapMax: 103000, fssTaux: 0 };
      const vt = API.apiVersements(a).totaux;
      res.impots = estimerImpots_(res.totaux.benefice, res.totaux.revenus, fiscal, vt);
      res.impots.anneeParametres = 2026;
      if (Number(a) === annee) {
        const fraction = (auj - new Date(annee, 0, 1)) / (new Date(annee + 1, 0, 1) - new Date(annee, 0, 1));
        if (fraction >= 0.2 && fraction < 0.98) res.impotsProjection = estimerImpots_(res.totaux.benefice / fraction, res.totaux.revenus / fraction, fiscal, vt);
      }
      return res;
    },
    apiTeleverser(f) { return { id: 'demo-' + (++compteur), nom: f.nom }; },
    apiTraiter() {
      const l = LECTURES[compteur % LECTURES.length];
      const d = dep(auj.getMonth() + 1, auj.getDate(), l.fournisseur, l.categorie, l.st,
        { statut: STATUT.VERIFIER, remarques: l.verifier || 'À confirmer (catégorie proposée par l\\'IA)', ajoute: new Date() });
      DEPENSES.push(d);
      return {
        statut: d.statut, depense: { fournisseur: d.fournisseur, total: d.total, date: iso(d.date), categorie: d.categorie },
        facture: { ligne: d.id, fichierId: '', date: iso(d.date), fournisseur: d.fournisseur, categorie: d.categorie,
          sousTotal: d.sousTotal, tps: d.tps, tvq: d.tvq, total: d.total, usage: d.usage, remarques: d.remarques },
      };
    },
    apiAVerifier() {
      return DEPENSES.filter((d) => d.statut === STATUT.VERIFIER).reverse().map((d) => ({
        ligne: d.id, fichierId: '', date: iso(d.date), fournisseur: d.fournisseur, categorie: d.categorie,
        sousTotal: d.sousTotal, tps: d.tps, tvq: d.tvq, total: d.total, usage: d.usage, remarques: d.remarques,
      }));
    },
    apiValider(v) {
      const d = DEPENSES.find((x) => x.id === Number(v.ligne));
      if (!d) throw new Error('Dépense introuvable');
      const date = parseDateIso_(v.date);
      if (!date) throw new Error('Date invalide (AAAA-MM-JJ)');
      Object.assign(d, { date, fournisseur: v.fournisseur, categorie: v.categorie, sousTotal: v.sousTotal, tps: v.tps, tvq: v.tvq,
        total: v.total, usage: v.usage, statut: STATUT.OK, remarques: 'Vérifié' });
      return { restantes: DEPENSES.filter((x) => x.statut === STATUT.VERIFIER).length };
    },
    apiVersements(a) {
      a = Number(a);
      const liste = VERSEMENTS.filter((v) => v.anneeImpot === a).map((v) => ({ ...v })).sort((x, y) => (x.date < y.date ? 1 : -1));
      const t = { reer: 0, acompteFed: 0, acompteQc: 0 };
      liste.forEach((v) => { if (v.type === 'Cotisation REER') t.reer += v.montant; else if (v.type.startsWith('Acompte fédéral')) t.acompteFed += v.montant; else t.acompteQc += v.montant; });
      return { annee: a, liste, totaux: t, types: ['Acompte fédéral (ARC)', 'Acompte Québec (Revenu Québec)', 'Cotisation REER'] };
    },
    apiAjouterVersement(v) {
      const date = parseDateIso_(v.date);
      const montant = versNombre_(v.montant);
      if (!date) throw new Error('Date invalide');
      if (!(montant > 0)) throw new Error('Montant invalide');
      VERSEMENTS.push({ ligne: VERSEMENTS.length + 2, date: iso(date), type: v.type, montant: arrondir2_(montant), anneeImpot: Number(v.anneeImpot) || date.getFullYear(), note: v.note || '' });
      return API.apiVersements(Number(v.anneeImpot) || date.getFullYear());
    },
    apiSupprimerVersement(v) {
      const i = VERSEMENTS.findIndex((x) => x.ligne === Number(v.ligne));
      if (i === -1) throw new Error('Versement introuvable');
      const a = VERSEMENTS[i].anneeImpot;
      VERSEMENTS.splice(i, 1);
      return API.apiVersements(a);
    },
    apiRevenus(a) {
      a = Number(a);
      const liste = REVENUS.filter((r) => r.date.getFullYear() === a).map((r) => {
        const t = taxesRevenu_(r.montant, r.taxes, P);
        return { ligne: r.id, date: iso(r.date), client: r.client, description: r.description || '', montant: r.montant, taxes: r.taxes,
          noFacture: r.noFacture || '', tps: t.tps, tvq: t.tvq, total: arrondir2_(r.montant + t.tps + t.tvq) };
      }).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : y.ligne - x.ligne));
      const s = (k) => arrondir2_(liste.reduce((t, r) => t + r[k], 0));
      return { annee: a, liste, montant: s('montant'), tps: s('tps'), tvq: s('tvq'), total: s('total') };
    },
    apiModifierRevenu(v) {
      const r = REVENUS.find((x) => x.id === Number(v.ligne));
      const date = parseDateIso_(v.date);
      const montant = versNombre_(v.montant);
      if (!r) throw new Error('Revenu introuvable');
      if (!date) throw new Error('Date invalide');
      if (!(montant > 0)) throw new Error('Montant invalide');
      if (!String(v.noFacture || '').trim()) throw new Error('N° de facture manquant');
      Object.assign(r, { date, client: v.client, description: v.description, montant, taxes: v.taxes, noFacture: v.noFacture });
      return API.apiRevenus(date.getFullYear());
    },
    apiSupprimerRevenu(v) {
      const i = REVENUS.findIndex((x) => x.id === Number(v.ligne));
      if (i === -1) throw new Error('Revenu introuvable');
      const a = REVENUS[i].date.getFullYear();
      REVENUS.splice(i, 1);
      return API.apiRevenus(a);
    },
    apiKilometrage(a) {
      a = Number(a);
      const k = kmAnnee(a);
      const vues = {};
      const destinations = [];
      TRAJETS.slice().reverse().forEach((t) => {
        if (vues[t.destination]) return;
        vues[t.destination] = true;
        destinations.push({ destination: t.destination, motif: t.motif, km: t.km, allerRetour: t.allerRetour });
      });
      const mois = Array(12).fill(0);
      k.de.forEach((t) => { mois[t.date.getMonth()] += kmComptes_(t.km, t.allerRetour); });
      const total = k.o.debut !== '' && k.o.fin !== '' && k.o.fin > k.o.debut ? k.o.fin - k.o.debut : '';
      return {
        annee: a, kmAffaires: km1(k.aff), odoDebut: k.o.debut, odoFin: k.o.fin, kmTotaux: total, pct: k.pct, nbTrajets: k.de.length,
        mois: mois.map(km1), destinations,
        trajets: k.de.slice().sort((x, y) => y.date - x.date || y.id - x.id).slice(0, 8)
          .map((t) => ({ date: iso(t.date), destination: t.destination, motif: t.motif, km: kmComptes_(t.km, t.allerRetour), allerRetour: t.allerRetour })),
      };
    },
    apiAjouterTrajet(v) {
      const date = parseDateIso_(v.date);
      const n = versNombre_(v.km);
      if (!date) throw new Error('Date invalide');
      if (!(n > 0)) throw new Error('Distance invalide');
      if (!String(v.destination || '').trim()) throw new Error('Destination manquante');
      TRAJETS.push({ id: TRAJETS.length + 1, date, destination: v.destination.trim(), motif: v.motif || '', km: km1(n), allerRetour: !!v.allerRetour });
      return API.apiKilometrage(date.getFullYear());
    },
    apiOdometre(v) {
      const debut = versNombre_(v.debut), fin = versNombre_(v.fin);
      if (debut !== null && fin !== null && fin <= debut) throw new Error("L'odomètre de fin doit dépasser celui du début");
      ODOMETRE[Number(v.annee)] = { debut: debut === null ? '' : debut, fin: fin === null ? '' : fin };
      return API.apiKilometrage(Number(v.annee));
    },
    apiAjouterRevenu(v) {
      const date = parseDateIso_(v.date);
      const montant = versNombre_(v.montant);
      if (!date) throw new Error('Date invalide');
      if (!(montant > 0)) throw new Error('Montant invalide');
      if (!String(v.client || '').trim()) throw new Error('Client manquant');
      if (!String(v.noFacture || '').trim()) throw new Error('N° de facture manquant');
      REVENUS.push({ id: REVENUS.length + 100, date, client: v.client, description: v.description || '', noFacture: v.noFacture || '', montant, taxes: v.taxes });
      return { ok: true };
    },
  };
  const DELAIS = { apiTraiter: 1600, apiTeleverser: 500 };
  window.google = { script: { get run() {
    const ctx = { ok: () => {}, ko: () => {} };
    const p = new Proxy({}, { get(_, k) {
      if (k === 'withSuccessHandler') return (f) => { ctx.ok = f; return p; };
      if (k === 'withFailureHandler') return (f) => { ctx.ko = f; return p; };
      return (...a) => setTimeout(() => {
        let r;
        try { r = JSON.parse(JSON.stringify(API[k](...a))); } catch (e) { ctx.ko(e); return; }
        ctx.ok(r);
      }, DELAIS[k] || 150);
    } });
    return p;
  } } };
})();
`;

const bandeauDemo = `<div class="demo-note">Démo · données fictives. Les envois de fichiers sont simulés : rien ne quitte votre navigateur.</div>`;
const styleDemo = `<style>
  .demo-note { margin: 0 0 16px; padding: 8px 12px; border-radius: 10px; background: var(--accent-soft); color: var(--accent-on-soft); font-size: 12px; font-weight: 600; }
  .page { padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
  @media (min-width: 900px) { .page { padding-left: 32px; padding-right: 32px; } }
</style>`;

let page = lire('Index.html').replace(/<\?!= include\('(\w+)'\); \?>/g, (_, nom) => lire(nom + '.html'));
// La page publiée reçoit son propre squelette : on garde seulement le contenu.
const tete = (page.match(/<head>([\s\S]*?)<\/head>/) || [])[1] || '';
const corps = (page.match(/<body>([\s\S]*?)<\/body>/) || [])[1] || '';
const sansBase = tete.replace(/<base[^>]*>\s*/, '').replace(/<meta charset[^>]*>\s*/, '');
const contenu = [
  '<title>Démo Valmo Balance</title>',
  '<meta name="claude:viewport-fit-sides" content="cover">',
  sansBase.trim(),
  styleDemo,
  '<script>', serveurDemo, '</script>',
  corps.replace('<main class="page">', () => '<main class="page">\n        ' + bandeauDemo).trim(),
].join('\n');

fs.mkdirSync(path.dirname(sortie), { recursive: true });
fs.writeFileSync(sortie, contenu);
console.log('Démo écrite : ' + sortie + ' (' + Math.round(contenu.length / 1024) + ' Ko)');
