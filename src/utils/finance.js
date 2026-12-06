// =============================================================================
// Calculs financiers — source unique pour tous les écrans (Cotisations,
// Situation financière, Tableau de bord, Messages).
// =============================================================================

import { doc, getDoc } from "firebase/firestore"
import { db } from "../firebase"
import { MONTHS, MONTH_LABELS } from "./dates"
import { MONTHLY_FEE } from "../config"

export { MONTHS, MONTH_LABELS }
export { monthLabel, monthsInRange, lastDayOfMonth } from "./dates"

export const DEFAULT_FEE = MONTHLY_FEE

export const STATUS_LABELS = {
  paid: "مدفوع",
  partial: "مدفوع جزئياً",
  unpaid: "غير مدفوع",
  exempt: "معفى",
  notBilled: "غير معني",
}

// -----------------------------------------------------------------------------
// Tarif historisé (AN-07)
//
// settings/app contient :
//   monthlyFee : tarif en vigueur aujourd'hui (compatibilité)
//   feeHistory : [{ from: "AAAA-MM", fee }]  — tarif applicable à partir de ce mois
//
// Le tarif d'un mois est celui de la dernière entrée dont `from` <= ce mois.
// Sans historique (données d'avant la phase 3), monthlyFee s'applique à tous
// les mois, exactement comme avant.
// -----------------------------------------------------------------------------

function validFee(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0
}

export function normalizeFeeSettings(data) {
  const monthlyFee = validFee(data?.monthlyFee) ? data.monthlyFee : DEFAULT_FEE
  const history = Array.isArray(data?.feeHistory)
    ? data.feeHistory
        .filter((h) => h && typeof h.from === "string" && validFee(h.fee))
        .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
    : []
  return { monthlyFee, feeHistory: history }
}

export function feeForMonth(settings, monthKey) {
  const { monthlyFee, feeHistory } = normalizeFeeSettings(settings)
  let fee = feeHistory.length > 0 ? null : monthlyFee
  for (const h of feeHistory) {
    if (h.from <= monthKey) fee = h.fee
  }
  // Mois antérieur à toute l'historique : le premier tarif connu s'applique.
  if (fee === null) fee = feeHistory[0].fee
  return fee
}

// Nouvel historique après un changement de tarif à partir de `fromMonth`.
// Les mois antérieurs gardent l'ancien tarif : il n'y a jamais de rétroactivité.
export function withNewFee(settings, newFee, fromMonth) {
  const { monthlyFee, feeHistory } = normalizeFeeSettings(settings)
  const history = feeHistory.length > 0 ? [...feeHistory] : [{ from: "0000-01", fee: monthlyFee }]
  const kept = history.filter((h) => h.from < fromMonth)
  kept.push({ from: fromMonth, fee: newFee })
  return { monthlyFee: newFee, feeHistory: kept }
}

export async function getFeeSettings() {
  try {
    const snap = await getDoc(doc(db, "settings", "app"))
    return normalizeFeeSettings(snap.exists() ? snap.data() : null)
  } catch (err) {
    console.error("Lecture du tarif impossible", err)
    return normalizeFeeSettings(null)
  }
}

// -----------------------------------------------------------------------------
// Situation d'un élève pour un mois (AN-10, AN-11, AN-12)
// -----------------------------------------------------------------------------

function sum(list) {
  return list.reduce((s, x) => s + (Number(x.amount) || 0), 0)
}

// payments, exemptions : écritures de l'élève pour ce mois
// fee : tarif du mois
// options.notBilled : élève non facturé (liste d'attente) — rien n'est dû
export function computeStudentMonth(payments, exemptions, fee, options = {}) {
  const paid = sum(payments || [])
  const exempted = sum(exemptions || [])
  const due = options.notBilled ? 0 : Math.max(0, Number(fee) || 0)
  const payable = Math.max(0, due - exempted)
  const remaining = Math.max(0, payable - paid)
  const overpaid = Math.max(0, paid - payable)
  const collected = paid - overpaid

  let status
  if (options.notBilled && paid === 0) status = "notBilled"
  else if (payable === 0 && paid === 0) status = "exempt"
  else if (paid === 0) status = "unpaid"
  else if (paid >= payable) status = "paid"
  else status = "partial"

  return { due, paid, exempted, payable, remaining, overpaid, collected, status }
}

// L'élève doit-il encore de l'argent pour ce mois ? (rappels, alertes)
export function owesMoney(stat) {
  return stat.remaining > 0
}

// Taux de recouvrement = encaissé (hors trop-perçu) / net à payer.
export function recoveryRate(collected, payable) {
  if (!payable) return null
  return Math.round((collected / payable) * 100)
}

// Montant maximum accepté pour un nouveau paiement (trop-perçu bloqué).
export function maxPayment(stat) {
  return stat.remaining
}

// Un élève en liste d'attente n'est pas facturé (décision du 5/12/2026).
export function isBilled(student) {
  return !!student && !student.deletedAt && student.active !== false && !student.waitlisted
}

// Listes du mois : élèves qui ont payé / qui n'ont pas (encore) payé.
// Mêmes règles que la situation financière : élève non supprimé, inscrit au
// plus tard le dernier jour du mois ; un élève non facturé (désactivé, en
// attente) n'apparaît que s'il a un paiement ou une exonération ce mois-là.
// « غير مدفوع » regroupe les impayés complets et les paiements partiels.
export function buildMonthPaymentLists({ students, payments, exemptions, fee, monthKey, classId = "all" }) {
  const cutoff = lastDayOfMonthKey(monthKey)
  const lists = { paid: [], unpaid: [], exempt: [] }
  ;(students || [])
    .filter((s) => !s.deletedAt && (!s.enrollDate || s.enrollDate <= cutoff))
    .filter((s) => classId === "all" || s.classId === classId)
    .forEach((s) => {
      const sPayments = (payments || []).filter((p) => p.studentId === s.id && p.month === monthKey)
      const sExemptions = (exemptions || []).filter((e) => e.studentId === s.id && e.month === monthKey)
      const billed = isBilled(s)
      if (!billed && sPayments.length === 0 && sExemptions.length === 0) return
      const stat = computeStudentMonth(sPayments, sExemptions, fee, { notBilled: !billed })
      const lastDate = sPayments.map((p) => p.paidDate || "").sort().pop() || ""
      const row = { student: s, stat, lastDate }
      if (stat.status === "paid") lists.paid.push(row)
      else if (stat.status === "unpaid" || stat.status === "partial") lists.unpaid.push(row)
      else lists.exempt.push(row)
    })
  return lists
}

function lastDayOfMonthKey(monthKey) {
  const [y, m] = monthKey.split("-").map(Number)
  const d = new Date(y, m, 0).getDate()
  return `${monthKey}-${String(d).padStart(2, "0")}`
}
