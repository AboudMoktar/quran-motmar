// Inventaire des accès Firestore RÉELLEMENT effectués par l'application
// (requêtes et écritures recopiées du code, écran par écran), exécutés avec les
// règles de production pour chacun des trois rôles. But : prouver que les règles
// n'empêchent aucune fonctionnalité légitime, et bloquent ce qui doit l'être.
import { readFileSync } from "node:fs"
import { describe, it, beforeAll, beforeEach, afterAll } from "vitest"
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing"
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit, runTransaction,
} from "firebase/firestore"

let env
const M = "2026-12"
const D = "2026-12-05"

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-quran-motmar-access",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  })
})
afterAll(async () => { await env?.cleanup() })

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const set = (p, d) => setDoc(doc(db, p), d)
    // Profils tels qu'en production : certains sans champ deletedAt.
    await set("users/admin", { role: "admin", name: "مدير", username: "admin" })
    await set("users/staff", { role: "staff", name: "إداري", username: "staff", deletedAt: null })
    await set("users/t1", { role: "teacher", name: "أستاذ", username: "t1", phone: "1", deletedAt: null })
    await set("users/t2", { role: "teacher", name: "أستاذ 2", username: "t2" })
    await set("classes/c1", { name: "قسم 1", teacherId: "t1", teacherName: "أستاذ", capacity: 20, schedule: [], days: [] })
    await set("classes/c2", { name: "قسم 2", teacherId: "t2", teacherName: "أستاذ 2", deletedAt: null })
    await set("students/s1", { name: "تلميذ", classId: "c1", className: "قسم 1", active: true, waitlisted: true })
    await set("students/s2", { name: "تلميذ 2", classId: "c2", deletedAt: null })
    await set(`attendance/c1_${D}`, { classId: "c1", date: D, records: { s1: true } })
    await set(`progress/c1_${D}`, { classId: "c1", date: D, records: { s1: { surah: 112 } } })
    await set(`classNotebook/c1_${D}`, { classId: "c1", teacherId: "t1", date: D, lessons: [] })
    await set("payments/p1", { studentId: "s1", classId: "c1", month: M, amount: 10, recordedBy: "admin", paidDate: D, printCount: 0 })
    await set("exemptions/e1", { studentId: "s1", classId: "c1", month: M, amount: 5, recordedBy: "admin" })
    await set(`receipts/${M}_s1`, { studentId: "s1", classId: "c1", month: M, year: "2026", seq: 1, receiptNo: "0001/26", printCount: 0 })
    await set("counters/receipts-2026", { last: 1 })
    await set("settings/app", { monthlyFee: 20 })
    await set("activity_logs/l1", { action: "x", userId: "admin", timestamp: 1 })
    await set("receipt_batches/b1", { month: "2026-01" })
  })
})

const instances = new Map()
// Une instance Firestore par utilisateur (nécessaire dans les transactions).
const as = (uid) => {
  if (!instances.has(uid)) instances.set(uid, env.authenticatedContext(uid).firestore())
  return instances.get(uid)
}
const log = (db, uid) => addDoc(collection(db, "activity_logs"), { action: "اختبار", details: "", userId: uid, userName: "x", timestamp: Date.now() })

