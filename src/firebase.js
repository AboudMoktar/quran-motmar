import { initializeApp, getApps } from "firebase/app"
import { getAuth, connectAuthEmulator } from "firebase/auth"
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from "firebase/firestore"

const firebaseConfig = {
  apiKey: "AIzaSyCUou8SgBMCY-EE5_BES2PfsZo09Y-XEqo",
  authDomain: "quran-motmar-7e99c.firebaseapp.com",
  projectId: "quran-motmar-7e99c",
  storageBucket: "quran-motmar-7e99c.firebasestorage.app",
  messagingSenderId: "1089832085812",
  appId: "1:1089832085812:web:78a3ca0949c8467aebdd61"
}

// Mode émulateur (tests visuels) : projet « demo-… », qui ne peut JAMAIS
// atteindre les vrais serveurs Firebase (garantie de Firebase pour ce préfixe).
const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === "1"
if (USE_EMULATORS) firebaseConfig.projectId = "demo-quran-motmar"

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

// Développement et tests visuels uniquement : VITE_USE_EMULATORS=1 branche
// l'application sur les émulateurs locaux (jamais en production).
if (USE_EMULATORS) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true })
  connectAuthEmulator(secondaryAuth, "http://127.0.0.1:9099", { disableWarnings: true })
  connectFirestoreEmulator(db, "127.0.0.1", 8080)
}
