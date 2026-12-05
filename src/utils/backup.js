// =============================================================================
// Sauvegarde et restauration (AN-08)
//
// Format d'un fichier de sauvegarde (version 2) :
// {
//   format: "quran-motmar-backup", version: 2,
//   projectId, createdAt (ISO), createdBy: { uid, name },
//   counts: { collection: nombre de documents },
//   checksum: SHA-256 (hex) du contenu de `collections`,
//   collections: { collection: [{ id, data }] }
// }
// Option : le fichier entier peut être chiffré par mot de passe (AES-GCM,
// clé dérivée par PBKDF2-SHA-256) — format "quran-motmar-backup-encrypted".
//
// Les fonctions de ce module sont pures (sans Firestore) sauf exportAll() et
// applyRestore(), pour pouvoir être testées.
// =============================================================================

export const BACKUP_FORMAT = "quran-motmar-backup"
export const ENCRYPTED_FORMAT = "quran-motmar-backup-encrypted"
export const BACKUP_VERSION = 2

// Les 11 collections de l'application + le compteur de reçus + l'ancienne
// collection receipt_batches (encore présente en production, lecture seule).
export const BACKUP_COLLECTIONS = [
  "users", "classes", "students", "attendance", "progress", "classNotebook",
  "payments", "exemptions", "receipts", "activity_logs", "settings", "counters",
  "receipt_batches",
]

// ---------- Sérialisation des valeurs Firestore -----------------------------

export function serializeValue(value) {
  if (value === null || value === undefined) return value ?? null
  if (Array.isArray(value)) return value.map(serializeValue)
  if (typeof value === "object") {
    // Timestamp Firestore (toDate + seconds/nanoseconds)
    if (typeof value.toDate === "function" && "seconds" in value && "nanoseconds" in value) {
      return { __fs: "timestamp", seconds: value.seconds, nanoseconds: value.nanoseconds }
    }
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = serializeValue(v)
    return out
  }
  return value
}

// makeTimestamp(seconds, nanoseconds) : fourni par l'appelant (Timestamp de firebase).
export function deserializeValue(value, makeTimestamp) {
  if (value === null || value === undefined) return value ?? null
  if (Array.isArray(value)) return value.map((v) => deserializeValue(v, makeTimestamp))
  if (typeof value === "object") {
    if (value.__fs === "timestamp") {
      return makeTimestamp ? makeTimestamp(value.seconds, value.nanoseconds) : value
    }
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = deserializeValue(v, makeTimestamp)
    return out
  }
  return value
}

// JSON à clés triées : deux contenus identiques donnent toujours la même chaîne.
export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

function subtle() {
  const s = globalThis.crypto?.subtle
  if (!s) throw new Error("WebCrypto indisponible")
  return s
}

export async function computeChecksum(collections) {
  const bytes = new TextEncoder().encode(stableStringify(collections))
  return toHex(await subtle().digest("SHA-256", bytes))
}

// ---------- Construction du fichier ------------------------------------------

export async function buildBackup({ collections, projectId, createdBy, now = new Date() }) {
  const normalized = {}
  const counts = {}
  for (const name of BACKUP_COLLECTIONS) {
    const docs = (collections[name] || []).map((d) => ({ id: d.id, data: serializeValue(d.data) }))
    docs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    normalized[name] = docs
    counts[name] = docs.length
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    projectId: projectId || "",
    createdAt: now.toISOString(),
    createdBy: createdBy || null,
    counts,
    checksum: await computeChecksum(normalized),
    collections: normalized,
  }
}

// ---------- Vérification ------------------------------------------------------

// Renvoie { ok, errors[], warnings[], counts }.
// Accepte aussi l'ancien format (version 1 : collections à la racine, sans
// métadonnées), signalé par un avertissement.
export async function validateBackup(backup, { expectedProjectId } = {}) {
  const errors = []
  const warnings = []
  if (!backup || typeof backup !== "object") {
    return { ok: false, errors: ["الملف ليس نسخة احتياطية صالحة."], warnings, counts: {} }
  }

  let collections = backup.collections
  if (backup.format !== BACKUP_FORMAT) {
    // Ancien format : { classes: [...], students: [...], exportDate }
    const legacy = ["classes", "students", "users"].every((k) => Array.isArray(backup[k]))
    if (!legacy) return { ok: false, errors: ["صيغة الملف غير معروفة."], warnings, counts: {} }
    warnings.push("نسخة بالصيغة القديمة (الإصدار 1) : بدون بصمة تحقق ولا تحتوي إلا على 6 مجموعات.")
    collections = {}
    for (const name of BACKUP_COLLECTIONS) {
      if (Array.isArray(backup[name])) {
        collections[name] = backup[name].map(({ id, ...data }) => ({ id, data }))
      }
    }
    backup.collections = collections
  } else {
    if (typeof backup.version !== "number" || backup.version > BACKUP_VERSION) {
      errors.push(`إصدار الملف (${backup.version}) أحدث من إصدار التطبيق (${BACKUP_VERSION}).`)
    }
    if (!collections || typeof collections !== "object") errors.push("الملف لا يحتوي على بيانات.")
  }

  const counts = {}
  for (const name of BACKUP_COLLECTIONS) {
    const list = collections?.[name]
    if (!Array.isArray(list)) {
      if (backup.format === BACKUP_FORMAT) errors.push(`المجموعة "${name}" مفقودة في الملف.`)
      else warnings.push(`المجموعة "${name}" غير موجودة في هذه النسخة.`)
      continue
    }
    counts[name] = list.length
    const ids = new Set()
    for (const d of list) {
      if (!d || typeof d.id !== "string" || !d.id) { errors.push(`وثيقة بدون معرّف في "${name}".`); break }
      if (ids.has(d.id)) { errors.push(`معرّف مكرر "${d.id}" في "${name}".`); break }
      ids.add(d.id)
    }
    if (backup.format === BACKUP_FORMAT && backup.counts && backup.counts[name] !== list.length) {
      errors.push(`عدد الوثائق في "${name}" لا يطابق العدد المسجّل في الملف.`)
    }
  }

  if (backup.format === BACKUP_FORMAT && errors.length === 0) {
    const actual = await computeChecksum(collections)
    if (actual !== backup.checksum) errors.push("بصمة التحقق غير مطابقة : الملف معدّل أو تالف.")
  }
  if (expectedProjectId && backup.projectId && backup.projectId !== expectedProjectId) {
    warnings.push(`النسخة مأخوذة من مشروع آخر (${backup.projectId}).`)
  }
  return { ok: errors.length === 0, errors, warnings, counts }
}

