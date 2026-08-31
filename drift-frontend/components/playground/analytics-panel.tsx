"use client"

import { AlertTriangle } from "lucide-react"

import type {
  PlaygroundAnalytics,
  PlaygroundProgression,
  PlaygroundSessionState,
} from "@/lib/api"
import { cn } from "@/lib/utils"

type AnalyticsPanelProps = {
  session: PlaygroundSessionState
  analytics: PlaygroundAnalytics
  progression: PlaygroundProgression
  formatMoney: (value: number) => string
}

export function AnalyticsPanel({
  session,
  analytics,
  progression,
  formatMoney,
}: AnalyticsPanelProps) {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Total P&L", value: formatMoney(session.summary.total_pnl) },
    { label: "Win rate", value: `${session.summary.win_rate.toFixed(1)}%` },
    { label: "Expectancy", value: formatMoney(analytics.expectancy) },
    { label: "Profit factor", value: analytics.profit_factor.toFixed(2) },
    { label: "Max drawdown", value: `${analytics.max_drawdown_pct.toFixed(2)}%` },
    { label: "Session grade", value: progression.session_grade },
  ]

  return (
    <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
      <h2 className="text-base font-semibold">Analytics</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between">
            <dt className="text-white/55">{row.label}</dt>
            <dd className="text-white">{row.value}</dd>
          </div>
        ))}
      </dl>

      {analytics.mistakes.length > 0 ? (
        <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3">
          <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-amber-200/90">
            <AlertTriangle className="h-3 w-3" />
            Coaching notes
          </p>
          <ul className={cn("mt-2 space-y-1 text-sm text-amber-50/90")}>
            {analytics.mistakes.map((mistake) => (
              <li key={mistake}>• {mistake}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
