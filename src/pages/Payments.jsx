import { useEffect, useState } from "react"
import { collection, onSnapshot, query, where, addDoc, deleteDoc, doc, updateDoc } from "firebase/firestore"
import { Search, ChevronDown, ChevronUp, Trash2, Printer, Zap } from "lucide-react"
import { db } from "../firebase"
import { isOffline, OFFLINE_WRITE_MESSAGE } from "../utils/errors"
import { classesQueryFor } from "../utils/scope"
import { useAuth } from "../context/AuthContext"
import { MONTHS, MONTH_LABELS, STATUS_LABELS, computeStudentMonth, monthLabel, getFeeSettings, feeForMonth, isBilled } from "../utils/finance"
import { logActivity } from "../utils/activityLog"
import { printReceipt } from "../utils/printReport"
import { getOrCreateReceipt, registerReceiptPrint, ReceiptCounterMissingError, ensureReceiptCounter } from "../utils/receiptCounter"
import BottomSheet from "../components/BottomSheet"
import { toLocalISODate } from "../utils/dates"
import { confirmDialog, notify } from "../components/UIProvider"

const STATUS_STYLES = {
  paid: "bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300",
  partial: "bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300",
  unpaid: "bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300",
  exempt: "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300",
  notBilled: "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300",
}

const ALL_CLASSES = "__all__"

function paymentErrorMessage(err) {
  if (err instanceof ReceiptCounterMissingError) {
    return `ترقيم الوصولات لسنة ${err.year} غير مهيّأ بعد. يرجى أن يفتح أحد أعضاء الإدارة صفحة الاشتراكات مرة واحدة ثم أعد المحاولة.`
  }
  if (err?.code === "permission-denied") return "ليست لديك صلاحية لهذه العملية."
  if (err?.code === "unavailable") return "لا يوجد اتصال بالإنترنت. أعد المحاولة بعد الاتصال."
  return "حدث خطأ أثناء الحفظ"
}

