import { runTransaction, doc, getDoc, getDocs, collection, query, where } from "firebase/firestore"
import { db } from "../firebase"

// ---------------------------------------------------------------------------
// Numérotation des reçus — source unique de vérité.
//
// Règle métier (cahier des charges) : un élève + un mois de cotisation = un
// seul reçu = un seul numéro définitif, au format "0007/26", numérotation
// remise à 1 chaque année (année du MOIS DE COTISATION, pas du paiement).
//
// Depuis la phase 2, le numéro suivant vient d'un compteur annuel
// counters/receipts-{AAAA}, lu et incrémenté DANS LA MÊME TRANSACTION que la
// création du reçu. Deux paiements simultanés (même sur deux téléphones) ne
// peuvent donc plus obtenir le même numéro : Firestore rejoue la seconde
// transaction avec la nouvelle valeur du compteur.
//
// Les règles Firestore garantissent en plus que :
//   - le compteur n'avance que d'une unité et ne recule jamais ;
//   - un reçu ne peut être créé qu'avec le numéro que le compteur vient de donner ;
//   - un reçu n'est jamais supprimé (son numéro ne peut pas être réattribué).
// ---------------------------------------------------------------------------

export function receiptId(year, month, studentId) {
  return `${year}-${month}_${studentId}`
}

export function counterId(year) {
  return `receipts-${year}`
}

export function formatReceiptNo(seq, year) {
  return `${String(seq).padStart(4, "0")}/${String(year).slice(-2)}`
}

// Numéro d'ordre d'un reçu existant : champ seq, ou début de "0007/26" pour
// les reçus créés avant l'ajout du champ seq.
export function parseSeq(receipt) {
  if (typeof receipt?.seq === "number") return receipt.seq
  const match = /^(\d+)/.exec(receipt?.receiptNo || "")
  return match ? Number(match[1]) : 0
}

export function highestSeq(receipts) {
  return receipts.reduce((max, r) => Math.max(max, parseSeq(r)), 0)
}

// Crée le compteur d'une année s'il n'existe pas, initialisé au plus grand
// numéro déjà utilisé cette année-là (direction uniquement : les règles
// interdisent à un enseignant de lire tous les reçus ou de créer un compteur).
export async function ensureReceiptCounter(year) {
  const ref = doc(db, "counters", counterId(year))
  const existing = await getDoc(ref)
  if (existing.exists()) return existing.data().last
  const snap = await getDocs(query(collection(db, "receipts"), where("year", "==", String(year))))
  const highest = highestSeq(snap.docs.map((d) => d.data()))
  return runTransaction(db, async (tx) => {
    const again = await tx.get(ref)
    if (again.exists()) return again.data().last
    tx.set(ref, { last: highest, updatedAt: Date.now() })
    return highest
  })
}

// Quand deux reçus sont créés au même instant, le second voit le compteur
// changer sous lui : selon l'ordre des contrôles, Firestore répond « aborted »
// ou « permission-denied » (la règle vérifie que le numéro suit exactement le
// compteur). On relit alors le compteur et on recommence, quelques fois au plus.
const RETRYABLE = new Set(["aborted", "failed-precondition", "permission-denied"])
export async function withContentionRetry(fn, attempts = 8) {
  let lastError
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn()
    } catch (err) {
      if (!RETRYABLE.has(err?.code)) throw err
      lastError = err
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (i + 1)))
    }
  }
  throw lastError
}

export class ReceiptCounterMissingError extends Error {
  constructor(year) {
    super(`Compteur de reçus ${year} absent`)
    this.name = "ReceiptCounterMissingError"
    this.year = year
  }
}

// Renvoie { receiptNo, isNew } pour un élève + un mois. Le reçu est créé la
// première fois (avec le numéro suivant du compteur), puis simplement relu.
//   isDirection : l'utilisateur est admin ou staff (peut initialiser un compteur
//                 et reprendre un ancien numéro sans numéro d'ordre).
export async function getOrCreateReceipt({ studentId, studentName, classId, className, year, month, amount, isDirection }) {
  const monthKey = `${year}-${month}`
  const receiptRef = doc(db, "receipts", receiptId(year, month, studentId))

  const existing = await getDoc(receiptRef)
  if (existing.exists()) {
    return { receiptNo: existing.data().receiptNo, isNew: false }
  }

  // Compatibilité : un paiement enregistré avant le système de reçus porte
  // déjà un numéro (imprimé et remis au parent). On le reprend tel quel.
  const priorPaymentSnap = await getDocs(
    query(
      collection(db, "payments"),
      where("classId", "==", classId),
      where("studentId", "==", studentId),
      where("month", "==", monthKey)
    )
  )
  const priorReceiptNo = priorPaymentSnap.docs.map((d) => d.data()).find((p) => p.receiptNo)?.receiptNo

  const baseData = {
    studentId,
    studentName: studentName || "",
    classId: classId || "",
    className: className || "",
    month: monthKey,
    year: String(year),
    amount: amount || 0,
    createdAt: Date.now(),
    printCount: 0,
  }

  if (priorReceiptNo) {
    // Seule la direction peut enregistrer un reçu sans numéro d'ordre ; pour
    // un enseignant on réutilise simplement l'ancien numéro.
    if (!isDirection) return { receiptNo: priorReceiptNo, isNew: false }
    const receiptNo = await runTransaction(db, async (tx) => {
      const again = await tx.get(receiptRef)
      if (again.exists()) return again.data().receiptNo
      tx.set(receiptRef, { ...baseData, receiptNo: priorReceiptNo })
      return priorReceiptNo
    })
    return { receiptNo, isNew: true }
  }

  const counterRef = doc(db, "counters", counterId(year))
  if (isDirection) {
    await ensureReceiptCounter(year)
  } else {
    const counter = await getDoc(counterRef)
    if (!counter.exists()) throw new ReceiptCounterMissingError(year)
  }

  const receiptNo = await withContentionRetry(() => runTransaction(db, async (tx) => {
    const again = await tx.get(receiptRef)
    if (again.exists()) return again.data().receiptNo
    const counter = await tx.get(counterRef)
    if (!counter.exists()) throw new ReceiptCounterMissingError(year)
    const seq = (counter.data().last || 0) + 1
    const number = formatReceiptNo(seq, year)
    tx.update(counterRef, { last: seq, updatedAt: Date.now() })
    tx.set(receiptRef, { ...baseData, seq, receiptNo: number })
    return number
  }))

  return { receiptNo, isNew: true }
}

// Compte une impression de plus sur le reçu (élève + mois). Ne crée jamais
// de reçu et ne change jamais son numéro.
export async function registerReceiptPrint({ studentId, year, month }) {
  const receiptRef = doc(db, "receipts", receiptId(year, month, studentId))
  return await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(receiptRef)
    if (!snap.exists()) return null
    const next = (snap.data().printCount || 0) + 1
    transaction.update(receiptRef, { printCount: next })
    return next
  })
}
