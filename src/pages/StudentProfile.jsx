import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { doc, getDoc, getDocs, collection, query, where } from "firebase/firestore"
import { ArrowRight, Phone, Printer } from "lucide-react"
import { db } from "../firebase"
import { useAuth } from "../context/AuthContext"
import { calculateAge } from "../utils/students"
import { surahName, progressPercent } from "../utils/quran"
import { getFeeSettings, feeForMonth, computeStudentMonth, isBilled, STATUS_LABELS } from "../utils/finance"
import { monthLabel, monthsInRange, currentMonthKey } from "../utils/dates"
import { printMultiSection } from "../utils/printReport"
import { reportError } from "../utils/errors"
import { Kpi } from "../components/Charts"

const STATUS_STYLES = {
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300",
  partial: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300",
  unpaid: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300",
  exempt: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300",
  notBilled: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
}

// Fiche élève : informations, classe, enseignant, présences, progression,
// historique financier, évaluations ; imprimable. Les requêtes sont limitées
// à la classe de l'élève, ce qui respecte les règles pour un enseignant.
export default function StudentProfile() {
  const { id } = useParams()
  const { user, isAdminLevel } = useAuth()
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    if (!user) return
    const load = async () => {
      try {
        const sSnap = await getDoc(doc(db, "students", id))
        if (!sSnap.exists()) return setState({ loading: false, error: "الطالب غير موجود." })
        const student = { id: sSnap.id, ...sSnap.data() }
        const classId = student.classId || ""
        const payQ = isAdminLevel
          ? query(collection(db, "payments"), where("studentId", "==", id))
          : query(collection(db, "payments"), where("classId", "==", classId), where("studentId", "==", id))
        const exQ = isAdminLevel
          ? query(collection(db, "exemptions"), where("studentId", "==", id))
          : query(collection(db, "exemptions"), where("classId", "==", classId), where("studentId", "==", id))
        const [cSnap, attSnap, progSnap, paySnap, exSnap, fees] = await Promise.all([
          classId ? getDoc(doc(db, "classes", classId)) : null,
          getDocs(query(collection(db, "attendance"), where("classId", "==", classId))),
          getDocs(query(collection(db, "progress"), where("classId", "==", classId))),
          getDocs(payQ),
          getDocs(exQ),
          getFeeSettings(),
        ])
        const attendance = attSnap.docs
          .map((d) => d.data())
          .filter((a) => a.records && id in a.records)
          .sort((a, b) => (a.date < b.date ? 1 : -1))
        const progress = progSnap.docs
          .map((d) => d.data())
          .filter((p) => p.records && p.records[id])
          .map((p) => ({ date: p.date, ...p.records[id] }))
          .sort((a, b) => (a.date < b.date ? 1 : -1))
        setState({
          loading: false,
          student,
          cls: cSnap?.exists() ? cSnap.data() : null,
          attendance,
          progress,
          payments: paySnap.docs.map((d) => d.data()),
          exemptions: exSnap.docs.map((d) => d.data()),
          fees,
        })
      } catch (err) {
        setState({ loading: false, error: reportError("StudentProfile", err, "تعذّر تحميل ملف الطالب.") })
      }
    }
    load()
  }, [id, user, isAdminLevel])

  if (state.loading) return <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400" role="status">جارٍ التحميل...</div>
  if (state.error) {
    return (
      <div className="space-y-3">
        <Link to="/students" className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400"><ArrowRight size={16} aria-hidden="true" /> الطلاب</Link>
        <p className="card text-sm text-red-600 dark:text-red-400" role="alert">{state.error}</p>
      </div>
    )
  }

  const { student, cls, attendance, progress, payments, exemptions, fees } = state
  const age = calculateAge(student.birthDate)
  const present = attendance.filter((a) => a.records[id]).length
  const rate = attendance.length ? Math.round((present / attendance.length) * 100) : null
  const last = progress[0]

  // Historique financier : de l'inscription (au plus 12 mois) jusqu'au mois en cours.
  const nowKey = currentMonthKey()
  const startKey = (() => {
    const enroll = (student.enrollDate || "").slice(0, 7)
    const [y, m] = nowKey.split("-").map(Number)
    const d = new Date(y, m - 12, 1)
    const limit = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    return enroll && enroll > limit ? enroll : limit
  })()
  const finance = monthsInRange(startKey, nowKey).reverse().map((mk) => ({
    month: mk,
    ...computeStudentMonth(
      payments.filter((p) => p.month === mk),
      exemptions.filter((e) => e.month === mk),
      feeForMonth(fees, mk),
      { notBilled: !isBilled(student) }
    ),
  }))
  const owed = finance.reduce((s, f) => s + f.remaining, 0)


  const handlePrint = () => {
    printMultiSection({
      title: `ملف الطالب : ${student.name}`,
      sections: [
        {
          heading: "المعلومات",
          rows: [{
            "الإسم و اللقب": student.name,
            "تاريخ الولادة": student.birthDate || "-",
            "السن": age ?? "-",
            "القسم": cls?.name || student.className || "-",
            "الأستاذ": cls?.teacherName || "-",
            "الولي": student.parentName || "-",
            "هاتف الولي": student.parentPhone || "-",
            "تاريخ التسجيل": student.enrollDate || "-",
          }],
        },
        {
          heading: "الحضور",
          subtitleLines: [`نسبة الحضور : ${rate === null ? "-" : `${rate}%`} (${present} من ${attendance.length})`],
          rows: attendance.slice(0, 30).map((a) => ({ "التاريخ": a.date, "الحالة": a.records[id] ? "حاضر" : "غائب" })),
        },
        {
          heading: "التقدم القرآني",
          rows: progress.slice(0, 20).map((p) => ({
            "التاريخ": p.date,
            "السورة": p.surah ? surahName(p.surah) : "-",
            "الحفظ": p.hifz || "-",
            "التجويد": p.tajwid || "-",
          })),
        },
        {
          heading: "الوضعية المالية",
          rows: finance.map((f) => ({
            "الشهر": monthLabel(f.month),
            "المستحق": f.payable,
            "المدفوع": f.paid,
            "المتبقي": f.remaining,
            "الحالة": STATUS_LABELS[f.status],
          })),
        },
      ],
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link to="/students" className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400">
          <ArrowRight size={16} aria-hidden="true" /> الطلاب
        </Link>
        <button onClick={handlePrint} className="btn-secondary px-3 py-1.5" aria-label="طباعة ملف الطالب">
          <Printer size={16} aria-hidden="true" /> طباعة
        </button>
      </div>

      <section className="card flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-deep-800 text-2xl font-bold text-white" aria-hidden="true">
          {(student.name || "?").charAt(0)}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold text-gray-900 dark:text-white">{student.name}</h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {cls?.name || student.className || "بدون قسم"}{cls?.teacherName ? ` · ${cls.teacherName}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
            {age !== null && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700 dark:bg-gray-700 dark:text-gray-200">{age} سنة</span>}
            {student.waitlisted && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">قائمة الانتظار</span>}
            {student.active === false && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-gray-600 dark:bg-gray-700 dark:text-gray-300">غير نشط</span>}
          </div>
        </div>
      </section>

      <section aria-label="ملخص" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="نسبة الحضور" value={rate === null ? "—" : `${rate}%`} hint={`${present} من ${attendance.length} حصة`} tone={rate === null ? "default" : rate < 70 ? "warn" : "good"} />
        <Kpi label="آخر سورة محفوظة" value={last?.surah ? surahName(last.surah) : "—"} hint={last?.date || ""} />
        <Kpi label="نسبة التقدم" value={last?.surah ? `${progressPercent(last.surah)}%` : "—"} hint="حسب ترتيب السور" tone="gold" />
        <Kpi label="المتبقي للدفع" value={`${owed} د.ت`} tone={owed ? "bad" : "good"} />
      </section>

      <section className="card">
        <h3 className="section-title">المعلومات الشخصية</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-gray-500 dark:text-gray-400">تاريخ الولادة</dt><dd>{student.birthDate || "—"}</dd>
          <dt className="text-gray-500 dark:text-gray-400">مقدار الحفظ عند التسجيل</dt><dd>{student.level || "—"}</dd>
          <dt className="text-gray-500 dark:text-gray-400">تاريخ التسجيل</dt><dd>{student.enrollDate || "—"}</dd>
          <dt className="text-gray-500 dark:text-gray-400">الولي</dt><dd>{student.parentName || "—"}</dd>
          <dt className="text-gray-500 dark:text-gray-400">هاتف الولي</dt>
          <dd>
            {student.parentPhone ? (
              <a href={`tel:${student.parentPhone}`} className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400" dir="ltr">
                <Phone size={14} aria-hidden="true" /> {student.parentPhone}
              </a>
            ) : "—"}
          </dd>
        </dl>
      </section>

      <section className="card">
        <h3 className="section-title">الحضور — آخر الحصص</h3>
        {attendance.length ? (
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label="حضور الطالب في آخر الحصص">
            {attendance.slice(0, 12).map((a) => (
              <li key={a.date} className={`rounded-xl px-2 py-1.5 text-center text-xs ${a.records[id] ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-300"}`}>
                <span className="block font-bold tabular-nums">{a.date.slice(8)}/{a.date.slice(5, 7)}</span>
                {a.records[id] ? "حاضر" : "غائب"}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-gray-500 dark:text-gray-400">لا يوجد تسجيل حضور بعد.</p>}
      </section>

      <section className="card">
        <h3 className="section-title">التقدم القرآني والتقييمات</h3>
        {progress.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">لا يوجد سجل بعد.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-700">
            {progress.slice(0, 10).map((p) => (
              <li key={p.date} className="flex items-center justify-between gap-2 py-2">
                <span className="text-gray-500 dark:text-gray-400">{p.date}</span>
                <span className="font-medium">{p.surah ? `سورة ${surahName(p.surah)}` : "—"}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">الحفظ : {p.hifz || "—"} · التجويد : {p.tajwid || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h3 className="section-title">السجل المالي</h3>
        <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-700">
          {finance.map((f) => (
            <li key={f.month} className="flex items-center justify-between gap-2 py-2">
              <span>{monthLabel(f.month)}</span>
              <span className="tabular-nums text-gray-600 dark:text-gray-300">{f.paid} / {f.payable} د.ت</span>
              <span className={`rounded-lg px-2 py-0.5 text-xs ${STATUS_STYLES[f.status]}`}>{STATUS_LABELS[f.status]}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
