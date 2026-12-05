# Mise en production — procédure

État au 5 décembre 2026 :
- l'application des phases 2 à 6 est **déjà en ligne** (PR #8 fusionnée le 5/12 à 16 h 45) ;
- elle fonctionne avec les **anciennes** règles Firestore, dont les failles restent ouvertes ;
- les corrections de la validation finale sont dans la branche `validation-finale` (PR non fusionnée) ;
- les nouvelles règles (`firestore.rules`) ne sont **pas** publiées.

Durée totale : environ 30 minutes. Toutes les étapes se font depuis un téléphone ou un ordinateur, sauf indication.

## Étape 1 — Sauvegarde complète (obligatoire, 5 min)

1. Ouvrir l'application avec le compte directeur → **المزيد → الإعدادات**.
2. « نسخة احتياطية كاملة » : saisir une phrase secrète d'au moins 8 caractères (la noter hors du téléphone).
3. « تحميل نسخة احتياطية » → le message doit indiquer **13 مجموعة** et « التحقق منها ناجح ».
4. Copier le fichier `quran-motmar-backup-AAAA-MM-JJ.encrypted.json` sur un deuxième support (ordinateur, clé USB).

Risque si sautée : aucune possibilité de retour arrière en cas d'erreur humaine pendant les étapes suivantes.

## Étape 2 — Fusionner la branche de validation (2 min)

GitHub → Pull requests → « Validation finale … » → **Merge pull request** → Confirm.
Le déploiement se fait automatiquement **uniquement si** lint, tests unitaires, tests des règles sur émulateur,
test de sauvegarde/restauration et compilation réussissent (onglet Actions, environ 4 minutes).

Sur chaque téléphone : fermer puis rouvrir l'application, puis appuyer sur « تحديث » si le message apparaît.

## Étape 3 — Initialiser la numérotation des reçus (1 min)

Avec le compte directeur, ouvrir **الاشتراكات** une fois. Cela crée `counters/receipts-2026`
à partir du plus grand numéro de reçu existant. Sans cette étape, un enseignant qui encaisse
reçoit le message « ترقيم الوصولات … غير مهيّأ » (aucun numéro n'est donné, aucune donnée n'est perdue).

## Étape 4 — Publier les règles Firestore (5 min)

**Option A — console (recommandée, sans installation)**
1. Ouvrir https://github.com/AboudMoktar/quran-motmar/blob/main/firestore.rules → « Copy raw file ».
2. Firebase Console → projet quran-motmar → Firestore Database → **Règles**.
3. Tout sélectionner, coller, **Publier**.

**Option B — GitHub Actions** (après l'étape 2)
Actions → « Publier les règles Firestore » → Run workflow. Les tests des règles s'exécutent avant la publication.
Prérequis : le compte de service du secret `FIREBASE_SERVICE_ACCOUNT` doit avoir le rôle « Firebase Rules Admin »
(Google Cloud Console → IAM → modifier le compte `github-action-…` → ajouter le rôle). Sinon, utiliser l'option A.

**Option C — ordinateur**
```bash
git clone https://github.com/AboudMoktar/quran-motmar.git && cd quran-motmar
npm ci
npm run test:rules            # doit afficher : Tests 182 passed
npx firebase login
npx firebase deploy --only firestore:rules --project quran-motmar-7e99c
```

Retour arrière : Firestore → Règles → historique (à gauche) → version précédente → Publier.

## Étape 5 — Vérification (10 min)

| Compte | À vérifier | Attendu |
| --- | --- | --- |
| Directeur | Tableau de bord, الاشتراكات (paiement test puis suppression), الإعدادات | tout fonctionne |
| Administratif (staff) | الطلاب, الاشتراكات, التقارير | tout fonctionne ; pas de modification de comptes admin |
| Enseignant (Meher, Samsung A14) | الحضور, الطلاب, كراس القسم, التقدم, الاشتراكات | seulement ses classes ; barre d'onglets visible |
| Enseignant, mode avion | enregistrer une présence, rallumer le réseau | « في الانتظار » puis envoi automatique |

## Étape 6 — Comptes des anciens membres (5 min)

Firebase Console → Authentication → Utilisateurs → pour chaque ancien membre : ⋮ → **Désactiver le compte**.
(Les règles leur refusent déjà toute donnée ; la désactivation empêche aussi la connexion.)

## Étape 7 — Sauvegarde automatique quotidienne (facultatif, 15 min, gratuit)

1. Google Cloud Console (projet quran-motmar-7e99c) → IAM et administration → Comptes de service → **Créer** :
   nom `backup-lecture`, un seul rôle : **« Lecteur Cloud Datastore » (Cloud Datastore Viewer)** — lecture seule.
2. Ouvrir le compte → Clés → Ajouter une clé → JSON → le fichier se télécharge.
3. GitHub → Settings → Secrets and variables → Actions → New repository secret :
   - `FIREBASE_BACKUP_SERVICE_ACCOUNT` : coller **tout** le contenu du fichier JSON ;
   - `BACKUP_PASSPHRASE` : une longue phrase (au moins 20 caractères), notée ailleurs que dans GitHub.
4. Supprimer le fichier JSON de l'appareil.
5. Actions → « Sauvegarde Firestore » → Run workflow → vérifier l'artefact `quran-motmar-backup-…` (30 jours).

Restaurer un artefact (sur un ordinateur, d'abord dans un projet de test) :
```bash
BACKUP_PASSPHRASE='…' node scripts/restore-firestore.mjs --file quran-motmar-backup-AAAA-MM-JJ.encrypted.json --project PROJET-DE-TEST
BACKUP_PASSPHRASE='…' node scripts/restore-firestore.mjs --file quran-motmar-backup-AAAA-MM-JJ.encrypted.json --project PROJET-DE-TEST --apply
```

## Risques connus

| Risque | Probabilité | Parade |
| --- | --- | --- |
| Un écran refuse une action après publication des règles | faible (182 tests, dont l'inventaire de tous les accès de l'application) | retour à la version précédente des règles (étape 4) |
| Enseignant sans compteur de reçus initialisé | nulle si l'étape 3 est faite | ouvrir الاشتراكات avec la direction |
| Ancien téléphone avec l'ancienne version en cache | moyenne | fermer/rouvrir l'application, bouton « تحديث » |
| Profil `users` mal renseigné (rôle absent ou autre que admin/staff/teacher) | inconnue | le compte est déconnecté avec un message ; corriger le champ `role` dans la console |
