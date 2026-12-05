// Liaison Firestore de la file de présences hors ligne.
import { doc, getDocFromServer, setDoc } from "firebase/firestore"
import { db } from "../firebase"
import { syncQueue, resolveConflict } from "./offlineAttendance"

export async function readServerSheet(docId) {
  const snap = await getDocFromServer(doc(db, "attendance", docId))
  return { exists: snap.exists(), records: snap.exists() ? snap.data().records || {} : null }
}

export function writeServerSheet(entry, records) {
  return setDoc(doc(db, "attendance", entry.docId), { classId: entry.classId, date: entry.date, records })
}

export function syncAttendance(uid) {
  return syncQueue({ uid, readServer: readServerSheet, writeSheet: writeServerSheet })
}

export function resolveAttendanceConflict(entry, choice) {
  return resolveConflict({ entry, choice, readServer: readServerSheet, writeSheet: writeServerSheet })
}
