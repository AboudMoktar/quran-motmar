# quran-motmar

Application de gestion de la branche locale de Motmar de la Ligue nationale du Saint Coran
(الرابطة الوطنية للقرآن الكريم — الفرع المحلي بمعتمر) : élèves, classes, enseignants, présences,
cahier de classe, progression coranique, cotisations, reçus, finances, messages aux parents.

Interface entièrement en arabe (RTL), pensée pour le téléphone, installable (PWA).

- Guide d'utilisation (arabe) : [docs/GUIDE-UTILISATEUR.md](docs/GUIDE-UTILISATEUR.md)
- Documentation technique détaillée : [docs/TECHNIQUE.md](docs/TECHNIQUE.md)

## Démarrage

```bash
npm ci            # installe exactement les versions du package-lock.json
npm run dev       # serveur de développement (Vite)
npm run build     # version de production dans dist/
```

Prérequis : Node 20+ ; Java 17+ pour l'émulateur Firestore (tests des règles).

## Vérifications

| Commande | Contenu |
| --- | --- |
| `npm run lint` | ESLint (React, hooks) |
| `npm test` | Tests unitaires (Vitest) : finances, dates, sauvegarde, impression |
| `npm run test:rules` | Règles Firestore et numérotation des reçus sur l'émulateur |
| `npm run test:backup` | Sauvegarde chiffrée → base vidée → restauration → base identique |
| `npm run check` | lint + tests unitaires + build |
| `npm run test:all` | tous les tests |

GitHub Actions exécute toutes ces vérifications sur chaque pull request (`ci.yml`) et avant chaque
déploiement (`deploy.yml`) : **une version qui échoue n'est jamais mise en ligne**.

## Architecture

```
src/
  App.jsx                 routes (écrans chargés à la demande), ErrorBoundary
  firebase.js             configuration Firebase, cache hors ligne
  config.js               nom de l'association, tarif par défaut, seuils
  context/                AuthContext (session, rôle, comptes bloqués), ThemeContext
  components/             Layout, barre d'onglets, panneaux, champs, dialogues, notifications
  pages/                  un fichier par écran (19 écrans)
  utils/
    dates.js              dates en heure locale (jamais UTC), libellés des mois
    finance.js            calculs financiers et tarif historisé
    receiptCounter.js     numérotation des reçus (compteur annuel transactionnel)
    backup.js             format, vérification, chiffrement, restauration
    scope.js              requêtes limitées aux classes d'un enseignant
    offlineAttendance.js  présences hors ligne (file d'attente locale)
    printReport.js        impressions (HTML échappé)
firestore.rules           règles de sécurité (testées dans tests/rules)
scripts/                  sauvegarde / restauration en ligne de commande
```

## Sécurité

Les règles `firestore.rules` sont la vraie protection : l'interface ne fait que refléter ces droits.

- Rôles : `admin`, `staff` (direction, mêmes droits sauf sur les comptes admin), `teacher`.
- Un compte supprimé (`deletedAt`), sans profil ou au rôle invalide n'a aucun accès.
- Un enseignant n'accède qu'aux classes dont il est l'enseignant (`classes.teacherId`).
- Un utilisateur ne peut modifier que `lastActive` sur son propre profil.
- Reçus : jamais supprimés, numéro = compteur annuel incrémenté dans la même écriture.
- Journal d'activité : création seulement, au nom de l'auteur.

**Publication des règles** (après validation, jamais avant) :

```bash
npx firebase login
npx firebase deploy --only firestore:rules --project quran-motmar-7e99c
```

## Sauvegarde et restauration

- Manuelle : Paramètres → « نسخة احتياطية كاملة » (chiffrement par mot de passe recommandé).
- Restauration : Paramètres → « استعادة نسخة احتياطية » (analyse, simulation, ajout sans écrasement par défaut).
  Les collections protégées (reçus, compteur, journal) ne peuvent pas être restaurées depuis
  l'application : utiliser le script, d'abord sur un projet de test.

```bash
# Simulation (aucune écriture) puis restauration réelle dans un projet de TEST
BACKUP_PASSPHRASE=... node scripts/restore-firestore.mjs --file sauvegarde.json --project projet-test
BACKUP_PASSPHRASE=... node scripts/restore-firestore.mjs --file sauvegarde.json --project projet-test --apply
```

### Sauvegarde automatique (gratuite, offre Spark)

Le workflow `.github/workflows/backup.yml` exporte chaque nuit les 13 collections, chiffrées (AES-256-GCM),
et les garde 30 jours comme artefact GitHub. Il ne fait rien tant que ces deux secrets n'existent pas :

1. Google Cloud Console → IAM → Comptes de service → créer `backup-lecture` avec **uniquement** le rôle
   « Cloud Datastore Viewer » (lecture seule) → Clés → Ajouter une clé JSON.
2. GitHub → Settings → Secrets and variables → Actions :
   - `FIREBASE_BACKUP_SERVICE_ACCOUNT` = contenu du fichier JSON ;
   - `BACKUP_PASSPHRASE` = une longue phrase secrète, conservée hors de GitHub.
3. Supprimer le fichier JSON de l'ordinateur.

Le dépôt étant public, les artefacts sont téléchargeables par tout utilisateur GitHub connecté :
ils sont donc **toujours chiffrés**, et inutilisables sans la phrase secrète.

## Déploiement

Une fusion dans `main` déclenche : vérifications complètes → build → Firebase Hosting.
Les règles Firestore ne sont **pas** publiées automatiquement.