// ---------------------------------------------------------------------------
// Direction : admin ET staff doivent pouvoir faire exactement la même chose.
// ---------------------------------------------------------------------------
for (const uid of ["admin", "staff"]) {
  describe(`Direction (${uid}) — toutes les fonctionnalités`, () => {
    const db = () => as(uid)
    it("Connexion : lit son profil et met à jour lastActive", async () => {
      await assertSucceeds(getDoc(doc(db(), "users", uid)))
      await assertSucceeds(updateDoc(doc(db(), "users", uid), { lastActive: Date.now() }))
    })
    it("Tableau de bord : classes, élèves, enseignants, cahiers du jour, paiements, exonérations, présences par période", async () => {
      await assertSucceeds(getDocs(collection(db(), "classes")))
      await assertSucceeds(getDocs(collection(db(), "students")))
      await assertSucceeds(getDocs(query(collection(db(), "users"), where("role", "==", "teacher"))))
      await assertSucceeds(getDocs(query(collection(db(), "classNotebook"), where("date", "==", D))))
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("month", "==", M))))
      await assertSucceeds(getDocs(query(collection(db(), "exemptions"), where("month", "==", M))))
      await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("date", ">=", "2026-11-21"), where("date", "<=", D))))
      await assertSucceeds(getDoc(doc(db(), "settings", "app")))
    })
    it("Élèves : liste, ajout, modification, liste d'attente, corbeille, import", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("date", "==", D))))
      await assertSucceeds(addDoc(collection(db(), "students"), { name: "جديد", classId: "c2", deletedAt: null, waitlisted: false }))
      await assertSucceeds(updateDoc(doc(db(), "students", "s1"), { name: "معدل" }))
      await assertSucceeds(updateDoc(doc(db(), "students", "s1"), { waitlisted: false }))
      await assertSucceeds(updateDoc(doc(db(), "students", "s2"), { deletedAt: Date.now() }))
      await assertSucceeds(log(db(), uid))
    })
    it("Équipe : liste, création teacher/staff, modification, corbeille", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "users"), where("role", "in", ["teacher", "staff"]))))
      await assertSucceeds(setDoc(doc(db(), "users", "nouveau"), { role: "teacher", username: "n", name: "n", phone: "", deletedAt: null }))
      await assertSucceeds(updateDoc(doc(db(), "users", "t2"), { name: "x", phone: "2", role: "teacher" }))
      await assertSucceeds(updateDoc(doc(db(), "users", "t2"), { deletedAt: Date.now() }))
    })
    it("Classes : création, modification, contrôle des élèves avant suppression, corbeille", async () => {
      await assertSucceeds(addDoc(collection(db(), "classes"), { name: "ق", teacherId: "t1", capacity: 10, deletedAt: null }))
      await assertSucceeds(updateDoc(doc(db(), "classes", "c1"), { capacity: 25 }))
      await assertSucceeds(getDocs(query(collection(db(), "students"), where("classId", "==", "c1"))))
      await assertSucceeds(updateDoc(doc(db(), "classes", "c2"), { deletedAt: Date.now() }))
    })
    it("Présences : lecture, historique, écriture d'une feuille", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("classId", "==", "c1"), where("date", "==", D))))
      await assertSucceeds(getDoc(doc(db(), "attendance", `c1_${D}`)))
      await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("classId", "==", "c1"))))
      await assertSucceeds(setDoc(doc(db(), "attendance", "c2_2026-12-04"), { classId: "c2", date: "2026-12-04", records: {} }))
    })
    it("Progression et cahier : lecture, écriture, suppression d'une séance", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "progress"), where("classId", "==", "c1"))))
      await assertSucceeds(setDoc(doc(db(), "progress", `c2_${D}`), { classId: "c2", date: D, records: {} }))
      await assertSucceeds(getDocs(collection(db(), "classNotebook")))
      await assertSucceeds(setDoc(doc(db(), "classNotebook", `c2_${D}`), { classId: "c2", className: "x", teacherId: "t2", teacherName: "x", date: D, lessons: [], notes: "", createdAt: 1, updatedAt: 1 }))
      await assertSucceeds(deleteDoc(doc(db(), "classNotebook", `c1_${D}`)))
    })
    it("Cotisations : tous les élèves, paiement + reçu + compteur, exonération, impression, suppression", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("classId", "==", "c1"), where("month", "==", M))))
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("classId", "==", "c2"), where("studentId", "==", "s2"), where("month", "==", M))))
      await assertSucceeds(runTransaction(db(), async (tx) => {
        const c = await tx.get(doc(db(), "counters", "receipts-2026"))
        const seq = c.data().last + 1
        tx.update(doc(db(), "counters", "receipts-2026"), { last: seq, updatedAt: 1 })
        tx.set(doc(db(), "receipts", `${M}_s2`), { studentId: "s2", classId: "c2", month: M, year: "2026", seq, receiptNo: "0002/26", amount: 20, printCount: 0 })
      }))
      await assertSucceeds(addDoc(collection(db(), "payments"), { studentId: "s2", classId: "c2", month: M, amount: 20, paidDate: D, note: "", mode: "نقداً", recordedBy: uid, receiptNo: "0002/26" }))
      await assertSucceeds(addDoc(collection(db(), "exemptions"), { studentId: "s2", classId: "c2", month: M, amount: 5, reason: "x", note: "", date: D, recordedBy: uid }))
      await assertSucceeds(updateDoc(doc(db(), "payments", "p1"), { printCount: 1 }))
      await assertSucceeds(updateDoc(doc(db(), "receipts", `${M}_s1`), { printCount: 1 }))
      await assertSucceeds(deleteDoc(doc(db(), "exemptions", "e1")))
      await assertSucceeds(deleteDoc(doc(db(), "payments", "p1")))
    })
    it("Initialisation du compteur d'une nouvelle année", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "receipts"), where("year", "==", "2027"))))
      await assertSucceeds(setDoc(doc(db(), "counters", "receipts-2027"), { last: 0, updatedAt: 1 }))
    })
    it("Situation financière, rapports, messages", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("month", ">=", "2026-09"), where("month", "<=", M))))
      await assertSucceeds(getDocs(query(collection(db(), "exemptions"), where("month", ">=", "2026-09"), where("month", "<=", M))))
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("studentId", "==", "s1"))))
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("paidDate", ">=", "2026-12-01"), where("paidDate", "<=", D))))
      await assertSucceeds(getDocs(collection(db(), "receipts")))
    })
    it("Journal, corbeille (purge), paramètres, sauvegarde des 13 collections", async () => {
      await assertSucceeds(getDocs(query(collection(db(), "activity_logs"), orderBy("timestamp", "desc"), limit(100))))
      await assertSucceeds(getDocs(query(collection(db(), "payments"), where("studentId", "==", "s2"), limit(1))))
      await assertSucceeds(updateDoc(doc(db(), "students", "s2"), { deletedAt: null }))
      await assertSucceeds(deleteDoc(doc(db(), "students", "s2")))
      await assertSucceeds(setDoc(doc(db(), "settings", "app"), { monthlyFee: 25, feeHistory: [{ from: "0000-01", fee: 20 }, { from: M, fee: 25 }] }, { merge: true }))
      for (const c of ["users", "classes", "students", "attendance", "progress", "classNotebook", "payments", "exemptions", "receipts", "activity_logs", "settings", "counters", "receipt_batches"]) {
        await assertSucceeds(getDocs(collection(db(), c)))
      }
    })
  })
}

