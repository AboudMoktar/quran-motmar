import { describe, it, expect } from "vitest"
import {
  BACKUP_COLLECTIONS, buildBackup, validateBackup, encryptBackup, decryptBackup, isEncrypted,
  planRestore, applyRestore, serializeValue, deserializeValue, stableStringify,
} from "../../src/utils/backup"

const sample = () => {
  const c = {}
  for (const n of BACKUP_COLLECTIONS) c[n] = []
  c.students = [{ id: "s1", data: { name: "تلميذ", classId: "c1" } }, { id: "s2", data: { name: "ب", classId: "c1" } }]
  c.payments = [{ id: "p1", data: { amount: 20, month: "2026-12" } }]
  c.settings = [{ id: "app", data: { monthlyFee: 20 } }]
  return c
}

describe("sauvegarde complète (AN-08)", () => {
  it("contient les 11 collections + compteur + receipt_batches, avec les nombres", async () => {
    const b = await buildBackup({ collections: sample(), projectId: "demo" })
    expect(Object.keys(b.collections).sort()).toEqual([...BACKUP_COLLECTIONS].sort())
    expect(BACKUP_COLLECTIONS).toHaveLength(13)
    expect(b.counts.students).toBe(2)
    expect(b.format).toBe("quran-motmar-backup")
    expect(b.checksum).toMatch(/^[0-9a-f]{64}$/)
  })
  it("un fichier intact est validé", async () => {
    const b = JSON.parse(JSON.stringify(await buildBackup({ collections: sample(), projectId: "demo" })))
    const v = await validateBackup(b, { expectedProjectId: "demo" })
    expect(v.ok).toBe(true)
    expect(v.errors).toEqual([])
  })
  it("une modification est détectée par l'empreinte", async () => {
    const b = JSON.parse(JSON.stringify(await buildBackup({ collections: sample(), projectId: "demo" })))
    b.collections.payments[0].data.amount = 2000
    const v = await validateBackup(b)
    expect(v.ok).toBe(false)
  })
  it("une collection manquante est refusée", async () => {
    const b = JSON.parse(JSON.stringify(await buildBackup({ collections: sample() })))
    delete b.collections.receipts
    expect((await validateBackup(b)).ok).toBe(false)
  })
  it("un identifiant en double est refusé", async () => {
    const b = JSON.parse(JSON.stringify(await buildBackup({ collections: sample() })))
    b.collections.students.push({ id: "s1", data: {} })
    b.counts.students = 3
    expect((await validateBackup(b)).ok).toBe(false)
  })
  it("une version plus récente est refusée", async () => {
    const b = JSON.parse(JSON.stringify(await buildBackup({ collections: sample() })))
    b.version = 99
    expect((await validateBackup(b)).ok).toBe(false)
  })
  it("autre projet : avertissement", async () => {
    const b = JSON.parse(JSON.stringify(await buildBackup({ collections: sample(), projectId: "autre" })))
    const v = await validateBackup(b, { expectedProjectId: "demo" })
    expect(v.ok).toBe(true)
    expect(v.warnings.length).toBe(1)
  })
  it("ancien format (version 1) accepté avec avertissement", async () => {
    const legacy = { classes: [{ id: "c1", name: "x" }], students: [], users: [], attendance: [], payments: [], progress: [], exportDate: "2026-01-01" }
    const v = await validateBackup(legacy)
    expect(v.ok).toBe(true)
    expect(v.warnings.length).toBeGreaterThan(0)
    expect(legacy.collections.classes[0]).toEqual({ id: "c1", data: { name: "x" } })
  })
})

describe("chiffrement", () => {
  it("chiffre puis déchiffre à l'identique", async () => {
    const b = await buildBackup({ collections: sample() })
    const enc = await encryptBackup(b, "motdepasse-solide")
    expect(isEncrypted(enc)).toBe(true)
    expect(JSON.stringify(enc)).not.toContain("تلميذ")
    expect(await decryptBackup(enc, "motdepasse-solide")).toEqual(JSON.parse(JSON.stringify(b)))
  })
  it("mauvais mot de passe refusé", async () => {
    const enc = await encryptBackup(await buildBackup({ collections: sample() }), "motdepasse-solide")
    await expect(decryptBackup(enc, "faux-mot-de-passe")).rejects.toThrow()
  })
  it("mot de passe trop court refusé", async () => {
    await expect(encryptBackup({}, "court")).rejects.toThrow()
  })
})

