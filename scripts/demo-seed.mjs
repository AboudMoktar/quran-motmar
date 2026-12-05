// Données de démonstration pour les émulateurs (tests visuels). Jamais en production.
import { initializeApp } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"
import { getAuth } from "firebase-admin/auth"

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error("Émulateurs requis")
initializeApp({ projectId: "demo-quran-motmar" })
const db = getFirestore()
const auth = getAuth()

const users = [
  { uid: "admin", email: "admin@quran-motmar.local", role: "admin", name: "عبد الله المدير" },
  { uid: "staff", email: "idara@quran-motmar.local", role: "staff", name: "الإدارية" },
  { uid: "t1", email: "farouk@quran-motmar.local", role: "teacher", name: "فاروق المهني", phone: "20123456" },
  { uid: "t2", email: "zomrda@quran-motmar.local", role: "teacher", name: "زمردة بن لزرق", phone: "22111222" },
]
for (const u of users) {
  await auth.createUser({ uid: u.uid, email: u.email, password: "demo1234" }).catch(() => null)
  await db.doc(`users/${u.uid}`).set({ role: u.role, name: u.name, username: u.email.split("@")[0], phone: u.phone || "", deletedAt: null })
}
const classes = [
  { id: "c1", name: "جزء عمّ - مبتدئون", teacherId: "t1", teacherName: "فاروق المهني", capacity: 12 },
  { id: "c2", name: "جزء تبارك", teacherId: "t2", teacherName: "زمردة بن لزرق", capacity: 20 },
]
for (const c of classes) await db.doc(`classes/${c.id}`).set({ ...c, level: "", schedule: [{ day: "sat", timeFrom: "09:00", timeTo: "11:00" }], days: ["sat"], deletedAt: null })
const names = ["محمد", "أحمد", "يوسف", "مريم", "آمنة", "خديجة", "عمر", "علي", "سارة", "إياد", "نور", "هبة", "ياسين", "رحمة"]
let n = 0
for (const c of classes) {
  for (let i = 0; i < 7; i++) {
    const id = `s${++n}`
    await db.doc(`students/${id}`).set({ name: `${names[n % names.length]} بن سالم`, firstName: names[n % names.length], lastName: "بن سالم", birthDate: `201${i % 9}-0${(i % 9) + 1}-12`, parentName: "سالم", parentPhone: `2${n}345678`.slice(0, 8), level: "جزء عمّ", classId: c.id, className: c.name, enrollDate: "2026-09-15", active: true, waitlisted: false, deletedAt: null })
  }
}
const today = new Date()
for (let d = 0; d < 14; d++) {
  const dt = new Date(today); dt.setDate(today.getDate() - d)
  if (dt.getDay() === 5) continue
  const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`
  for (const c of classes) {
    const records = {}
    for (let i = 1; i <= 14; i++) if ((i <= 7) === (c.id === "c1")) records[`s${i}`] = (i + d) % 4 !== 0
    await db.doc(`attendance/${c.id}_${date}`).set({ classId: c.id, date, records })
  }
}
const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`
await db.doc("settings/app").set({ monthlyFee: 20, feeHistory: [{ from: "0000-01", fee: 20 }] })
await db.doc("counters/receipts-" + today.getFullYear()).set({ last: 3 })
const pays = [["s1", 20, 1], ["s2", 10, 2], ["s8", 20, 3]]
for (const [sid, amount, seq] of pays) {
  const cls = Number(sid.slice(1)) <= 7 ? "c1" : "c2"
  const no = `${String(seq).padStart(4, "0")}/${String(today.getFullYear()).slice(-2)}`
  await db.collection("payments").add({ studentId: sid, classId: cls, month, amount, paidDate: month + "-02", note: "", mode: "نقداً", recordedBy: "admin", receiptNo: no })
  await db.doc(`receipts/${month}_${sid}`).set({ studentId: sid, classId: cls, month, year: String(today.getFullYear()), seq, receiptNo: no, amount, printCount: 0 })
}
await db.collection("exemptions").add({ studentId: "s3", classId: "c1", month, amount: 20, reason: "يتيم", note: "", date: month + "-01", recordedBy: "admin" })
await db.doc(`progress/c1_${month}-02`).set({ classId: "c1", date: `${month}-02`, records: { s1: { surah: 112, hifz: "ممتاز", tajwid: "جيد" }, s2: { surah: 110, hifz: "جيد", tajwid: "ممتاز" } } })
console.log("Démo prête")
