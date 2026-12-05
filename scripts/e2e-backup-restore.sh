#!/usr/bin/env bash
# Test de bout en bout sur l'émulateur : données → sauvegarde chiffrée → base vidée
# → restauration → mêmes documents. Lancement : npm run test:backup
set -euo pipefail
export FIREBASE_PROJECT_ID=demo-quran-motmar-backup
export BACKUP_PASSPHRASE="phrase-de-test-e2e"
export BACKUP_OUTPUT="$(mktemp -d)/backup.encrypted.json"
node scripts/e2e-seed.mjs seed
node scripts/backup-firestore.mjs
node scripts/e2e-seed.mjs snapshot > "$BACKUP_OUTPUT.before"
node scripts/e2e-seed.mjs clear
node scripts/restore-firestore.mjs --file "$BACKUP_OUTPUT" --project "$FIREBASE_PROJECT_ID"
node scripts/restore-firestore.mjs --file "$BACKUP_OUTPUT" --project "$FIREBASE_PROJECT_ID" --apply
node scripts/e2e-seed.mjs snapshot > "$BACKUP_OUTPUT.after"
if cmp -s "$BACKUP_OUTPUT.before" "$BACKUP_OUTPUT.after"; then
  echo "E2E OK : la base restaurée est identique à l'originale."
else
  echo "E2E ÉCHEC : différences après restauration"; diff "$BACKUP_OUTPUT.before" "$BACKUP_OUTPUT.after" | head; exit 1
fi
# Seconde restauration : rien ne doit être écrit (pas de doublon).
node scripts/restore-firestore.mjs --file "$BACKUP_OUTPUT" --project "$FIREBASE_PROJECT_ID" --apply | tee /dev/stderr | grep -q "Écrits : 0" && echo "E2E OK : relancer la restauration n'écrit rien."
