import { initializeApp, getApps } from "firebase/app"
import { getAuth } from "firebase/auth"
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore"

const firebaseConfig = {
  apiKey: "AIzaSyCUou8SgBMCY-EE5_BES2PfsZo09Y-XEqo",
  authDomain: "quran-motmar-7e99c.firebaseapp.com",
  projectId: "quran-motmar-7e99c",
  storageBucket: "quran-motmar-7e99c.firebasestorage.app",
  messagingSenderId: "1089832085812",
  appId: "1:1089832085812:web:78a3ca0949c8467aebdd61"
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
// Cache local persistant (IndexedDB) : les écrans déjà consultés restent
// lisibles sans réseau, et les données se mettent à jour au retour du réseau.
// Repli sur le cache mémoire si IndexedDB est indisponible (navigation privée).
function createDb() {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    })
  } catch (err) {
    console.warn("Cache Firestore persistant indisponible, cache mémoire utilisé", err)
    return getFirestore(app)
  }
}
export const db = createDb()

const secondaryApp = getApps().find((a) => a.name === "Secondary")
  || initializeApp(firebaseConfig, "Secondary")
export const secondaryAuth = getAuth(secondaryApp)

export const LOGIN_DOMAIN = "quran-motmar.local"