describe("restauration", () => {
  it("classe les documents : nouveaux, identiques, différents", async () => {
    const b = await buildBackup({ collections: sample() })
    const current = { students: new Map([["s1", { name: "تلميذ", classId: "c1" }], ["s2", { name: "autre", classId: "c1" }]]) }
    const plan = planRestore(b, current, ["students", "payments"])
    expect(plan.students).toEqual({ new: [], identical: ["s1"], different: ["s2"] })
    expect(plan.payments.new).toEqual(["p1"])
  })
  it("simulation : n'écrit rien", async () => {
    const b = await buildBackup({ collections: sample() })
    const plan = planRestore(b, {}, ["students"])
    let writes = 0
    const r = await applyRestore({ backup: b, plan, dryRun: true, write: async () => { writes++ } })
    expect(writes).toBe(0)
    expect(r.written).toBe(2)
  })
  it("mode par défaut : n'écrase jamais un document différent", async () => {
    const b = await buildBackup({ collections: sample() })
    const plan = planRestore(b, { students: new Map([["s2", { name: "autre" }]]) }, ["students"])
    const written = []
    await applyRestore({ backup: b, plan, dryRun: false, write: async (n, id) => { written.push(id) } })
    expect(written).toEqual(["s1"])
  })
  it("mode remplacement : conserve les identifiants d'origine", async () => {
    const b = await buildBackup({ collections: sample() })
    const plan = planRestore(b, { students: new Map([["s2", { name: "autre" }]]) }, ["students"])
    const written = []
    await applyRestore({ backup: b, plan, mode: "overwrite", dryRun: false, write: async (n, id) => { written.push(`${n}/${id}`) } })
    expect(written.sort()).toEqual(["students/s1", "students/s2"])
  })
  it("les erreurs d'écriture sont rapportées sans arrêter", async () => {
    const b = await buildBackup({ collections: sample() })
    const plan = planRestore(b, {}, ["students"])
    const r = await applyRestore({ backup: b, plan, dryRun: false, write: async (n, id) => { if (id === "s1") throw Object.assign(new Error("x"), { code: "permission-denied" }) } })
    expect(r.errors).toHaveLength(1)
    expect(r.byCollection.students.written).toBe(1)
  })
  it("relancer une restauration ne crée pas de doublon (identiques ignorés)", async () => {
    const b = await buildBackup({ collections: sample() })
    const after = { students: new Map(b.collections.students.map((d) => [d.id, d.data])) }
    const plan = planRestore(b, after, ["students"])
    expect(plan.students.new).toEqual([])
    expect(plan.students.identical).toHaveLength(2)
  })
})

describe("sérialisation", () => {
  it("Timestamp aller-retour", () => {
    const ts = { seconds: 10, nanoseconds: 5, toDate: () => new Date(10000) }
    const ser = serializeValue({ at: ts, list: [ts] })
    expect(ser.at).toEqual({ __fs: "timestamp", seconds: 10, nanoseconds: 5 })
    const back = deserializeValue(ser, (s, ns) => ({ s, ns }))
    expect(back.at).toEqual({ s: 10, ns: 5 })
  })
  it("JSON stable quel que soit l'ordre des clés", () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: 3 } })).toBe(stableStringify({ a: { c: 3, d: 2 }, b: 1 }))
  })
})

describe("intégrité du fichier chiffré", () => {
  it("un octet modifié dans le fichier chiffré est détecté (AES-GCM)", async () => {
    const enc = await encryptBackup(await buildBackup({ collections: sample() }), "motdepasse-solide")
    const bytes = Uint8Array.from(atob(enc.data), (c) => c.charCodeAt(0))
    bytes[10] ^= 1
    let bin = ""; bytes.forEach((b) => { bin += String.fromCharCode(b) })
    await expect(decryptBackup({ ...enc, data: btoa(bin) }, "motdepasse-solide")).rejects.toThrow()
  })
  it("deux chiffrements du même contenu diffèrent (sel et IV aléatoires)", async () => {
    const b = await buildBackup({ collections: sample() })
    const [x, y] = await Promise.all([encryptBackup(b, "motdepasse-solide"), encryptBackup(b, "motdepasse-solide")])
    expect(x.data).not.toBe(y.data)
    expect(x.kdf.salt).not.toBe(y.kdf.salt)
  })
})
