import { LoadingState } from "../components/ui"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { collection, getDocs, query, where } from "firebase/firestore"
import { db } from "../firebase"
import { reportError } from "../utils/errors"
import { PAYMENT_ALERT_DAY, LOW_ATTENDANCE_THRESHOLD } from "../config"
import { getFeeSettings, feeForMonth, computeStudentMonth, isBilled, recoveryRate } from "../utils/finance"
import { Kpi, BarChart, StackedBar } from "../components/Charts"
import { Users, GraduationCap, CalendarCheck, Bell, Wallet } from "lucide-react"
import { LOGO_URL } from "../assets/logo"
import { useAuth } from "../context/AuthContext"
import { ClipboardCheck, BookOpen, CreditCard, FileText } from "lucide-react"
import { daysAgo, toLocalISODate, MONTH_LABELS } from "../utils/dates"

// يحوّل رقم هاتف محلي (مثال: "20123456") إلى الصيغة الدولية التي يتطلبها
// رابط wa.me (بدون "+" وبدون صفر في البداية، مع بادئة رمز البلد تونس 216) —
// إن كان الرقم يبدأ أصلاً بـ"216" أو "+216" يُترك كما هو بعد التنظيف فقط.
function toWhatsAppNumber(phone) {
  const digits = String(phone || "").replace(/\D/g, "")
  if (!digits) return ""
  if (digits.startsWith("216")) return digits
  return `216${digits.replace(/^0+/, "")}`
}

// يفتح محادثة واتساب مباشرة مع رقم هاتف محدد (الأستاذ المعني) مع نص جاهز —
// هذا يُرسل تنبيهًا فعليًا وشخصيًا لصاحب الرقم مباشرة (بخلاف رسالة عامة في
// مجموعة، حيث لا يوجد ضمان أن يراها الأستاذ المعني أو يُشعَر بها فعليًا).
function openWhatsAppTo(phone, text) {
  const number = toWhatsAppNumber(phone)
  if (!number) return
  window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank")
}

// يفتح واتساب (تطبيق الهاتف أو واتساب ويب) مع نص جاهز، بدون رقم هاتف محدد —
// يُستعمل فقط كبديل احتياطي لإعلام المجموعة كلها دفعة واحدة (مثلاً حين لا
// يتوفر رقم هاتف لأستاذ معيّن)، حيث يختار المستخدم يدويًا المحادثة/المجموعة
// المطلوبة من قائمة واتساب.
function openWhatsAppBroadcast(text) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank")
}


// Carte d'accueil : logo officiel, salutation, date grégorienne et hégirienne,
// raccourcis vers les actions les plus fréquentes.
const QUICK_ACTIONS = [
  { to: "/attendance", label: "الحضور", icon: ClipboardCheck },
  { to: "/progress", label: "التقدم", icon: BookOpen },
  { to: "/payments", label: "الاشتراكات", icon: CreditCard },
  { to: "/reports", label: "التقارير", icon: FileText },
]

function formatDate(date, calendar) {
  try {
    return new Intl.DateTimeFormat(`ar-TN-u-ca-${calendar}-nu-latn`, { weekday: calendar === "gregory" ? "long" : undefined, day: "numeric", month: "long", year: "numeric" }).format(date)
  } catch {
    return ""
  }
}

function WelcomeCard() {
  const { name } = useAuth()
  const now = new Date()
  const hijri = formatDate(now, "islamic-umalqura")
  return (
    <section className="mb-5 overflow-hidden rounded-3xl bg-emerald-800 text-white shadow-lift dark:bg-deep-900" aria-label="ترحيب">
      <div className="flex items-center gap-4 p-5">
        <img src={LOGO_URL} alt="" className="h-16 w-16 shrink-0 rounded-2xl bg-white object-contain p-1" />
        <div className="min-w-0">
          <p className="text-xs text-emerald-100">السلام عليكم</p>
          <h2 className="truncate text-lg font-bold">{name || "مرحبًا"}</h2>
          <p className="mt-0.5 text-xs text-gold-400">{formatDate(now, "gregory")}{hijri ? ` · ${hijri}` : ""}</p>
        </div>
      </div>
      <nav aria-label="إجراءات سريعة" className="grid grid-cols-4 gap-px border-t border-white/10 bg-white/10">
        {QUICK_ACTIONS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="flex flex-col items-center gap-1 bg-emerald-800 py-3 text-[11px] font-medium transition hover:bg-emerald-700 dark:bg-deep-900 dark:hover:bg-deep-800">
            <Icon size={19} aria-hidden="true" className="text-gold-400" />
            {label}
          </Link>
        ))}
      </nav>
    </section>
  )
}

