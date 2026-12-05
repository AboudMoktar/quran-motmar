// Numérotation des reçus contre l'émulateur, avec le vrai code de l'application
// (src/utils/receiptCounter.js) et les vraies règles Firestore.
import { readFileSync } from "node:fs"
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest"
import { initializeTestEnvironment } from "@firebase/rules-unit-testing"
import { doc, setDoc, getDoc, getDocs, collection } from "firebase/firestore"

const holder = vi.hoisted(() => ({ db: null }))
vi.mock("../../src/firebase", () => ({ get db() { return holder.db } }))

import { getOrCreateReceipt, ensureReceiptCounter, ReceiptCounterMissingError } from "../../src/utils/receiptCounter"

let env

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-quran-motmar-receipts",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  })
})
afterAll(async () => { await env?.cleanup() })

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, "users", "admin"), { role: "admin", deletedAt: null })
    await setDoc(doc(db, "users", "t1"), { role: "teacher", deletedAt: null })
    await setDoc(doc(db, "classes", "c1"), { teacherId: "t1", deletedAt: null })
    for (let i = 1; i <= 12; i++) await setDoc(doc(db, "students", `s${i}`), { name: `s${i}`, classId: "c1", deletedAt: null })
    // Reçu existant de l'année, créé avant le compteur (numéro 7).
    await setDoc(doc(db, "receipts", "2026-10_s12"), { studentId: "s12", classId: "c1", month: "2026-10", year: "2026", seq: 7, receiptNo: "0007/26", printCount: 0 })
  })
})

const args = (i, extra = {}) => ({ studentId: `s${i}`, studentName: `s${i}`, classId: "c1", className: "c1", year: "2026", month: "12", amount: 20, ...extra })

describe("compteur annuel de reçus (AN-22)", () => {
  it("s'initialise au plus grand numéro existant", async () => {
    holder.db = env.authenticatedContext("admin").firestore()
    expect(await ensureReceiptCounter("2026")).toBe(7)
    const r = await getOrCreateReceipt(args(1, { isDirection: true }))
    expect(r).toEqual({ receiptNo: "0008/26", isNew: true })
  })

  it("10 paiements simultanés pour 10 élèves : 10 numéros différents et consécutifs", async () => {
    holder.db = env.authenticatedContext("admin").firestore()
    await ensureReceiptCounter("2026")
    const results = await Promise.all(Array.from({ length: 10 }, (_, k) => getOrCreateReceipt(args(k + 1, { isDirection: true }))))
    const numbers = results.map((r) => r.receiptNo).sort()
    expect(new Set(numbers).size).toBe(10)
    expect(numbers).toEqual(Array.from({ length: 10 }, (_, k) => `${String(k + 8).padStart(4, "0")}/26`))
    const counter = await getDoc(doc(holder.db, "counters", "receipts-2026"))
    expect(counter.data().last).toBe(17)
  })

  it("même élève + même mois : toujours le même numéro (paiements multiples)", async () => {
    holder.db = env.authenticatedContext("admin").firestore()
    const a = await getOrCreateReceipt(args(3, { isDirection: true }))
    const b = await getOrCreateReceipt(args(3, { isDirection: true, amount: 5 }))
    const [c, d] = await Promise.all([getOrCreateReceipt(args(3, { isDirection: true })), getOrCreateReceipt(args(3, { isDirection: true }))])
    expect(new Set([a.receiptNo, b.receiptNo, c.receiptNo, d.receiptNo]).size).toBe(1)
    expect(b.isNew).toBe(false)
  })

  it("un enseignant obtient le numéro suivant pour son élève", async () => {
    holder.db = env.authenticatedContext("admin").firestore()
    await ensureReceiptCounter("2026")
    holder.db = env.authenticatedContext("t1").firestore()
    const r = await getOrCreateReceipt(args(2, { isDirection: false }))
    expect(r.receiptNo).toBe("0008/26")
  })

  it("enseignant sans compteur initialisé : erreur explicite, aucun numéro donné", async () => {
    holder.db = env.authenticatedContext("t1").firestore()
    await expect(getOrCreateReceipt(args(2, { isDirection: false }))).rejects.toBeInstanceOf(ReceiptCounterMissingError)
    let all = 0
    await env.withSecurityRulesDisabled(async (ctx) => { all = (await getDocs(collection(ctx.firestore(), "receipts"))).size })
    expect(all).toBe(1)
  })

  it("nouvelle année : la numérotation repart à 1, l'année est celle du mois de cotisation", async () => {
    holder.db = env.authenticatedContext("admin").firestore()
    const r = await getOrCreateReceipt(args(4, { isDirection: true, year: "2027", month: "01" }))
    expect(r.receiptNo).toBe("0001/27")
  })
})
