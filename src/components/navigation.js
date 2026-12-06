// Navigation de l'application : source unique pour la barre d'onglets (mobile),
// la barre latérale (tablette/ordinateur) et l'écran « المزيد ».
import {
  LayoutDashboard, Users, CalendarCheck, BookOpen, ClipboardList, MoreHorizontal, Wallet,
  FileBarChart, TrendingUp, BookMarked, LineChart, UserCheck, MessageCircle,
  Settings as SettingsIcon, History, Trash2, School,
} from "lucide-react"

export const ADMIN_TABS = [
  { to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { to: "/students", label: "الطلاب", icon: Users },
  { to: "/attendance", label: "الحضور", icon: CalendarCheck },
  { to: "/classes", label: "الأقسام", icon: School },
  { to: "/more", label: "المزيد", icon: MoreHorizontal },
]

export const TEACHER_TABS = [
  { to: "/attendance", label: "الحضور", icon: CalendarCheck },
  { to: "/students", label: "الطلاب", icon: Users },
  { to: "/notebook", label: "كراس القسم", icon: ClipboardList },
  { to: "/progress", label: "التقدم", icon: BookOpen },
  { to: "/payments", label: "الاشتراكات", icon: Wallet },
]

// Modules secondaires de la direction, regroupés par domaine.
export const MORE_GROUPS = [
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
      { to: "/trash", label: "المحذوفات", hint: "الاستعادة والأرشيف", icon: Trash2 },
      { to: "/settings", label: "الإعدادات", hint: "الاشتراك والنسخ الاحتياطي", icon: SettingsIcon },
    ],
  },
]

export const MORE_PATHS = ["/more", ...MORE_GROUPS.flatMap((g) => g.items.map((i) => i.to))]
