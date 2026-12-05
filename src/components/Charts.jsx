import { useState } from "react"

// Graphiques légers en SVG (sans bibliothèque), lisibles en clair et en sombre.

// Barres verticales : [{ label, sublabel?, value (0-100 ou null), detail? }]
// - valeur affichée au-dessus de chaque barre, axe gradué 0 / 50 / 100 % ;
// - couleur : vert si ≥ seuil, orange si < seuil, trait gris = pas de saisie ;
// - toucher une barre affiche son détail sous le graphique (pas de survol sur téléphone).
export function BarChart({ data, max = 100, unit = "%", height = 150, threshold = 70, ariaLabel, emptyLabel = "بدون تسجيل" }) {
  const [selected, setSelected] = useState(null)
  const n = data.length || 1
  const axisW = 30
  const w = 340
  const top = 16
  const plotW = w - axisW
  const gap = 5
  const barW = (plotW - gap * (n - 1)) / n
  const y = (v) => top + height - (v / max) * height
  const sel = selected === null ? null : data[selected]
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${w} ${top + height + 34}`} className="w-full" role="img" aria-label={ariaLabel} direction="ltr" style={{ direction: "ltr" }}>
        {[0, 50, 100].map((t) => (
          <g key={t}>
            <line x1="0" x2={plotW} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-gray-300 dark:stroke-gray-600" : "stroke-gray-200 dark:stroke-gray-700"} strokeDasharray={t === 0 ? undefined : "3 3"} />
            <text x={w - 2} y={y(t) + 3} textAnchor="end" fontSize="9" className="fill-gray-400 dark:fill-gray-500">{t}{unit}</text>
          </g>
        ))}
        <line x1="0" x2={plotW} y1={y(threshold)} y2={y(threshold)} className="stroke-amber-400" strokeDasharray="2 4" />
        {data.map((d, i) => {
          const v = d.value === null || d.value === undefined ? null : Math.max(0, Math.min(max, d.value))
          // RTL : la première valeur (la plus ancienne) à droite
          const x = plotW - (i + 1) * barW - i * gap
          const low = v !== null && v < threshold
          const active = selected === i
          return (
            <g key={i} onClick={() => setSelected(active ? null : i)} style={{ cursor: "pointer" }}>
              <title>{d.detail || `${d.label} : ${v === null ? emptyLabel : `${v}${unit}`}`}</title>
              <rect x={x - gap / 2} y={top} width={barW + gap} height={height + 30} fill="transparent" />
              {v === null ? (
                <rect x={x} y={y(0) - 2} width={barW} height="2" rx="1" className="fill-gray-300 dark:fill-gray-600" />
              ) : (
                <>
                  <rect x={x} y={y(v)} width={barW} height={Math.max(2, y(0) - y(v))} rx="3"
                    className={`${low ? "fill-amber-500" : "fill-emerald-600 dark:fill-emerald-500"} ${active ? "opacity-100" : selected === null ? "opacity-100" : "opacity-50"}`} />
                  <text x={x + barW / 2} y={y(v) - 4} textAnchor="middle" fontSize="8.5" fontWeight="700" className={low ? "fill-amber-700 dark:fill-amber-400" : "fill-emerald-800 dark:fill-emerald-300"}>
                    {v}
                  </text>
                </>
              )}
              <text x={x + barW / 2} y={top + height + 13} textAnchor="middle" fontSize="9" fontWeight={active ? "700" : "400"} className="fill-gray-600 dark:fill-gray-300">{d.label}</text>
              {d.sublabel && <text x={x + barW / 2} y={top + height + 25} textAnchor="middle" fontSize="7.5" className="fill-gray-400 dark:fill-gray-500">{d.sublabel}</text>}
            </g>
          )
        })}
      </svg>
      <figcaption className="mt-2 space-y-1.5 text-xs text-gray-600 dark:text-gray-300">
        <p className={`min-h-[1.25rem] rounded-lg px-2 py-1 ${sel ? "bg-gray-50 dark:bg-gray-700/50" : ""}`} aria-live="polite">
          {sel ? (sel.detail || `${sel.label} : ${sel.value === null ? emptyLabel : `${sel.value}${unit}`}`) : "اضغط على عمود لعرض التفاصيل."}
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
          <li className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" aria-hidden="true" /> {threshold}{unit} فأكثر</li>
          <li className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden="true" /> أقل من {threshold}{unit}</li>
          <li className="flex items-center gap-1"><span className="inline-block h-0.5 w-3 bg-gray-300 dark:bg-gray-600" aria-hidden="true" /> {emptyLabel}</li>
        </ul>
      </figcaption>
    </figure>
  )
}

// Barre empilée horizontale : [{ label, value, className }]
export function StackedBar({ parts, ariaLabel }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700" role="img" aria-label={ariaLabel}>
        {total > 0 && parts.map((p) => (
          p.value > 0 && <div key={p.label} className={p.className} style={{ width: `${(p.value / total) * 100}%` }} title={`${p.label} : ${p.value}`} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${p.className}`} aria-hidden="true" />
            {p.label} <b className="text-gray-900 dark:text-white">{p.value}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Carte indicateur
export function Kpi({ label, value, hint, tone = "default", icon: Icon }) {
  const tones = {
    default: "text-gray-900 dark:text-white",
    good: "text-emerald-700 dark:text-emerald-400",
    warn: "text-amber-600 dark:text-amber-400",
    bad: "text-red-600 dark:text-red-400",
    gold: "text-gold-700 dark:text-gold-400",
  }
  return (
    <div className="rounded-2xl bg-white p-3.5 shadow-card dark:bg-gray-800">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
        {Icon && <Icon size={16} className="text-gray-300 dark:text-gray-600" aria-hidden="true" />}
      </div>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">{hint}</p>}
    </div>
  )
}
