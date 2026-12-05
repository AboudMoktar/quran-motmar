import { useEffect, useRef, useState } from "react"
import { collection, onSnapshot, doc, updateDoc, deleteDoc, getDocs, query, where, limit } from "firebase/firestore"
import { db } from "../firebase"
import { logActivity } from "../utils/activityLog"
import { confirmDialog, notify } from "../components/UIProvider"

const TYPE_LABELS = { students: "طالب", classes: "قسم", users: "عضو فريق" }
export const RETENTION_DAYS = 7
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000

function formatDate(ts) {
  return new Date(ts).toLocaleString("ar-TN", { dateStyle: "medium", timeStyle: "short" })
}

async function hasAny(colName, field, value) {
  const snap = await getDocs(query(collection(db, colName), where(field, "==", value), limit(1)))
  return !snap.empty
}

// Raisons qui empêchent une suppression définitive (historique à préserver).
// Renvoie une liste de phrases ; vide = suppression sans risque.
export async function blockersFor(item) {
  const reasons = []
  if (item.col === "students") {
    // L'élève figure-t-il dans l'historique de présence ou de progression ?
    // Le supprimer ferait perdre son nom dans ces historiques.
    if (item.classId) {
      for (const colName of ["attendance", "progress"]) {
        const snap = await getDocs(query(collection(db, colName), where("classId", "==", item.classId)))
        if (snap.docs.some((d) => item.id in (d.data().records || {}))) {
          reasons.push(colName === "attendance" ? "له سجل حضور" : "له سجل تقدم قرآني")
        }
      }
    }
    if (await hasAny("payments", "studentId", item.id)) reasons.push("له دفعات مسجّلة")
    if (await hasAny("exemptions", "studentId", item.id)) reasons.push("له إعفاءات مسجّلة")
    if (await hasAny("receipts", "studentId", item.id)) reasons.push("له وصولات مرقّمة")
  } else if (item.col === "classes") {
    if (await hasAny("students", "classId", item.id)) reasons.push("ما زال طلاب مرتبطين به")
    if (await hasAny("payments", "classId", item.id)) reasons.push("مرتبط بدفعات مسجّلة")
  } else if (item.col === "users") {
    const snap = await getDocs(query(collection(db, "classes"), where("teacherId", "==", item.id)))
    if (snap.docs.some((d) => !d.data().deletedAt)) reasons.push("ما زال مسؤولاً عن أقسام")
  }
  return reasons
}

export default function Trash() {
  const [items, setItems] = useState([])
  const [blocked, setBlocked] = useState({}) // id -> raisons
  const [notice, setNotice] = useState("")
  const purgedOnce = useRef(false)

  useEffect(() => {
    const unsubs = ["students", "classes", "users"].map((col) =>
      onSnapshot(collection(db, col), (snap) => {
        setItems((prev) => {
          const others = prev.filter((i) => i.col !== col)
          const deleted = snap.docs
            .map((d) => ({ id: d.id, col, ...d.data() }))
            .filter((d) => d.deletedAt)
          return [...others, ...deleted]
        })
      })
    )
    return () => unsubs.forEach((u) => u())
  }, [])

  // Purge réelle après 7 jours (décision du 5/12/2026), à l'ouverture de la
  // corbeille par la direction — l'offre Spark n'a pas de tâche serveur planifiée.
  // Un élément lié à un historique financier n'est jamais purgé : il reste
  // archivé dans la corbeille, restaurable.
  useEffect(() => {
    if (purgedOnce.current || items.length === 0) return
    purgedOnce.current = true
    const run = async () => {
      // Les élèves ne sont JAMAIS purgés automatiquement : leur nom fait partie de
      // l'historique (présences, progression, reçus). Ils restent archivés ici.
      const expired = items.filter((i) => i.col !== "students" && i.deletedAt && Date.now() - i.deletedAt > RETENTION_MS)
      let purged = 0
      const kept = {}
      for (const item of expired) {
        try {
          const reasons = await blockersFor(item)
          if (reasons.length > 0) {
            kept[item.id] = reasons
            continue
          }
          await deleteDoc(doc(db, item.col, item.id))
          logActivity("حذف نهائي تلقائي (بعد 7 أيام)", `${TYPE_LABELS[item.col]} : ${item.name || item.username || item.id}`)
          purged++
        } catch (err) {
          console.error("Purge impossible", item.col, item.id, err)
        }
      }
      setBlocked((prev) => ({ ...prev, ...kept }))
      if (purged > 0) setNotice(`تم الحذف النهائي لـ ${purged} عنصر مرّ على حذفه أكثر من ${RETENTION_DAYS} أيام.`)
    }
    run()
  }, [items])

  const handleRestore = async (item) => {
    await updateDoc(doc(db, item.col, item.id), { deletedAt: null })
    logActivity("استعادة من المحذوفات", item.name || item.username || item.id)
  }

  const handlePermanentDelete = async (item) => {
    const reasons = await blockersFor(item)
    if (reasons.length > 0) {
      setBlocked((prev) => ({ ...prev, [item.id]: reasons }))
      notify(`لا يمكن الحذف النهائي : ${reasons.join("، ")}. يبقى العنصر مؤرشفًا في المحذوفات حفاظًا على السجلات.`, "error")
      return
    }
    if ((await confirmDialog({ message: "هذا الإجراء نهائي ولا يمكن التراجع عنه. هل تريد المتابعة؟", danger: true }))) {
      await deleteDoc(doc(db, item.col, item.id))
      logActivity("حذف نهائي", item.name || item.username || item.id)
    }
  }

  const sorted = [...items].sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0))

  return (
    <div>
      <h2 className="text-lg font-bold mb-2 text-gray-900 dark:text-white">المحذوفات</h2>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        تُحذف الأقسام وحسابات الفريق نهائيًا بعد {RETENTION_DAYS} أيام إن لم تكن مرتبطة بسجلات. أما الطلاب فيبقون مؤرشفين هنا دائمًا حفاظًا على سجلات الحضور والتقدم والدفعات، ويمكن استعادتهم.
      </p>
      {notice && <p className="text-xs text-emerald-700 dark:text-emerald-400 mb-3" role="status">{notice}</p>}
      {sorted.length === 0 && <p className="text-center text-gray-500 dark:text-gray-400 py-8">المحذوفات فارغة</p>}
      <div className="space-y-2">
        {sorted.map((item) => {
          const daysLeft = Math.max(0, Math.ceil((item.deletedAt + RETENTION_MS - Date.now()) / (24 * 60 * 60 * 1000)))
          const reasons = blocked[item.id]
          return (
            <div key={`${item.col}-${item.id}`} className="bg-white dark:bg-gray-800 rounded-2xl shadow-card p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{item.name || item.username || item.id}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {TYPE_LABELS[item.col]} — حُذف في {formatDate(item.deletedAt)}
                  </p>
                </div>
                <span className="text-xs text-amber-600 dark:text-amber-400 shrink-0">
                  {reasons || item.col === "students" ? "مؤرشف" : `${daysLeft} يوم متبقي`}
                </span>
              </div>
              {reasons && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">محفوظ لأنه {reasons.join("، ")}.</p>}
              <div className="flex gap-2 mt-2">
                <button onClick={() => handleRestore(item)} className="flex-1 bg-emerald-700 text-white rounded-lg py-1.5 text-xs">استعادة</button>
                <button onClick={() => handlePermanentDelete(item)} className="flex-1 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded-lg py-1.5 text-xs">حذف نهائي</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
