import { useEffect, useState } from "react"
import { doc, setDoc, collection, getDocs, Timestamp } from "firebase/firestore"
import { db } from "../firebase"
import { useAuth } from "../context/AuthContext"
import { logActivity } from "../utils/activityLog"
import { getFeeSettings, feeForMonth, withNewFee } from "../utils/finance"
import { currentMonthKey, monthLabel, toLocalISODate } from "../utils/dates"
import { confirmDialog } from "../components/UIProvider"
import {
  BACKUP_COLLECTIONS, buildBackup, validateBackup, encryptBackup, decryptBackup,
  isEncrypted, planRestore, applyRestore, serializeValue,
} from "../utils/backup"

const PROJECT_ID = db.app.options.projectId

// Collections restaurables depuis l'application (vérifié par tests/rules/app-access.test.js).
// Comptes, paiements, exonérations, reçus, compteur, journal et receipt_batches sont
// protégés par les règles : leur restauration se fait avec scripts/restore-firestore.mjs.
const APP_RESTORABLE = ["classes", "students", "attendance", "progress", "classNotebook", "settings"]
const SCRIPT_ONLY = BACKUP_COLLECTIONS.filter((n) => !APP_RESTORABLE.includes(n))

const COLLECTION_LABELS = {
  users: "الفريق", classes: "الأقسام", students: "الطلاب", attendance: "الحضور",
  progress: "التقدم القرآني", classNotebook: "كراس القسم", payments: "الدفعات",
  exemptions: "الإعفاءات", receipts: "الوصولات", activity_logs: "سجل النشاط",
  settings: "الإعدادات", counters: "عدّاد الوصولات", receipt_batches: "دفعات الوصولات القديمة",
}

function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

async function readAllCollections() {
  const collections = {}
  for (const name of BACKUP_COLLECTIONS) {
    const snap = await getDocs(collection(db, name))
    collections[name] = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
  }
  return collections
}

const card = "bg-white dark:bg-gray-800 rounded-2xl shadow-card p-4 mb-4 space-y-3 border-t-4 border-gold-500"
const input = "w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm dark:bg-gray-700 dark:text-white"
const primary = "w-full bg-emerald-700 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-60"