describe("Différences admin / staff (seules restrictions du staff)", () => {
  it("staff ne modifie pas un compte admin", () => assertFails(updateDoc(doc(as("staff"), "users", "admin"), { name: "x" })))
  it("staff ne modifie pas son propre rôle", () => assertFails(updateDoc(doc(as("staff"), "users", "staff"), { role: "admin" })))
  it("staff ne promeut personne admin", () => assertFails(updateDoc(doc(as("staff"), "users", "t1"), { role: "admin" })))
  it("admin modifie un staff", () => assertSucceeds(updateDoc(doc(as("admin"), "users", "staff"), { name: "x" })))
  it("admin modifie son propre nom (pas son rôle)", async () => {
    await assertSucceeds(updateDoc(doc(as("admin"), "users", "admin"), { name: "y" }))
    await assertFails(updateDoc(doc(as("admin"), "users", "admin"), { role: "staff" }))
  })
  it("staff corrige son propre nom et téléphone", () => assertSucceeds(updateDoc(doc(as("staff"), "users", "staff"), { name: "x", phone: "9" })))
  it("staff ne se retire pas de la corbeille / ne change pas son identifiant", async () => {
    await assertFails(updateDoc(doc(as("staff"), "users", "staff"), { username: "autre" }))
    await assertFails(updateDoc(doc(as("staff"), "users", "staff"), { deletedAt: 1 }))
  })
})

