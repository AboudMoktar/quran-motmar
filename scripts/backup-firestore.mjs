#!/usr/bin/env node
// Sauvegarde complète de Firestore (12 collections) au format de l'application,
// chiffrée par mot de passe. Prévue pour GitHub Actions (offre Spark, gratuite).
//
// Variables d'environnement :
//   GOOGLE_APPLICATION_CREDENTIALS : fichier JSON d'un compte de service en
//                                    LECTURE SEULE (rôle « Cloud Datastore Viewer »)
//   FIREBASE_PROJECT_ID            : identifiant du projet (ex. quran-motmar-7e99c)
//   BACKUP_PASSPHRASE              : mot de passe de chiffrement (≥ 8 caractères)
//   BACKUP_OUTPUT                  : fichier de sortie (défaut : backup.encrypted.json)
//
// Le fichier produit se restaure avec l'écran Paramètres ou scripts/restore-firestore.mjs.
import { writeFileSync } from "node:fs"
import { initializeApp, applicationDefault } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"
import { BACKUP_COLLECTIONS, buildBackup, validateBackup, encryptBackup } from "../src/utils/backup.js"

const projectId = process.env.FIREBASE_PROJECT_ID
const passphrase = process.env.BACKUP_PASSPHRASE
const output = process.env.BACKUP_OUTPUT || "backup.encrypted.json"

if (!projectId) throw new Error("FIREBASE_PROJECT_ID manquant")
if (!passphrase || passphrase.length < 8) throw new Error("BACKUP_PASSPHRASE manquant ou trop court")

initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId } : { credential: applicationDefault(), projectId })
const db = getFirestore()

const collections = {}
for (const name of BACKUP_COLLECTIONS) {
  const snap = await db.collection(name).get()
  collections[name] = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
  console.log(`${name.padEnd(14)} ${snap.size}`)
}

const backup = await buildBackup({ collections, projectId, createdBy: { uid: "github-actions", name: "sauvegarde automatique" } })
const check = await validateBackup(JSON.parse(JSON.stringify(backup)), { expectedProjectId: projectId })
if (!check.ok) {
  console.error("Vérification échouée :", check.errors)
  process.exit(1)
}
writeFileSync(output, JSON.stringify(await encryptBackup(backup, passphrase)))
const total = Object.values(backup.counts).reduce((a, b) => a + b, 0)
console.log(`OK : ${total} documents, empreinte ${backup.checksum.slice(0, 12)}…, fichier chiffré ${output}`)
