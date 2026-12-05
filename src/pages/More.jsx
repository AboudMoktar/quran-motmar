import { Link } from "react-router-dom"
import {
  Users, FileBarChart, Wallet, TrendingUp, BookMarked, ClipboardList, LineChart, UserCheck,
  LayoutDashboard, MessageCircle, Settings as SettingsIcon, History, Trash2, ChevronLeft,
} from "lucide-react"

// Modules secondaires regroupés par domaine (direction uniquement : la route est réservée).
const GROUPS = [
  {
    title: "المتابعة البيداغوجية",
    items: [
      { to: "/notebook", label: "كراس القسم", hint: "الحصص والدروس اليومية", icon: ClipboardList },
      { to: "/progress", label: "التقدم القرآني", hint: "الحفظ والتجويد لكل طالب", icon: BookMarked },
      { to: "/pedagogical-dashboard", label: "المتابعة البيداغوجية", hint: "نظرة شاملة وتصدير", icon: LayoutDashboard },
      { to: "/classes-progress", label: "تطور الأقسام", hint: "سجل الدروس لكل قسم", icon: LineChart },
      { to: "/teachers-tracking", label: "متابعة الأساتذة", hint: "نشاط كل أستاذ", icon: UserCheck },
    ],
  },
  {
    title: "المالية",
    items: [
      { to: "/payments", label: "الاشتراكات", hint: "الدفعات والإعفاءات والوصولات", icon: Wallet },
      { to: "/finance", label: "الوضعية المالية", hint: "المستحق والمدفوع والمتبقي", icon: TrendingUp },
    ],
  },
  {
    title: "التواصل والتقارير",
    items: [
      { to: "/messages", label: "الرسائل", hint: "تذكير الأولياء والأساتذة", icon: MessageCircle },
      { to: "/reports", label: "التقارير", hint: "القوائم والسجلات والطباعة", icon: FileBarChart },
    ],
  },
  {
    title: "الإدارة",
    items: [
      { to: "/teachers", label: "الفريق", hint: "الأساتذة والإداريون", icon: Users },
      { to: "/logs", label: "سجل النشاط", hint: "كل العمليات المسجلة", icon: History },
      { to: "/trash", label: "المحذوفات", hint: "الاستعادة والحذف النهائي", icon: Trash2 },
      { to: "/settings", label: "الإعدادات", hint: "الاشتراك والنسخ الاحتياطي", icon: SettingsIcon },
    ],
  },
]

export default function More() {
  return (
    <div className="space-y-5">
      <h2 className="page-title">المزيد</h2>
      {GROUPS.map((group) => (
        <section key={group.title} aria-labelledby={`grp-${group.title}`}>
          <h3 id={`grp-${group.title}`} className="mb-2 px-1 text-xs font-bold text-gold-700 dark:text-gold-400">{group.title}</h3>
          <div className="overflow-hidden rounded-2xl bg-white shadow-card dark:bg-gray-800">
            {group.items.map((item, i) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 px-4 py-3.5 transition hover:bg-gray-50 dark:hover:bg-gray-700/50 ${i > 0 ? "border-t border-gray-100 dark:border-gray-700" : ""}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">{item.label}</span>
                    <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{item.hint}</span>
                  </span>
                  <ChevronLeft size={18} className="text-gray-300 dark:text-gray-600" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