// ---------------------------------------------------------------------------
// Enseignant : tout ce que ses écrans font, sur SA classe.
// ---------------------------------------------------------------------------
describe("Enseignant — fonctionnalités de ses écrans", () => {
  const db = () => as("t1")
  it("Connexion et préchargement hors ligne", async () => {
    await assertSucceeds(getDoc(doc(db(), "users", "t1")))
    await assertSucceeds(updateDoc(doc(db(), "users", "t1"), { lastActive: Date.now() }))
    await assertSucceeds(getDocs(query(collection(db(), "classes"), where("teacherId", "==", "t1"))))
    await assertSucceeds(getDocs(query(collection(db(), "students"), where("classId", "in", ["c1"]))))
    await assertSucceeds(getDoc(doc(db(), "settings", "app")))
  })
  it("Élèves : liste, présence du jour, ajout et modification dans sa classe, liste d'attente", async () => {
    await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("classId", "in", ["c1"]), where("date", "==", D))))
    await assertSucceeds(addDoc(collection(db(), "students"), { name: "جديد", classId: "c1", deletedAt: null, waitlisted: false, active: true }))
    await assertSucceeds(updateDoc(doc(db(), "students", "s1"), { name: "معدل", waitlisted: false }))
  })
  it("Fiche élève : classe, présences, progression, paiements et exonérations de sa classe", async () => {
    await assertSucceeds(getDoc(doc(db(), "students", "s1")))
    await assertSucceeds(getDoc(doc(db(), "classes", "c1")))
    await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("classId", "==", "c1"))))
    await assertSucceeds(getDocs(query(collection(db(), "progress"), where("classId", "==", "c1"))))
    await assertSucceeds(getDocs(query(collection(db(), "payments"), where("classId", "==", "c1"), where("studentId", "==", "s1"))))
    await assertSucceeds(getDocs(query(collection(db(), "exemptions"), where("classId", "==", "c1"), where("studentId", "==", "s1"))))
  })
  it("Présences : lecture serveur, écriture, synchronisation hors ligne", async () => {
    await assertSucceeds(getDocs(query(collection(db(), "attendance"), where("classId", "==", "c1"), where("date", "==", D))))
    await assertSucceeds(getDoc(doc(db(), "attendance", `c1_${D}`)))
    await assertSucceeds(getDoc(doc(db(), "attendance", "c1_2026-12-04")))
    await assertSucceeds(setDoc(doc(db(), "attendance", `c1_${D}`), { classId: "c1", date: D, records: { s1: false } }))
  })
  it("Progression : lecture et écriture", async () => {
    await assertSucceeds(getDocs(query(collection(db(), "progress"), where("classId", "==", "c1"), where("date", "==", D))))
    await assertSucceeds(setDoc(doc(db(), "progress", `c1_${D}`), { classId: "c1", date: D, records: { s1: { surah: 111, hifz: "جيد", tajwid: "جيد" } } }))
  })
  it("Cahier : lecture par classe et par enseignant, écriture, suppression", async () => {
    await assertSucceeds(getDocs(query(collection(db(), "classNotebook"), where("classId", "==", "c1"))))
    await assertSucceeds(getDocs(query(collection(db(), "classNotebook"), where("teacherId", "==", "t1"))))
    await assertSucceeds(setDoc(doc(db(), "classNotebook", "c1_2026-12-04"), { classId: "c1", className: "قسم 1", teacherId: "t1", teacherName: "أستاذ", date: "2026-12-04", lessons: [{ surah: 112, fromAyah: 1, toAyah: 4 }], notes: "", createdAt: 1, updatedAt: 1 }))
    await assertSucceeds(deleteDoc(doc(db(), "classNotebook", "c1_2026-12-04")))
  })
  it("Cotisations : lecture de sa classe, reçu + compteur, paiement, impression", async () => {
    await assertSucceeds(getDocs(query(collection(db(), "payments"), where("classId", "==", "c1"), where("month", "==", M))))
    await assertSucceeds(getDocs(query(collection(db(), "exemptions"), where("classId", "==", "c1"), where("month", "==", M))))
    await assertSucceeds(getDoc(doc(db(), "receipts", "2026-11_s1")))
    await assertSucceeds(getDoc(doc(db(), "counters", "receipts-2026")))
    await assertSucceeds(runTransaction(db(), async (tx) => {
      await tx.get(doc(db(), "receipts", "2026-11_s1"))
      const c = await tx.get(doc(db(), "counters", "receipts-2026"))
      const seq = c.data().last + 1
      tx.update(doc(db(), "counters", "receipts-2026"), { last: seq, updatedAt: 1 })
      tx.set(doc(db(), "receipts", "2026-11_s1"), { studentId: "s1", classId: "c1", month: "2026-11", year: "2026", seq, receiptNo: "0002/26", amount: 20, printCount: 0 })
    }))
    await assertSucceeds(addDoc(collection(db(), "payments"), { studentId: "s1", classId: "c1", month: "2026-11", amount: 20, paidDate: D, note: "", mode: "نقداً", recordedBy: "t1", receiptNo: "0002/26" }))
    await assertSucceeds(updateDoc(doc(db(), "payments", "p1"), { printCount: 1 }))
    await assertSucceeds(updateDoc(doc(db(), "receipts", `${M}_s1`), { printCount: 1 }))
    await assertSucceeds(log(db(), "t1"))
  })
  it("Suivi pédagogique : ses classes et ses séances", async () => {
    await assertSucceeds(getDocs(query(collection(db(), "classes"), where("teacherId", "==", "t1"))))
    await assertSucceeds(getDocs(query(collection(db(), "classNotebook"), where("teacherId", "==", "t1"))))
  })
})

