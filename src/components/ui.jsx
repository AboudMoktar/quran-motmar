// Composants d'interface communs (système de design).
import { Search, Inbox, Loader2 } from "lucide-react"

export function PageHeader({ title, subtitle, icon: Icon, actions }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-900">
            <Icon size={22} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-gray-900 dark:text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = "", as: Tag = "section" }) {
  return (
    <Tag className={`card ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h3 className="section-title mb-0">{title}</h3>}
          {actions}
        </div>
      )}
      {children}
    </Tag>
  )
}

export function LoadingState({ label = "جارٍ التحميل..." }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-sm text-gray-500 dark:text-gray-400" role="status">
      <Loader2 size={28} className="animate-spin text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      {label}
    </div>
  )
}

export function EmptyState({ title, hint, icon: Icon = Inbox, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-200 px-6 py-10 text-center dark:border-gray-700">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500">
        <Icon size={24} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{title}</p>
      {hint && <p className="text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      {action}
    </div>
  )
}

export function SearchField({ value, onChange, placeholder = "بحث..." }) {
  return (
    <label className="relative block">
      <span className="sr-only">{placeholder}</span>
      <Search size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
      <input type="search" value={value} onChange={onChange} placeholder={placeholder} className="field pr-10" />
    </label>
  )
}

const BADGE_TONES = {
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-800",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:ring-amber-800",
  red: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/40 dark:text-red-300 dark:ring-red-800",
  blue: "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:ring-sky-800",
  gray: "bg-gray-100 text-gray-600 ring-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:ring-gray-600",
  gold: "bg-gold-50 text-gold-700 ring-gold-100 dark:bg-gold-700/20 dark:text-gold-400 dark:ring-gold-700/40",
}

export function Badge({ tone = "gray", children }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${BADGE_TONES[tone]}`}>{children}</span>
}
