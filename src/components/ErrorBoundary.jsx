import { Component } from "react"
import { isChunkLoadError } from "../utils/errors"

// Attrape toute erreur d'affichage : au lieu d'un écran blanc, un message en
// arabe avec un bouton pour réessayer ou recharger l'application.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error("Erreur d'affichage", error, info?.componentStack)
  }

  reset = () => this.setState({ error: null })

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const outdated = isChunkLoadError(error)
    return (
      <div role="alert" className="min-h-[50vh] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-base font-bold text-gray-900 dark:text-white">
          {outdated ? "يتوفر إصدار جديد من التطبيق" : "حدث خطأ أثناء عرض هذه الصفحة"}
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {outdated ? "أعد تحميل التطبيق للحصول على آخر نسخة." : "يمكنك إعادة المحاولة. إن تكرر الخطأ، أعد تحميل التطبيق."}
        </p>
        <div className="flex gap-2">
          {!outdated && (
            <button onClick={this.reset} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white">
              إعادة المحاولة
            </button>
          )}
          <button onClick={() => window.location.reload()} className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm text-gray-700 dark:text-gray-200">
            إعادة تحميل التطبيق
          </button>
        </div>
      </div>
    )
  }
}
