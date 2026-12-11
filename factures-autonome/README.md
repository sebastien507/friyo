# Factures & dépenses – travailleur autonome (Québec, TPS/TVQ)

Application 100 % Google (Apps Script + Sheets + Drive), sans serveur, utilisable sur téléphone et ordinateur avec le même compte Google. Les factures sont lues automatiquement par l'API Claude (vision).

```
Téléphone (photo) ─┐
Ordinateur (glisser-déposer) ─┼─► Drive « Factures à traiter » ─► déclencheur (5 min) ─► Claude ─► onglet Dépenses
App Google Drive / drive.google.com ─┘                                         └─► Drive « Factures traitées/AAAA-MM »
```

**App iPhone native** : voir [`mobile/README.md`](mobile/README.md) (Expo, installée par TestFlight, appairée au classeur par code QR).

## Contenu

| Fichier | Rôle |
|---|---|
| `src/Config.gs` | Noms d'onglets, colonnes, valeurs **initiales** des paramètres et catégories |
| `src/Installation.gs` | `installer()` : crée/répare les onglets, formules, dossiers et le déclencheur |
| `src/Traitement.gs` | `traiterNouvellesFactures()` : lecture, contrôle, écriture, renommage, classement |
| `src/Claude.gs` | Appel de l'API Claude (sorties structurées JSON, repli serveur si refus) |
| `src/Logique.gs` | Règles de validation (« À vérifier »), testées localement |
| `src/WebApp.gs`, `Index.html`, `Styles.html`, `App.html` | Application web responsive, au look de CapScope (mêmes couleurs, police Inter, logo, barre latérale) |
| `src/Formulaire.gs` | Google Form optionnel pour saisir les revenus |
| `src/Menu.gs` | Menu « Factures » dans le classeur |
| `src/Mobile.gs` | API de l'app iPhone (`doPost`, code secret appairé par QR) |
| `mobile/` | App iPhone (Expo / React Native) |

## Installation (≈ 10 minutes)

1. **Créer le classeur** : sheets.new → nommez-le (ex. « Comptabilité 2026 »).
2. **Ouvrir l'éditeur** : *Extensions › Apps Script*.
3. **Copier les 5 fichiers du dossier `paquet/`** (version prête à coller, générée depuis `src/`) :
   - `Code.gs` : remplacez tout le contenu du fichier `Code.gs` déjà présent dans l'éditeur ;
   - `Index.html`, `Styles.html`, `App.html` : bouton **+** › HTML, nommez-les `Index`, `Styles`, `App` (sans `.html`), collez le contenu ;
   - `appsscript.json` : *Paramètres du projet* (roue dentée) › cochez « Afficher le fichier manifeste appsscript.json », revenez à l'éditeur et remplacez son contenu ;
   - Alternative pour développeurs : `clasp` (`clasp clone <scriptId> --rootDir src`, puis `clasp push`).
4. **Enregistrer** (icône disquette), puis **lancer `installer`** : choisissez la fonction `installer` dans la barre d'outils › Exécuter › autorisez l'accès (Sheets, Drive, Forms, requêtes externes). Cela crée les 5 onglets, les dossiers Drive *Factures à traiter* et *Factures traitées*, et le déclencheur aux 5 minutes.
5. **Clé API Claude** : rechargez le classeur, puis menu *Valmo Balance › Définir la clé API Claude* (clé `sk-ant-…` obtenue sur console.anthropic.com). Elle est stockée dans les **propriétés du script**, jamais dans le classeur. Vérifiez avec *Valmo Balance › Tester la connexion à Claude*.
   (Ou à la main : *Paramètres du projet › Propriétés du script* › `ANTHROPIC_API_KEY`.)
