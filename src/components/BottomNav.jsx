import { Link, useLocation } from "react-router-dom"
import { LayoutDashboard, Users, CalendarCheck, BookOpen, ClipboardList, MoreHorizontal, Wallet } from "lucide-react"

const ADMIN_TABS = [
  { to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { to: "/students", label: "الطلاب", icon: Users },
  { to: "/attendance", label: "الحضور", icon: CalendarCheck },
  { to: "/classes", label: "الأقسام", icon: BookOpen },
  { to: "/more", label: "المزيد", icon: MoreHorizontal },
]

const TEACHER_TABS = [
  { to: "/attendance", label: "الحضور", icon: CalendarCheck },
  { to: "/students", label: "الطلاب", icon: Users },
  { to: "/notebook", label: "كراس القسم", icon: ClipboardList },
  { to: "/progress", label: "التقدم", icon: BookOpen },
  { to: "/payments", label: "الاشتراكات", icon: Wallet },
]

const MORE_PATHS = ["/teachers", "/reports", "/payments", "/progress", "/notebook", "/classes-progress", "/teachers-tracking", "/pedagogical-dashboard", "/more", "/finance", "/messages", "/settings", "/logs", "/trash"]

export default function BottomNav({ isAdminLevel }) {
  const location = useLocation()
  const tabs = isAdminLevel ? ADMIN_TABS : TEACHER_TABS

  const isActive = (to) => {
    if (to === "/more") return MORE_PATHS.includes(location.pathname)
    if (to === "/students") return location.pathname.startsWith("/students")
    return location.pathname === to
  }

  return (
    // paddingBottom = safe-area : sur Android 15 (ex. Samsung A14) l'app peut être
    // dessinée sous la barre de navigation du système.
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-gray-200 bg-white/95 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex max-w-3xl">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = isActive(tab.to)
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? "page" : undefined}
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-2"
            >
              <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-emerald-100 dark:bg-emerald-900/50" : ""}`}>
                <Icon
                  size={21}
                  aria-hidden="true"
                  className={active ? "text-emerald-700 dark:text-emerald-300" : "text-gray-400 dark:text-gray-500"}
                  strokeWidth={active ? 2.4 : 2}
                />
              </span>
              <span className={`text-[11px] ${active ? "font-bold text-emerald-800 dark:text-emerald-300" : "text-gray-500 dark:text-gray-400"}`}>
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
