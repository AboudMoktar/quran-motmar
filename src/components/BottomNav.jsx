import { Link, useLocation } from "react-router-dom"
import { ADMIN_TABS, TEACHER_TABS, MORE_PATHS } from "./navigation"

export function isTabActive(to, pathname) {
  if (to === "/more") return MORE_PATHS.includes(pathname)
  if (to === "/students") return pathname.startsWith("/students")
  return pathname === to
}

// Barre d'onglets du bas (téléphone). Masquée à partir de la tablette en
// paysage (lg), où la barre latérale prend le relais.
export default function BottomNav({ isAdminLevel }) {
  const { pathname } = useLocation()
  const tabs = isAdminLevel ? ADMIN_TABS : TEACHER_TABS

  return (
    // paddingBottom = safe-area : Android 15 (ex. Samsung A14) peut dessiner
    // l'application sous la barre de navigation du système.
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-gray-200/80 bg-white/95 backdrop-blur-md dark:border-gray-800 dark:bg-gray-900/95 lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex max-w-3xl">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = isTabActive(tab.to, pathname)
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? "page" : undefined}
              className="flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 py-1.5"
            >
              <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? "bg-emerald-100 dark:bg-emerald-900/50" : ""}`}>
                <Icon size={21} aria-hidden="true" strokeWidth={active ? 2.4 : 1.9}
                  className={active ? "text-emerald-700 dark:text-emerald-300" : "text-gray-400 dark:text-gray-500"} />
              </span>
              <span className={`text-[11px] leading-none ${active ? "font-bold text-emerald-800 dark:text-emerald-300" : "text-gray-500 dark:text-gray-400"}`}>
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
