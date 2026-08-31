"use client"

type FrontierPoint = {
  expected_return: number
  volatility: number
}

type FrontierChartProps = {
  points: FrontierPoint[]
}

export function FrontierChart({ points }: FrontierChartProps) {
  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/20 p-6 text-sm text-white/60">
        No efficient frontier points available yet.
      </div>
    )
  }

  const width = 680
  const height = 260
  const pad = 30

  const minX = Math.min(...points.map((p) => p.volatility))
  const maxX = Math.max(...points.map((p) => p.volatility))
  const minY = Math.min(...points.map((p) => p.expected_return))
  const maxY = Math.max(...points.map((p) => p.expected_return))

  const xr = maxX - minX || 1
  const yr = maxY - minY || 1

  const plot = points.map((p) => {
    const x = pad + ((p.volatility - minX) / xr) * (width - 2 * pad)
    const y = height - pad - ((p.expected_return - minY) / yr) * (height - 2 * pad)
    return { ...p, x, y }
  })

  const linePath = plot.map((p) => `${p.x},${p.y}`).join(" ")

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-white/45">Efficient Frontier</p>
      <svg className="mt-3 w-full" preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}>
        <line stroke="rgba(255,255,255,0.18)" strokeWidth="1" x1={pad} x2={pad} y1={pad} y2={height - pad} />
        <line
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
          x1={pad}
          x2={width - pad}
          y1={height - pad}
          y2={height - pad}
        />
        <polyline
          fill="none"
          points={linePath}
          stroke="rgba(129, 140, 248, 0.95)"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.6"
        />
        {plot.map((p, idx) => (
          <circle
            cx={p.x}
            cy={p.y}
            fill={idx === plot.length - 1 ? "rgba(52,211,153,0.95)" : "rgba(196,181,253,0.95)"}
            key={`${p.volatility}-${p.expected_return}-${idx}`}
            r={idx === plot.length - 1 ? 5 : 3.8}
          />
        ))}
      </svg>
      <div className="mt-2 flex items-center justify-between text-xs text-white/50">
        <span>Lower risk</span>
        <span>Higher return</span>
      </div>
    </div>
  )
}
