// Tests des règles Firestore sur l'émulateur.
// Lancement : npm run test:rules  (démarre l'émulateur, exécute, l'arrête)
import { readFileSync } from "node:fs"
import { describe, it, beforeAll, beforeEach, afterAll } from "vitest"
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing"
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc,
  collection, query, where, writeBatch, increment,
} from "firebase/firestore"

let env

const USERS = {
  admin: { role: "admin", name: "المدير", deletedAt: null },
  staff: { role: "staff", name: "إداري", deletedAt: null },
  t1: { role: "teacher", name: "أستاذ 1", deletedAt: null },
  t2: { role: "teacher", name: "أستاذ 2", deletedAt: null },
  gone: { role: "teacher", name: "أستاذ محذوف", deletedAt: 1700000000000 },
  weird: { role: "superuser", name: "دور غير صالح", deletedAt: null },
}

async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const [uid, data] of Object.entries(USERS)) await setDoc(doc(db, "users", uid), data)
    await setDoc(doc(db, "classes", "c1"), { name: "قسم 1", teacherId: "t1", deletedAt: null })
    await setDoc(doc(db, "classes", "c2"), { name: "قسم 2", teacherId: "t2", deletedAt: null })
    await setDoc(doc(db, "classes", "c3"), { name: "قسم 3", teacherId: "gone", deletedAt: null })
    await setDoc(doc(db, "students", "s1"), { name: "تلميذ 1", classId: "c1", deletedAt: null })
    await setDoc(doc(db, "students", "s2"), { name: "تلميذ 2", classId: "c2", deletedAt: null })
    await setDoc(doc(db, "students", "s3"), { name: "تلميذ 3", classId: "c3", deletedAt: null })
    await setDoc(doc(db, "payments", "p1"), { studentId: "s1", classId: "c1", month: "2026-12", amount: 20, recordedBy: "admin", printCount: 0 })
    await setDoc(doc(db, "payments", "p2"), { studentId: "s2", classId: "c2", month: "2026-12", amount: 20, recordedBy: "admin", printCount: 0 })
    await setDoc(doc(db, "exemptions", "e2"), { studentId: "s2", classId: "c2", month: "2026-12", amount: 5, recordedBy: "admin" })
    await setDoc(doc(db, "attendance", "c1_2026-12-01"), { classId: "c1", date: "2026-12-01", records: { s1: true } })
    await setDoc(doc(db, "attendance", "c2_2026-12-01"), { classId: "c2", date: "2026-12-01", records: { s2: true } })
    await setDoc(doc(db, "classNotebook", "c1_2026-12-01"), { classId: "c1", teacherId: "t1", date: "2026-12-01", lessons: [] })
    await setDoc(doc(db, "classNotebook", "c2_2026-12-01"), { classId: "c2", teacherId: "t2", date: "2026-12-01", lessons: [] })
    await setDoc(doc(db, "settings", "app"), { monthlyFee: 20 })
    await setDoc(doc(db, "counters", "receipts-2026"), { last: 7 })
    await setDoc(doc(db, "receipts", "2026-12_s1"), { studentId: "s1", classId: "c1", month: "2026-12", year: "2026", seq: 7, receiptNo: "0007/26", printCount: 0 })
    await setDoc(doc(db, "activity_logs", "l1"), { action: "x", details: "", userId: "admin", timestamp: 1 })
  })
}

const as = (uid) => env.authenticatedContext(uid).firestore()
const anon = () => env.unauthenticatedContext().firestore()
const pay = (over = {}) => ({ studentId: "s1", classId: "c1", month: "2026-12", amount: 10, recordedBy: "t1", paidDate: "2026-12-05", ...over })

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-quran-motmar",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  })
})
beforeEach(async () => { await env.clearFirestore(); await seed() })
afterAll(async () => { await env?.cleanup() })

