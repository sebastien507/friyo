# Factures — app iPhone (Expo)

App native au look CapScope, branchée sur votre Google Sheet par le script Apps Script (`../src/Mobile.gs`).
Écrans : **Entrée** (photo, photos, PDF, puis fiche à confirmer), **Dashboard**, **À vérifier**, **Revenus**, **Km**.

```
iPhone (app Factures) ──POST { jeton, action }──► Apps Script « API mobile » (accès : Anyone)
                                                    └─► vérifie l'empreinte SHA-256 du code appairé
                                                    └─► mêmes fonctions que l'app web (Sheets, Drive, Claude)
```

- Le code secret est créé dans le classeur et scanné une fois (code QR). L'iPhone le garde dans son **trousseau** ; le script n'en garde que l'empreinte.
- L'interface web (`doGet`) reste réservée au propriétaire du script, même via le déploiement public.
- Téléphone perdu : **Factures › Révoquer l'app iPhone** dans le classeur.

## 1. Côté Google (une fois)

1. **Recopier `Code.gs`** depuis `../paquet/Code.gs` (il contient l'API mobile), puis Ctrl+S.
2. **Mettre à jour l'app web existante** : *Deploy › Manage deployments › ✏ › New version › Deploy*.
3. **Créer le déploiement « API mobile »** : *Deploy › New deployment › Web app*
   - Description : `API mobile` · Execute as : **Me** · Who has access : **Anyone**
   - Copiez l'adresse (`…/exec`).
   - Compte Google Workspace : si « Anyone » n'est pas proposé, autorisez le partage hors domaine pour Apps Script dans la console d'administration Google.
4. **Appairer** : rechargez le classeur, puis *Factures › Appairer l'app iPhone* et collez l'adresse « API mobile ». Un code QR s'affiche.

## 2. Construire et installer l'app (sans Mac)

Prérequis : Node 20+, un compte Expo gratuit (expo.dev) et votre compte Apple Developer.

```bash
cd factures-autonome/mobile
npm install
npx eas-cli@latest login
npx eas-cli@latest init          # crée le projet Expo et ajoute son identifiant à app.json
npm run build:ios                 # build iOS dans le cloud + envoi vers App Store Connect
```

EAS demande votre identifiant Apple, crée les certificats et l'identifiant `com.sebastienbire.factures`, compile (15 à 25 min), puis envoie l'app dans App Store Connect.

3. Dans **App Store Connect › Apps › Factures › TestFlight**, ajoutez-vous comme testeur interne.
4. Sur l'iPhone, installez **TestFlight** (App Store), puis l'app **Factures**.
5. Ouvrez Factures › **Scanner le code** › visez le code QR du classeur. C'est prêt.

L'app n'est pas publique : seuls les testeurs que vous ajoutez peuvent l'installer. Pour une nouvelle version, relancez `npm run build:ios`.

## Développement

```bash
npm run typecheck                 # TypeScript
npx expo export -p web            # aperçu web (le trousseau est remplacé par le stockage du navigateur)
```

SDK Expo 54 (React Native 0.81). Les dossiers `ios/` et `android/` sont générés par EAS ; ne pas les créer à la main.
