import { useState } from "react"
import { signInWithEmailAndPassword } from "firebase/auth"
import { Eye, EyeOff, User, Lock } from "lucide-react"
import { LOGO_URL } from "../assets/logo"
import { auth, LOGIN_DOMAIN } from "../firebase"
import { consumeBlockedReason } from "../context/AuthContext"
import { ASSOCIATION_NAME, BRANCH_LABEL } from "../config"

export default function Login() {
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(() => consumeBlockedReason() || "")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const value = identifier.trim().toLowerCase()
      const email = value.includes("@") ? value : `${value}@${LOGIN_DOMAIN}`
      await signInWithEmailAndPassword(auth, email, password)
    } catch (err) {
      const network = err?.code === "auth/network-request-failed"
      setError(network ? "لا يوجد اتصال بالإنترنت. أعد المحاولة بعد الاتصال." : "اسم المستخدم أو كلمة المرور غير صحيحة")
    }
    setLoading(false)
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gray-50 p-4 dark:bg-gray-950">
      {/* Fond sobre : bandeau vert profond en haut, sans dégradé chargé */}
      <div className="absolute inset-x-0 top-0 h-72 bg-emerald-800 dark:bg-deep-900" aria-hidden="true" />
      <div className="relative w-full max-w-sm animate-slide-up">
        <div className="mb-5 flex flex-col items-center text-center">
          <img src={LOGO_URL} alt={`شعار ${ASSOCIATION_NAME} — ${BRANCH_LABEL}`}
            className="h-32 w-32 rounded-[2rem] bg-white object-contain p-2 shadow-lift ring-4 ring-white/20" />
          <h1 className="mt-4 text-xl font-bold text-white">{ASSOCIATION_NAME}</h1>
          <p className="mt-1 text-sm text-gold-400">{BRANCH_LABEL}</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-3xl border border-gray-100 bg-white p-6 shadow-lift dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-1 text-lg font-bold text-gray-900 dark:text-white">تسجيل الدخول</h2>
          <p className="mb-5 text-xs text-gray-500 dark:text-gray-400">أدخل اسم المستخدم وكلمة المرور الخاصة بك</p>

          <label htmlFor="login-id" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">اسم المستخدم</label>
          <div className="relative mb-4">
            <User size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input id="login-id" type="text" autoComplete="username" autoCapitalize="none" value={identifier}
              onChange={(e) => setIdentifier(e.target.value)} required
              className="field min-h-[48px] pr-10" />
          </div>

          <label htmlFor="login-pw" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">كلمة المرور</label>
          <div className="relative mb-4">
            <Lock size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input id="login-pw" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required
              className="field min-h-[48px] pl-11 pr-10" />
            <button type="button" onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-400 hover:text-emerald-700">
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}

          <button type="submit" disabled={loading} className="btn-primary min-h-[48px] w-full text-base">
            {loading ? "جارٍ الدخول..." : "دخول"}
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-gray-400">تطبيق التسيير الداخلي للفرع</p>
      </div>
    </div>
  )
}
