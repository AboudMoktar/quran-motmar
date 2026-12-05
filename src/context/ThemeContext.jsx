import { createContext, useContext, useEffect, useState } from "react"

const ThemeContext = createContext(null)
const KEY = "theme"

function initialDark() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return saved === "dark"
  } catch {
    // stockage indisponible : préférence du système
  }
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches
}

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(initialDark)

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark)
    document.documentElement.style.colorScheme = dark ? "dark" : "light"
    try {
      localStorage.setItem(KEY, dark ? "dark" : "light")
    } catch {
      // le thème ne sera simplement pas mémorisé
    }
  }, [dark])

  const toggleTheme = () => setDark((d) => !d)

  return <ThemeContext.Provider value={{ dark, toggleTheme }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
