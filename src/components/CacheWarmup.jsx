import { useEffect, useState } from "react"
import { onSnapshot, collection } from "firebase/firestore"
import { db } from "../firebase"
import { useAuth } from "../context/AuthContext"
import { classesQueryFor, subscribeWhereIn } from "../utils/scope"

// Charge à l'avance (dans le cache local persistant) les classes et les élèves
// de l'utilisateur dès la connexion : la feuille de présence reste disponible
// si le réseau disparaît ensuite. N'affiche rien.
export default function CacheWarmup() {
  const { user, isAdminLevel } = useAuth()
  const [classIds, setClassIds] = useState([])

  useEffect(() => {
    if (!user) return
    return onSnapshot(
      classesQueryFor({ isAdminLevel, uid: user.uid }),
      (snap) => setClassIds(snap.docs.filter((d) => !d.data().deletedAt).map((d) => d.id)),
      (err) => console.warn("Préchargement des classes", err?.code || err)
    )
  }, [user, isAdminLevel])

  const key = [...classIds].sort().join(",")
  useEffect(() => {
    if (!user) return
    if (isAdminLevel) {
      return onSnapshot(collection(db, "students"), () => {}, (err) => console.warn("Préchargement des élèves", err?.code || err))
    }
    return subscribeWhereIn("students", "classId", key ? key.split(",") : [], [], () => {})
  }, [user, isAdminLevel, key])

  return null
}