describe("Q1 — un enseignant ne voit pas les élèves des autres classes", () => {
  it("lit un élève de sa classe", () => assertSucceeds(getDoc(doc(as("t1"), "students", "s1"))))
  it("ne lit pas un élève d'une autre classe", () => assertFails(getDoc(doc(as("t1"), "students", "s2"))))
  it("liste sa classe", () => assertSucceeds(getDocs(query(collection(as("t1"), "students"), where("classId", "==", "c1")))))
  it("liste ses classes avec 'in'", () => assertSucceeds(getDocs(query(collection(as("t1"), "students"), where("classId", "in", ["c1"])))))
  it("ne liste pas une autre classe", () => assertFails(getDocs(query(collection(as("t1"), "students"), where("classId", "==", "c2")))))
  it("ne liste pas tous les élèves", () => assertFails(getDocs(collection(as("t1"), "students"))))
  it("ne lit pas les classes des autres", () => assertFails(getDoc(doc(as("t1"), "classes", "c2"))))
  it("lit ses classes", () => assertSucceeds(getDocs(query(collection(as("t1"), "classes"), where("teacherId", "==", "t1")))))
  it("ne lit pas les présences d'une autre classe", () => assertFails(getDoc(doc(as("t1"), "attendance", "c2_2026-12-01"))))
  it("lit une feuille de présence absente de sa classe", () => assertSucceeds(getDoc(doc(as("t1"), "attendance", "c1_2030-01-01"))))
  it("la direction voit tout", () => assertSucceeds(getDocs(collection(as("staff"), "students"))))
})

describe("Q2 — un enseignant ne modifie pas les élèves hors de ses classes", () => {
  it("modifie un élève de sa classe", () => assertSucceeds(updateDoc(doc(as("t1"), "students", "s1"), { name: "جديد" })))
  it("ne modifie pas un élève d'une autre classe", () => assertFails(updateDoc(doc(as("t1"), "students", "s2"), { name: "x" })))
  it("ne déplace pas son élève vers une autre classe", () => assertFails(updateDoc(doc(as("t1"), "students", "s1"), { classId: "c2" })))
  it("ne récupère pas un élève d'une autre classe", () => assertFails(updateDoc(doc(as("t1"), "students", "s2"), { classId: "c1" })))
  it("inscrit un élève dans sa classe", () => assertSucceeds(addDoc(collection(as("t1"), "students"), { name: "جديد", classId: "c1", deletedAt: null })))
  it("n'inscrit pas dans une autre classe", () => assertFails(addDoc(collection(as("t1"), "students"), { name: "x", classId: "c2", deletedAt: null })))
  it("ne met pas un élève à la corbeille", () => assertFails(updateDoc(doc(as("t1"), "students", "s1"), { deletedAt: 1 })))
  it("n'écrit pas la présence d'une autre classe", () => assertFails(setDoc(doc(as("t1"), "attendance", "c2_2026-12-02"), { classId: "c2", date: "2026-12-02", records: {} })))
  it("écrit la présence de sa classe", () => assertSucceeds(setDoc(doc(as("t1"), "attendance", "c1_2026-12-02"), { classId: "c1", date: "2026-12-02", records: { s1: true } })))
  it("refuse un identifiant de feuille incohérent", () => assertFails(setDoc(doc(as("t1"), "attendance", "c2_2026-12-02"), { classId: "c1", date: "2026-12-02", records: {} })))
  it("ne modifie pas une classe", () => assertFails(updateDoc(doc(as("t1"), "classes", "c1"), { capacity: 99 })))
})

describe("Q3 — données financières", () => {
  it("lit les paiements de sa classe", () => assertSucceeds(getDocs(query(collection(as("t1"), "payments"), where("classId", "==", "c1"), where("month", "==", "2026-12")))))
  it("ne lit pas les paiements d'une autre classe", () => assertFails(getDoc(doc(as("t1"), "payments", "p2"))))
  it("ne liste pas tous les paiements du mois", () => assertFails(getDocs(query(collection(as("t1"), "payments"), where("month", "==", "2026-12")))))
  it("ne lit pas les exonérations d'une autre classe", () => assertFails(getDoc(doc(as("t1"), "exemptions", "e2"))))
  it("ne lit pas les reçus d'une autre classe", () => assertFails(getDocs(collection(as("t1"), "receipts"))))
  it("lit le tarif", () => assertSucceeds(getDoc(doc(as("t1"), "settings", "app"))))
  it("ne modifie pas le tarif", () => assertFails(setDoc(doc(as("t1"), "settings", "app"), { monthlyFee: 0 })))
  it("la direction peut mettre le tarif à 0", () => assertSucceeds(setDoc(doc(as("admin"), "settings", "app"), { monthlyFee: 0 })))
  it("tarif négatif refusé", () => assertFails(setDoc(doc(as("admin"), "settings", "app"), { monthlyFee: -5 })))
})

