// Fonctions communes élèves / classes.

export const DEFAULT_CAPACITY = 20

// Capacité d'une classe ; les anciennes classes sans champ capacity valent 20.
export function getCapacity(c) {
  const n = Number(c?.capacity)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_CAPACITY
}

export function calculateAge(birthDate, today = new Date()) {
  if (!birthDate) return null
  const birth = new Date(birthDate)
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return age
}
