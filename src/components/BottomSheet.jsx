import { useEffect, useState } from "react"
import { X } from "lucide-react"

function useViewportHeight() {
  const [height, setHeight] = useState(
    typeof window !== "undefined" ? window.innerHeight : 800
  )

  useEffect(() => {
    const update = () => {
      const vv = window.visualViewport
      setHeight(vv ? vv.height : window.innerHeight)
    }
    update()
    window.visualViewport?.addEventListener("resize", update)
    window.addEventListener("resize", update)
    return () => {
      window.visualViewport?.removeEventListener("resize", update)
      window.removeEventListener("resize", update)
    }
  }, [])

  return height
}

export default function BottomSheet({ open, onClose, title, footer, children }) {
  const viewportHeight = useViewportHeight()

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === "Escape") onClose?.() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      <div onClick={onClose} className="absolute inset-0 bg-black/40 animate-fade-in" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex w-full max-w-3xl flex-col rounded-t-3xl bg-white shadow-lift animate-slide-up dark:bg-gray-800"
        style={{ maxHeight: Math.round(viewportHeight * 0.85) + "px" }}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-700">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="rounded-xl p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700" aria-label="إغلاق">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-gray-100 bg-white p-4 dark:border-gray-700 dark:bg-gray-800" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
