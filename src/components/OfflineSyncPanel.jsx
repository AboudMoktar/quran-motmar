import { useState } from "react"
import { useAttendanceSync } from "./SyncStatus"
import { removeEntry } from "../utils/offlineAttendance"
import { resolveAttendanceConflict } from "../utils/attendanceSync"
import { errorMessage } from "../utils/errors"

const STATUS = {
  pending: "في انتظار الإرسال",
  error: "تعذّر الإرسال",
  conflict: "تعارض : عُدّلت الورقة من جهاز آخر",
}

function countPresent(records) {
  const values = Object.values(records || {})
  return `${values.filter(Boolean).length}/${values.length} حاضر`
}

// Feuilles de présence saisies hors ligne : état, envoi manuel, conflits.
export default function OfflineSyncPanel() {
  const { online, entries, syncing, sync, lastResult } = useAttendanceSync()
  const [busyKey, setBusyKey] = useState("")
  const [error, setError] = useState("")

  if (entries.length === 0) return null

  const resolve = async (entry, choice) => {
    setBusyKey(entry.key)
    setError("")
    try {
      await resolveAttendanceConflict(entry, choice)
    } catch (err) {
      setError(errorMessage(err))
    }
    setBusyKey("")
  }

  return (
    <section aria-label="أوراق الحضور غير المُرسلة" className="mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
          أوراق محفوظة على الهاتف ({entries.length})
        </p>
        <button
          onClick={sync}
          disabled={!online || syncing}
          className="rounded-lg bg-emerald-700 px-3 py-1 text-xs text-white disabled:opacity-50"
        >
          {syncing ? "جارٍ الإرسال..." : online ? "إرسال الآن" : "غير متصل"}
        </button>
      </div>
      {lastResult && (
        <p className="text-xs text-gray-600 dark:text-gray-300" role="status">
          آخر مزامنة : أُرسلت {lastResult.sent}، تعارض {lastResult.conflicts}، أخطاء {lastResult.errors}
        </p>
      )}
      {error && <p className="text-xs text-red-600 dark:text-red-400" role="alert">{error}</p>}
      <ul className="space-y-2">
        {entries.map((e) => (
          <li key={e.key} className="rounded-lg bg-white dark:bg-gray-800 p-2 text-xs text-gray-700 dark:text-gray-200">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{e.className || e.classId} — {e.date}</span>
              <span>{countPresent(e.records)}</span>
            </div>
            <p className={e.status === "pending" ? "text-gray-500 dark:text-gray-400" : "text-red-600 dark:text-red-400"}>
              {STATUS[e.status]}{e.error ? ` (${e.error})` : ""}
            </p>
            {e.status === "conflict" && (
              <div className="mt-1 space-y-1">
                <p className="text-gray-500 dark:text-gray-400">على الخادم : {countPresent(e.serverRecords)} — على الهاتف : {countPresent(e.records)}</p>
                <div className="flex gap-2">
                  <button disabled={busyKey === e.key || !online} onClick={() => resolve(e, "mine")} className="flex-1 rounded-lg bg-emerald-700 py-1 text-white disabled:opacity-50">اعتماد نسخة الهاتف</button>
                  <button disabled={busyKey === e.key} onClick={() => resolve(e, "theirs")} className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 py-1">الإبقاء على نسخة الخادم</button>
                </div>
              </div>
            )}
            {e.status === "error" && (
              <button onClick={() => removeEntry(e.key)} className="mt-1 text-red-600 dark:text-red-400 underline">حذف هذه الورقة من الهاتف</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
