import { addDoc, collection } from "firebase/firestore"
import { db, auth } from "../firebase"

// Nom de l'utilisateur connecté, renseigné par AuthContext après connexion.
let currentUserName = ""
export function setLogUserName(name) {
  currentUserName = name || ""
}

// Journalise une action. Les règles Firestore vérifient que userId est bien
// l'utilisateur connecté, et interdisent toute modification ou suppression.
// Un échec du journal ne bloque jamais l'action principale, mais il est signalé
// dans la console pour pouvoir être diagnostiqué.
export async function logActivity(action, details) {
  const uid = auth.currentUser?.uid
  if (!uid) return
  try {
    await addDoc(collection(db, "activity_logs"), {
      action,
      details: details || "",
      userId: uid,
      userName: currentUserName,
      timestamp: Date.now(),
    })
  } catch (err) {
    console.warn("Journal d'activité non enregistré :", action, err?.code || err)
  }
}
