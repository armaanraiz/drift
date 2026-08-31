"use client"

import { useEffect, useState } from "react"
import { Shield, Sliders } from "lucide-react"

import type {
  PlaygroundRealismSettings,
  PlaygroundRiskSettings,
  PlaygroundSessionState,
} from "@/lib/api"

type SettingsPanelProps = {
  session: PlaygroundSessionState
  onSaveRisk: (settings: PlaygroundRiskSettings) => Promise<void> | void
  onSaveRealism: (settings: PlaygroundRealismSettings) => Promise<void> | void
}

export function SettingsPanel({ session, onSaveRisk, onSaveRealism }: SettingsPanelProps) {
  const [risk, setRisk] = useState<PlaygroundRiskSettings>(session.risk_settings)
  const [realism, setRealism] = useState<PlaygroundRealismSettings>(session.realism_settings)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing form state with incoming session snapshot
    setRisk(session.risk_settings)
  }, [session.risk_settings])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing form state with incoming session snapshot
    setRealism(session.realism_settings)
  }, [session.realism_settings])

  return (
    <section className="grid gap-4 rounded-2xl border border-white/10 bg-black/25 p-5 lg:grid-cols-2">
      <div>
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-white/65" />
          <h2 className="text-base font-semibold">Risk rails</h2>
        </div>
        <p className="mt-1 text-xs text-white/50">
          Auto-halt the session if you breach these limits. Safer by default.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-white/65">
            Max position notional
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={100}
              onChange={(event) =>
                setRisk((prev) => ({ ...prev, max_position_notional: Number(event.target.value) }))
              }
              type="number"
              value={risk.max_position_notional}
            />
          </label>
          <label className="text-xs text-white/65">
            Max drawdown (%)
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              max={100}
              min={0}
              onChange={(event) =>
                setRisk((prev) => ({ ...prev, max_drawdown_pct: Number(event.target.value) }))
              }
              type="number"
              value={risk.max_drawdown_pct}
            />
          </label>
          <label className="text-xs text-white/65">
            Max trades
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={1}
              onChange={(event) =>
                setRisk((prev) => ({ ...prev, max_trades: Number(event.target.value) }))
              }
              type="number"
              value={risk.max_trades}
            />
          </label>
          <label className="flex items-center gap-2 pt-6 text-sm text-white/75">
            <input
              checked={risk.auto_halt_on_risk}
              onChange={(event) =>
                setRisk((prev) => ({ ...prev, auto_halt_on_risk: event.target.checked }))
              }
              type="checkbox"
              className="accent-cyan-400"
            />
            Auto-halt on breach
          </label>
        </div>
        <button
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white/85 transition hover:bg-white/10"
          onClick={() => onSaveRisk(risk)}
          type="button"
        >
          Save risk rules
        </button>
      </div>

      <div>
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-white/65" />
          <h2 className="text-base font-semibold">Realism</h2>
        </div>
        <p className="mt-1 text-xs text-white/50">
          Simulate friction with fees, slippage, and latency ticks.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-white/65">
            Fee (bps)
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={0}
              onChange={(event) =>
                setRealism((prev) => ({ ...prev, fee_bps: Number(event.target.value) }))
              }
              type="number"
              value={realism.fee_bps}
            />
          </label>
          <label className="text-xs text-white/65">
            Slippage (bps)
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={0}
              onChange={(event) =>
                setRealism((prev) => ({ ...prev, slippage_bps: Number(event.target.value) }))
              }
              type="number"
              value={realism.slippage_bps}
            />
          </label>
          <label className="text-xs text-white/65">
            Latency ticks
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={0}
              onChange={(event) =>
                setRealism((prev) => ({ ...prev, latency_ticks: Number(event.target.value) }))
              }
              type="number"
              value={realism.latency_ticks}
            />
          </label>
        </div>
        <button
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white/85 transition hover:bg-white/10"
          onClick={() => onSaveRealism(realism)}
          type="button"
        >
          Save realism
        </button>
      </div>
    </section>
  )
}
