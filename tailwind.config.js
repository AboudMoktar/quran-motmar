// Identité visuelle dérivée du logo officiel (vert d'eau #6EABA6, prune #5D4B5C) :
// « emerald » = vert émeraude institutionnel accordé au logo, « deep » = vert
// profond, « gold » = or doux, « plum » = prune du logo, « gray » = gamme chaude
// (blanc cassé) → anthracite (mode sombre). Les écrans utilisent ces noms : la
// palette entière se règle ici.
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Tajawal", "system-ui", "sans-serif"],
      },
      colors: {
        gray: {
          50: "#f8f7f4",
          100: "#f1efea",
          200: "#e4e1da",
          300: "#cfcbc2",
          400: "#9d9a93",
          500: "#75736d",
          600: "#57565a",
          700: "#3a3c41",
          800: "#26292e",
          900: "#1b1d21",
          950: "#131417",
        },
        emerald: {
          50: "#eff8f6",
          100: "#d7eeea",
          200: "#b0ddd6",
          300: "#82c4bb",
          400: "#6eaba6",
          500: "#3f8f86",
          600: "#2a776f",
          700: "#1f645d",
          800: "#1a524c",
          900: "#163f3b",
          950: "#0c2724",
        },
        deep: {
          700: "#174944",
          800: "#12403b",
          900: "#0b2b28",
        },
        gold: {
          50: "#fbf7ec",
          100: "#f4ead2",
          400: "#d6b65c",
          500: "#c4a04a",
          600: "#a7843a",
          700: "#866a2f",
        },
        plum: {
          50: "#f6f3f6",
          100: "#ebe5ea",
          400: "#8a7688",
          600: "#6a5768",
          700: "#5d4b5c",
          800: "#4a3b49",
        },
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.25rem",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(20, 24, 22, 0.04), 0 1px 3px rgba(20, 24, 22, 0.06)",
        card: "0 1px 2px rgba(20, 24, 22, 0.04), 0 4px 14px rgba(20, 24, 22, 0.06)",
        lift: "0 10px 30px rgba(18, 64, 59, 0.18)",
      },
      keyframes: {
        slideUp: {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pop: {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
      },
      animation: {
        "slide-up": "slideUp 0.25s ease-out",
        "fade-in": "fadeIn 0.2s ease-out",
        pop: "pop 0.15s ease-out",
      },
    },
  },
  plugins: [],
}
