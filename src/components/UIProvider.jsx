import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react"

// Boîtes de confirmation et notifications communes, en arabe.
//   const ok = await confirmDialog({ title, message, confirmLabel, danger })
//   notify("تم الحفظ", "success" | "error" | "info" | "warning")
// Utilisables partout (y compris hors composants) une fois UIProvider monté.

const UIContext = createContext(null)
let api = null

export function confirmDialog(options) {
  if (!api) return Promise.resolve(window.confirm(typeof options === "string" ? options : options.message))
  return api.confirm(typeof options === "string" ? { message: options } : options)
}

export function notify(message, type = "info") {
  if (!api) {
    window.alert(message)
    return
  }
  api.notify(message, type)
}

export const useUI = () => useContext(UIContext)

const TOAST_STYLES = {
  success: { icon: CheckCircle2, cls: "bg-emerald-700 text-white" },
  error: { icon: XCircle, cls: "bg-red-700 text-white" },
  warning: { icon: AlertTriangle, cls: "bg-amber-600 text-white" },
  info: { icon: Info, cls: "bg-plum-700 text-white dark:bg-plum-600" },
}

export default function UIProvider({ children }) {
  const [dialog, setDialog] = useState(null)
  const [toasts, setToasts] = useState([])
  const confirmRef = useRef(null)

  const confirm = useCallback((opts) => new Promise((resolve) => setDialog({ ...opts, resolve })), [])
  const notifyFn = useCallback((message, type = "info") => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, message, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === "error" ? 6000 : 3500)
  }, [])

  useEffect(() => {
    api = { confirm, notify: notifyFn }
    return () => { api = null }
  }, [confirm, notifyFn])

  useEffect(() => {
    if (!dialog) return
    confirmRef.current?.focus()
    const onKey = (e) => { if (e.key === "Escape") close(false) }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog])

  const close = (value) => {
    dialog?.resolve(value)
    setDialog(null)
  }

  return (
    <UIContext.Provider value={{ confirm, notify: notifyFn }}>
      {children}

      {dialog && (
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-4" role="presentation">
          <div className="absolute inset-0 bg-black/40" onClick={() => close(false)} />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ui-dialog-title"
            aria-describedby="ui-dialog-message"
            className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 p-5 shadow-lift animate-pop"
          >
            <div className="flex items-start gap-3">
              <span className={`mt-0.5 rounded-full p-2 ${dialog.danger ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"}`}>
                <AlertTriangle size={18} aria-hidden="true" />
              </span>
              <div className="flex-1">
                <h2 id="ui-dialog-title" className="text-base font-bold text-gray-900 dark:text-white">
                  {dialog.title || "تأكيد"}
                </h2>
                <p id="ui-dialog-message" className="mt-1 whitespace-pre-line text-sm text-gray-600 dark:text-gray-300">
                  {dialog.message}
                </p>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button ref={confirmRef} onClick={() => close(true)} className={`flex-1 ${dialog.danger ? "btn-danger" : "btn-primary"}`}>
                {dialog.confirmLabel || "تأكيد"}
              </button>
              <button onClick={() => close(false)} className="btn-secondary flex-1">
                {dialog.cancelLabel || "إلغاء"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="pointer-events-none fixed inset-x-3 top-3 z-[210] flex flex-col items-center gap-2" aria-live="polite" role="status">
        {toasts.map((t) => {
          const { icon: Icon, cls } = TOAST_STYLES[t.type] || TOAST_STYLES.info
          return (
            <div key={t.id} className={`pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl px-4 py-3 text-sm shadow-lift animate-fade-in ${cls}`}>
              <Icon size={18} aria-hidden="true" />
              <span className="flex-1">{t.message}</span>
            </div>
          )
        })}
      </div>
    </UIContext.Provider>
  )
}