describe("Q4 — paiements", () => {
  it("encaisse pour un élève de sa classe", () => assertSucceeds(addDoc(collection(as("t1"), "payments"), pay())))
  it("n'encaisse pas pour un élève d'une autre classe", () => assertFails(addDoc(collection(as("t1"), "payments"), pay({ studentId: "s2", classId: "c2" }))))
  it("ne maquille pas la classe d'un paiement", () => assertFails(addDoc(collection(as("t1"), "payments"), pay({ studentId: "s2", classId: "c1" }))))
  it("ne signe pas au nom d'un autre", () => assertFails(addDoc(collection(as("t1"), "payments"), pay({ recordedBy: "admin" }))))
  it("montant négatif refusé", () => assertFails(addDoc(collection(as("t1"), "payments"), pay({ amount: -10 }))))
  it("mois invalide refusé", () => assertFails(addDoc(collection(as("t1"), "payments"), pay({ month: "2026-13" }))))
  it("ne modifie pas le montant", () => assertFails(updateDoc(doc(as("t1"), "payments", "p1"), { amount: 1 })))
  it("augmente le compteur d'impressions", () => assertSucceeds(updateDoc(doc(as("t1"), "payments", "p1"), { printCount: 1 })))
})

describe("Q5 — exonérations", () => {
  it("l'enseignant ne crée pas d'exonération", () => assertFails(addDoc(collection(as("t1"), "exemptions"), { studentId: "s1", classId: "c1", month: "2026-12", amount: 5, recordedBy: "t1" })))
  it("la direction crée une exonération", () => assertSucceeds(addDoc(collection(as("staff"), "exemptions"), { studentId: "s1", classId: "c1", month: "2026-12", amount: 5, recordedBy: "staff" })))
})

describe("Q6 — suppressions", () => {
  it("ne supprime pas un élève", () => assertFails(deleteDoc(doc(as("t1"), "students", "s1"))))
  it("ne supprime pas un paiement", () => assertFails(deleteDoc(doc(as("t1"), "payments", "p1"))))
  it("ne supprime pas une feuille de présence", () => assertFails(deleteDoc(doc(as("t1"), "attendance", "c1_2026-12-01"))))
  it("supprime une séance de sa classe", () => assertSucceeds(deleteDoc(doc(as("t1"), "classNotebook", "c1_2026-12-01"))))
  it("ne supprime pas une séance d'une autre classe", () => assertFails(deleteDoc(doc(as("t1"), "classNotebook", "c2_2026-12-01"))))
  it("personne ne supprime un reçu", () => assertFails(deleteDoc(doc(as("admin"), "receipts", "2026-12_s1"))))
  it("la direction supprime un paiement", () => assertSucceeds(deleteDoc(doc(as("admin"), "payments", "p1"))))
})