describe("Enseignant — opérations sensibles refusées", () => {
  const db = () => as("t1")
  const refused = {
    "élève d'une autre classe": () => getDoc(doc(db(), "students", "s2")),
    "tous les élèves": () => getDocs(collection(db(), "students")),
    "paiements de toutes les classes": () => getDocs(query(collection(db(), "payments"), where("month", "==", M))),
    "paiement pour un élève d'une autre classe": () => addDoc(collection(db(), "payments"), { studentId: "s2", classId: "c2", month: M, amount: 5, recordedBy: "t1" }),
    "exonération": () => addDoc(collection(db(), "exemptions"), { studentId: "s1", classId: "c1", month: M, amount: 5, recordedBy: "t1" }),
    "suppression d'un paiement": () => deleteDoc(doc(db(), "payments", "p1")),
    "suppression d'un élève": () => deleteDoc(doc(db(), "students", "s1")),
    "corbeille d'un élève": () => updateDoc(doc(db(), "students", "s1"), { deletedAt: 1 }),
    "suppression d'une feuille de présence": () => deleteDoc(doc(db(), "attendance", `c1_${D}`)),
    "modification du tarif": () => setDoc(doc(db(), "settings", "app"), { monthlyFee: 0 }),
    "modification de son rôle": () => updateDoc(doc(db(), "users", "t1"), { role: "admin" }),
    "lecture des comptes": () => getDocs(collection(db(), "users")),
    "lecture du journal": () => getDocs(collection(db(), "activity_logs")),
    "remise à zéro du compteur": () => updateDoc(doc(db(), "counters", "receipts-2026"), { last: 0 }),
    "modification d'un numéro de reçu": () => updateDoc(doc(db(), "receipts", `${M}_s1`), { receiptNo: "9999/26" }),
    "création d'une classe": () => addDoc(collection(db(), "classes"), { name: "x", teacherId: "t1" }),
    "ancienne collection receipt_batches": () => getDocs(collection(db(), "receipt_batches")),
  }
  for (const [label, fn] of Object.entries(refused)) it(`refusé : ${label}`, () => assertFails(fn()))
})

// ---------------------------------------------------------------------------
// Restauration depuis l'application : ce que les règles laissent passer.
// ---------------------------------------------------------------------------
describe("Restauration depuis l'application (écriture par identifiant d'origine)", () => {
  const db = () => as("admin")
  it("collections restaurables : classes, élèves, présences, progression, cahier, paramètres", async () => {
    await assertSucceeds(setDoc(doc(db(), "classes", "c9"), { name: "x", teacherId: "t1" }))
    await assertSucceeds(setDoc(doc(db(), "students", "s9"), { name: "x", classId: "c1", deletedAt: 5 }))
    await assertSucceeds(setDoc(doc(db(), "attendance", "c1_2026-01-01"), { classId: "c1", date: "2026-01-01", records: {} }))
    await assertSucceeds(setDoc(doc(db(), "progress", "c1_2026-01-01"), { classId: "c1", date: "2026-01-01", records: {} }))
    await assertSucceeds(setDoc(doc(db(), "classNotebook", "c1_2026-01-01"), { classId: "c1", date: "2026-01-01", lessons: [] }))
    await assertSucceeds(setDoc(doc(db(), "settings", "app"), { monthlyFee: 20 }))
  })
  it("collections protégées (script Admin SDK obligatoire) : comptes, paiements et exonérations d'un autre auteur, reçus, compteur, journal, receipt_batches", async () => {
    await assertFails(setDoc(doc(db(), "users", "old"), { role: "teacher", name: "x", lastActive: 1, deletedAt: null }))
    await assertFails(setDoc(doc(db(), "payments", "p9"), { studentId: "s1", classId: "c1", month: "2026-01", amount: 20, recordedBy: "t1" }))
    await assertFails(setDoc(doc(db(), "exemptions", "e9"), { studentId: "s1", classId: "c1", month: "2026-01", amount: 5, recordedBy: "staff" }))
    await assertFails(setDoc(doc(db(), "receipts", "2026-01_s1"), { studentId: "s1", classId: "c1", month: "2026-01", year: "2026", seq: 50, receiptNo: "0050/26" }))
    await assertFails(setDoc(doc(db(), "counters", "receipts-2026"), { last: 0 }))
    await assertFails(setDoc(doc(db(), "activity_logs", "old"), { action: "x", userId: "t1", timestamp: 1 }))
    await assertFails(setDoc(doc(db(), "receipt_batches", "b9"), { month: "x" }))
  })
})
