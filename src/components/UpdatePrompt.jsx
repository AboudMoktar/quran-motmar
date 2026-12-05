import { useRegisterSW } from "virtual:pwa-register/react"

// Avertit qu'une nouvelle version est disponible et l'installe d'un geste.
// Vérifie la présence d'une mise à jour toutes les heures.
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => registration.update().catch(() => null), 60 * 60 * 1000)
    },
  })

  if (!needRefresh) return null
  return (
    <div role="status" className="fixed inset-x-3 z-[60] rounded-xl bg-gray-900 text-white shadow-lg p-3 flex items-center gap-3" style={{ bottom: "calc(5rem + env(safe-area-inset-bottom, 0px))" }}>
      <p className="flex-1 text-sm">يتوفر إصدار جديد من التطبيق.</p>
      <button onClick={() => updateServiceWorker(true)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm">تحديث</button>
      <button onClick={() => setNeedRefresh(false)} className="text-xs text-gray-300" aria-label="إغلاق">لاحقًا</button>
    </div>
  )
}
