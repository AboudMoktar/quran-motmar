import { useEffect, useState, useCallback } from "react"
import { Link } from "react-router-dom"
import { CloudOff, RefreshCw, AlertTriangle } from "lucide-react"
import { useAuth } from "../context/AuthContext"
import { loadQueue, subscribeQueue } from "../utils/offlineAttendance"
import { syncAttendance } from "../utils/attendanceSync"

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener("online", on)
    window.addEventListener("offline", off)
    return () => {
      window.removeEventListener("online", on)
      window.removeEventListener("offline", off)
    }
  }, [])
  return online
}

// Hook commun : état du réseau, feuilles en attente, synchronisation.
export function useAttendanceSync() {
  const { user } = useAuth()
  const online = useOnline()
  const [queue, setQueue] = useState(() => loadQueue())
  const [syncing, setSyncing] = useState(false)
  const [lastResult, setLastResult] = useState(null)

  useEffect(() => subscribeQueue(setQueue), [])

  const mine = queue.filter((e) => e.uid === user?.uid)

  const sync = useCallback(async () => {
    if (!user || syncing) return null
    setSyncing(true)
    try {
      const r = await syncAttendance(user.uid)
      setLastResult(r)
      return r
    } finally {
      setSyncing(false)
    }
  }, [user, syncing])

  return { online, entries: mine, syncing, sync, lastResult }
}

// Pastille dans l'en-tête : hors ligne / feuilles en attente / conflits.
// Synchronise automatiquement au retour du réseau et toutes les minutes.
export default function SyncStatus() {
  const { online, entries, syncing, sync } = useAttendanceSync()
  const pending = entries.filter((e) => e.status !== "conflict").length
  const conflicts = entries.filter((e) => e.status === "conflict").length

  useEffect(() => {
    if (online && pending > 0) sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])

  useEffect(() => {
    if (!online || pending === 0) return
    const id = setInterval(() => sync(), 60000)
    return () => clearInterval(id)
  }, [online, pending, sync])

  if (online && pending === 0 && conflicts === 0) return null

  return (
    <Link
      to="/attendance"
      className="flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] text-white"
      aria-live="polite"
    >
      {!online && <><CloudOff size={14} aria-hidden="true" /> غير متصل</>}
      {pending > 0 && <><RefreshCw size={14} aria-hidden="true" className={syncing ? "animate-spin" : ""} /> {pending} في الانتظار</>}
      {conflicts > 0 && <><AlertTriangle size={14} aria-hidden="true" /> {conflicts} تعارض</>}
    </Link>
  )
}
