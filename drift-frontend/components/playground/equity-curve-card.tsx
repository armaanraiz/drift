"use client"

import { useMemo } from "react"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"

type EquityCurveCardProps = {
  values: number[]
  tradeCount: number
  formatMoney: (value: number) => string
}

export function EquityCurveCard({
  values,
  tradeCount,
  formatMoney,
}: EquityCurveCardProps) {
  const data = useMemo(
    () =>
      values.map((value, index) => ({
        step: `#${index + 1}`,
        equity: value,
      })),
    [values],
  )

  const latestValue = values.at(-1) ?? 0

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">
            Session equity curve
          </p>
          <p className="mt-1 text-2xl font-semibold text-white">{formatMoney(latestValue)}</p>
          <p className="mt-1 text-xs text-white/50">
            Candle-by-candle equity progression across the active replay.
          </p>
        </div>
        <p className="text-xs text-white/50">{tradeCount} trades</p>
      </div>

      <ChartContainer
        className="h-[260px]"
        config={{
          equity: { label: "Equity", color: "rgba(99, 102, 241, 0.95)" },
        }}
      >
        <LineChart data={data} margin={{ left: 4, right: 10, top: 10, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="step"
            minTickGap={28}
            tick={{ fill: "rgba(255,255,255,0.55)", fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            axisLine={false}
            tick={{ fill: "rgba(255,255,255,0.55)", fontSize: 12 }}
            tickFormatter={(value) => `$${Math.round(Number(value) / 1000)}k`}
            tickLine={false}
            width={52}
          />
          <ChartTooltip
            content={<ChartTooltipContent />}
            cursor={{ stroke: "rgba(255,255,255,0.18)" }}
          />
          <Line
            className="color-equity"
            dataKey="equity"
            dot={false}
            strokeWidth={2.4}
            type="monotone"
          />
        </LineChart>
      </ChartContainer>
    </section>
  )
}