describe("Q7 — rôle", () => {
  it("met à jour lastActive", () => assertSucceeds(updateDoc(doc(as("t1"), "users", "t1"), { lastActive: Date.now() })))
  it("ne change pas son rôle", () => assertFails(updateDoc(doc(as("t1"), "users", "t1"), { role: "admin" })))
  it("ne change pas son rôle avec lastActive", () => assertFails(updateDoc(doc(as("t1"), "users", "t1"), { role: "admin", lastActive: 1 })))
  it("n'efface pas sa suppression", () => assertFails(updateDoc(doc(as("gone"), "users", "gone"), { deletedAt: null })))
  it("ne modifie pas un autre compte", () => assertFails(updateDoc(doc(as("t1"), "users", "t2"), { name: "x" })))
  it("staff ne change pas son propre rôle", () => assertFails(updateDoc(doc(as("staff"), "users", "staff"), { role: "admin" })))
  it("staff ne nomme pas un admin", () => assertFails(updateDoc(doc(as("staff"), "users", "t1"), { role: "admin" })))
  it("staff ne modifie pas un admin", () => assertFails(updateDoc(doc(as("staff"), "users", "admin"), { name: "x" })))
  it("staff modifie un enseignant", () => assertSucceeds(updateDoc(doc(as("staff"), "users", "t1"), { name: "جديد" })))
  it("staff ne crée pas de compte admin", () => assertFails(setDoc(doc(as("staff"), "users", "new"), { role: "admin", name: "x", deletedAt: null })))
  it("un enseignant ne lit pas les autres comptes", () => assertFails(getDocs(collection(as("t1"), "users"))))
})

describe("Q8 — visiteur non connecté", () => {
  for (const col of ["users", "classes", "students", "attendance", "progress", "classNotebook", "payments", "exemptions", "receipts", "activity_logs", "settings", "counters"]) {
    it(`ne lit pas ${col}`, () => assertFails(getDocs(collection(anon(), col))))
    it(`n'écrit pas ${col}`, () => assertFails(setDoc(doc(anon(), col, "x"), { a: 1 })))
  }
})

describe("Q9 — comptes supprimés, sans profil ou au rôle invalide", () => {
  it("compte supprimé : plus d'accès à sa classe", () => assertFails(getDocs(query(collection(as("gone"), "students"), where("classId", "==", "c3")))))
  it("compte supprimé : plus de paiement", () => assertFails(addDoc(collection(as("gone"), "payments"), pay({ studentId: "s3", classId: "c3", recordedBy: "gone" }))))
  it("compte supprimé : lit son profil (pour être déconnecté)", () => assertSucceeds(getDoc(doc(as("gone"), "users", "gone"))))
  it("sans profil : aucune classe", () => assertFails(getDocs(collection(as("nobody"), "classes"))))
  it("sans profil : aucun élève", () => assertFails(getDocs(query(collection(as("nobody"), "students"), where("classId", "==", "c1")))))
  it("rôle invalide : refusé", () => assertFails(getDocs(collection(as("weird"), "students"))))
  it("rôle invalide : ne journalise pas", () => assertFails(addDoc(collection(as("weird"), "activity_logs"), { action: "x", details: "", userId: "weird", timestamp: 1 })))
})

describe("Journal d'activité (AN-19)", () => {
  it("journalise en son nom", () => assertSucceeds(addDoc(collection(as("t1"), "activity_logs"), { action: "x", details: "", userId: "t1", userName: "أستاذ 1", timestamp: 1 })))
  it("ne journalise pas au nom d'un autre", () => assertFails(addDoc(collection(as("t1"), "activity_logs"), { action: "x", details: "", userId: "admin", timestamp: 1 })))
  it("ne modifie pas le journal", () => assertFails(updateDoc(doc(as("admin"), "activity_logs", "l1"), { action: "y" })))
  it("ne supprime pas le journal", () => assertFails(deleteDoc(doc(as("admin"), "activity_logs", "l1"))))
  it("l'enseignant ne lit pas le journal", () => assertFails(getDocs(collection(as("t1"), "activity_logs"))))
})

