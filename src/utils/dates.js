// =============================================================================
// Dates — fonctions communes (heure locale de Tunisie, jamais UTC).
//
// toISOString() convertit en UTC : en Tunisie (UTC+1) cela recule la date
// d'un jour entre minuit et 1 h. Toutes les dates « du jour » de l'application
// passent donc par toLocalISODate().
// =============================================================================

export const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"]

export const MONTH_LABELS = {
  "01": "جانفي", "02": "فيفري", "03": "مارس", "04": "أفريل",
  "05": "ماي", "06": "جوان", "07": "جويلية", "08": "أوت",
  "09": "سبتمبر", "10": "أكتوبر", "11": "نوفمبر", "12": "ديسمبر",
}

export const DAY_KEYS_BY_INDEX = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]

export const DAY_LABELS = {
  sun: "الأحد", mon: "الإثنين", tue: "الثلاثاء", wed: "الأربعاء",
  thu: "الخميس", fri: "الجمعة", sat: "السبت",
}

// "AAAA-MM-JJ" à partir d'une date, en heure locale.
export function toLocalISODate(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function todayISO() {
  return toLocalISODate(new Date())
}

// "AAAA-MM" du mois en cours (ou d'une date donnée).
export function currentMonthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

export function firstDayOfMonth(d = new Date()) {
  return `${currentMonthKey(d)}-01`
}

export function daysAgo(n, from = new Date()) {
  const d = new Date(from)
  d.setDate(d.getDate() - n)
  return toLocalISODate(d)
}

export function monthLabel(monthKey) {
  const [y, m] = String(monthKey || "").split("-")
  return `${MONTH_LABELS[m] || m || ""} ${y || ""}`.trim()
}

export function monthsInRange(startKey, endKey) {
  const months = []
  let [y, m] = startKey.split("-").map(Number)
  const [ey, em] = endKey.split("-").map(Number)
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, "0")}`)
    m++
    if (m > 12) { m = 1; y++ }
  }
  return months
}

// Dernier jour du mois "AAAA-MM", construit en heure locale.
export function lastDayOfMonth(monthKey) {
  const [y, m] = monthKey.split("-").map(Number)
  return toLocalISODate(new Date(y, m, 0))
}

// Jour de la semaine ("sun"…"sat") d'une date "AAAA-MM-JJ", en heure locale.
export function dayKeyOf(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number)
  return DAY_KEYS_BY_INDEX[new Date(y, m - 1, d).getDay()]
}

export function isFutureDate(dateStr, today = todayISO()) {
  return dateStr > today
}
