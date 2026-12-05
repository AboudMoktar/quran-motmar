// Graphiques légers en SVG (sans bibliothèque), lisibles en clair et en sombre.

// Barres verticales : [{ label, value (0-100 ou null), title }]
export function BarChart({ data, max = 100, unit = "%", height = 140, ariaLabel }) {
  const n = data.length || 1
  const w = 320
  const gap = 6
  const barW = (w - gap * (n - 1)) / n
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${w} ${height + 22}`} className="w-full" role="img" aria-label={ariaLabel}>
        {[0.5, 1].map((t) => (
          <line key={t} x1="0" x2={w} y1={height - height * t} y2={height - height * t} className="stroke-gray-200 dark:stroke-gray-700" strokeDasharray="3 3" />
        ))}
        {data.map((d, i) => {
          const v = d.value === null || d.value === undefined ? null : Math.max(0, Math.min(max, d.value))
          const h = v === null ? 0 : (v / max) * height
          // RTL : la première valeur à droite
          const x = w - (i + 1) * barW - i * gap
          const low = v !== null && v < 70
          return (
            <g key={i}>
              <title>{d.title || `${d.label} : ${v === null ? "—" : `${v}${unit}`}`}</title>
              {v === null ? (
                <rect x={x} y={height - 2} width={barW} height="2" rx="1" className="fill-gray-200 dark:fill-gray-700" />
              ) : (
                <rect x={x} y={height - h} width={barW} height={h} rx="3" className={low ? "fill-amber-500" : "fill-emerald-600 dark:fill-emerald-500"} />
              )}
              <text x={x + barW / 2} y={height + 15} textAnchor="middle" className="fill-gray-500 dark:fill-gray-400" fontSize="9">
                {d.label}
              </text>
            </g>
          )
        })}
      </svg>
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