describe("Reçus et compteur annuel (AN-22)", () => {
  const newReceipt = (db, studentId, classId, seq) => {
    const b = writeBatch(db)
    b.update(doc(db, "counters", "receipts-2026"), { last: increment(1) })
    b.set(doc(db, "receipts", `2026-11_${studentId}`), { studentId, classId, month: "2026-11", year: "2026", seq, receiptNo: `${String(seq).padStart(4, "0")}/26`, printCount: 0 })
    return b.commit()
  }
  it("crée un reçu avec le numéro suivant", () => assertSucceeds(newReceipt(as("t1"), "s1", "c1", 8)))
  it("refuse un numéro déjà utilisé", () => assertFails(newReceipt(as("t1"), "s1", "c1", 7)))
  it("refuse un numéro qui saute", () => assertFails(newReceipt(as("admin"), "s2", "c2", 12)))
  it("refuse un reçu sans avancer le compteur", () => assertFails(setDoc(doc(as("admin"), "receipts", "2026-11_s2"), { studentId: "s2", classId: "c2", month: "2026-11", year: "2026", seq: 8, receiptNo: "0008/26" })))
  it("refuse de faire reculer le compteur", () => assertFails(updateDoc(doc(as("admin"), "counters", "receipts-2026"), { last: 3 })))
  it("refuse de supprimer le compteur", () => assertFails(deleteDoc(doc(as("admin"), "counters", "receipts-2026"))))
  it("impression : +1 seulement", () => assertSucceeds(updateDoc(doc(as("t1"), "receipts", "2026-12_s1"), { printCount: 1 })))
  it("impression : pas de saut", () => assertFails(updateDoc(doc(as("t1"), "receipts", "2026-12_s1"), { printCount: 5 })))
  it("ne modifie pas un numéro", () => assertFails(updateDoc(doc(as("admin"), "receipts", "2026-12_s1"), { receiptNo: "0001/26" })))
  it("enseignant : nouveau compteur d'année à 1 seulement", () => assertFails(setDoc(doc(as("t1"), "counters", "receipts-2027"), { last: 50 })))
})

describe("Accès utilisés par l'application", () => {
  it("enseignant : ses séances par teacherId", () => assertSucceeds(getDocs(query(collection(as("t1"), "classNotebook"), where("teacherId", "==", "t1")))))
  it("enseignant : pas toutes les séances", () => assertFails(getDocs(collection(as("t1"), "classNotebook"))))
  it("enseignant : présences du jour de ses classes", () => assertSucceeds(getDocs(query(collection(as("t1"), "attendance"), where("classId", "in", ["c1"]), where("date", "==", "2026-12-01")))))
  it("enseignant : pas les présences du jour de toutes les classes", () => assertFails(getDocs(query(collection(as("t1"), "attendance"), where("date", "==", "2026-12-01")))))
  it("enseignant : lit le reçu absent d'un élève de sa classe", () => assertSucceeds(getDoc(doc(as("t1"), "receipts", "2026-11_s1"))))
  it("enseignant : ne lit pas le reçu absent d'un élève d'une autre classe", () => assertFails(getDoc(doc(as("t1"), "receipts", "2026-11_s2"))))
  it("enseignant : lit le compteur", () => assertSucceeds(getDoc(doc(as("t1"), "counters", "receipts-2026"))))
  it("enseignant : ne crée pas de compteur", () => assertFails(setDoc(doc(as("t1"), "counters", "receipts-2027"), { last: 1 })))
  it("direction : crée un compteur", () => assertSucceeds(setDoc(doc(as("staff"), "counters", "receipts-2027"), { last: 0 })))
  it("staff ne supprime pas un admin", () => assertFails(deleteDoc(doc(as("staff"), "users", "admin"))))
  it("staff met un enseignant à la corbeille", () => assertSucceeds(updateDoc(doc(as("staff"), "users", "t2"), { deletedAt: 5 })))
  it("enseignant : paiements de sa classe pour un élève et un mois", () => assertSucceeds(getDocs(query(collection(as("t1"), "payments"), where("classId", "==", "c1"), where("studentId", "==", "s1"), where("month", "==", "2026-12")))))
})

describe("receipt_batches (ancienne collection)", () => {
  it("la direction la lit (sauvegarde)", () => assertSucceeds(getDocs(collection(as("admin"), "receipt_batches"))))
  it("personne n'y écrit", () => assertFails(setDoc(doc(as("admin"), "receipt_batches", "x"), { a: 1 })))
  it("l'enseignant ne la lit pas", () => assertFails(getDocs(collection(as("t1"), "receipt_batches"))))
})
