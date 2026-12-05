import { Plus } from "lucide-react"

export default function FAB({ onClick, label = "إضافة" }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="fixed left-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lift transition hover:bg-emerald-800 active:scale-95"
      style={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <Plus size={26} aria-hidden="true" />
    </button>
  )
}
