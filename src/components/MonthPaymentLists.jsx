import { useEffect, useState } from "react"
import { collection, getDocs, query, where } from "firebase/firestore"
import { CheckCircle2, XCircle, MinusCircle } from "lucide-react"
import { db } from "../firebase"
import { MONTHS, MONTH_LABELS, monthLabel, getFeeSettings, feeForMonth, buildMonthPaymentLists } from "../utils/finance"
import { exportExcelMultiSheet } from "../utils/exportExcel"
import { printMultiSection } from "../utils/printReport"
import { reportError } from "../utils/errors"
import { LoadingState } from "./ui"

const byClassThenName = (a, b) =>
  (a.className || "").localeCompare(b.className || "", "ar") || (a.student.name || "").localeCompare(b.student.name || "", "ar")

// Rapport : élèves qui ont payé / qui n'ont pas payé, pour un mois donné,
// toutes classes ou une classe. Lecture seule (aucune écriture Firestore).
export default function MonthPaymentLists({ classes, students }) {
  const now = new Date()
  const [year, setYear] = useState(String(now.getFullYear()))
  const [month, setMonth] = useState(MONTHS[now.getMonth()])
  const [classId, setClassId] = useState("all")
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [tab, setTab] = useState("unpaid")
  const monthKey = `${year}-${month}`

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError("")
    Promise.all([
      getFeeSettings(),
      getDocs(query(collection(db, "payments"), where("month", "==", monthKey))),
      getDocs(query(collection(db, "exemptions"), where("month", "==", monthKey))),
    ]).then(([settings, pSnap, eSnap]) => {
      if (cancelled) return
      const fee = feeForMonth(settings, monthKey)
      const lists = buildMonthPaymentLists({
        students, fee, monthKey, classId,
        payments: pSnap.docs.map((d) => d.data()),
        exemptions: eSnap.docs.map((d) => d.data()),
      })
      const className = (s) => classes.find((c) => c.id === s.classId)?.name || s.className || "-"
      Object.values(lists).forEach((rows) => {
        rows.forEach((r) => { r.className = className(r.student) })
        rows.sort(byClassThenName)
      })
      setData({ ...lists, fee })
    }).catch((err) => {
      if (!cancelled) setError(reportError("MonthPaymentLists", err, "تعذّر تحميل الاشتراكات"))
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [monthKey, classId, students, classes])

  const paidRows = () => data.paid.map((r, i) => ({
    "#": i + 1, "الاسم": r.student.name, "القسم": r.className,
    "المبلغ المدفوع": `${r.stat.paid} د.ت`, "تاريخ الدفع": r.lastDate || "-",
  }))
  const unpaidRows = () => data.unpaid.map((r, i) => ({
    "#": i + 1, "الاسم": r.student.name, "القسم": r.className,
    "هاتف ولي الأمر": r.student.parentPhone || "-",
    "المدفوع": `${r.stat.paid} د.ت`, "المتبقي": `${r.stat.remaining} د.ت`,
    "الحالة": r.stat.status === "partial" ? "مدفوع جزئياً" : "غير مدفوع",
  }))
  const exemptRows = () => data.exempt.map((r, i) => ({
    "#": i + 1, "الاسم": r.student.name, "القسم": r.className,
    "الحالة": r.stat.status === "exempt" ? "معفى" : "غير معني",
  }))

  const scope = classId === "all" ? "جميع الأقسام" : classes.find((c) => c.id === classId)?.name || ""
  const subtitle = [`الشهر: ${monthLabel(monthKey)}`, `القسم: ${scope}`, `معلوم الاشتراك: ${data?.fee ?? "-"} د.ت`]

  const handlePrint = () => printMultiSection({
    title: `الطلاب الخالصون وغير الخالصين — ${monthLabel(monthKey)}`,
    sections: [
      { heading: `الطلاب الذين دفعوا (${data.paid.length})`, subtitleLines: subtitle, rows: paidRows() },
      { heading: `الطلاب الذين لم يدفعوا (${data.unpaid.length})`, rows: unpaidRows() },
      ...(data.exempt.length ? [{ heading: `معفون / غير معنيين (${data.exempt.length})`, rows: exemptRows() }] : []),
    ].filter((s) => s.rows.length),
  })
  const handleExcel = () => exportExcelMultiSheet(`paiements-${monthKey}`, [
    { name: "دفعوا", headerLines: subtitle, rows: paidRows() },
    { name: "لم يدفعوا", headerLines: subtitle, rows: unpaidRows() },
    { name: "معفون", headerLines: subtitle, rows: exemptRows() },
  ])

  const tabs = data ? [
    { key: "paid", label: "دفعوا", count: data.paid.length, icon: CheckCircle2, tone: "text-emerald-700 dark:text-emerald-300" },
    { key: "unpaid", label: "لم يدفعوا", count: data.unpaid.length, icon: XCircle, tone: "text-red-600 dark:text-red-400" },
    { key: "exempt", label: "معفون", count: data.exempt.length, icon: MinusCircle, tone: "text-gray-500 dark:text-gray-400" },
  ] : []
  const shown = data ? data[tab] : []
  const empty = data && data.paid.length + data.unpaid.length + data.exempt.length === 0

  return (
    <div className="card mb-4 space-y-3 border-t-4 border-t-gold-500">
      <div>
        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">الطلاب الذين دفعوا والذين لم يدفعوا حسب الشهر</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">«لم يدفعوا» تشمل من دفع جزءاً فقط، مع المبلغ المتبقي.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select value={month} onChange={(e) => setMonth(e.target.value)} className="field min-h-[44px]" aria-label="الشهر">
          {MONTHS.map((m) => <option key={m} value={m}>{MONTH_LABELS[m]}</option>)}
        </select>
        <select value={year} onChange={(e) => setYear(e.target.value)} className="field min-h-[44px]" aria-label="السنة">
          {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => <option key={y} value={String(y)}>{y}</option>)}
        </select>
      </div>
      <select value={classId} onChange={(e) => setClassId(e.target.value)} className="field min-h-[44px]" aria-label="القسم">
        <option value="all">جميع الأقسام</option>
        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>

      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      {loading && !data && <LoadingState />}

      {data && (
        <>
          <div className="grid grid-cols-3 gap-2" role="tablist">
            {tabs.map(({ key, label, count, icon: Icon, tone }) => (
              <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                className={`flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 transition ${tab === key
                  ? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-900/30"
                  : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"}`}>
                <span className={`flex items-center gap-1 text-lg font-bold ${tone}`}><Icon size={16} aria-hidden="true" />{count}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
              </button>
            ))}
          </div>

          {empty ? (
            <p className="py-3 text-center text-sm text-gray-500 dark:text-gray-400">لا يوجد طلاب معنيون بهذا الشهر</p>
          ) : shown.length === 0 ? (
            <p className="py-3 text-center text-sm text-gray-500 dark:text-gray-400">لا يوجد طلاب في هذه القائمة</p>
          ) : (
            <ul className="max-h-96 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-100 dark:divide-gray-700/60 dark:border-gray-700/60">
              {shown.map((r, i) => (
                <li key={r.student.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="w-6 shrink-0 text-center text-xs text-gray-400">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{r.student.name}</span>
                    <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{r.className}</span>
                  </span>
                  <span className="shrink-0 text-left text-xs">
                    {tab === "paid" && <span className="font-bold text-emerald-700 dark:text-emerald-300">{r.stat.paid} د.ت</span>}
                    {tab === "unpaid" && (
                      <span className="flex flex-col items-end">
                        <span className="font-bold text-red-600 dark:text-red-400">باقي {r.stat.remaining} د.ت</span>
                        {r.stat.status === "partial" && <span className="text-amber-600 dark:text-amber-400">دفع {r.stat.paid} د.ت</span>}
                      </span>
                    )}
                    {tab === "exempt" && <span className="text-gray-500">{r.stat.status === "exempt" ? "معفى" : "غير معني"}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-2">
            <button onClick={handleExcel} disabled={empty || loading} className="btn-primary min-h-[44px] flex-1 disabled:opacity-60">Excel</button>
            <button onClick={handlePrint} disabled={empty || loading} className="btn-plum min-h-[44px] flex-1 disabled:opacity-60">PDF / طباعة</button>
          </div>
        </>
      )}
    </div>
  )
}
