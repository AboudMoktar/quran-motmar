// Identité visuelle : vert émeraude et vert profond, blanc cassé, doré discret,
// anthracite pour le mode sombre. La palette « gray » est remplacée par une
// gamme chaude (clair) → anthracite (sombre) : tous les écrans en profitent.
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
        deep: {
          700: "#064e3b",
          800: "#053b2d",
          900: "#032a20",
        },
        gold: {
          50: "#fbf6e6",
          100: "#f5ead0",
          400: "#d8b74f",
          500: "#c9a227",
          600: "#a8841f",
          700: "#86691a",
        },
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.25rem",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(20, 24, 22, 0.04), 0 1px 3px rgba(20, 24, 22, 0.06)",
        card: "0 1px 2px rgba(20, 24, 22, 0.04), 0 4px 14px rgba(20, 24, 22, 0.06)",
        lift: "0 8px 24px rgba(6, 78, 59, 0.18)",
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
