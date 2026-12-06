import { Link, useLocation } from "react-router-dom"
import { LOGO_URL } from "../assets/logo"
import { ADMIN_TABS, TEACHER_TABS, MORE_GROUPS } from "./navigation"
import { isTabActive } from "./BottomNav"

function NavItem({ item, pathname }) {
  const Icon = item.icon
  const active = item.to === "/more" ? false : isTabActive(item.to, pathname)
  return (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
        active
          ? "bg-emerald-50 font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
          : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
      }`}
    >
      <Icon size={18} aria-hidden="true" className={active ? "text-emerald-700 dark:text-emerald-300" : "text-gray-400"} />
      {item.label}
    </Link>
  )
}

// Barre latérale (tablette en paysage et ordinateur) : toute la navigation
// visible d'un coup d'œil, regroupée comme l'écran « المزيد ».
export default function Sidebar({ isAdminLevel }) {
  const { pathname } = useLocation()
  const main = (isAdminLevel ? ADMIN_TABS : TEACHER_TABS).filter((t) => t.to !== "/more")
  const mainPaths = new Set(main.map((m) => m.to))
  return (
    <aside className="fixed inset-y-0 right-0 z-40 hidden w-64 flex-col border-l border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 lg:flex" aria-label="القائمة الجانبية">
      <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <img src={LOGO_URL} alt="شعار الرابطة الوطنية للقرآن الكريم — الفرع المحلي بمعتمر" className="h-14 w-14 rounded-2xl bg-white object-contain p-1 ring-1 ring-gray-200" />
        <div className="min-w-0">
          <p className="text-sm font-bold leading-tight text-plum-700 dark:text-white">الرابطة الوطنية للقرآن الكريم</p>
          <p className="text-xs text-emerald-700 dark:text-emerald-300">الفرع المحلي بمعتمر</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          {main.map((item) => <NavItem key={item.to} item={item} pathname={pathname} />)}
        </div>
        {isAdminLevel && MORE_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-[11px] font-bold text-gold-700 dark:text-gold-400">{group.title}</p>
            <div className="space-y-1">
              {group.items.filter((i) => !mainPaths.has(i.to)).map((item) => <NavItem key={item.to} item={item} pathname={pathname} />)}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}
