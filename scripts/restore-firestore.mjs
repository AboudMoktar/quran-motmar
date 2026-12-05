#!/usr/bin/env node
// Restauration d'une sauvegarde dans un projet Firebase — à utiliser d'abord
// sur un PROJET DE TEST. Par défaut : simulation, aucune écriture.
//
// Usage :
//   node scripts/restore-firestore.mjs --file sauvegarde.json --project mon-projet-test [--apply] [--mode missing|overwrite]
//   Fichier chiffré : mot de passe dans la variable BACKUP_PASSPHRASE.
//   Sur l'émulateur : FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
//
// Garde-fous :
//   - sans --apply, rien n'est écrit (rapport seulement) ;
//   - mode "missing" par défaut : un document existant n'est jamais remplacé ;
//   - le projet de production est refusé sauf avec --allow-production.
import { readFileSync } from "node:fs"
import { initializeApp, applicationDefault } from "firebase-admin/app"
import { getFirestore, Timestamp } from "firebase-admin/firestore"
import { BACKUP_COLLECTIONS, validateBackup, isEncrypted, decryptBackup, planRestore, applyRestore, serializeValue } from "../src/utils/backup.js"

const PRODUCTION_PROJECT = "quran-motmar-7e99c"
const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : def
}
const flag = (name) => args.includes(`--${name}`)

const file = opt("file")
const projectId = opt("project")
const mode = opt("mode", "missing")
const apply = flag("apply")
if (!file || !projectId) {
  console.error("Usage : --file <sauvegarde.json> --project <id> [--apply] [--mode missing|overwrite]")
  process.exit(2)
}
if (projectId === PRODUCTION_PROJECT && !flag("allow-production")) {
  console.error(`Refus : ${projectId} est le projet de production. Restaurez d'abord dans un projet de test.`)
  process.exit(2)
}

let backup = JSON.parse(readFileSync(file, "utf8"))
if (isEncrypted(backup)) backup = await decryptBackup(backup, process.env.BACKUP_PASSPHRASE || "")
const check = await validateBackup(backup)
check.warnings.forEach((w) => console.warn("Avertissement :", w))
if (!check.ok) {
  console.error("Fichier refusé :", check.errors)
  process.exit(1)
}

initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId } : { credential: applicationDefault(), projectId })
const db = getFirestore()

const names = BACKUP_COLLECTIONS.filter((n) => Array.isArray(backup.collections[n]))
const current = {}
for (const n of names) {
  const snap = await db.collection(n).get()
  current[n] = new Map(snap.docs.map((d) => [d.id, serializeValue(d.data())]))
}
const plan = planRestore(backup, current, names)
for (const [n, p] of Object.entries(plan)) {
  console.log(`${n.padEnd(14)} nouveaux ${p.new.length}  identiques ${p.identical.length}  différents ${p.different.length}`)
}

const report = await applyRestore({
  backup, plan, mode, dryRun: !apply,
  makeTimestamp: (s, ns) => new Timestamp(s, ns),
  write: (n, id, data) => db.collection(n).doc(id).set(data),
})
console.log(`${apply ? "Écrits" : "À écrire (simulation)"} : ${report.written}, ignorés : ${report.skipped}, erreurs : ${report.errors.length}`)
report.errors.forEach((e) => console.error(e))
process.exit(report.errors.length ? 1 : 0)