export default function Payments() {
  const { user, isAdminLevel } = useAuth()
  const [classes, setClasses] = useState([])
  const [classId, setClassId] = useState("")
  const [students, setStudents] = useState([])
  const [search, setSearch] = useState("")
  const [feeSettings, setFeeSettings] = useState(null)
  const now = new Date()
  const [year, setYear] = useState(String(now.getFullYear()))
  const [month, setMonth] = useState(MONTHS[now.getMonth()])
  const [payments, setPayments] = useState([])
  const [exemptions, setExemptions] = useState([])
  const [expandedId, setExpandedId] = useState("")
  const [sortOrder, setSortOrder] = useState("desc") // "desc" = الأحدث أولاً, "asc" = الأقدم أولاً
  const [quickPayingId, setQuickPayingId] = useState("")

  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState("payment")
  const [formStudent, setFormStudent] = useState(null)
  const [formAmount, setFormAmount] = useState("")
  const [formDate, setFormDate] = useState(toLocalISODate(new Date()))
  const [formNote, setFormNote] = useState("")
  const [formReason, setFormReason] = useState("")
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)

  const monthKey = `${year}-${month}`
  // Tarif du mois affiché (historisé : un changement n'est jamais rétroactif).
  const monthlyFee = feeSettings ? feeForMonth(feeSettings, monthKey) : null
  // Élève en liste d'attente ou inactif : non facturé.
  const statFor = (student, sPayments, sExemptions) =>
    computeStudentMonth(sPayments, sExemptions, monthlyFee || 0, { notBilled: !isBilled(student) })

  useEffect(() => {
    getFeeSettings().then(setFeeSettings)
  }, [])

  // La direction initialise le compteur de reçus de l'année affichée (à partir
  // du plus grand numéro existant) pour que les enseignants puissent encaisser.
  useEffect(() => {
    if (!isAdminLevel) return
    ensureReceiptCounter(year).catch((err) => console.error("Initialisation du compteur de reçus", err))
  }, [isAdminLevel, year])

  useEffect(() => {
    const q = classesQueryFor({ isAdminLevel, uid: user?.uid })
    const unsub = onSnapshot(q, (snap) => {
      setClasses(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !c.deletedAt))
    })
    return unsub
  }, [isAdminLevel, user])

  // Restore last-used class once the class list is loaded, for faster reuse
  useEffect(() => {
    if (classId || classes.length === 0) return
    try {
      const lastClassId = localStorage.getItem("quran_motmar_last_payment_class")
      if (lastClassId && classes.some((c) => c.id === lastClassId)) {
        setClassId(lastClassId)
      }
    } catch (err) {
     console.error("[Payments]", err)
      // stockage local indisponible (navigation privée) : pas de classe mémorisée
    }
  }, [classes]) // eslint-disable-line react-hooks/exhaustive-deps

  const selectClass = (id) => {
    setClassId(id)
    setExpandedId("")
    setSearch("")
    try {
      if (id) localStorage.setItem("quran_motmar_last_payment_class", id)
    } catch (err) {
     console.error("[Payments]", err)
      // stockage local indisponible : sans conséquence
    }
  }

  useEffect(() => {
    // « Tous les élèves » est réservé à la direction.
    if (classId === ALL_CLASSES && !isAdminLevel) { setClassId(""); return }
    if (!classId) { setStudents([]); return }
    const q = classId === ALL_CLASSES
      ? collection(db, "students")
      : query(collection(db, "students"), where("classId", "==", classId))
    const unsub = onSnapshot(q, (snap) => {
      setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => !s.deletedAt))
    })
    return unsub
  }, [classId, isAdminLevel])

  useEffect(() => {
    if (!classId || (classId === ALL_CLASSES && !isAdminLevel)) return
    const q = classId === ALL_CLASSES
      ? query(collection(db, "payments"), where("month", "==", monthKey))
      : query(collection(db, "payments"), where("classId", "==", classId), where("month", "==", monthKey))
    const unsub = onSnapshot(q, (snap) => {
      setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    })
    return unsub
  }, [classId, monthKey, isAdminLevel])

  useEffect(() => {
    if (!classId || (classId === ALL_CLASSES && !isAdminLevel)) return
    const q = classId === ALL_CLASSES
      ? query(collection(db, "exemptions"), where("month", "==", monthKey))
      : query(collection(db, "exemptions"), where("classId", "==", classId), where("month", "==", monthKey))
    const unsub = onSnapshot(q, (snap) => {
      setExemptions(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    })
    return unsub
  }, [classId, monthKey, isAdminLevel])

  const forStudent = (list, studentId) => list.filter((x) => x.studentId === studentId)

  const openForm = (student, mode) => {
    const stat = statFor(student, forStudent(payments, student.id), forStudent(exemptions, student.id))
    setFormStudent(student)
    setFormMode(mode)
    setFormAmount(String(stat.remaining || ""))
    setFormDate(toLocalISODate(new Date()))
    setFormNote("")
    setFormReason("")
    setFormError("")
    setFormOpen(true)
  }

  const recordPayment = async (student, amount, date, note) => {
    // The receipt is tied to the SUBSCRIPTION month being paid (the page's
    // selected year/month), not to the calendar date of the payment itself —
    // this is what makes "même étudiant + même mois = même numéro" hold even
    // for a late payment recorded the following month.
    const cls = classes.find((c) => c.id === (student.classId || classId))
    const { receiptNo } = await getOrCreateReceipt({
      studentId: student.id,
      studentName: student.name,
      classId: student.classId || classId,
      className: cls?.name || student.className || "",
      year,
      month,
      amount,
      isDirection: isAdminLevel,
    })
    await addDoc(collection(db, "payments"), {
      studentId: student.id,
      classId: student.classId || classId,
      month: monthKey,
      amount,
      paidDate: date,
      note: note.trim(),
      mode: "نقداً",
      recordedBy: user.uid,
      receiptNo,
    })
    logActivity("تسجيل دفعة", `${student.name} — ${amount} د.ت — وصل ${receiptNo}`)
    return receiptNo
  }

  const handleQuickPay = async (s, remaining) => {
    if (quickPayingId) return
    if (isOffline()) { notify(OFFLINE_WRITE_MESSAGE, "error"); return }
    if (!(await confirmDialog({ message: `تسجيل دفعة كاملة بقيمة ${remaining} د.ت لـ ${s.name}؟` }))) return
    setQuickPayingId(s.id)
    try {
      await recordPayment(s, remaining, toLocalISODate(new Date()), "")
    } catch (err) {
      notify(paymentErrorMessage(err), "error")
    }
    setQuickPayingId("")
  }

  const handleFormSubmit = async (e) => {
    e.preventDefault()
    setFormError("")
    if (isOffline()) { setFormError(OFFLINE_WRITE_MESSAGE); return }
    const amount = Number(formAmount)
    if (!amount || amount <= 0) {
      setFormError("يرجى إدخال مبلغ صحيح")
      return
    }
    // Trop-perçu bloqué : jamais plus que le reste dû du mois (décision du 5/12/2026).
    const current = statFor(formStudent, forStudent(payments, formStudent.id), forStudent(exemptions, formStudent.id))
    if (formMode === "payment" && amount > current.remaining) {
      setFormError(`المبلغ أكبر من المتبقي لهذا الشهر. المتبقي : ${current.remaining} د.ت`)
      return
    }
    if (formMode === "exemption" && amount > current.payable) {
      setFormError(`مبلغ الإعفاء أكبر من المبلغ المستحق. الحد الأقصى : ${current.payable} د.ت`)
      return
    }
    setSaving(true)
    try {
      if (formMode === "payment") {
        await recordPayment(formStudent, amount, formDate, formNote)
      } else {
        if (!formReason.trim()) {
          setFormError("يرجى إدخال سبب الإعفاء")
          setSaving(false)
          return
        }
        await addDoc(collection(db, "exemptions"), {
          studentId: formStudent.id,
          classId: formStudent.classId || classId,
          month: monthKey,
          amount,
          reason: formReason.trim(),
          note: formNote.trim(),
          date: formDate,
          recordedBy: user.uid,
        })
        logActivity("تسجيل إعفاء", `${formStudent.name} — ${amount} د.ت`)
      }
      setFormOpen(false)
    } catch (err) {
      setFormError(paymentErrorMessage(err))
    }
    setSaving(false)
  }

  const handleDeleteEntry = async (col, entry) => {
    if ((await confirmDialog({ message: "هل تريد حذف هذا السجل؟ سيتم إعادة حساب الوضعية المالية.", danger: true }))) {
      await deleteDoc(doc(db, col, entry.id))
      logActivity(col === "payments" ? "حذف دفعة" : "حذف إعفاء", `${entry.amount} د.ت`)
    }
  }

  // AN-09 : la mention « نسخة مكررة » dépend du nombre d'impressions DE CE
  // PAIEMENT (payments.printCount), pas du reçu du mois : le 1er tirage d'un
  // 2e versement n'est plus marqué comme copie. Le total par reçu reste compté.
  const handlePrintReceipt = async (studentName, className, payment) => {
    const nextCount = (payment.printCount || 0) + 1
    try {
      await updateDoc(doc(db, "payments", payment.id), { printCount: nextCount })
      const [pYear, pMonth] = (payment.month || monthKey).split("-")
      await registerReceiptPrint({ studentId: payment.studentId, year: pYear, month: pMonth })
    } catch (err) {
      console.warn("Compteur d'impression non mis à jour", err?.code || err)
    }
    printReceipt({
      studentName,
      className,
      monthText: monthLabel(payment.month || monthKey),
      amount: payment.amount,
      date: payment.paidDate,
      note: payment.note,
      receiptNo: payment.receiptNo || "—",
      duplicateCount: nextCount,
    })
  }

  const filteredStudents = students.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div>
      <h2 className="page-title">اشتراكات التلاميذ</h2>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-card p-4 mb-6 space-y-3">
        <select
          value={classId}
          onChange={(e) => selectClass(e.target.value)}
          className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
        >
          <option value="">اختر القسم</option>
          {isAdminLevel && <option value={ALL_CLASSES}>كل الطلاب (كل الأقسام)</option>}
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          >
            {MONTHS.map((m) => (
              <option key={m} value={m}>{MONTH_LABELS[m]}</option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-24 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
        </div>
        <div className="flex items-center justify-between">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            قيمة الاشتراك الشهري: {monthlyFee === null ? "..." : `${monthlyFee} د.ت`}
          </p>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1 text-xs dark:bg-gray-700 dark:text-white"
            title="ترتيب سجل الدفعات حسب التاريخ"
          >
            <option value="desc">الأحدث أولاً</option>
            <option value="asc">الأقدم أولاً</option>
          </select>
        </div>
      </div>

      {classId && (
        <>
          <div className="relative mb-3">
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              placeholder="بحث عن طالب..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg pr-9 pl-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
            />
          </div>

          <div className="space-y-2">
            {filteredStudents.map((s) => {
              const sPayments = forStudent(payments, s.id)
              const sExemptions = forStudent(exemptions, s.id)
              const stat = statFor(s, sPayments, sExemptions)
              const expanded = expandedId === s.id
              const sortMul = sortOrder === "desc" ? -1 : 1
              const history = [
                ...sPayments.map((p) => ({ ...p, kind: "payment", d: p.paidDate })),
                ...sExemptions.map((ex) => ({ ...ex, kind: "exemption", d: ex.date })),
              ].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0) * -sortMul)

              return (
                <div key={s.id} className="bg-white dark:bg-gray-800 rounded-2xl shadow-card p-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setExpandedId(expanded ? "" : s.id)}
                      className="flex-1 flex items-center justify-between min-w-0"
                    >
                      <div className="text-right min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                          {s.name}
                          {classId === ALL_CLASSES && s.className && (
                            <span className="text-xs font-normal text-gray-400 dark:text-gray-500"> — {s.className}</span>
                          )}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {stat.paid} / {stat.due} د.ت
                          {stat.exempted > 0 && ` — معفى ${stat.exempted} د.ت`}
                          {stat.remaining > 0 && ` — متبقي ${stat.remaining} د.ت`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-xs px-2 py-1 rounded-lg ${STATUS_STYLES[stat.status]}`}>
                          {STATUS_LABELS[stat.status]}
                        </span>
                        {expanded ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
                      </div>
                    </button>
                    {stat.remaining > 0 && (
                      <button
                        onClick={() => handleQuickPay(s, stat.remaining)}
                        disabled={quickPayingId === s.id}
                        title="دفعة كاملة بضغطة واحدة"
                        className="shrink-0 flex items-center gap-1 bg-emerald-700 text-white rounded-lg px-2.5 py-2 text-xs disabled:opacity-60"
                       aria-label="دفعة كاملة بضغطة واحدة">
                        <Zap size={14} />
                        {quickPayingId === s.id ? "..." : "دفع كامل"}
                      </button>
                    )}
                  </div>

                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700 space-y-3">
                      {history.length > 0 && (
                        <div className="space-y-1">
                          {history.map((h) => (
                            <div key={`${h.kind}_${h.id}`} className="flex items-center justify-between text-xs border-b border-gray-100 dark:border-gray-700 py-1 last:border-0">
                              <span className="text-gray-600 dark:text-gray-300">
                                {h.kind === "payment" ? "دفعة" : "إعفاء"} {h.amount} د.ت — {h.d}
                                {h.kind === "exemption" && h.reason ? ` (${h.reason})` : ""}
                                {h.kind === "payment" && h.receiptNo ? ` — وصل ${h.receiptNo}` : ""}
                              </span>
                              <div className="flex items-center gap-3 shrink-0">
                                {h.kind === "payment" && (
                                  <button
                                    onClick={() => handlePrintReceipt(s.name, s.className, h)}
                                    className="text-emerald-700 dark:text-emerald-400"
                                    title="طباعة وصل الدفع"
                                   aria-label="طباعة وصل الدفع">
                                    <Printer size={14} />
                                  </button>
                                )}
                                {isAdminLevel && (
                                  <button onClick={() => handleDeleteEntry(h.kind === "payment" ? "payments" : "exemptions", h)} aria-label="حذف">
                                    <Trash2 size={14} className="text-red-500" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {stat.remaining > 0 ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => openForm(s, "payment")}
                            className="flex-1 bg-emerald-700 text-white rounded-lg py-1.5 text-xs"
                          >
                            تسجيل دفعة
                          </button>
                          {isAdminLevel && (
                            <button
                              onClick={() => openForm(s, "exemption")}
                              className="flex-1 bg-blue-700 text-white rounded-lg py-1.5 text-xs"
                            >
                              تسجيل إعفاء
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-400 dark:text-gray-500 text-center">لا يوجد مبلغ متبقي لهذا الشهر</p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
            {filteredStudents.length === 0 && (
              <p className="text-gray-400 dark:text-gray-500 text-sm text-center py-6">
                {search ? "لا توجد نتائج" : classId === ALL_CLASSES ? "لا يوجد طلاب بعد" : "لا يوجد طلاب في هذا القسم"}
              </p>
            )}
          </div>
        </>
      )}

      <BottomSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={formStudent ? `${formMode === "payment" ? "تسجيل دفعة" : "تسجيل إعفاء"} — ${formStudent.name}` : ""}
        footer={
          <button
            type="submit"
            form="payment-form"
            disabled={saving}
            className="w-full bg-emerald-700 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-60"
          >
            {saving ? "جارٍ الحفظ..." : "حفظ"}
          </button>
        }
      >
        <form id="payment-form" onSubmit={handleFormSubmit} className="space-y-3">
          <label className="block text-xs text-gray-500 dark:text-gray-400">المبلغ (د.ت)</label>
          <input
            type="number"
            value={formAmount}
            onChange={(e) => setFormAmount(e.target.value)}
            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
          {formMode === "exemption" && (
            <>
              <label className="block text-xs text-gray-500 dark:text-gray-400">سبب الإعفاء</label>
              <input
                value={formReason}
                onChange={(e) => setFormReason(e.target.value)}
                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
              />
            </>
          )}
          <label className="block text-xs text-gray-500 dark:text-gray-400">التاريخ</label>
          <input
            type="date"
            value={formDate}
            onChange={(e) => setFormDate(e.target.value)}
            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
          <label className="block text-xs text-gray-500 dark:text-gray-400">ملاحظة (اختياري)</label>
          <input
            value={formNote}
            onChange={(e) => setFormNote(e.target.value)}
            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
          />
          {formMode === "payment" && (
            <p className="text-xs text-gray-400 dark:text-gray-500">طريقة الدفع: نقداً</p>
          )}
          {formError && <p className="text-red-600 dark:text-red-400 text-xs">{formError}</p>}
        </form>
      </BottomSheet>
    </div>
  )
}
