import { lazy, Suspense } from "react"
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import { AuthProvider, useAuth } from "./context/AuthContext"
import { ThemeProvider } from "./context/ThemeContext"
import Login from "./pages/Login"
import Layout from "./components/Layout"
import ErrorBoundary from "./components/ErrorBoundary"
import UIProvider from "./components/UIProvider"

// Chaque écran est chargé à la demande : le premier chargement ne contient que
// la connexion, la mise en page et l'écran ouvert.
const Dashboard = lazy(() => import("./pages/Dashboard"))
const Teachers = lazy(() => import("./pages/Teachers"))
const Classes = lazy(() => import("./pages/Classes"))
const Students = lazy(() => import("./pages/Students"))
const StudentProfile = lazy(() => import("./pages/StudentProfile"))
const Attendance = lazy(() => import("./pages/Attendance"))
const Payments = lazy(() => import("./pages/Payments"))
const Finance = lazy(() => import("./pages/Finance"))
const Progress = lazy(() => import("./pages/Progress"))
const ClassNotebook = lazy(() => import("./pages/ClassNotebook"))
const ClassesProgress = lazy(() => import("./pages/ClassesProgress"))
const TeachersTracking = lazy(() => import("./pages/TeachersTracking"))
const PedagogicalDashboard = lazy(() => import("./pages/PedagogicalDashboard"))
const Reports = lazy(() => import("./pages/Reports"))
const Messages = lazy(() => import("./pages/Messages"))
const Settings = lazy(() => import("./pages/Settings"))
const Logs = lazy(() => import("./pages/Logs"))
const Trash = lazy(() => import("./pages/Trash"))
const More = lazy(() => import("./pages/More"))

function PageLoading() {
  return <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400" role="status">جارٍ التحميل...</div>
}

function AdminRoute({ children }) {
  const { isAdminLevel } = useAuth()
  return isAdminLevel ? children : <Navigate to="/" />
}

function Home() {
  const { isAdminLevel } = useAuth()
  if (isAdminLevel) return <Navigate to="/dashboard" />
  return <Navigate to="/attendance" />
}

function AppContent() {
  const { user, loading, error, retry } = useAuth()

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">جارٍ التحميل...</div>
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-gray-700 dark:text-gray-200">{error}</p>
        <button onClick={retry} className="bg-emerald-700 text-white rounded-lg px-4 py-2 text-sm">
          إعادة المحاولة
        </button>
      </div>
    )
  }

  if (!user) return <Login />

  return (
    <Layout>
      <ErrorBoundary>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboard" element={<AdminRoute><Dashboard /></AdminRoute>} />
        <Route path="/teachers" element={<AdminRoute><Teachers /></AdminRoute>} />
        <Route path="/classes" element={<AdminRoute><Classes /></AdminRoute>} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/:id" element={<StudentProfile />} />
        <Route path="/reports" element={<AdminRoute><Reports /></AdminRoute>} />
        <Route path="/finance" element={<AdminRoute><Finance /></AdminRoute>} />
        <Route path="/messages" element={<AdminRoute><Messages /></AdminRoute>} />
        <Route path="/settings" element={<AdminRoute><Settings /></AdminRoute>} />
        <Route path="/logs" element={<AdminRoute><Logs /></AdminRoute>} />
        <Route path="/trash" element={<AdminRoute><Trash /></AdminRoute>} />
        <Route path="/more" element={<AdminRoute><More /></AdminRoute>} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/notebook" element={<ClassNotebook />} />
        <Route path="/classes-progress" element={<AdminRoute><ClassesProgress /></AdminRoute>} />
        <Route path="/teachers-tracking" element={<AdminRoute><TeachersTracking /></AdminRoute>} />
        <Route path="/pedagogical-dashboard" element={<PedagogicalDashboard />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </Layout>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <UIProvider>
            <AppContent />
          </UIProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
