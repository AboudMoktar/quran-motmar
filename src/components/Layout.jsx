import { useAuth } from "../context/AuthContext"
import { useTheme } from "../context/ThemeContext"
import { LOGO_URL } from "../assets/logo"
import { Sun, Moon, LogOut } from "lucide-react"
import BottomNav from "./BottomNav"
import Sidebar from "./Sidebar"
import SyncStatus from "./SyncStatus"
import CacheWarmup from "./CacheWarmup"
import UpdatePrompt from "./UpdatePrompt"
import { confirmDialog } from "./UIProvider"

const ROLE_LABELS = { admin: "مدير", staff: "إداري", teacher: "معلم" }

export default function Layout({ children }) {
  const { role, name, logout, isAdminLevel } = useAuth()
  const { dark, toggleTheme } = useTheme()

  const handleLogout = async () => {
    if (await confirmDialog({ title: "تسجيل الخروج", message: "هل تريد تسجيل الخروج من التطبيق؟", confirmLabel: "خروج" })) logout()
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <Sidebar isAdminLevel={isAdminLevel} />

      <div className="lg:pr-64">
        {/* En-tête compact : logo officiel sur pastille blanche, identité, actions */}
        <header className="sticky top-0 z-30 bg-emerald-800 text-white shadow-sm dark:bg-deep-900 lg:bg-white/90 lg:text-gray-900 lg:shadow-none lg:backdrop-blur lg:dark:bg-gray-900/90 lg:dark:text-white lg:border-b lg:border-gray-200 lg:dark:border-gray-800">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img src={LOGO_URL} alt="شعار الجمعية" className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain p-0.5 shadow-sm lg:hidden" />
              <div className="min-w-0">
                <h1 className="truncate text-[13px] font-bold leading-tight lg:hidden">الرابطة الوطنية للقرآن الكريم</h1>
                <p className="truncate text-[11px] leading-tight text-emerald-100 lg:hidden">الفرع المحلي بمعتمر</p>
                <p className="truncate text-[11px] leading-tight text-gold-400 lg:text-sm lg:text-gray-600 lg:dark:text-gray-300">
                  {name || "غير معروف"} · {ROLE_LABELS[role] || role}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <SyncStatus />
              <button onClick={toggleTheme} className="rounded-xl p-2.5 hover:bg-white/15 lg:hover:bg-gray-100 lg:dark:hover:bg-gray-800"
                aria-label={dark ? "الوضع الفاتح" : "الوضع الداكن"} title={dark ? "الوضع الفاتح" : "الوضع الداكن"}>
                {dark ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
              </button>
              <button onClick={handleLogout} className="rounded-xl p-2.5 hover:bg-white/15 lg:hover:bg-gray-100 lg:dark:hover:bg-gray-800" aria-label="تسجيل الخروج" title="تسجيل الخروج">
                <LogOut size={19} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pt-5 animate-fade-in lg:px-8 lg:pb-10" style={{ paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))" }}>
          {children}
        </main>
      </div>

      <BottomNav isAdminLevel={isAdminLevel} />
      <CacheWarmup />
      <UpdatePrompt />
    </div>
  )
}
