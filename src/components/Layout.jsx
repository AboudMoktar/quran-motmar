import { useAuth } from "../context/AuthContext"
import { useTheme } from "../context/ThemeContext"
import { LOGO_BASE64 } from "../assets/logo"
import { ASSOCIATION_NAME, BRANCH_LABEL } from "../config"
import { Sun, Moon, LogOut } from "lucide-react"
import BottomNav from "./BottomNav"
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
      <header className="sticky top-0 z-40 bg-gradient-to-l from-emerald-700 via-emerald-800 to-deep-800 text-white shadow-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={LOGO_BASE64} alt="شعار الجمعية" className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5 ring-2 ring-gold-400/70" />
            <div className="min-w-0">
              <h1 className="truncate text-[13px] font-bold leading-tight">{ASSOCIATION_NAME}</h1>
              <p className="truncate text-[11px] leading-tight text-emerald-100">{BRANCH_LABEL}</p>
              <p className="truncate text-[11px] leading-tight text-gold-400">
                {name || "غير معروف"} · {ROLE_LABELS[role] || role}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <SyncStatus />
            <button
              onClick={toggleTheme}
              className="rounded-xl bg-white/10 p-2 hover:bg-white/20"
              aria-label={dark ? "الوضع الفاتح" : "الوضع الداكن"}
              title={dark ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <button onClick={handleLogout} className="rounded-xl bg-white/10 p-2 hover:bg-white/20" aria-label="تسجيل الخروج" title="تسجيل الخروج">
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl p-4 animate-fade-in" style={{ paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))" }}>
        {children}
      </main>

      <BottomNav isAdminLevel={isAdminLevel} />
      <CacheWarmup />
      <UpdatePrompt />
    </div>
  )
}
