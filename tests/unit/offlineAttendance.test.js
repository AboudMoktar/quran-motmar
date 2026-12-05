import { describe, it, expect, beforeEach } from "vitest"
import { enqueueSheet, loadQueue, syncQueue, resolveConflict, pendingFor, QUEUE_KEY, mergeRecords } from "../../src/utils/offlineAttendance"

const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }

let server
const readServer = async (id) => {
  if (server.offline) throw Object.assign(new Error("offline"), { code: "unavailable" })
  return server.docs.has(id) ? { exists: true, records: server.docs.get(id) } : { exists: false, records: null }
}
const writeSheet = async (entry, records) => {
  if (server.deny) throw Object.assign(new Error("denied"), { code: "permission-denied" })
  server.docs.set(entry.docId, records)
  server.writes++
}

beforeEach(() => {
  store.clear()
  server = { docs: new Map(), writes: 0, offline: false, deny: false }
})

const sheet = (records, baseRecords = null) => ({ uid: "t1", classId: "c1", date: "2026-12-05", records, baseRecords })

describe("présences hors ligne", () => {
  it("enregistre localement et conserve après « redémarrage »", () => {
    enqueueSheet(sheet({ s1: true }))
    expect(JSON.parse(store.get(QUEUE_KEY))).toHaveLength(1)
    expect(pendingFor("t1", "c1", "2026-12-05").records).toEqual({ s1: true })
  })
  it("une seule entrée par classe et date (pas de doublon)", () => {
    enqueueSheet(sheet({ s1: true }))
    enqueueSheet(sheet({ s1: false }))
    expect(loadQueue()).toHaveLength(1)
    expect(loadQueue()[0].records).toEqual({ s1: false })
  })
  it("garde la version serveur de départ quand on ressaisit", () => {
    enqueueSheet(sheet({ s1: true }, { s1: false }))
    enqueueSheet(sheet({ s1: true, s2: true }, { s1: true }))
    expect(loadQueue()[0].base).toBe(JSON.stringify({ s1: false }))
  })
  it("toujours hors ligne : rien n'est perdu, on attend", async () => {
    enqueueSheet(sheet({ s1: true }))
    server.offline = true
    const r = await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(r).toMatchObject({ sent: 0, waiting: 1 })
    expect(loadQueue()).toHaveLength(1)
  })
  it("retour du réseau : envoi, puis la file est vide", async () => {
    enqueueSheet(sheet({ s1: true, s2: false }))
    const r = await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(r.sent).toBe(1)
    expect(server.docs.get("c1_2026-12-05")).toEqual({ s1: true, s2: false })
    expect(loadQueue()).toHaveLength(0)
  })
  it("feuille inchangée sur le serveur : envoi sans conflit", async () => {
    server.docs.set("c1_2026-12-05", { s1: false })
    enqueueSheet(sheet({ s1: true }, { s1: false }))
    const r = await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(r.sent).toBe(1)
  })
  it("feuille modifiée ailleurs entre-temps : conflit, rien n'est écrasé", async () => {
    enqueueSheet(sheet({ s1: true }, { s1: false }))
    server.docs.set("c1_2026-12-05", { s1: false, s2: true }) // modifiée par un autre téléphone
    const r = await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(r.conflicts).toBe(1)
    expect(server.writes).toBe(0)
    expect(loadQueue()[0].status).toBe("conflict")
    // une nouvelle synchronisation ne touche pas au conflit
    await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(server.writes).toBe(0)
  })
  it("conflit résolu « ma version » : fusion avec les marques du serveur", async () => {
    enqueueSheet(sheet({ s1: true }, { s1: false }))
    server.docs.set("c1_2026-12-05", { s1: false, s9: true })
    await syncQueue({ uid: "t1", readServer, writeSheet })
    await resolveConflict({ entry: loadQueue()[0], choice: "mine", readServer, writeSheet })
    expect(server.docs.get("c1_2026-12-05")).toEqual({ s1: true, s9: true })
    expect(loadQueue()).toHaveLength(0)
  })
  it("conflit résolu « version du serveur » : la version locale est abandonnée", async () => {
    enqueueSheet(sheet({ s1: true }, { s1: false }))
    server.docs.set("c1_2026-12-05", { s1: false, s9: true })
    await syncQueue({ uid: "t1", readServer, writeSheet })
    await resolveConflict({ entry: loadQueue()[0], choice: "theirs", readServer, writeSheet })
    expect(server.writes).toBe(0)
    expect(loadQueue()).toHaveLength(0)
  })
  it("droit retiré entre-temps : erreur visible, feuille gardée pour décision", async () => {
    enqueueSheet(sheet({ s1: true }))
    server.deny = true
    const r = await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(r.errors).toBe(1)
    expect(loadQueue()[0]).toMatchObject({ status: "error", error: "permission-denied" })
  })
  it("ne synchronise que les feuilles de l'utilisateur connecté", async () => {
    enqueueSheet({ ...sheet({ s1: true }), uid: "autre" })
    const r = await syncQueue({ uid: "t1", readServer, writeSheet })
    expect(r.sent).toBe(0)
    expect(loadQueue()).toHaveLength(1)
  })
  it("fusion : les élèves absents de la feuille locale gardent leur marque", () => {
    expect(mergeRecords({ a: true, b: false }, { b: true })).toEqual({ a: true, b: true })
  })
})
