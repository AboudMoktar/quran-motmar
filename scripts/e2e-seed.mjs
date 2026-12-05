// Outil du test e2e de sauvegarde (émulateur uniquement).
import { initializeApp } from "firebase-admin/app"
import { getFirestore, Timestamp } from "firebase-admin/firestore"
import { BACKUP_COLLECTIONS, stableStringify, serializeValue } from "../src/utils/backup.js"

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Émulateur requis (FIRESTORE_EMULATOR_HOST)")
initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID })
const db = getFirestore()
const cmd = process.argv[2]

if (cmd === "seed") {
  const b = db.batch()
  b.set(db.doc("users/admin"), { role: "admin", name: "المدير", deletedAt: null })
  b.set(db.doc("classes/c1"), { name: "قسم 1", teacherId: "t1", capacity: 20, schedule: [{ day: "sat", timeFrom: "09:00", timeTo: "11:00" }] })
  for (let i = 1; i <= 25; i++) b.set(db.doc(`students/s${i}`), { name: `تلميذ ${i}`, classId: "c1", active: true, waitlisted: i > 20, deletedAt: null })
  b.set(db.doc("attendance/c1_2026-12-05"), { classId: "c1", date: "2026-12-05", records: { s1: true, s2: false } })
  b.set(db.doc("progress/c1_2026-12-05"), { classId: "c1", date: "2026-12-05", records: { s1: { surah: 112, hifz: "ممتاز" } } })
  b.set(db.doc("classNotebook/c1_2026-12-05"), { classId: "c1", date: "2026-12-05", lessons: [{ surah: 112, fromAyah: 1, toAyah: 4 }], createdAt: Timestamp.fromMillis(1764930000000) })
  b.set(db.doc("payments/p1"), { studentId: "s1", classId: "c1", month: "2026-12", amount: 20, receiptNo: "0001/26" })
  b.set(db.doc("exemptions/e1"), { studentId: "s2", classId: "c1", month: "2026-12", amount: 10, reason: "يتيم" })
  b.set(db.doc("receipts/2026-12_s1"), { studentId: "s1", month: "2026-12", year: "2026", seq: 1, receiptNo: "0001/26", printCount: 2 })
  b.set(db.doc("activity_logs/l1"), { action: "تسجيل دفعة", userId: "admin", timestamp: 1 })
  b.set(db.doc("settings/app"), { monthlyFee: 20, feeHistory: [{ from: "0000-01", fee: 20 }] })
  b.set(db.doc("counters/receipts-2026"), { last: 1 })
  b.set(db.doc("receipt_batches/old"), { month: "2026-01" })
  await b.commit()
} else if (cmd === "clear") {
  for (const n of BACKUP_COLLECTIONS) {
    const snap = await db.collection(n).get()
    await Promise.all(snap.docs.map((d) => d.ref.delete()))
  }
} else if (cmd === "snapshot") {
  const out = {}
  for (const n of BACKUP_COLLECTIONS) {
    const snap = await db.collection(n).get()
    out[n] = Object.fromEntries(snap.docs.map((d) => [d.id, serializeValue(d.data())]))
  }
  console.log(stableStringify(out))
}
