import { describe, it, expect, vi } from "vitest"
vi.mock("../../src/firebase", () => ({ db: {} }))
import {
  computeStudentMonth, feeForMonth, withNewFee, normalizeFeeSettings, recoveryRate, isBilled,
} from "../../src/utils/finance"

const p = (amount) => ({ amount })

describe("computeStudentMonth", () => {
  it("non payé", () => {
    expect(computeStudentMonth([], [], 20)).toMatchObject({ due: 20, payable: 20, paid: 0, remaining: 20, status: "unpaid" })
  })
  it("paiement partiel", () => {
    expect(computeStudentMonth([p(5)], [], 20)).toMatchObject({ paid: 5, remaining: 15, status: "partial" })
  })
  it("plusieurs paiements jusqu'au total", () => {
    expect(computeStudentMonth([p(5), p(15)], [], 20)).toMatchObject({ paid: 20, remaining: 0, status: "paid" })
  })
  it("exonération partielle déduite du montant attendu", () => {
    expect(computeStudentMonth([p(10)], [p(10)], 20)).toMatchObject({ payable: 10, remaining: 0, status: "paid" })
  })
  it("exonération totale sans paiement = exonéré", () => {
    expect(computeStudentMonth([], [p(20)], 20).status).toBe("exempt")
  })
  it("trop-perçu isolé, jamais de reste négatif", () => {
    const s = computeStudentMonth([p(30)], [], 20)
    expect(s).toMatchObject({ remaining: 0, overpaid: 10, collected: 20, status: "paid" })
  })
  it("élève non facturé (liste d'attente)", () => {
    expect(computeStudentMonth([], [], 20, { notBilled: true })).toMatchObject({ due: 0, remaining: 0, status: "notBilled" })
  })
  it("cotisation à 0 DT", () => {
    expect(computeStudentMonth([], [], 0)).toMatchObject({ due: 0, remaining: 0, status: "exempt" })
  })
})

describe("tarif historisé (AN-07, AN-21)", () => {
  it("sans historique : monthlyFee pour tous les mois", () => {
    expect(feeForMonth({ monthlyFee: 20 }, "2025-01")).toBe(20)
  })
  it("valeur par défaut 20 si rien n'est configuré", () => {
    expect(feeForMonth(null, "2026-01")).toBe(20)
  })
  it("0 est un tarif valide (n'est plus remplacé par 20)", () => {
    expect(normalizeFeeSettings({ monthlyFee: 0 }).monthlyFee).toBe(0)
  })
  it("un changement n'est pas rétroactif", () => {
    const s = withNewFee({ monthlyFee: 20 }, 25, "2026-09")
    expect(feeForMonth(s, "2026-08")).toBe(20)
    expect(feeForMonth(s, "2026-09")).toBe(25)
    expect(feeForMonth(s, "2027-03")).toBe(25)
  })
  it("plusieurs changements successifs", () => {
    let s = withNewFee({ monthlyFee: 20 }, 25, "2026-09")
    s = withNewFee(s, 0, "2027-01")
    expect(feeForMonth(s, "2026-12")).toBe(25)
    expect(feeForMonth(s, "2027-01")).toBe(0)
    expect(feeForMonth(s, "2025-05")).toBe(20)
  })
  it("refaire un changement le même mois remplace la valeur", () => {
    let s = withNewFee({ monthlyFee: 20 }, 25, "2026-09")
    s = withNewFee(s, 22, "2026-09")
    expect(feeForMonth(s, "2026-09")).toBe(22)
    expect(s.feeHistory.filter((h) => h.from === "2026-09")).toHaveLength(1)
  })
})

describe("taux de recouvrement (AN-12)", () => {
  it("calculé sur le net à payer", () => {
    expect(recoveryRate(10, 10)).toBe(100)
    expect(recoveryRate(5, 20)).toBe(25)
  })
  it("vide si rien à payer", () => {
    expect(recoveryRate(0, 0)).toBeNull()
  })
})

describe("isBilled", () => {
  it("actif et inscrit", () => expect(isBilled({ active: true })).toBe(true))
  it("liste d'attente", () => expect(isBilled({ waitlisted: true })).toBe(false))
  it("inactif", () => expect(isBilled({ active: false })).toBe(false))
  it("supprimé", () => expect(isBilled({ deletedAt: 1 })).toBe(false))
})