// ---------- Chiffrement -------------------------------------------------------

function b64encode(bytes) {
  let bin = ""
  const arr = new Uint8Array(bytes)
  for (let i = 0; i < arr.length; i += 0x8000) bin += String.fromCharCode(...arr.subarray(i, i + 0x8000))
  return btoa(bin)
}

function b64decode(str) {
  const bin = atob(str)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const PBKDF2_ITERATIONS = 250000

async function deriveKey(password, salt, iterations) {
  const base = await subtle().importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"])
  return subtle().deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

export async function encryptBackup(backup, password) {
  if (!password || password.length < 8) throw new Error("كلمة السر يجب أن تتكون من 8 أحرف على الأقل.")
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16))
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS)
  const plain = new TextEncoder().encode(JSON.stringify(backup))
  const cipher = await subtle().encrypt({ name: "AES-GCM", iv }, key, plain)
  return {
    format: ENCRYPTED_FORMAT,
    version: BACKUP_VERSION,
    projectId: backup.projectId,
    createdAt: backup.createdAt,
    kdf: { name: "PBKDF2-SHA-256", iterations: PBKDF2_ITERATIONS, salt: b64encode(salt) },
    cipher: { name: "AES-256-GCM", iv: b64encode(iv) },
    data: b64encode(cipher),
  }
}

export function isEncrypted(obj) {
  return obj?.format === ENCRYPTED_FORMAT
}

export async function decryptBackup(wrapper, password) {
  const key = await deriveKey(password, b64decode(wrapper.kdf.salt), wrapper.kdf.iterations)
  try {
    const plain = await subtle().decrypt({ name: "AES-GCM", iv: b64decode(wrapper.cipher.iv) }, key, b64decode(wrapper.data))
    return JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw new Error("كلمة السر غير صحيحة أو الملف تالف.")
  }
}

// ---------- Plan de restauration ----------------------------------------------

// current : { collection: Map(id -> data sérialisée) } — état actuel de la base.
// Pour chaque document de la sauvegarde : "new" (absent), "identical" ou
// "different" (présent avec un contenu différent).
export function planRestore(backup, current, collections = BACKUP_COLLECTIONS) {
  const plan = {}
  for (const name of collections) {
    const list = backup.collections?.[name] || []
    const existing = current[name] || new Map()
    const entry = { new: [], identical: [], different: [] }
    for (const d of list) {
      if (!existing.has(d.id)) entry.new.push(d.id)
      else if (stableStringify(existing.get(d.id)) === stableStringify(d.data)) entry.identical.push(d.id)
      else entry.different.push(d.id)
    }
    plan[name] = entry
  }
  return plan
}

// Exécute un plan. mode : "missing" (n'ajoute que les absents, défaut) ou
// "overwrite" (ajoute et remplace les différents). dryRun : n'écrit rien.
// write(name, id, data) : fonction d'écriture fournie par l'appelant.
export async function applyRestore({ backup, plan, mode = "missing", dryRun = true, write, makeTimestamp, onProgress }) {
  const report = { written: 0, skipped: 0, errors: [], byCollection: {} }
  for (const [name, entry] of Object.entries(plan)) {
    const byId = new Map((backup.collections[name] || []).map((d) => [d.id, d.data]))
    const targets = mode === "overwrite" ? [...entry.new, ...entry.different] : [...entry.new]
    const stats = { written: 0, skipped: entry.identical.length + (mode === "overwrite" ? 0 : entry.different.length), errors: 0 }
    for (const id of targets) {
      if (dryRun) { stats.written++; continue }
      try {
        await write(name, id, deserializeValue(byId.get(id), makeTimestamp))
        stats.written++
      } catch (err) {
        stats.errors++
        report.errors.push(`${name}/${id} : ${err?.code || err?.message || err}`)
      }
      onProgress?.(name, stats.written)
    }
    report.byCollection[name] = stats
    report.written += stats.written
    report.skipped += stats.skipped
  }
  return report
}
