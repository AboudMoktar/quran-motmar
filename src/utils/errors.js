// Messages d'erreur communs, en arabe, à partir des codes Firebase.

const MESSAGES = {
  "permission-denied": "ليست لديك صلاحية لهذه العملية.",
  unavailable: "لا يوجد اتصال بالإنترنت. أعد المحاولة بعد الاتصال.",
  "deadline-exceeded": "انتهت مهلة الاتصال. أعد المحاولة.",
  "resource-exhausted": "تم بلوغ حدّ الاستعمال اليومي المجاني. أعد المحاولة لاحقًا.",
  "not-found": "العنصر المطلوب غير موجود.",
  "already-exists": "هذا العنصر موجود مسبقًا.",
  "failed-precondition": "تعذّر تنفيذ العملية بسبب تغيير متزامن. أعد المحاولة.",
  aborted: "تعذّر تنفيذ العملية بسبب تغيير متزامن. أعد المحاولة.",
  "auth/network-request-failed": "لا يوجد اتصال بالإنترنت. أعد المحاولة بعد الاتصال.",
}

export const GENERIC_ERROR = "حدث خطأ غير متوقع. أعد المحاولة."

export function errorMessage(err, fallback = GENERIC_ERROR) {
  if (!err) return fallback
  const code = err.code || ""
  if (MESSAGES[code]) return MESSAGES[code]
  if (typeof navigator !== "undefined" && navigator.onLine === false) return MESSAGES.unavailable
  return fallback
}

export function isNetworkError(err) {
  return ["unavailable", "deadline-exceeded", "auth/network-request-failed"].includes(err?.code)
}

// Trace l'erreur dans la console avec son contexte, puis renvoie le message à afficher.
export function reportError(context, err, fallback) {
  console.error(`[${context}]`, err)
  return errorMessage(err, fallback)
}

// Erreur de chargement d'un morceau de l'application (ancienne version en cache
// après une mise à jour) : un simple rechargement suffit.
export function isChunkLoadError(err) {
  const msg = String(err?.message || "")
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(msg)
}

// Hors ligne, seules les présences sont enregistrées sur le téléphone. Les autres
// modifications sont refusées tant que le réseau n'est pas revenu, pour qu'aucune
// écriture différée n'écrase plus tard les données d'un autre utilisateur.
export const OFFLINE_WRITE_MESSAGE = "لا يوجد اتصال بالإنترنت. في وضع عدم الاتصال يمكن تسجيل الحضور فقط؛ أعد المحاولة عند عودة الاتصال."

export function isOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false
}