6. **Déployer l'app web** : *Déployer › Nouveau déploiement › Application Web*, exécuter en tant que **moi**, accès **moi uniquement**. Copiez l'URL `…/exec` (aussi disponible via *Valmo Balance › Ouvrir l'application web*).
7. **Téléphone** : ouvrez l'URL dans Safari (iPhone) ou Chrome (Android), connecté au même compte Google, puis *Partager › Sur l'écran d'accueil* / *⋮ › Ajouter à l'écran d'accueil*.

> Après une modification du code, publiez une nouvelle version du déploiement (*Gérer les déploiements › Modifier › Nouvelle version*) pour garder la même URL.

## Utilisation

L'app reprend la présentation de CapScope : barre latérale sur ordinateur (Entrée, Dashboard, À vérifier, Revenus, liens vers le classeur et le dossier Drive), barre d'onglets en bas sur téléphone. Thème clair ou sombre selon le réglage de l'appareil.

- **Téléphone** : gros bouton *Prendre une photo* (ouvre l'appareil photo) ou *Choisir un fichier*. La photo est réduite à ~2000 px avant l'envoi, puis lue tout de suite : le résultat (✓ OK / ⚠ À vérifier) s'affiche en quelques secondes.
- **Ordinateur** : glissez plusieurs JPG/PNG/PDF dans la zone de dépôt.
- **Sans l'app** : déposez le fichier dans le dossier Drive *Factures à traiter* ; il est traité au prochain passage (≤ 5 min). Les photos HEIC sont converties par Drive.
- **À vérifier** : chaque facture douteuse affiche l'aperçu, la raison et des champs corrigeables. Boutons *Taxes depuis sous-total* / *Taxes incluses dans total*, puis *✓ Valider*.
- **Dashboard** : revenus, dépenses, déductible et bénéfice de l'année (flèches ← →), graphique entrées vs sorties par mois, TPS + TVQ à remettre par trimestre avec échéances, dépenses par catégorie avec la part déductible, et résumé T2125 / TP-80-V à copier.
- **Confirmation** : après chaque photo, une fiche « À confirmer » s'affiche sous le bouton : l'IA propose la catégorie et les montants, vous corrigez au besoin et validez. Paramètre `CONFIRMER_CHAQUE_FACTURE` (OUI par défaut ; NON = seules les factures douteuses restent à vérifier).
- **Classement** : les factures lues sont renommées et rangées dans le dossier du paramètre `DOSSIER_CLASSEMENT` (nom, lien ou ID d'un dossier Drive ; « Factures traitées » par défaut), dans des sous-dossiers AAAA-MM.
- **Impôt estimé** (Dashboard) : impôt fédéral et du Québec, RRQ et RQAP d'un travailleur autonome sur le profit net, à ce jour et en projection de fin d'année ; % à mettre de côté sur chaque paiement ; taux marginal ; effet d'une dépense de 1 000 $ ou d'un REER de 1 000 $ ; distance au palier inférieur. Les paliers, taux et maximums sont dans l'onglet Paramètres (clés IMPOT_*, RRQ_*, RQAP_*, FSS_TAUX) : mettez-les à jour chaque janvier. Estimation seulement (pas de DPA, d'autres revenus ni d'acomptes déjà versés).
- **Versements d'impôt et REER** (Dashboard, sous l'impôt estimé) : entrez vos acomptes provisionnels (ARC, Revenu Québec) et vos cotisations REER pour l'année d'impôt affichée. Le REER réduit le revenu imposable ; les acomptes donnent le reste à payer, séparé ARC / Revenu Québec. Données dans l'onglet « Impôts versés » (créé au premier usage).
- **Kilométrage** : ajoutez un trajet en quelques secondes. Une destination déjà utilisée reprend sa distance, son motif et l'aller-retour. Notez l'odomètre au début et à la fin de l'année (ou la lecture actuelle) pour obtenir le % d'usage affaires du véhicule.
- **Revenu** : formulaire simple (TPS/TVQ calculées). Ou directement dans l'onglet Revenus, ou via un Google Form (*Valmo Balance › Créer le formulaire de revenus*).

### Quand une facture passe « À vérifier »

Total ≠ sous-total + TPS + TVQ (au-delà de la `TOLERANCE`), confiance de lecture sous `SEUIL_CONFIANCE`, date illisible, future ou trop ancienne, fournisseur ou total manquant, devise étrangère, catégorie inconnue, document qui n'est pas une facture, ou échec de lecture après 3 essais. Remarques non bloquantes : TPS inhabituelle (articles non taxables, TVH) et n° de TPS du fournisseur absent (requis pour le CTI à partir de 30 $).

## Le classeur

| Onglet | Contenu |
|---|---|
| **Dashboard** | Filtre **Année** (B2), indicateurs, entrées vs sorties par mois (graphique), dépenses par catégorie, résumé T2125 / TP-80-V et texte prêt à copier. Trois colonnes étroites, sans cellules fusionnées : lisible dans l'app mobile Google Sheets. |
| **Dépenses** | A–N saisies (date, fournisseur, catégorie, sous-total, TPS, TVQ, total, % usage affaires, statut, remarques, n° TPS/TVQ, lien vers la facture…). O–X **calculées** : % déductible, % CTI/RTI, montant déductible, CTI, RTI, année, trimestre, mois, ligne T2125, poste TP-80-V. |
| **Revenus** | Date, client, description, montant avant taxes, taxes facturées (`TPS+TVQ`, `TPS seulement`, `Aucune`), n° facture → TPS/TVQ perçues et total calculés. |
| **Kilométrage** | Registre des trajets d'affaires (date, destination, motif, km, aller-retour) et odomètre par année (début, fin ou lecture actuelle). Calcule km affaires ÷ km totaux = **% d'usage affaires**, appliqué automatiquement aux dépenses de la catégorie Véhicule (paramètre CATEGORIE_VEHICULE) de la même année (colonne « % usage appliqué » de Dépenses). Sans odomètre complet, le % saisi sur chaque facture s'applique. |
| **Taxes par trimestre** | Par trimestre : TPS/TVQ perçues − CTI/RTI = **à remettre**, échéance (fin du trimestre + `DELAI_ECHEANCE_MOIS`), état. Plus : **à mettre de côté pour le trimestre en cours** et montant du trimestre précédent. |
| **Paramètres** | Taux, tolérance, seuil de confiance, délai, modèle et effort Claude, et la table des catégories (% déductible, % CTI/RTI, % usage par défaut, ligne T2125, poste TP-80-V, indice de lecture). **Tout est modifiable** : les formules et la lecture automatique s'y réfèrent. |

Les colonnes calculées tiennent dans une formule placée dans l'en-tête (`={"titre"; ARRAYFORMULA(...)}`) : n'écrivez pas dans ces colonnes. Si vous supprimez l'en-tête par erreur, relancez *Valmo Balance › Installer / réparer* (vos données sont conservées ; seuls le Dashboard et Taxes par trimestre, entièrement calculés, sont reconstruits).

### Règles fiscales appliquées (paramétrables)

- **CTI/RTI** = TPS (TVQ) × % CTI/RTI de la catégorie × % usage affaires.
- **Montant déductible** = (Total × % usage − CTI − RTI) × % déductible. Les taxes non récupérables font donc partie de la dépense.
- **Repas et représentation** : 50 % déductible, CTI/RTI à 50 %.
- **Assurances, frais bancaires** : CTI/RTI à 0 % (services exonérés).
- **Dépenses mixtes** (véhicule, télécom, bureau à domicile) : % usage par défaut prudent (50 %, 50 %, 15 %), à ajuster dans Paramètres et facture par facture.
- **Équipement** : 0 % déductible d'un coup (amortissement/DPA à calculer à part), CTI à 100 %.
- **Personnel** : 0 % partout.

## Coûts

Google Apps Script, Sheets, Drive et Forms : gratuits avec un compte Google (quotas largement suffisants pour un travailleur autonome). Seuls les appels à l'API Claude sont facturés par Anthropic, à l'usage. Le modèle par défaut est `claude-opus-5-5` à effort `low`. Pour réduire le coût par facture, inscrivez un autre modèle dans `MODELE_CLAUDE` (ex. `claude-haiku-5-5`) ; si ce modèle n'offre pas le repli serveur, le script réessaie automatiquement sans ce repli.

## Limites connues

- Trimestres civils (janv.–mars, etc.), comme pour la plupart des particuliers en affaires. Méthode ordinaire seulement (pas la méthode rapide).
- Revenus facturés en TVH (clients d'autres provinces) : non gérés, à saisir manuellement.
- « Ajouter à l'écran d'accueil » crée un raccourci plein écran. Ce n'est pas une PWA complète avec service worker : Apps Script ne permet pas de servir un manifeste depuis l'URL de l'app.
- Les lignes T2125 et les libellés TP-80-V sont fournis à titre indicatif : validez-les avec votre comptable ou les guides de l'ARC et de Revenu Québec.

## Tests locaux

```bash
node tests/logique.test.js   # règles de validation et calculs fiscaux
node tests/mobile.test.js    # sécurité de l'API mobile
node tests/ui.test.js        # interface (Playwright) avec un faux google.script.run
node tools/construire-paquet.js # paquet d'installation (paquet/)
node tools/construire-demo.js # démo autonome (données fictives) dans demo/index.html
```