export default function Settings() {
  const { user, name } = useAuth()
  const [feeSettings, setFeeSettings] = useState(null)
  const [fee, setFee] = useState("")
  const [fromMonth, setFromMonth] = useState(currentMonthKey())
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  const [backupPassword, setBackupPassword] = useState("")
  const [backupLoading, setBackupLoading] = useState(false)
  const [backupMessage, setBackupMessage] = useState("")

  const [restoreFile, setRestoreFile] = useState(null)
  const [restorePassword, setRestorePassword] = useState("")
  const [restoreBackup, setRestoreBackup] = useState(null)
  const [validation, setValidation] = useState(null)
  const [plan, setPlan] = useState(null)
  const [mode, setMode] = useState("missing")
  const [confirmWord, setConfirmWord] = useState("")
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [restoreReport, setRestoreReport] = useState(null)
  const [restoreError, setRestoreError] = useState("")

  const loadFee = async () => {
    const s = await getFeeSettings()
    setFeeSettings(s)
    setFee(String(feeForMonth(s, currentMonthKey())))
  }

  useEffect(() => { loadFee() }, [])

  // ---------- Tarif (historisé, jamais rétroactif) ----------
  const handleSave = async (e) => {
    e.preventDefault()
    setMessage("")
    const value = Number(fee)
    if (fee === "" || !Number.isFinite(value) || value < 0) {
      setMessage("يرجى إدخال مبلغ صحيح (0 أو أكثر).")
      return
    }
    if (fromMonth < currentMonthKey() && !(await confirmDialog({ message: `سيُطبَّق المبلغ الجديد ابتداءً من ${monthLabel(fromMonth)} وهو شهر سابق. هل تريد المتابعة؟` }))) return
    setSaving(true)
    try {
      const previous = feeForMonth(feeSettings, fromMonth)
      const next = withNewFee(feeSettings, value, fromMonth)
      await setDoc(doc(db, "settings", "app"), next, { merge: true })
      logActivity("تعديل قيمة الاشتراك الشهري", `${previous} د.ت → ${value} د.ت ابتداءً من ${monthLabel(fromMonth)}`)
      setMessage("تم الحفظ بنجاح")
      await loadFee()
    } catch (err) {
      setMessage(err?.code === "permission-denied" ? "ليست لديك صلاحية تعديل الاشتراك." : "حدث خطأ أثناء الحفظ")
    }
    setSaving(false)
  }

  // ---------- Sauvegarde complète ----------
  const handleBackup = async () => {
    setBackupLoading(true)
    setBackupMessage("")
    try {
      if (backupPassword && backupPassword.length < 8) throw new Error("كلمة السر يجب أن تتكون من 8 أحرف على الأقل.")
      const collections = await readAllCollections()
      const backup = await buildBackup({
        collections,
        projectId: PROJECT_ID,
        createdBy: { uid: user?.uid || "", name: name || "" },
      })
      const check = await validateBackup(JSON.parse(JSON.stringify(backup)))
      if (!check.ok) throw new Error(`فشل التحقق من النسخة : ${check.errors.join(" ")}`)
      const date = toLocalISODate(new Date())
      if (backupPassword) {
        download(`quran-motmar-backup-${date}.encrypted.json`, await encryptBackup(backup, backupPassword))
      } else {
        download(`quran-motmar-backup-${date}.json`, backup)
      }
      const total = Object.values(backup.counts).reduce((a, b) => a + b, 0)
      logActivity("تحميل نسخة احتياطية", `${total} وثيقة${backupPassword ? " (مشفّرة)" : ""}`)
      setBackupMessage(`تم إنشاء النسخة : ${total} وثيقة في ${BACKUP_COLLECTIONS.length} مجموعة، والتحقق منها ناجح.`)
    } catch (err) {
      console.error("Sauvegarde impossible", err)
      setBackupMessage(err?.message?.startsWith("كلمة") || err?.message?.startsWith("فشل") ? err.message : "حدث خطأ أثناء إنشاء النسخة الاحتياطية")
    }
    setBackupLoading(false)
  }

  // ---------- Restauration ----------
  const resetRestore = () => {
    setRestoreBackup(null)
    setValidation(null)
    setPlan(null)
    setRestoreReport(null)
    setRestoreError("")
    setConfirmWord("")
  }

  const handleAnalyse = async () => {
    resetRestore()
    if (!restoreFile) return
    setRestoreBusy(true)
    try {
      let parsed = JSON.parse(await restoreFile.text())
      if (isEncrypted(parsed)) {
        if (!restorePassword) throw new Error("هذا الملف مشفّر : أدخل كلمة السر.")
        parsed = await decryptBackup(parsed, restorePassword)
      }
      const check = await validateBackup(parsed, { expectedProjectId: PROJECT_ID })
      setValidation(check)
      if (!check.ok) return
      setRestoreBackup(parsed)
      // État actuel de la base, pour détecter les doublons et les différences.
      const current = {}
      // Depuis l'application, seules les collections que les règles de sécurité
      // autorisent sont restaurées ; les autres passent par le script (README).
      const names = APP_RESTORABLE.filter((n) => Array.isArray(parsed.collections[n]))
      for (const n of names) {
        const snap = await getDocs(collection(db, n))
        current[n] = new Map(snap.docs.map((d) => [d.id, serializeValue(d.data())]))
      }
      setPlan(planRestore(parsed, current, names))
    } catch (err) {
      setRestoreError(err instanceof SyntaxError ? "الملف ليس ملف JSON صالحًا." : err.message || "تعذّر تحليل الملف")
    } finally {
      setRestoreBusy(false)
    }
  }

  const runRestore = async (dryRun) => {
    if (!plan || !restoreBackup) return
    if (!dryRun && confirmWord.trim() !== "استعادة") {
      setRestoreError('اكتب كلمة "استعادة" للتأكيد قبل الكتابة في قاعدة البيانات.')
      return
    }
    setRestoreError("")
    setRestoreBusy(true)
    try {
      const report = await applyRestore({
        backup: restoreBackup,
        plan,
        mode,
        dryRun,
        makeTimestamp: (s, ns) => new Timestamp(s, ns),
        write: (colName, id, data) => setDoc(doc(db, colName, id), data),
      })
      setRestoreReport({ ...report, dryRun })
      if (!dryRun) {
        logActivity("استعادة نسخة احتياطية", `${report.written} وثيقة مكتوبة، ${report.errors.length} خطأ (${mode === "overwrite" ? "مع الاستبدال" : "الإضافة فقط"})`)
      }
    } catch (err) {
      setRestoreError(err.message || "فشلت الاستعادة")
    }
    setRestoreBusy(false)
  }

  if (!feeSettings) {
    return <div className="text-center py-10 text-gray-500 dark:text-gray-400">جارٍ التحميل...</div>
  }

  const history = feeSettings.feeHistory

  return (
    <div>
      <h2 className="page-title">الإعدادات</h2>

      <div className={card}>
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">قيمة الاشتراك الشهري</p>
        <form onSubmit={handleSave} className="space-y-3">
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            المبلغ (يمكن أن يكون 0)
            <div className="relative mt-1">
              <input type="number" min="0" step="0.5" value={fee} onChange={(e) => setFee(e.target.value)} className={input} />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-500 dark:text-gray-400">د.ت</span>
            </div>
          </label>
          <label className="block text-xs text-gray-600 dark:text-gray-300">
            يُطبَّق ابتداءً من شهر
            <input type="month" value={fromMonth} onChange={(e) => setFromMonth(e.target.value)} className={`${input} mt-1`} />
          </label>
          {message && <p className="text-xs text-emerald-700 dark:text-emerald-400" role="status">{message}</p>}
          <button type="submit" disabled={saving} className={primary}>
            {saving ? "جارٍ الحفظ..." : "حفظ"}
          </button>
        </form>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          الأشهر السابقة تحتفظ بقيمتها القديمة : تغيير المبلغ لا يغيّر الوضعية المالية للأشهر الماضية.
        </p>
        {history.length > 0 && (
          <ul className="text-xs text-gray-600 dark:text-gray-300 space-y-1">
            {[...history].reverse().map((h) => (
              <li key={h.from}>
                {h.from === "0000-01" ? "قبل أول تعديل" : `ابتداءً من ${monthLabel(h.from)}`} : <b>{h.fee} د.ت</b>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={card}>
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">نسخة احتياطية كاملة</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          ملف واحد يحتوي على كل بيانات التطبيق ({BACKUP_COLLECTIONS.length} مجموعة : الفريق، الأقسام، الطلاب، الحضور، التقدم، كراس القسم، الدفعات، الإعفاءات، الوصولات، سجل النشاط، الإعدادات، عدّاد الوصولات)، مع عدد الوثائق وبصمة تحقق.
        </p>
        <label className="block text-xs text-gray-600 dark:text-gray-300">
          كلمة سر للتشفير (اختياري، 8 أحرف على الأقل — يُنصح بها لأن الملف يحتوي على معطيات شخصية ومالية)
          <input type="password" autoComplete="new-password" value={backupPassword} onChange={(e) => setBackupPassword(e.target.value)} className={`${input} mt-1`} />
        </label>
        {backupMessage && <p className="text-xs text-gray-700 dark:text-gray-200" role="status">{backupMessage}</p>}
        <button onClick={handleBackup} disabled={backupLoading} className="w-full bg-gray-700 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-60">
          {backupLoading ? "جارٍ التحضير..." : "تحميل نسخة احتياطية"}
        </button>
        <p className="text-xs text-gray-400 dark:text-gray-500">لا تنسَ كلمة السر : بدونها لا يمكن استعادة الملف المشفّر.</p>
      </div>

      <div className={card}>
        <p className="font-medium text-sm text-gray-900 dark:text-gray-100">استعادة نسخة احتياطية</p>
        <p className="text-xs text-amber-700 dark:text-amber-400">
          يُنصح بتجربة الاستعادة أولاً في مشروع تجريبي. افتراضيًا لا يُستبدل أي معطى موجود، وتبدأ العملية بمحاكاة بدون كتابة.
        </p>
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => { setRestoreFile(e.target.files?.[0] || null); resetRestore() }}
          className="block w-full text-xs text-gray-600 dark:text-gray-300"
          aria-label="ملف النسخة الاحتياطية"
        />
        <input type="password" placeholder="كلمة السر (إن كان الملف مشفّرًا)" value={restorePassword} onChange={(e) => setRestorePassword(e.target.value)} className={input} autoComplete="off" />
        <button onClick={handleAnalyse} disabled={!restoreFile || restoreBusy} className="w-full bg-gray-700 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-60">
          {restoreBusy && !plan ? "جارٍ التحليل..." : "تحليل الملف"}
        </button>

        {restoreError && <p className="text-xs text-red-600 dark:text-red-400" role="alert">{restoreError}</p>}

        {validation && (
          <div className="text-xs space-y-1">
            {validation.errors.map((e) => <p key={e} className="text-red-600 dark:text-red-400">✗ {e}</p>)}
            {validation.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-400">⚠ {w}</p>)}
            {validation.ok && <p className="text-emerald-700 dark:text-emerald-400">✓ الملف سليم{restoreBackup?.createdAt ? ` — أُنشئ في ${restoreBackup.createdAt.slice(0, 16).replace("T", " ")}` : ""}</p>}
          </div>
        )}

        {plan && (
          <>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              من التطبيق تُستعاد : الأقسام، الطلاب، الحضور، التقدم، كراس القسم، الإعدادات. أما {SCRIPT_ONLY.map((n) => COLLECTION_LABELS[n] || n).join("، ")} فمحميّة وتُستعاد بسكربت الاستعادة (انظر README).
            </p>
            <table className="w-full text-xs text-gray-700 dark:text-gray-200">
              <thead>
                <tr className="text-gray-500 dark:text-gray-400">
                  <th className="text-right py-1">المجموعة</th><th>جديدة</th><th>مطابقة</th><th>مختلفة</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(plan).map(([n, p]) => (
                  <tr key={n} className="border-t border-gray-100 dark:border-gray-700">
                    <td className="py-1">{COLLECTION_LABELS[n] || n}</td>
                    <td className="text-center">{p.new.length}</td>
                    <td className="text-center">{p.identical.length}</td>
                    <td className="text-center">{p.different.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <fieldset className="text-xs text-gray-700 dark:text-gray-200 space-y-1">
              <legend className="mb-1">طريقة الاستعادة</legend>
              <label className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === "missing"} onChange={() => setMode("missing")} /> إضافة الوثائق غير الموجودة فقط (موصى به)</label>
              <label className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === "overwrite"} onChange={() => setMode("overwrite")} /> إضافة واستبدال الوثائق المختلفة</label>
            </fieldset>
            <button onClick={() => runRestore(true)} disabled={restoreBusy} className="w-full bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-lg py-2 text-sm font-medium disabled:opacity-60">
              محاكاة بدون كتابة
            </button>
            <input value={confirmWord} onChange={(e) => setConfirmWord(e.target.value)} placeholder='اكتب "استعادة" للتأكيد' className={input} />
            <button onClick={() => runRestore(false)} disabled={restoreBusy} className="w-full bg-red-700 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-60">
              {restoreBusy ? "جارٍ الاستعادة..." : "تنفيذ الاستعادة"}
            </button>
          </>
        )}

        {restoreReport && (
          <div className="text-xs text-gray-700 dark:text-gray-200 space-y-1" role="status">
            <p className="font-medium">{restoreReport.dryRun ? "نتيجة المحاكاة (لم يُكتب شيء)" : "نتيجة الاستعادة"}</p>
            <p>{restoreReport.dryRun ? "سيُكتب" : "كُتب"} : {restoreReport.written} — تُجوهل : {restoreReport.skipped} — أخطاء : {restoreReport.errors.length}</p>
            {restoreReport.errors.slice(0, 10).map((e) => <p key={e} className="text-red-600 dark:text-red-400">{e}</p>)}

          </div>
        )}
      </div>
    </div>
  )
}

