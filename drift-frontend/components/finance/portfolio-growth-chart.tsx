"use client"

import { useMemo } from "react"
import { Area, AreaChart, CartesianGrid, Legend, Line, XAxis, YAxis } from "recharts"
import { Info } from "lucide-react"

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"

type PortfolioGrowthChartProps = {
  totalCost: number
  totalMarket: number
  totalPnlPct: number
}

type GrowthPoint = {
  period: string
  portfolioValue: number
  estimateValue: number | null
}

function formatCurrency(value: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function PortfolioGrowthChart({
  totalCost,
  totalMarket,
  totalPnlPct,
}: PortfolioGrowthChartProps) {
  const data = useMemo<GrowthPoint[]>(() => {
    const start = Math.max(1, totalCost || totalMarket || 1)
    const now = Math.max(1, totalMarket || start)
    const historyPoints = 12
    const estimatePoints = 6

    const monthlyTrend = Math.max(-0.04, Math.min(0.05, totalPnlPct / 100 / 12))

    const points: GrowthPoint[] = []
    for (let i = 0; i < historyPoints; i++) {
      const t = i / Math.max(historyPoints - 1, 1)
      const base = start + (now - start) * t
      const wobble = Math.sin(i * 0.9) * now * 0.008
      points.push({
        period: `M-${historyPoints - i - 1}`,
        portfolioValue: Math.max(1, base + wobble),
        estimateValue: null,
      })
    }

    let last = points[points.length - 1]?.portfolioValue ?? now
    for (let i = 1; i <= estimatePoints; i++) {
      const projected = last * (1 + monthlyTrend)
      points.push({
        period: `+${i}m`,
        portfolioValue: now,
        estimateValue: Math.max(1, projected),
      })
      last = projected
    }

    return points
  }, [totalCost, totalMarket, totalPnlPct])

  const estimatedSixMonthValue = useMemo(() => {
    const final = data[data.length - 1]
    return final?.estimateValue ?? totalMarket
  }, [data, totalMarket])

  const projectedDelta = estimatedSixMonthValue - totalMarket
  const projectedDeltaPct = totalMarket > 0 ? (projectedDelta / totalMarket) * 100 : 0

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">Market value</p>
          <p className="mt-1 text-2xl font-semibold text-white">
            ${formatCurrency(totalMarket)}
          </p>
          <p className="mt-1 text-xs text-white/50">
            Illustrative trajectory · last 12 months + 6-month projection
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">
            Projected in 6 months
          </p>
          <p className={`mt-1 text-xl font-semibold ${projectedDelta >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
            ${formatCurrency(estimatedSixMonthValue)}
          </p>
          <p className="text-xs text-white/50">
            {projectedDelta >= 0 ? "+" : ""}
            {projectedDeltaPct.toFixed(2)}% if current trend holds
          </p>
        </div>
      </div>

      <ChartContainer
        className="h-[280px]"
        config={{
          portfolioValue: { label: "Portfolio Value", color: "rgba(125, 211, 252, 0.95)" },
          estimateValue: { label: "Projection", color: "rgba(52, 211, 153, 0.95)" },
        }}
      >
        <AreaChart data={data} margin={{ left: 4, right: 10, top: 10, bottom: 0 }}>
          <defs>
            <linearGradient id="portfolioValueGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="rgba(125, 211, 252, 0.35)" />
              <stop offset="100%" stopColor="rgba(125, 211, 252, 0)" />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="period"
            tick={{ fill: "rgba(255,255,255,0.55)", fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            axisLine={false}
            tick={{ fill: "rgba(255,255,255,0.55)", fontSize: 12 }}
            tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
            tickLine={false}
            width={52}
          />
          <ChartTooltip
            content={<ChartTooltipContent />}
            cursor={{ stroke: "rgba(255,255,255,0.18)" }}
          />
          <Legend wrapperStyle={{ fontSize: "12px", color: "rgba(255,255,255,0.65)" }} />
          <Area
            className="color-portfolioValue"
            dataKey="portfolioValue"
            fill="url(#portfolioValueGradient)"
            fillOpacity={1}
            strokeWidth={2.2}
            type="monotone"
          />
          <Line
            className="color-estimateValue"
            dataKey="estimateValue"
            dot={false}
            name="Projection"
            strokeDasharray="6 6"
            strokeWidth={2}
            type="monotone"
          />
        </AreaChart>
      </ChartContainer>

      <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-white/40">
        <Info className="mt-0.5 h-3 w-3 shrink-0" />
        Illustrative projection based on current YTD trend—not a forecast. Past performance
        never guarantees future results.
      </p>
    </section>
  )
}
