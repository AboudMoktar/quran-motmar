import { Link } from "react-router-dom"
import { ChevronLeft, LayoutGrid } from "lucide-react"
import { MORE_GROUPS } from "../components/navigation"
import { PageHeader } from "../components/ui"

export default function More() {
  return (
    <div className="space-y-6">
      <PageHeader title="المزيد" subtitle="كل وحدات التطبيق مرتبة حسب المجال" icon={LayoutGrid} />
      {MORE_GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3 className="mb-2 px-1 text-xs font-bold text-gold-700 dark:text-gold-400">{group.title}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <Link key={item.to} to={item.to}
                  className="group flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-card transition hover:border-emerald-200 hover:shadow-lift dark:border-gray-700/60 dark:bg-gray-800 dark:hover:border-emerald-800">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-900 dark:text-gray-100">{item.label}</span>
                    <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{item.hint}</span>
                  </span>
                  <ChevronLeft size={18} className="text-gray-300 transition group-hover:-translate-x-0.5 group-hover:text-emerald-600 dark:text-gray-600" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
