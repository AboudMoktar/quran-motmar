// =============================================================================
// Présences hors ligne
//
// Quand il n'y a pas de réseau, une feuille de présence est enregistrée sur le
// téléphone (localStorage : conservée après fermeture de l'application), puis
// envoyée automatiquement au retour du réseau.
//
// Pas d'écrasement silencieux : chaque feuille garde la version du serveur à
// partir de laquelle l'enseignant a travaillé (`base`). À la synchronisation :
//   - la feuille du serveur n'a pas changé (ou n'existe pas) → envoi ;
//   - elle a changé entre-temps (autre téléphone) → CONFLIT, rien n'est écrit :
//     l'utilisateur choisit de garder sa version ou celle du serveur.
// Une seule entrée par utilisateur + classe + date (pas de doublon). Les
// règles Firestore s'appliquent à l'envoi comme à une saisie normale.
// =============================================================================

import { stableStringify } from "./backup"

export const QUEUE_KEY = "quran_motmar_attendance_queue_v1"

let memoryStore = null
function storage() {
  try {
    const s = globalThis.localStorage
    if (s) return s
  } catch {
    // localStorage inaccessible (mode privé strict) : mémoire seulement
  }
  if (!memoryStore) {
    const map = new Map()
    memoryStore = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
  }
  return memoryStore
}

const listeners = new Set()
export function subscribeQueue(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function notify() {
  const q = loadQueue()
  listeners.forEach((l) => l(q))
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === QUEUE_KEY) notify() })
}

export function loadQueue() {
  try {
    const raw = storage().getItem(QUEUE_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function saveQueue(list) {
  storage().setItem(QUEUE_KEY, JSON.stringify(list))
  notify()
}

export function sheetId(classId, date) {
  return `${classId}_${date}`
}

export function recordsSignature(records) {
  return records ? stableStringify(records) : null
}

function entryKey(uid, docId) {
  return `${uid}|${docId}`
}

// Ajoute (ou remplace) la feuille en attente de cet utilisateur pour cette
// classe et cette date. La `base` d'origine est conservée si une entrée existe.
export function enqueueSheet({ uid, classId, className, date, records, baseRecords, now = Date.now() }) {
  const docId = sheetId(classId, date)
  const key = entryKey(uid, docId)
  const list = loadQueue()
  const previous = list.find((e) => e.key === key)
  const entry = {
    key,
    uid,
    docId,
    classId,
    className: className || "",
    date,
    records,
    base: previous ? previous.base : recordsSignature(baseRecords),
    savedAt: now,
    status: "pending",
    error: null,
    serverRecords: null,
  }
  saveQueue([...list.filter((e) => e.key !== key), entry])
  return entry
}

export function pendingFor(uid, classId, date) {
  return loadQueue().find((e) => e.key === entryKey(uid, sheetId(classId, date))) || null
}

export function removeEntry(key) {
  saveQueue(loadQueue().filter((e) => e.key !== key))
}

function updateEntry(key, patch) {
  saveQueue(loadQueue().map((e) => (e.key === key ? { ...e, ...patch } : e)))
}

// Fusion : les marques des élèves absents de la feuille locale (ex. élèves
// partis) sont conservées depuis la version du serveur.
export function mergeRecords(serverRecords, localRecords) {
  return { ...(serverRecords || {}), ...(localRecords || {}) }
}

// Synchronise les feuilles de `uid`.
//   readServer(docId) → { exists, records } (lecture réseau obligatoire)
//   writeSheet(entry, records) → écriture Firestore
// Renvoie { sent, conflicts, errors, waiting }.
export async function syncQueue({ uid, readServer, writeSheet }) {
  const result = { sent: 0, conflicts: 0, errors: 0, waiting: 0 }
  const mine = loadQueue().filter((e) => e.uid === uid && e.status !== "conflict")
  for (const entry of mine) {
    let server
    try {
      server = await readServer(entry.docId)
    } catch (err) {
      // Toujours hors ligne : on réessaiera plus tard.
      result.waiting++
      updateEntry(entry.key, { status: "pending", error: offline(err) ? null : String(err?.code || err?.message || err) })
      continue
    }
    const serverSig = server.exists ? recordsSignature(server.records) : null
    if (serverSig !== null && serverSig !== entry.base && serverSig !== recordsSignature(entry.records)) {
      result.conflicts++
      updateEntry(entry.key, { status: "conflict", serverRecords: server.records })
      continue
    }
    try {
      await writeSheet(entry, mergeRecords(server.exists ? server.records : {}, entry.records))
      removeEntry(entry.key)
      result.sent++
    } catch (err) {
      if (offline(err)) {
        result.waiting++
        continue
      }
      result.errors++
      updateEntry(entry.key, { status: "error", error: err?.code || err?.message || String(err) })
    }
  }
  return result
}

// Résolution d'un conflit : "mine" écrit la version du téléphone (fusionnée
// avec celle du serveur pour les élèves absents de la feuille locale),
// "theirs" abandonne la version du téléphone.
export async function resolveConflict({ entry, choice, readServer, writeSheet }) {
  if (choice === "theirs") {
    removeEntry(entry.key)
    return
  }
  const server = await readServer(entry.docId)
  await writeSheet(entry, mergeRecords(server.exists ? server.records : {}, entry.records))
  removeEntry(entry.key)
}

function offline(err) {
  return ["unavailable", "deadline-exceeded"].includes(err?.code) || (typeof navigator !== "undefined" && navigator.onLine === false)
}