export default function Dashboard() {
  const [classes, setClasses] = useState([])
  const [students, setStudents] = useState([])
  const [teachers, setTeachers] = useState([])
  const [attendance, setAttendance] = useState([])
  const [notebookToday, setNotebookToday] = useState([])
  const [payments, setPayments] = useState([])
  const [monthlyFee, setMonthlyFee] = useState(null)
  const [exemptions, setExemptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [reloadKey, setReloadKey] = useState(0)
  const [trend, setTrend] = useState([])
  const [startDate, setStartDate] = useState(toLocalISODate(new Date()))
  const [endDate, setEndDate] = useState(toLocalISODate(new Date()))
  const [openClasses, setOpenClasses] = useState({})

  const now = new Date()
  const today = toLocalISODate(now)
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  const dayOfMonth = now.getDate()

  useEffect(() => {
    const load = async () => {
      setLoadError("")
      try {
      const todayStr = toLocalISODate(new Date())
      const [classesSnap, studentsSnap, teachersSnap, notebookSnap, paymentsSnap, exemptionsSnap, feeSettings] = await Promise.all([
        getDocs(collection(db, "classes")),
        getDocs(collection(db, "students")),
        getDocs(query(collection(db, "users"), where("role", "==", "teacher"))),
        getDocs(query(collection(db, "classNotebook"), where("date", "==", todayStr))),
        getDocs(query(collection(db, "payments"), where("month", "==", currentMonthKey))),
        getDocs(query(collection(db, "exemptions"), where("month", "==", currentMonthKey))),
        getFeeSettings(),
      ])
      setClasses(classesSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.deletedAt))
      setStudents(studentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.deletedAt))
      setTeachers(teachersSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((t) => !t.deletedAt))
      setNotebookToday(notebookSnap.docs.map((d) => d.data()))
      setPayments(paymentsSnap.docs.map((d) => d.data()))
      setExemptions(exemptionsSnap.docs.map((d) => d.data()))
      setMonthlyFee(feeForMonth(feeSettings, currentMonthKey))
      } catch (err) {
        setLoadError(reportError("Dashboard", err, "تعذّر تحميل لوحة التحكم."))
      }
      setLoading(false)
    }
    load()
  }, [reloadKey])

  // Présence des 14 derniers jours, pour le graphique.
  useEffect(() => {
    const from = daysAgo(13)
    getDocs(query(collection(db, "attendance"), where("date", ">=", from)))
      .then((snap) => setTrend(snap.docs.map((d) => d.data())))
      .catch((err) => console.error("[Dashboard] tendance", err))
  }, [reloadKey])

  // Présences : seulement la période affichée (et aujourd'hui), lue côté
  // serveur par date — plus tout l'historique à chaque ouverture (AN-13).
  useEffect(() => {
    const todayStr = toLocalISODate(new Date())
    const from = startDate < todayStr ? startDate : todayStr
    const to = endDate > todayStr ? endDate : todayStr
    getDocs(query(collection(db, "attendance"), where("date", ">=", from), where("date", "<=", to)))
      .then((snap) => setAttendance(snap.docs.map((d) => d.data())))
      .catch((err) => console.error("[Dashboard] présences", err))
  }, [startDate, endDate])

  const toggleClass = (id) => {
    setOpenClasses((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  // Only students who are still active (not deleted, active !== false) count toward
  // attendance rates — this keeps the dashboard dynamic: a rate never reflects a
  // student who was later removed or deactivated, even if old attendance records
  // for that student still exist in Firestore.
  // AN-16 : élèves inactifs et en liste d'attente exclus des taux.
  const activeStudentIds = new Set(students.filter((s) => s.active !== false && !s.waitlisted).map((s) => s.id))

  const marksInRange = (docs, from, to, classId) =>
    docs
      .filter((a) => a.date >= from && a.date <= to && (!classId || a.classId === classId))
      .flatMap((a) =>
        Object.entries(a.records || {})
          .filter(([studentId]) => activeStudentIds.has(studentId))
          .map(([, present]) => present)
      )

  const rateOf = (marks) => {
    if (marks.length === 0) return null
    const present = marks.filter(Boolean).length
    return Math.round((present / marks.length) * 100)
  }

  const todayMarks = marksInRange(attendance, today, today, null)
  const todayRate = rateOf(todayMarks)
  const todayPresent = todayMarks.filter(Boolean).length
  const todayAbsent = todayMarks.length - todayPresent

  const periodMarks = marksInRange(attendance, startDate, endDate, null)
  const periodRate = rateOf(periodMarks)
  const periodPresent = periodMarks.filter(Boolean).length
  const periodAbsent = periodMarks.length - periodPresent

  const studentsByClass = (classId) => students.filter((s) => s.classId === classId)

  const classRate = (classId) => rateOf(marksInRange(attendance, startDate, endDate, classId))

  const studentRate = (student) => {
    const effectiveStart = student.enrollDate && student.enrollDate > startDate
      ? student.enrollDate
      : startDate
    const marks = attendance
      .filter((a) => a.date >= effectiveStart && a.date <= endDate && a.records && student.id in a.records)
      .map((a) => a.records[student.id])
    return rateOf(marks)
  }

  const teacherStats = (teacherId) => {
    const teacherClasses = classes.filter((c) => c.teacherId === teacherId)
    const classIds = teacherClasses.map((c) => c.id)
    const studentCount = students.filter((s) => classIds.includes(s.classId)).length
    const marks = attendance
      .filter((a) => a.date >= startDate && a.date <= endDate && classIds.includes(a.classId))
      .flatMap((a) =>
        Object.entries(a.records || {})
          .filter(([studentId]) => activeStudentIds.has(studentId))
          .map(([, present]) => present)
      )
    return {
      classCount: teacherClasses.length,
      studentCount,
      rate: rateOf(marks),
    }
  }

  const lowAttendanceStudents = students
    .filter((s) => s.active !== false && !s.waitlisted)
    .map((s) => ({ ...s, rate: studentRate(s) }))
    .filter((s) => s.rate !== null && s.rate < LOW_ATTENDANCE_THRESHOLD)
    .sort((a, b) => a.rate - b.rate)

  // AN-11 : « impayé » = reste dû > 0 (paiements partiels et exonérations pris en compte),
  // pour les seuls élèves facturés (actifs, hors liste d'attente).
  const unpaidStudents = students.filter((s) => {
    if (!isBilled(s)) return false
    const stat = computeStudentMonth(
      payments.filter((p) => p.studentId === s.id),
      exemptions.filter((e) => e.studentId === s.id),
      monthlyFee || 0
    )
    return stat.remaining > 0
  })
  const showPaymentAlert = dayOfMonth >= PAYMENT_ALERT_DAY

  const activeStudentsCount = students.filter((s) => s.active !== false).length

  // أقسام أُخذ فيها الحضور اليوم (أي حصة فعلية حصلت) لكن لم يُسجَّل لها بعد
  // "كراس القسم" لنفس اليوم — تنبيه للإدارة لتذكير الأستاذ المعني بملء الكراس.
  const classIdsWithAttendanceToday = new Set(
    attendance.filter((a) => a.date === today && a.classId).map((a) => a.classId)
  )
  const classIdsWithNotebookToday = new Set(notebookToday.map((n) => n.classId))
  const classesMissingNotebookToday = classes.filter(
    (c) => classIdsWithAttendanceToday.has(c.id) && !classIdsWithNotebookToday.has(c.id)
  )

  // نفس الأقسام لكن مُجمَّعة حسب الأستاذ، لأن أستاذاً واحداً قد يكون
  // مسؤولاً عن أكثر من قسم فيهما حصة اليوم بلا كراس مُسجَّل — رسالة واحدة
  // شخصية لكل أستاذ تذكر كل أقسامه المعنية دفعة واحدة، بدل رسالة منفصلة
  // لكل قسم.
  const teachersMissingNotebookToday = (() => {
    const map = new Map()
    classesMissingNotebookToday.forEach((c) => {
      const teacher = teachers.find((t) => t.id === c.teacherId)
      const key = teacher?.id || c.teacherId || c.teacherName || c.id
      if (!map.has(key)) {
        map.set(key, { teacher, teacherName: c.teacherName || teacher?.name || "-", classes: [] })
      }
      map.get(key).classes.push(c)
    })
    return Array.from(map.values())
  })()

  // رسالة شخصية لأستاذ واحد (تُرسَل مباشرة إلى رقمه عبر واتساب) — أفضل من
  // إشارة "@" نصية في رسالة جماعية، لأنها تصل فعليًا وتُشعِر صاحبها مباشرة.
  const teacherReminderMessage = (entry) => {
    const lines = [
      `السلام عليكم ${entry.teacherName}،`,
      "",
      entry.classes.length === 1
        ? `نلاحظ أن كراس القسم لحصة اليوم (${today}) لقسم «${entry.classes[0].name}» لم يُسجَّل بعد.`
        : `نلاحظ أن كراس القسم لحصة اليوم (${today}) لم يُسجَّل بعد للأقسام التالية:`,
      ...(entry.classes.length > 1 ? entry.classes.map((c) => `- ${c.name}`) : []),
      "",
      "الرجاء تسجيل الحصة في كراس القسم في أقرب وقت ممكن.",
      "بارك الله فيكم وجزاكم خيرًا.",
    ]
    return lines.join("\n")
  }

  // رسالة جماعية احتياطية فقط — تُستعمل حين لا يتوفر رقم هاتف لأستاذ معيّن،
  // فتُرسَل للمجموعة كاملة بدل عدم إعلام أحد.
  const notebookReminderMessage = () => {
    const lines = [
      "السلام عليكم ورحمة الله وبركاته،",
      "",
      `تذكير بملء كراس القسم لحصة اليوم (${today}):`,
      ...teachersMissingNotebookToday.map((entry) =>
        `- ${entry.classes.map((c) => c.name).join("، ")}: ${entry.teacherName}`
      ),
      "",
      "الرجاء تسجيل الحصة في كراس القسم في أقرب وقت ممكن.",
      "بارك الله فيكم وجزاكم خيرًا.",
    ]
    return lines.join("\n")
  }

  // ---------- Indicateurs (un seul calcul, via computeStudentMonth) ----------
  const kpis = (() => {
    const billed = students.filter(isBilled)
    const statusCounts = { paid: 0, partial: 0, unpaid: 0, exempt: 0 }
    let collected = 0, remaining = 0, exempted = 0, payable = 0, owing = 0
    billed.forEach((s) => {
      const st = computeStudentMonth(
        payments.filter((p) => p.studentId === s.id),
        exemptions.filter((e) => e.studentId === s.id),
        monthlyFee || 0
      )
      if (st.status in statusCounts) statusCounts[st.status]++
      collected += st.collected
      remaining += st.remaining
      exempted += st.exempted
      payable += st.payable
      if (st.remaining > 0) owing++
    })
    const alerts = classesMissingNotebookToday.length + lowAttendanceStudents.length + (showPaymentAlert ? unpaidStudents.length : 0)
    return {
      students: billed.length,
      waitlisted: students.filter((s) => s.waitlisted && s.active !== false).length,
      statusCounts, collected, remaining, exempted, owing,
      rate: recoveryRate(collected, payable),
      alerts,
    }
  })()

  // Présence des 14 derniers jours : taux, nombre de présents, de classes saisies.
  const DAY_SHORT = ["أحد", "إثن", "ثلا", "أرب", "خمي", "جمع", "سبت"]
  const trendData = Array.from({ length: 14 }, (_, i) => {
    const d = daysAgo(13 - i)
    const sheets = trend.filter((a) => a.date === d)
    const marks = sheets.flatMap((a) => Object.entries(a.records || {}).filter(([id]) => activeStudentIds.has(id)).map(([, v]) => v))
    const present = marks.filter(Boolean).length
    const [yy, mm, dd] = d.split("-").map(Number)
    const dayName = DAY_SHORT[new Date(yy, mm - 1, dd).getDay()]
    return {
      label: d.slice(8),
      sublabel: dayName,
      value: rateOf(marks),
      detail: marks.length
        ? `${dayName} ${d.slice(8)}/${d.slice(5, 7)} : ${rateOf(marks)}% — ${present} حاضر و ${marks.length - present} غائب، في ${sheets.length} ${sheets.length === 1 ? "قسم" : "أقسام"}`
        : `${dayName} ${d.slice(8)}/${d.slice(5, 7)} : لم يُسجَّل الحضور في هذا اليوم`,
    }
  })
  const trendDays = trendData.filter((t) => t.value !== null)
  const trendAvg = trendDays.length ? Math.round(trendDays.reduce((s, t) => s + t.value, 0) / trendDays.length) : null

  if (loading) {
    return <LoadingState />
  }

  return (
    <div>
      <WelcomeCard />

      {loadError && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <span>{loadError}</span>
          <button onClick={() => { setLoading(true); setReloadKey((k) => k + 1) }} className="btn-primary px-3 py-1.5">إعادة المحاولة</button>
        </div>
      )}

      <section aria-label="المؤشرات الرئيسية" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="الطلاب" value={kpis.students} hint={kpis.waitlisted ? `+ ${kpis.waitlisted} في قائمة الانتظار` : "مسجلون ونشطون"} icon={Users} />
        <Kpi label="الأساتذة" value={teachers.length} hint={`${classes.length} قسم`} icon={GraduationCap} />
        <Kpi label="حضور اليوم" value={todayRate === null ? "—" : `${todayRate}%`} hint={todayMarks.length ? `${todayPresent} حاضر · ${todayAbsent} غائب` : "لم يُسجَّل بعد"} tone={todayRate === null ? "default" : todayRate < LOW_ATTENDANCE_THRESHOLD ? "warn" : "good"} icon={CalendarCheck} />
        <Kpi label="تنبيهات" value={kpis.alerts} hint="كراس، اشتراكات، غياب" tone={kpis.alerts ? "warn" : "good"} icon={Bell} />
        <Kpi label={`المحصَّل — ${MONTH_LABELS[currentMonthKey.slice(5)]}`} value={`${kpis.collected} د.ت`} hint={kpis.rate === null ? "" : `نسبة الاستخلاص ${kpis.rate}%`} tone="good" icon={Wallet} />
        <Kpi label="المتبقي" value={`${kpis.remaining} د.ت`} hint={`${kpis.owing} طالب`} tone={kpis.remaining ? "bad" : "good"} />
        <Kpi label="الإعفاءات" value={`${kpis.exempted} د.ت`} tone="gold" />
        <Kpi label="قيمة الاشتراك" value={monthlyFee === null ? "—" : `${monthlyFee} د.ت`} hint="لهذا الشهر" />
      </section>

      <section className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="card">
          <p className="section-title">نسبة الحضور — آخر 14 يومًا</p>
          <p className="-mt-2 mb-2 text-xs text-gray-500 dark:text-gray-400">
            {trendDays.length
              ? `المعدل : ${trendAvg}% على ${trendDays.length} ${trendDays.length === 1 ? "يوم" : "أيام"} مسجّلة من 14`
              : "لم يُسجَّل أي حضور خلال آخر 14 يومًا."}
          </p>
          <BarChart data={trendData} threshold={LOW_ATTENDANCE_THRESHOLD} ariaLabel="نسبة الحضور اليومية خلال آخر 14 يومًا" />
        </div>
        <div className="card">
          <p className="section-title">اشتراكات {MONTH_LABELS[currentMonthKey.slice(5)]}</p>
          <StackedBar
            ariaLabel="توزيع حالات الاشتراك لهذا الشهر"
            parts={[
              { label: "مدفوع", value: kpis.statusCounts.paid, className: "bg-emerald-600" },
              { label: "جزئي", value: kpis.statusCounts.partial, className: "bg-amber-500" },
              { label: "غير مدفوع", value: kpis.statusCounts.unpaid, className: "bg-red-500" },
              { label: "معفى", value: kpis.statusCounts.exempt, className: "bg-sky-500" },
            ]}
          />
        </div>
      </section>

      {showPaymentAlert && unpaidStudents.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-4 mb-4">
          <p className="font-medium text-sm text-red-700 dark:text-red-300 mb-1">
            تنبيه: اشتراكات غير مدفوعة لشهر {MONTH_LABELS[currentMonthKey.slice(5)]}
          </p>
          <p className="text-xs text-red-500 dark:text-red-300/80 mb-3">
            يرجى التواصل مع أولياء الأمور التالية أسماؤهم لتذكيرهم بالاشتراك ({monthlyFee} د.ت)
          </p>
          <div className="space-y-2 mb-3">
            {unpaidStudents.map((s) => (
              <div key={s.id} className="flex items-center justify-between bg-white dark:bg-gray-800 rounded-lg px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{s.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{s.className}</p>
                </div>
                <a href={`tel:${s.parentPhone}`} className="text-sm text-emerald-700 dark:text-emerald-400 font-medium" dir="ltr">
                  {s.parentPhone || "-"}
                </a>
              </div>
            ))}
          </div>
          <Link
            to="/messages"
            className="block w-full text-center bg-red-600 dark:bg-red-700 text-white rounded-lg py-2 text-sm font-medium"
          >
            إرسال رسالة تذكير جماعية
          </Link>
        </div>
      )}

      {classesMissingNotebookToday.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 mb-4">
          <p className="font-medium text-sm text-amber-700 dark:text-amber-300 mb-1">
            تنبيه: كراس القسم لم يُملأ اليوم
          </p>
          <p className="text-xs text-amber-600 dark:text-amber-300/80 mb-3">
            الأقسام التالية سُجّل فيها الحضور اليوم لكن الأستاذ لم يسجّل بعد حصة اليوم في كراس القسم
          </p>
          <div className="space-y-2">
            {teachersMissingNotebookToday.map((entry) => (
              <div key={entry.teacher?.id || entry.teacherName} className="bg-white dark:bg-gray-800 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{entry.teacherName}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {entry.classes.map((c) => c.name).join("، ")}
                    </p>
                  </div>
                  {entry.teacher?.phone && (
                    <a href={`tel:${entry.teacher.phone}`} className="text-sm text-amber-700 dark:text-amber-400 font-medium" dir="ltr">
                      {entry.teacher.phone}
                    </a>
                  )}
                </div>
                {entry.teacher?.phone ? (
                  <button
                    onClick={() => openWhatsAppTo(entry.teacher.phone, teacherReminderMessage(entry))}
                    className="w-full bg-emerald-600 dark:btn-primary px-2 py-1.5 text-xs font-medium"
                  >
                    إرسال تذكير عبر واتساب مباشرة لهذا الأستاذ
                  </button>
                ) : (
                  <p className="text-[11px] text-red-500 dark:text-red-400 text-center">
                    لا يوجد رقم هاتف مسجَّل لهذا الأستاذ — استعمل الإرسال الجماعي أدناه
                  </p>
                )}
              </div>
            ))}
          </div>
          <button
            onClick={() => openWhatsAppBroadcast(notebookReminderMessage())}
            className="btn-plum w-full min-h-[44px] mt-3"
          >
            أو إرسال تذكير جماعي عبر واتساب (لمن لا يوجد رقمه)
          </button>
          <p className="text-[11px] text-amber-600 dark:text-amber-300/70 mt-1 text-center">
            الزر الأخضر يفتح محادثة واتساب مباشرة مع هاتف الأستاذ المعني، فيصله التنبيه فعليًا. الزر الرمادي بديل احتياطي فقط يفتح واتساب بدون مستلم محدد، لتختار المجموعة يدويًا.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="card text-center border-t-4 border-t-gold-500">
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{activeStudentsCount}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">الطلاب النشطون</p>
        </div>
        <div className="card text-center border-t-4 border-t-gold-500">
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{classes.length}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">عدد الأقسام</p>
        </div>
        <div className="card text-center border-t-4 border-t-gold-500">
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{teachers.length}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">عدد المعلمين</p>
        </div>
        <div className="card text-center border-t-4 border-t-gold-500">
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {todayRate === null ? "-" : `${todayRate}%`}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">نسبة الحضور اليوم</p>
        </div>
      </div>

      {todayMarks.length > 0 && (
        <div className="card mb-4 flex justify-around text-center">
          <div>
            <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{todayPresent}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">حاضر اليوم</p>
          </div>
          <div>
            <p className="text-lg font-bold text-red-600 dark:text-red-400">{todayAbsent}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">غائب اليوم</p>
          </div>
        </div>
      )}

      <div className="card mb-4">
        <p className="font-medium text-sm mb-3 text-gray-900 dark:text-gray-100">إحصائيات فترة محددة</p>
        <div className="flex gap-2 mb-3">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="field flex-1 min-h-[44px]"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="field flex-1 min-h-[44px]"
          />
        </div>
        {periodMarks.length === 0 ? (
          <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-2">لا يوجد سجل حضور في هذه الفترة</p>
        ) : (
          <div className="flex justify-around text-center">
            <div>
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{periodRate}%</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">نسبة الحضور</p>
            </div>
            <div>
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{periodPresent}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">حاضر</p>
            </div>
            <div>
              <p className="text-lg font-bold text-red-600 dark:text-red-400">{periodAbsent}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">غائب</p>
            </div>
          </div>
        )}
      </div>

      <div className="card mb-4">
        <p className="font-medium text-sm mb-3 text-gray-900 dark:text-gray-100">الأقسام</p>
        <div className="space-y-2">
          {classes.map((c) => {
            const count = studentsByClass(c.id).length
            const rate = classRate(c.id)
            return (
              <div key={c.id} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                <button
                  onClick={() => toggleClass(c.id)}
                  className="w-full flex items-center justify-between text-right"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{c.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{c.teacherName} — {count} طالب</p>
                  </div>
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    {rate === null ? "-" : `${rate}%`}
                  </span>
                </button>
                {openClasses[c.id] && (
                  <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-700 space-y-1">
                    {studentsByClass(c.id).map((s) => (
                      <p key={s.id} className="text-xs text-gray-600 dark:text-gray-300">{s.name}</p>
                    ))}
                    {count === 0 && (
                      <p className="text-xs text-gray-400 dark:text-gray-500">لا يوجد طلاب</p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {classes.length === 0 && (
            <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-2">لا توجد أقسام بعد</p>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <p className="font-medium text-sm mb-3 text-gray-900 dark:text-gray-100">المعلمون</p>
        <div className="space-y-2">
          {teachers.map((t) => {
            const stats = teacherStats(t.id)
            return (
              <div key={t.id} className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-2 last:border-0">
                <div>
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{t.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {stats.classCount} أقسام — {stats.studentCount} طالب
                  </p>
                </div>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  {stats.rate === null ? "-" : `${stats.rate}%`}
                </span>
              </div>
            )
          })}
          {teachers.length === 0 && (
            <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-2">لا يوجد معلمون بعد</p>
          )}
        </div>
      </div>

      <div className="card">
        <p className="font-medium text-sm mb-3 text-gray-900 dark:text-gray-100">
          تنبيه: طلاب بنسبة حضور منخفضة (أقل من {LOW_ATTENDANCE_THRESHOLD}%)
        </p>
        <div className="space-y-2 mb-3">
          {lowAttendanceStudents.map((s) => (
            <div key={s.id} className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-2 last:border-0">
              <div>
                <p className="text-sm text-gray-900 dark:text-gray-100">{s.name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{s.className}</p>
              </div>
              <span className="text-xs text-red-600 dark:text-red-400 font-medium">{s.rate}%</span>
            </div>
          ))}
          {lowAttendanceStudents.length === 0 && (
            <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-2">لا يوجد طلاب بنسبة حضور منخفضة</p>
          )}
        </div>
        {lowAttendanceStudents.length > 0 && (
          <Link
            to="/messages"
            className="block w-full text-center bg-amber-600 dark:bg-amber-700 text-white rounded-lg py-2 text-sm font-medium"
          >
            إرسال رسالة تذكير بالغياب
          </Link>
        )}
      </div>
    </div>
  )
}
