#!/usr/bin/env bash
# Lancé par : npm run test:browser
# Prérequis : Google Chrome (/usr/bin/google-chrome) et `pip install playwright`.
set -euo pipefail
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
node scripts/demo-seed.mjs >/dev/null
VITE_USE_EMULATORS=1 npx vite build --outDir /tmp/qm-demo-dist >/dev/null
npx vite preview --outDir /tmp/qm-demo-dist --port 4173 --host 127.0.0.1 >/tmp/qm-preview.log 2>&1 &
PREVIEW=$!
trap 'kill $PREVIEW' EXIT
sleep 3
python3 tests/e2e/validation.py
python3 tests/e2e/responsive.py
python3 tests/e2e/visual.py
export BACKUP_PASSPHRASE=phrase-de-validation
node scripts/restore-firestore.mjs --file /tmp/qm-app-backup.encrypted.json --project demo-restore-check --apply | tail -1
