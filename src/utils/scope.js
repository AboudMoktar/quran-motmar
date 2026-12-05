import { collection, onSnapshot, query, where } from "firebase/firestore"
import { db } from "../firebase"

// Firestore limite l'opérateur "in" à 30 valeurs : on découpe en paquets.
const IN_LIMIT = 30

function chunks(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

// Abonnement en direct aux documents dont `field` vaut une des `values`
// (ex. les élèves des classes d'un enseignant). Les règles Firestore exigent
// ce filtre : un enseignant ne peut pas lire une collection entière.
// `onData` reçoit la liste fusionnée { id, ...data } ; `onError` l'erreur éventuelle.
export function subscribeWhereIn(colName, field, values, extraConstraints, onData, onError) {
  const unique = [...new Set((values || []).filter(Boolean))]
  if (unique.length === 0) {
    onData([])
    return () => {}
  }
  const parts = new Map()
  const unsubs = chunks(unique, IN_LIMIT).map((group, idx) =>
    onSnapshot(
      query(collection(db, colName), where(field, "in", group), ...(extraConstraints || [])),
      (snap) => {
        parts.set(idx, snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        onData([...parts.values()].flat())
      },
      (err) => {
        console.error(`Lecture ${colName} refusée ou impossible`, err)
        onError?.(err)
      }
    )
  )
  return () => unsubs.forEach((u) => u())
}

// Requête des classes visibles par l'utilisateur : toutes pour la direction,
// seulement les siennes pour un enseignant.
export function classesQueryFor({ isAdminLevel, uid }) {
  return isAdminLevel
    ? collection(db, "classes")
    : query(collection(db, "classes"), where("teacherId", "==", uid || "__none__"))
}
