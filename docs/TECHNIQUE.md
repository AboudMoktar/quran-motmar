# Documentation technique — quran-motmar

## Modèle de données (Firestore)

| Collection | Identifiant | Champs principaux |
| --- | --- | --- |
| users | uid Auth | role (admin, staff, teacher), username, name, phone, lastActive, deletedAt |
| classes | auto | name, level, teacherId, teacherName, schedule, days, capacity, deletedAt |
| students | auto | name, firstName, lastName, birthDate, parentName, parentPhone, level, classId, className, enrollDate, active, waitlisted, deletedAt |
| attendance | {classId}_{date} | classId, date, records {studentId: bool} |
| progress | {classId}_{date} | classId, date, records {studentId: {surah, hifz, tajwid}} |
| classNotebook | {classId}_{date} | classId, className, teacherId, teacherName, date, lessons[], notes, createdAt, updatedAt |
| payments | auto | studentId, classId, month, amount, paidDate, note, mode, recordedBy, receiptNo, printCount (par paiement) |
| exemptions | auto | studentId, classId, month, amount, reason, note, date, recordedBy |
| receipts | {AAAA}-{MM}_{studentId} | receiptNo, seq, studentId, classId, month, year, amount (1er versement), printCount (total) |
| counters | receipts-{AAAA} | last (dernier numéro donné), updatedAt |
| activity_logs | auto | action, details, userId, userName, timestamp |
| settings | app | monthlyFee, feeHistory [{from: "AAAA-MM", fee}] |
| receipt_batches | — | ancienne collection, lecture seule |

## Règles métier codées

- **Situation d'un mois** (`utils/finance.js`, `computeStudentMonth`) : dû = tarif du mois (0 si non facturé) ; net à payer = dû − exonérations ; reste = net − payé (≥ 0) ; trop-perçu isolé ; statut payé / partiel / non payé / exonéré / non concerné.
- **Tarif historisé** : `feeForMonth(settings, "AAAA-MM")`. Un changement s'applique à partir d'un mois, jamais rétroactivement.
- **Non facturé** : élève en liste d'attente ou inactif (`isBilled`). Ses paiements passés restent comptés.
- **Trop-perçu** : bloqué à la saisie (paiement ≤ reste, exonération ≤ net à payer).
- **Taux de recouvrement** : encaissé hors trop-perçu ÷ net à payer.
- **Reçus** : un par élève et par mois ; numéro = compteur annuel incrémenté dans la transaction ; reprise en cas de contention (`withContentionRetry`) ; année = année du mois de cotisation.
- **Présence** : élèves actifs hors liste d'attente ; période à partir de la date d'inscription ; dates en heure locale (`utils/dates.js`).
- **Avancement coranique** : (115 − n° de sourate) ÷ 114 (formule du cahier des charges, conservée).
- **Corbeille** : purge après 7 jours à l'ouverture de la corbeille par la direction ; jamais pour un élément lié à des paiements, exonérations ou reçus.

## Hors ligne

- Cache Firestore persistant (IndexedDB) ; préchargement des classes et élèves (`components/CacheWarmup.jsx`).
- Présences : file locale `utils/offlineAttendance.js` (localStorage), synchronisation `utils/attendanceSync.js`, état `components/SyncStatus.jsx`, résolution `components/OfflineSyncPanel.jsx`.
- Conflit = la feuille du serveur a changé depuis la version de départ : rien n'est écrit sans choix de l'utilisateur.
- Les autres écritures sont refusées hors ligne (`isOffline()`), pour éviter les écritures différées du SDK.

## Tests

| Fichier | Contenu |
| --- | --- |
| tests/unit/finance.test.js | calculs, tarif historisé, taux |
| tests/unit/dates.test.js | dates locales, mois, années bissextiles |
| tests/unit/backup.test.js | format, empreinte, chiffrement, plan et application de restauration |
| tests/unit/offlineAttendance.test.js | file hors ligne, conflits, doublons, droits |
| tests/unit/printReport.test.js | échappement HTML |
| tests/rules/firestore.rules.test.js | règles : 3 rôles, 10 questions de l'audit, reçus, journal |
| tests/rules/receipts.emulator.test.js | numérotation réelle, 10 paiements simultanés |
| scripts/e2e-backup-restore.sh | sauvegarde chiffrée → restauration → base identique |

## Émulateurs et démonstration

```bash
npx firebase emulators:start --only firestore,auth --project demo-quran-motmar
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/demo-seed.mjs
VITE_USE_EMULATORS=1 npm run dev     # comptes : admin / farouk / zomrda, mot de passe demo1234
```

## Mise en production (dans l'ordre)

1. Sauvegarde complète chiffrée (Paramètres) et vérification du fichier.
2. Fusion des pull requests dans `main` → déploiement automatique de l'application.
3. Un compte de direction ouvre « الاشتراكات » une fois (initialise le compteur de reçus de l'année).
4. Publication des règles : `npx firebase deploy --only firestore:rules --project demo-quran-motmar`.
5. Vérification avec un compte enseignant (ses classes seulement) et un compte de direction.
6. Firebase Console → Authentication : désactiver les comptes des anciens membres.

## Système de design (refonte graphique)

- **Identité** : logo officiel non modifié dans `docs/identite/logo-officiel.jpg` ; dérivés redimensionnés seulement (`src/assets/logo-320.png`, icônes PWA `public/icon-*.png`, `apple-touch-icon.png`, `icon-maskable-512.png`).
- **Palette** (`tailwind.config.js`) : `emerald` (vert émeraude institutionnel, 400 = teinte du logo), `deep` (vert profond), `gold` (or doux, accents), `plum` (prune du logo, actions d'impression), `gray` (gris chauds / anthracite en sombre).
- **Classes communes** (`src/index.css`) : `.card`, `.btn-primary`, `.btn-secondary`, `.btn-plum`, `.btn-danger`, `.field`, `.page-title` (filet or), `.section-title`, `.table-base`.
- **Composants** : `src/components/ui.jsx` (PageHeader, Card, LoadingState, EmptyState, SearchField, Badge) ; navigation centralisée dans `src/components/navigation.js`, utilisée par `BottomNav` (téléphone), `Sidebar` (≥ 1024 px) et la page « المزيد ».
- **Contrôle visuel** : `tests/e2e/visual.py` (lancé par `npm run test:browser`) capture tous les écrans (3 rôles, clair/sombre, 360/390/820/1366 px) dans `/tmp/qm-shots` et signale débordements horizontaux, images cassées et erreurs JS.
