import { useEffect, useState } from "react"
import { collection, getDocs, query, where, doc, updateDoc, deleteDoc } from "firebase/firestore"
import { db } from "../firebase"
import { exportExcel, exportExcelMultiSheet } from "../utils/exportExcel"
import { printReport, printMultiSection, printReceipt, printReceiptsGrid } from "../utils/printReport"
import { surahName, progressPercent } from "../utils/quran"
import { scheduleLabel } from "./Classes"
import { calculateAge } from "./Students"
import { monthLabel } from "../utils/finance"
import { registerReceiptPrint } from "../utils/receiptCounter"

// Pulls the leading integer out of a receipt number like "0007/26" so the
// registry can be sorted by its REAL numeric value (1, 2, 3, ..., 10, 11)
// instead of as a string (where "10" would sort before "2").
function receiptSeq(receiptNo) {
  const match = /^(\d+)/.exec(receiptNo || "")
  return match ? Number(match[1]) : 0
}

const DAYS_LABELS = {
  sun: "الأحد", mon: "الإثنين", tue: "الثلاثاء", wed: "الأربعاء",
  thu: "الخميس", fri: "الجمعة", sat: "السبت"
}

// Local (not UTC) YYYY-MM-DD — toISOString() would roll the date back by a
// day for any positive UTC offset (e.g. Tunisia) when called near midnight.
function toLocalISODate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function firstDayOfMonth() {
  const d = new Date()
  d.setDate(1)
  return toLocalISODate(d)
}

