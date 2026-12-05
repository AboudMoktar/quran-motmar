import { createContext, useContext, useEffect, useState } from "react"
import { onAuthStateChanged, signOut } from "firebase/auth"
import { doc, getDoc, updateDoc } from "firebase/firestore"
import { auth, db } from "../firebase"
import { setLogUserName } from "../utils/activityLog"

const AuthContext = createContext(null)

export const VALID_ROLES = ["admin", "staff", "teacher"]

// Message affiché sur l'écran de connexion après une déconnexion forcée.
const BLOCKED_KEY = "quran_motmar_blocked_reason"

export function consumeBlockedReason() {
  try {
    const reason = sessionStorage.getItem(BLOCKED_KEY)
    sessionStorage.removeItem(BLOCKED_KEY)
    return reason
  } catch {
    return null
  }
}

function blockedReasonFor(profile) {
  if (!profile) return "هذا الحساب غير مسجّل في التطبيق. يرجى الاتصال بالإدارة."
  if (profile.deletedAt) return "تم إيقاف هذا الحساب. يرجى الاتصال بالإدارة."
  if (!VALID_ROLES.includes(profile.role)) return "صلاحيات هذا الحساب غير صالحة. يرجى الاتصال بالإدارة."
  return null
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [role, setRole] = useState(null)
  const [name, setName] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setError(null)
      if (!firebaseUser) {
        setUser(null)
        setRole(null)
        setName(null)
        setLoading(false)
        return
      }
      try {
        const snap = await getDoc(doc(db, "users", firebaseUser.uid))
        const profile = snap.exists() ? snap.data() : null
        const reason = blockedReasonFor(profile)
        if (reason) {
          // Compte supprimé, sans profil ou au rôle invalide : on déconnecte.
          try { sessionStorage.setItem(BLOCKED_KEY, reason) } catch { /* stockage indisponible */ }
          await signOut(auth)
          return
        }
        setUser(firebaseUser)
        setRole(profile.role)
        setName(profile.name || null)
        setLogUserName(profile.name || "")
        setLoading(false)
      } catch (err) {
        // Réseau indisponible ou erreur Firestore : on ne donne aucun droit,
        // on affiche un message avec un bouton « إعادة المحاولة ».
        console.error("Chargement du profil impossible", err)
        setUser(null)
        setRole(null)
        setError("تعذّر تحميل بيانات الحساب. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.")
        setLoading(false)
      }
    })
    return unsubscribe
  }, [retryKey])

  useEffect(() => {
    if (!user) return
    const ping = () => {
      updateDoc(doc(db, "users", user.uid), { lastActive: Date.now() }).catch(() => {
        // Sans réseau, l'heure de dernière activité n'est simplement pas mise à jour.
      })
    }
    ping()
    const interval = setInterval(ping, 90000)
    return () => clearInterval(interval)
  }, [user])

  const logout = () => signOut(auth)
  const retry = () => {
    setLoading(true)
    setRetryKey((k) => k + 1)
  }
  const isAdminLevel = role === "admin" || role === "staff"
  const isTeacher = role === "teacher"

  return (
    <AuthContext.Provider value={{ user, role, name, loading, error, retry, logout, isAdminLevel, isTeacher }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
