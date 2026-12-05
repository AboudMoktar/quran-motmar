import { useEffect, useState } from "react"
import { collection, onSnapshot, query, where, doc, setDoc, getDocs, getDocFromServer } from "firebase/firestore"
import { enqueueSheet, pendingFor, removeEntry, recordsSignature } from "../utils/offlineAttendance"
import OfflineSyncPanel from "../components/OfflineSyncPanel"
import { isFutureDate, todayISO, toLocalISODate } from "../utils/dates"
import { db } from "../firebase"
import { classesQueryFor } from "../utils/scope"
import { useAuth } from "../context/AuthContext"
import { scheduleLabel } from "./Classes"
import { reportError, isNetworkError } from "../utils/errors"
import { confirmDialog } from "../components/UIProvider"


export default function Attendance() {
  const { user, isAdminLevel } = useAuth()
  const [classes, setClasses] = useState([])
  const [classId, setClassId] = useState("")
  const [students, setStudents] = useState([])
  const today = toLocalISODate(new Date())
  const [date, setDate] = useState(today)
  const [records, setRecords] = useState({})
  const [saved, setSaved] = useState(null) // feuille telle qu'enregistrée (JSON) ou null
  const [savedRecords, setSavedRecords] = useState({})
  const [pendingLocal, setPendingLocal] = useState(null) // feuille en attente d'envoi
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [historyStudentId, setHistoryStudentId] = useState("")
  const [history, setHistory] = useState([])

  useEffect(() => {
    const q = classesQueryFor({ isAdminLevel, uid: user?.uid })
    const unsub = onSnapshot(q, (snap) => {
      setClasses(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.deletedAt))
    })
    return unsub
  }, [isAdminLevel, user])

  // Une seule classe (cas fréquent d'un enseignant) : sélection automatique.
  useEffect(() => {
    if (!classId && classes.length === 1) setClassId(classes[0].id)
  }, [classes, classId])

  useEffect(() => {
    if (!classId) {
      setStudents([])
      return
    }
    const q = query(collection(db, "students"), where("classId", "==", classId))
    const unsub = onSnapshot(q, (snap) => {
      // AN-16 : seuls les élèves actifs et inscrits (hors liste d'attente) figurent sur la feuille.
      setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.deletedAt && s.active !== false && !s.waitlisted))
    })
    return unsub
  }, [classId])

  useEffect(() => {
    if (!classId || !date) return
    const load = async () => {
      const snap = await getDocs(
        query(collection(db, "attendance"), where("classId", "==", classId), where("date", "==", date))
      )
      const existing = snap.empty ? null : snap.docs[0].data()
      setSaved(existing ? recordsSignature(existing.records || {}) : null)
      setSavedRecords(existing?.records || {})
      // Feuille saisie hors ligne et pas encore envoyée : on l'affiche.
      const pending = user ? pendingFor(user.uid, classId, date) : null
      setPendingLocal(pending)
      setRecords({ ...(pending ? pending.records : existing?.records || {}) })
    }
    load()
  }, [classId, date, user])

  useEffect(() => {
    if (students.length === 0) return
    setRecords((prev) => {
      const next = { ...prev }
      students.forEach((s) => {
        if (!(s.id in next)) next[s.id] = false
      })
      return next
    })
  }, [students])

  const toggle = (studentId) => {
    setRecords((prev) => ({ ...prev, [studentId]: !prev[studentId] }))
  }

  // Feuille complète : élèves actuels + marques d'origine des anciens élèves.
  const buildRecords = (base) => {
    const full = { ...(base || {}) }
    students.forEach((s) => {
      full[s.id] = !!records[s.id]
    })
    return full
  }

  // Sans réseau : enregistrement sur le téléphone, envoi automatique plus tard.
  const saveOffline = () => {
    const entry = enqueueSheet({
      uid: user.uid,
      classId,
      className: classes.find((c) => c.id === classId)?.name || "",
      date,
      records: buildRecords(savedRecords),
      baseRecords: saved === null ? null : savedRecords,
    })
    setPendingLocal(entry)
    setMessage("لا يوجد اتصال : حُفظت ورقة الحضور على الهاتف وستُرسل تلقائيًا عند عودة الاتصال.")
  }

  const handleSave = async () => {
    setMessage("")
    if (isFutureDate(date)) {
      setMessage("لا يمكن تسجيل الحضور لتاريخ لم يأتِ بعد.")
      return
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      saveOffline()
      return
    }
    setSaving(true)
    try {
      // Relecture SUR LE SERVEUR juste avant d'écrire : la feuille a-t-elle changé
      // entre-temps (autre téléphone) ? On ne l'écrase jamais sans confirmation.
      const ref = doc(db, "attendance", `${classId}_${date}`)
      let latest
      try {
        latest = await getDocFromServer(ref)
      } catch (err) {
        if (isNetworkError(err)) {
          saveOffline()
          setSaving(false)
          return
        }
        throw err
      }
      const latestJson = latest.exists() ? recordsSignature(latest.data().records || {}) : null
      if (latestJson !== null && latestJson !== saved) {
        if (!(await confirmDialog({ message: "تم تعديل ورقة الحضور لهذا اليوم من جهاز آخر بعد فتحها. هل تريد استبدالها بما أدخلته؟", danger: true }))) {
          setSaving(false)
          return
        }
      } else if (saved !== null && !(await confirmDialog({ message: "ورقة الحضور لهذا القسم وهذا التاريخ مسجّلة من قبل. هل تريد تحديثها؟" }))) {
        setSaving(false)
        return
      }
      // Conserver l'historique : les élèves qui ne sont plus dans la classe gardent
      // leur marque d'origine sur cette feuille.
      const fullRecords = buildRecords(latest.exists() ? latest.data().records || {} : savedRecords)
      await setDoc(ref, {
        classId,
        date,
        records: fullRecords,
      })
      setSaved(recordsSignature(fullRecords))
      setSavedRecords(fullRecords)
      if (pendingLocal) {
        removeEntry(pendingLocal.key)
        setPendingLocal(null)
      }
      setMessage("تم حفظ الحضور بنجاح")
    } catch (err) {
      setMessage(reportError("Attendance", err, "حدث خطأ أثناء الحفظ"))
    }
    setSaving(false)
  }

  useEffect(() => {
    if (!classId || !historyStudentId) {
      setHistory([])
      return
    }
    const load = async () => {
      const snap = await getDocs(query(collection(db, "attendance"), where("classId", "==", classId)))
      const list = snap.docs
        .map((d) => d.data())
        .filter((a) => historyStudentId in (a.records || {}))
        .map((a) => ({ date: a.date, present: a.records[historyStudentId] }))
        .sort((a, b) => (a.date < b.date ? 1 : -1))
      setHistory(list)
    }
    load()
  }, [classId, historyStudentId])

  const selectedClass = classes.find((c) => c.id === classId)
  // Teachers can now record attendance for their own class(es) on any date —
  // the class list itself is already scoped to the teacher's classes, so no
  // extra "today only" / "scheduled day only" restriction is needed here.
  const canMark = !!classId

  return (
    <div>
      <h2 className="page-title">الحضور</h2>
      <OfflineSyncPanel />
      {pendingLocal && (
        <p className="mb-3 rounded-lg bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200" role="status">
          ورقة هذا اليوم محفوظة على الهاتف ولم تُرسل بعد.
        </p>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-card p-4 mb-6 space-y-3">
        <select
          value={classId}
          onChange={(e) => { setClassId(e.target.value); setHistoryStudentId("") }}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        >
          <option value="">اختر القسم</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        {selectedClass && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            أيام الحصص: {scheduleLabel(selectedClass)}
          </p>
        )}

        <input
          type="date"
          value={date}
          max={todayISO()}
          onChange={(e) => setDate(e.target.value)}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        />
      </div>

      {classId && canMark && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-card p-4 mb-6">
          <p className="text-sm font-medium mb-3 text-gray-900 dark:text-gray-100">قائمة الطلاب</p>
          <div className="space-y-2">
            {students.map((s) => (
              <div key={s.id} className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-2 last:border-0">
                <span className="text-sm text-gray-900 dark:text-gray-100">{s.name}</span>
                <button
                  onClick={() => toggle(s.id)}
                  className={`px-3 py-1 rounded-lg text-xs ${
                    records[s.id] ? "bg-emerald-700 text-white" : "bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300"
                  }`}
                >
                  {records[s.id] ? "حاضر" : "غائب"}
                </button>
              </div>
            ))}
            {students.length === 0 && (
              <p className="text-gray-400 dark:text-gray-500 text-sm text-center py-4">لا يوجد طلاب في هذا القسم</p>
            )}
          </div>

          {students.length > 0 && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full bg-emerald-700 text-white rounded-lg py-2 text-sm font-medium mt-4 disabled:opacity-60"
            >
              {saving ? "جارٍ الحفظ..." : "حفظ الحضور"}
            </button>
          )}
          {message && <p className="text-xs text-center mt-2 text-gray-600 dark:text-gray-400">{message}</p>}
        </div>
      )}

      {classId && students.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-card p-4">
          <p className="text-sm font-medium mb-3 text-gray-900 dark:text-gray-100">سجل الحضور لطالب</p>
          <select
            value={historyStudentId}
            onChange={(e) => setHistoryStudentId(e.target.value)}
            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm mb-3 dark:bg-gray-700 dark:text-white"
          >
            <option value="">اختر الطالب</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {historyStudentId && (
            <div className="space-y-1">
              {history.map((h, i) => (
                <div key={i} className="flex items-center justify-between text-sm border-b border-gray-200 dark:border-gray-700 py-1 last:border-0">
                  <span className="text-gray-900 dark:text-gray-100">{h.date}</span>
                  <span className={h.present ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                    {h.present ? "حاضر" : "غائب"}
                  </span>
                </div>
              ))}
              {history.length === 0 && (
                <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-3">لا يوجد سجل بعد</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