export default function Reports() {
  const [classes, setClasses] = useState([])
  const [students, setStudents] = useState([])
  const [byClassSelection, setByClassSelection] = useState("all")
  const [attClassId, setAttClassId] = useState("")
  const [startDate, setStartDate] = useState(toLocalISODate(new Date()))
  const [endDate, setEndDate] = useState(toLocalISODate(new Date()))
  const [progClassId, setProgClassId] = useState("")
  const [progStart, setProgStart] = useState(toLocalISODate(new Date()))
  const [progEnd, setProgEnd] = useState(toLocalISODate(new Date()))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [progError, setProgError] = useState("")
  const [progLoading, setProgLoading] = useState(false)

  const [receiptsClassId, setReceiptsClassId] = useState("all")
  const [receiptsFrom, setReceiptsFrom] = useState(firstDayOfMonth())
  const [receiptsTo, setReceiptsTo] = useState(toLocalISODate(new Date()))
  const [receiptsLoading, setReceiptsLoading] = useState(false)
  const [receiptsError, setReceiptsError] = useState("")
  const [receipts, setReceipts] = useState(null)
  const [reprintingId, setReprintingId] = useState("")

  const [cardPrintLoading, setCardPrintLoading] = useState(false)
  const [cardPrintError, setCardPrintError] = useState("")
  const [cardPrintData, setCardPrintData] = useState(null)

  const [wipeLoading, setWipeLoading] = useState(false)
  const [wipeResult, setWipeResult] = useState("")

  useEffect(() => {
    getDocs(collection(db, "classes")).then((snap) =>
      setClasses(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.deletedAt))
    )
  }, [])

  useEffect(() => {
    getDocs(collection(db, "students")).then((snap) =>
      setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.deletedAt))
    )
  }, [])

  const classRows = () =>
    classes.map((c) => ({
      "اسم القسم": c.name,
      "المستوى": c.level,
      "المعلم": c.teacherName,
      "أيام الحصص وتوقيتها": scheduleLabel(c),
    }))

  const studentRows = () =>
    students.map((s) => ({
      "الاسم": s.name,
      "السن": calculateAge(s.birthDate) ?? "-",
      "هاتف ولي الأمر": s.parentPhone,
      "مقدار الحفظ": s.level,
      "القسم": s.className,
      "تاريخ التسجيل": s.enrollDate,
    }))

  const studentsByClassData = () => {
    const targetClasses = byClassSelection === "all"
      ? classes
      : classes.filter((c) => c.id === byClassSelection)

    return targetClasses.map((c) => ({
      className: c.name,
      teacherName: c.teacherName,
      rows: students
        .filter((s) => s.classId === c.id)
        .map((s) => ({
          "الاسم": s.name,
          "السن": calculateAge(s.birthDate) ?? "-",
          "هاتف ولي الأمر": s.parentPhone,
          "مقدار الحفظ": s.level,
          "تاريخ التسجيل": s.enrollDate,
        })),
    }))
  }

  const handleStudentsByClassExcel = () => {
    const data = studentsByClassData()
    if (byClassSelection !== "all" && data.length === 1) {
      exportExcel(`students_${data[0].className}`, data[0].rows, [
        `القسم: ${data[0].className}`,
        `المعلم: ${data[0].teacherName}`,
        `عدد الطلاب: ${data[0].rows.length}`,
      ])
      return
    }
    const sheets = data.map((d) => ({
      name: d.className,
      headerLines: [`القسم: ${d.className}`, `المعلم: ${d.teacherName}`, `عدد الطلاب: ${d.rows.length}`],
      rows: d.rows,
    }))
    exportExcelMultiSheet("students_by_class", sheets)
  }

  const handleStudentsByClassPrint = () => {
    const data = studentsByClassData()
    if (byClassSelection !== "all" && data.length === 1) {
      printReport({
        title: `قائمة طلاب: ${data[0].className}`,
        subtitleLines: [`المعلم: ${data[0].teacherName}`, `عدد الطلاب: ${data[0].rows.length}`],
        rows: data[0].rows,
      })
      return
    }
    const sections = data
      .filter((d) => d.rows.length > 0)
      .map((d) => ({
        heading: `${d.className} - المعلم: ${d.teacherName} (${d.rows.length} طالب)`,
        rows: d.rows,
      }))
    printMultiSection({ title: "قوائم الطلاب حسب الأقسام", sections })
  }

  const loadAttendancePivot = async () => {
    const snap = await getDocs(
      query(collection(db, "attendance"), where("classId", "==", attClassId))
    )
    const cls = classes.find((c) => c.id === attClassId)
    const classStudents = students.filter((s) => s.classId === attClassId)

    const records = snap.docs
      .map((d) => d.data())
      .filter((a) => a.date >= startDate && a.date <= endDate)
      .sort((a, b) => (a.date > b.date ? 1 : -1))

    const rows = classStudents.map((s) => {
      const row = { "الطالب": s.name }
      records.forEach((r) => {
        const beforeEnrollment = s.enrollDate && r.date < s.enrollDate
        if (beforeEnrollment) {
          row[r.date] = "-"
        } else {
          const present = r.records ? r.records[s.id] : undefined
          row[r.date] = present === undefined ? "-" : (present ? "حاضر" : "غائب")
        }
      })
      return row
    })

    return {
      rows,
      hasDates: records.length > 0,
      className: cls?.name || "",
      teacherName: cls?.teacherName || "",
    }
  }

  const handleAttendanceExcel = async () => {
    setLoading(true)
    setError("")
    try {
      const { rows, hasDates, className, teacherName } = await loadAttendancePivot()
      if (!hasDates || rows.length === 0) {
        setError("لا يوجد سجل حضور في هذه الفترة")
      } else {
        exportExcel("attendance", rows, [
          `القسم: ${className}`,
          `المعلم: ${teacherName}`,
          `الفترة: من ${startDate} إلى ${endDate}`,
        ])
      }
    } catch {
      setError("حدث خطأ أثناء تحميل البيانات")
    }
    setLoading(false)
  }

  const handleAttendancePrint = async () => {
    setLoading(true)
    setError("")
    try {
      const { rows, hasDates, className, teacherName } = await loadAttendancePivot()
      if (!hasDates || rows.length === 0) {
        setError("لا يوجد سجل حضور في هذه الفترة")
      } else {
        printReport({
          title: "سجل الحضور",
          subtitleLines: [
            `القسم: ${className}`,
            `المعلم: ${teacherName}`,
            `الفترة: من ${startDate} إلى ${endDate}`,
          ],
          rows,
        })
      }
    } catch {
      setError("حدث خطأ أثناء تحميل البيانات")
    }
    setLoading(false)
  }

  const loadProgressPivot = async () => {
    const snap = await getDocs(
      query(collection(db, "progress"), where("classId", "==", progClassId))
    )
    const cls = classes.find((c) => c.id === progClassId)
    const classStudents = students.filter((s) => s.classId === progClassId)

    const records = snap.docs
      .map((d) => d.data())
      .filter((p) => p.date >= progStart && p.date <= progEnd)
      .sort((a, b) => (a.date > b.date ? 1 : -1))

    const rows = classStudents.map((s) => {
      const row = { "الطالب": s.name }
      records.forEach((r) => {
        const rec = r.records ? r.records[s.id] : undefined
        if (!rec) {
          row[r.date] = "-"
        } else {
          const parts = []
          if (rec.surah) parts.push(`${surahName(rec.surah)} (${progressPercent(rec.surah)}%)`)
          if (rec.hifz) parts.push(`حفظ: ${rec.hifz}`)
          if (rec.tajwid) parts.push(`تجويد: ${rec.tajwid}`)
          row[r.date] = parts.length > 0 ? parts.join(" / ") : "-"
        }
      })
      return row
    })

    return {
      rows,
      hasDates: records.length > 0,
      className: cls?.name || "",
      teacherName: cls?.teacherName || "",
    }
  }

  const handleProgressExcel = async () => {
    setProgLoading(true)
    setProgError("")
    try {
      const { rows, hasDates, className, teacherName } = await loadProgressPivot()
      if (!hasDates || rows.length === 0) {
        setProgError("لا يوجد سجل تقدم في هذه الفترة")
      } else {
        exportExcel("quran_progress", rows, [
          `القسم: ${className}`,
          `المعلم: ${teacherName}`,
          `الفترة: من ${progStart} إلى ${progEnd}`,
        ])
      }
    } catch {
      setProgError("حدث خطأ أثناء تحميل البيانات")
    }
    setProgLoading(false)
  }

  const handleProgressPrint = async () => {
    setProgLoading(true)
    setProgError("")
    try {
      const { rows, hasDates, className, teacherName } = await loadProgressPivot()
      if (!hasDates || rows.length === 0) {
        setProgError("لا يوجد سجل تقدم في هذه الفترة")
      } else {
        printReport({
          title: "سجل التقدم القرآني",
          subtitleLines: [
            `القسم: ${className}`,
            `المعلم: ${teacherName}`,
            `الفترة: من ${progStart} إلى ${progEnd}`,
          ],
          rows,
        })
      }
    } catch {
      setProgError("حدث خطأ أثناء تحميل البيانات")
    }
    setProgLoading(false)
  }

  // ---------- Payment receipts register (printable list, with a note when a
  // receipt has been printed more than once) ----------

  const noteForPrintCount = (count) => {
    if (!count || count <= 0) return "-"
    if (count === 1) return "طُبع مرة واحدة"
    return `⚠️ طُبع ${count} مرات`
  }

  const receiptRows = (list) =>
    list.map((p) => {
      const student = students.find((s) => s.id === p.studentId)
      const cls = classes.find((c) => c.id === p.classId)
      return {
        "رقم الوصل": p.receiptNo || "-",
        "التاريخ": p.paidDate,
        "اسم الطالب": student?.name || p.studentName || "-",
        "القسم": cls?.name || p.className || "-",
        "الشهر": p.month ? monthLabel(p.month) : "-",
        "المبلغ": `${p.amount} د.ت`,
        "ملاحظة": noteForPrintCount(p.printCount),
      }
    })

  const loadReceipts = async () => {
    setReceiptsLoading(true)
    setReceiptsError("")
    try {
      const snap = await getDocs(collection(db, "payments"))
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.paidDate >= receiptsFrom && p.paidDate <= receiptsTo)
        .filter((p) => receiptsClassId === "all" || p.classId === receiptsClassId)
        // Sorted by the receipt's REAL numeric sequence (1, 2, 3, ... 10, 11),
        // never by date or by string comparison — the order a receipt was
        // assigned is the order it should always be reviewed/printed in.
        .sort((a, b) => receiptSeq(a.receiptNo) - receiptSeq(b.receiptNo))
      setReceipts(list)
      if (list.length === 0) setReceiptsError("لا توجد وصولات دفع في هذه الفترة")
      return list
    } catch {
      setReceiptsError("حدث خطأ أثناء تحميل البيانات")
      setReceipts(null)
      return []
    } finally {
      setReceiptsLoading(false)
    }
  }

  const receiptsTotal = (list) => list.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)

  const handleReceiptsExcel = async () => {
    const list = receipts ?? (await loadReceipts())
    if (list.length === 0) return
    exportExcel("receipts", receiptRows(list), [
      `الفترة: من ${receiptsFrom} إلى ${receiptsTo}`,
      `عدد الوصولات: ${list.length}`,
      `المجموع: ${receiptsTotal(list)} د.ت`,
    ])
  }

  const handleReceiptsPrint = async () => {
    const list = receipts ?? (await loadReceipts())
    if (list.length === 0) return
    printReport({
      title: "سجل وصولات الدفع",
      subtitleLines: [
        `الفترة: من ${receiptsFrom} إلى ${receiptsTo}`,
        `عدد الوصولات: ${list.length}`,
        `المجموع: ${receiptsTotal(list)} د.ت`,
      ],
      rows: receiptRows(list),
    })
  }

  const handleReprint = async (p) => {
    if (reprintingId) return
    const student = students.find((s) => s.id === p.studentId)
    const cls = classes.find((c) => c.id === p.classId)
    setReprintingId(p.id)
    try {
      const paymentMonthKey = p.month || ""
      const [pYear, pMonth] = paymentMonthKey.split("-")
      // Compteur par paiement (AN-09) ; le total par reçu est compté à part.
      const nextCount = (p.printCount || 0) + 1
      await updateDoc(doc(db, "payments", p.id), { printCount: nextCount })
      await registerReceiptPrint({ studentId: p.studentId, year: pYear, month: pMonth }).catch(() => null)
      setReceipts((prev) => (prev ? prev.map((x) => (x.id === p.id ? { ...x, printCount: nextCount } : x)) : prev))
      printReceipt({
        studentName: student?.name || p.studentName || "-",
        className: cls?.name || p.className || "-",
        monthText: p.month ? monthLabel(p.month) : "-",
        amount: p.amount,
        date: p.paidDate,
        note: p.note,
        receiptNo: p.receiptNo || "—",
        duplicateCount: nextCount,
      })
    } catch {
      setReceiptsError("تعذّرت إعادة الطباعة")
    }
    setReprintingId("")
  }

  // ---------- Printable receipt cards (the actual signed/stamped 8-per-page
  // cards) for the payments currently loaded above. Unlike the old monthly
  // batch, this NEVER creates a receipt for a student who hasn't paid — it
  // only prints cards for real "payments" documents already in the filtered
  // list, each with its existing permanent number. Printing bumps the
  // print count (via registerReceiptPrint, same as a single reprint) so a
  // second pass over the same payments is clearly marked "COPIE".
  const handlePrepareReceiptCards = async () => {
    const list = receipts ?? (await loadReceipts())
    if (list.length === 0) return
    setCardPrintLoading(true)
    setCardPrintError("")
    setCardPrintData(null)
    try {
      const cards = []
      const printCounts = {}
      for (const p of list) {
        const student = students.find((s) => s.id === p.studentId)
        const cls = classes.find((c) => c.id === p.classId)
        const [pYear, pMonth] = (p.month || "").split("-")
        const printCount = (p.printCount || 0) + 1
        await updateDoc(doc(db, "payments", p.id), { printCount })
        await registerReceiptPrint({ studentId: p.studentId, year: pYear, month: pMonth }).catch(() => null)
        printCounts[p.id] = printCount
        cards.push({
          studentId: p.studentId,
          studentName: student?.name || p.studentName || "-",
          className: cls?.name || p.className || "-",
          receiptNo: p.receiptNo || "-",
          amount: p.amount,
          paidDate: p.paidDate,
          monthText: p.month ? monthLabel(p.month) : "",
          isCopy: printCount > 1,
        })
      }
      setReceipts((prev) =>
        prev ? prev.map((x) => (x.id in printCounts ? { ...x, printCount: printCounts[x.id] } : x)) : prev
      )
      // Compute first, print from a SEPARATE immediate tap below: on mobile
      // browsers window.print() silently does nothing if it fires too long
      // after the original tap (here, one Firestore round-trip per receipt).
      setCardPrintData({ receipts: cards })
    } catch (err) {
      setCardPrintError(`تعذّر تجهيز البطاقات: ${err?.code || err?.message || "غير معروف"}`)
    }
    setCardPrintLoading(false)
  }

  // ---------- One-time reset before real production use: deletes every
  // "payments" and "receipts" document so the permanent numbering can
  // genuinely restart at 0001. Driven from inside the app (same
  // authenticated Firestore connection) rather than Firebase Console's
  // "Supprimer la collection" on mobile, which only deletes in batches and
  // can silently leave some documents behind on a slow connection.
  const handleWipeTestReceipts = async () => {
    if (
      !window.confirm(
        "سيتم حذف كل محتوى 'payments' و 'receipts' نهائياً (كل الأشهر). لا يمكن التراجع. متابعة؟"
      )
    )
      return
    setWipeLoading(true)
    setWipeResult("")
    try {
      const [paymentsSnap, receiptsSnap] = await Promise.all([
        getDocs(collection(db, "payments")),
        getDocs(collection(db, "receipts")),
      ])
      await Promise.all([
        ...paymentsSnap.docs.map((d) => deleteDoc(d.ref)),
        ...receiptsSnap.docs.map((d) => deleteDoc(d.ref)),
      ])
      setWipeResult(`تم حذف ${paymentsSnap.docs.length} دفعة و ${receiptsSnap.docs.length} وصل نهائياً.`)
      setReceipts(null)
      setCardPrintData(null)
    } catch (err) {
      setWipeResult(`خطأ أثناء الحذف: ${err?.code || err?.message || "غير معروف"}`)
    }
    setWipeLoading(false)
  }

  return (
    <div>
      <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">التقارير</h2>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 mb-4 space-y-3 border-t-4 border-gold-500">
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">قائمة الأقسام</p>
        <div className="flex gap-2">
          <button
            onClick={() => exportExcel("classes", classRows())}
            className="flex-1 bg-emerald-700 text-white rounded-lg py-2 text-sm"
          >
            Excel
          </button>
          <button
            onClick={() => printReport({ title: "قائمة الأقسام", rows: classRows() })}
            className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-sm"
          >
            PDF / طباعة
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 mb-4 space-y-3 border-t-4 border-gold-500">
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">قائمة الطلاب (كل الطلاب)</p>
        <div className="flex gap-2">
          <button
            onClick={() => exportExcel("students", studentRows())}
            className="flex-1 bg-emerald-700 text-white rounded-lg py-2 text-sm"
          >
            Excel
          </button>
          <button
            onClick={() => printReport({ title: "قائمة الطلاب", rows: studentRows() })}
            className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-sm"
          >
            PDF / طباعة
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 mb-4 space-y-3 border-t-4 border-gold-500">
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">قوائم الطلاب حسب الأقسام</p>
        <select
          value={byClassSelection}
          onChange={(e) => setByClassSelection(e.target.value)}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        >
          <option value="all">جميع الأقسام</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <button
            onClick={handleStudentsByClassExcel}
            className="flex-1 bg-emerald-700 text-white rounded-lg py-2 text-sm"
          >
            Excel
          </button>
          <button
            onClick={handleStudentsByClassPrint}
            className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-sm"
          >
            PDF / طباعة
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 mb-4 space-y-3 border-t-4 border-gold-500">
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">سجل الحضور</p>
        <select
          value={attClassId}
          onChange={(e) => setAttClassId(e.target.value)}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        >
          <option value="">اختر القسم</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
        </div>
        {error && <p className="text-red-600 dark:text-red-400 text-xs">{error}</p>}
        <div className="flex gap-2">
          <button
            onClick={handleAttendanceExcel}
            disabled={!attClassId || loading}
            className="flex-1 bg-emerald-700 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            {loading ? "..." : "Excel"}
          </button>
          <button
            onClick={handleAttendancePrint}
            disabled={!attClassId || loading}
            className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            {loading ? "..." : "PDF / طباعة"}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 space-y-3 border-t-4 border-gold-500">
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">سجل التقدم القرآني</p>
        <select
          value={progClassId}
          onChange={(e) => setProgClassId(e.target.value)}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        >
          <option value="">اختر القسم</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={progStart}
            onChange={(e) => setProgStart(e.target.value)}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
          <input
            type="date"
            value={progEnd}
            onChange={(e) => setProgEnd(e.target.value)}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
        </div>
        {progError && <p className="text-red-600 dark:text-red-400 text-xs">{progError}</p>}
        <div className="flex gap-2">
          <button
            onClick={handleProgressExcel}
            disabled={!progClassId || progLoading}
            className="flex-1 bg-emerald-700 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            {progLoading ? "..." : "Excel"}
          </button>
          <button
            onClick={handleProgressPrint}
            disabled={!progClassId || progLoading}
            className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            {progLoading ? "..." : "PDF / طباعة"}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-4 mt-4 space-y-3 border-t-4 border-gold-500">
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">سجل وصولات الدفع (جاهز للطباعة)</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          يعرض فقط الطلاب الذين دفعوا فعلاً بين التاريخين (حسب تاريخ الدفع الحقيقي)، كل شهر مدفوع بوصله الخاص وبرقمه الدائم. لا يُصدر أي وصل لطالب لم يدفع.
        </p>
        <select
          value={receiptsClassId}
          onChange={(e) => { setReceiptsClassId(e.target.value); setReceipts(null); setReceiptsError("") }}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        >
          <option value="all">كل الأقسام</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={receiptsFrom}
            onChange={(e) => { setReceiptsFrom(e.target.value); setReceipts(null); setReceiptsError("") }}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
          <input
            type="date"
            value={receiptsTo}
            onChange={(e) => { setReceiptsTo(e.target.value); setReceipts(null); setReceiptsError("") }}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
        </div>
        {receiptsError && <p className="text-red-600 dark:text-red-400 text-xs">{receiptsError}</p>}
        <div className="flex gap-2">
          <button
            onClick={loadReceipts}
            disabled={receiptsLoading}
            className="flex-1 bg-emerald-800 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            {receiptsLoading ? "جارٍ التحميل..." : "عرض القائمة"}
          </button>
          <button
            onClick={handleReceiptsExcel}
            disabled={receiptsLoading}
            className="flex-1 bg-emerald-700 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            Excel
          </button>
          <button
            onClick={handleReceiptsPrint}
            disabled={receiptsLoading}
            className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-sm disabled:opacity-60"
          >
            PDF / طباعة
          </button>
        </div>

        {receipts && receipts.length > 0 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-gray-700 dark:text-gray-300">
              {receipts.length} وصل محدد — المجموع: {receiptsTotal(receipts)} د.ت
            </p>
            <div className="max-h-80 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg divide-y divide-gray-100 dark:divide-gray-700">
              {receipts.map((p) => {
                const student = students.find((s) => s.id === p.studentId)
                const cls = classes.find((c) => c.id === p.classId)
                const isDuplicate = (p.printCount || 0) > 1
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                        رقم {p.receiptNo || "-"} — {student?.name || p.studentName || "-"}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {cls?.name || p.className || "-"} — شهر {p.month ? monthLabel(p.month) : "-"} — دُفع في {p.paidDate} — {p.amount} د.ت
                      </p>
                      <p className={`text-[11px] font-medium ${isDuplicate ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                        {isDuplicate ? `نسخة — طُبع ${p.printCount} مرات` : "أصلي"}
                      </p>
                    </div>
                    <button
                      onClick={() => handleReprint(p)}
                      disabled={reprintingId === p.id}
                      className="shrink-0 text-xs text-emerald-700 dark:text-emerald-400 disabled:opacity-60"
                    >
                      {reprintingId === p.id ? "..." : "طباعة الوصل"}
                    </button>
                  </div>
                )
              })}
            </div>

            {cardPrintError && <p className="text-red-600 dark:text-red-400 text-xs">{cardPrintError}</p>}
            <button
              onClick={handlePrepareReceiptCards}
              disabled={cardPrintLoading}
              className="w-full bg-emerald-800 text-white rounded-lg py-2 text-sm disabled:opacity-60"
            >
              {cardPrintLoading ? "جارٍ التجهيز..." : `تجهيز بطاقات الوصولات للطباعة (${receipts.length})`}
            </button>
            {cardPrintData && (
              <button
                onClick={() => printReceiptsGrid(cardPrintData)}
                className="w-full bg-blue-700 text-white rounded-lg py-2 text-sm font-bold"
              >
                🖨️ طباعة الآن ({cardPrintData.receipts.length} وصل)
              </button>
            )}
          </div>
        )}

        <div className="border-t border-dashed border-red-300 dark:border-red-800 pt-3 mt-1">
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
            إعادة ضبط لمرة واحدة قبل البدء الفعلي: حذف نهائي لكل الدفوعات والوصولات في كامل التطبيق (كل الأشهر)،
            لإعادة الترقيم من 0001 بشكل مضمون 100٪. لا تستعمله بعد تسجيل دفوعات حقيقية.
          </p>
          {wipeResult && <p className="text-xs text-emerald-700 dark:text-emerald-400 mb-2">{wipeResult}</p>}
          <button
            onClick={handleWipeTestReceipts}
            disabled={wipeLoading}
            className="w-full border border-red-400 text-red-700 dark:text-red-400 dark:border-red-700 rounded-lg py-2 text-xs font-bold disabled:opacity-60"
          >
            {wipeLoading ? "جارٍ الحذف..." : "🗑️ حذف نهائي لكل الدفوعات والوصولات"}
          </button>
        </div>
      </div>
    </div>
  )
}
