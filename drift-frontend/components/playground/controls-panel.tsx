"use client"

import { Pause, Play, RefreshCw, Square } from "lucide-react"

import type { PlaygroundSessionState } from "@/lib/api"
import { cn } from "@/lib/utils"

type ControlsPanelProps = {
  session: PlaygroundSessionState | null
  busyAction: string
  onStart: () => Promise<void> | void
  onPause: () => Promise<void> | void
  onResume: () => Promise<void> | void
  onEnd: () => Promise<void> | void
  onRefresh: () => Promise<void> | void
  onSpeedChange: (speed: number) => Promise<void> | void
  onAssetChange: (asset: string) => Promise<void> | void
}

export function ControlsPanel({
  session,
  busyAction,
  onStart,
  onPause,
  onResume,
  onEnd,
  onRefresh,
  onSpeedChange,
  onAssetChange,
}: ControlsPanelProps) {
  const running = session?.status === "running"
  const paused = session?.status === "paused"

  return (
    <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
      <div className="flex flex-wrap items-center gap-2">
        {!session ? (
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-900 transition hover:translate-y-[-1px] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busyAction.length > 0}
            onClick={onStart}
            type="button"
          >
            <Play className="h-3.5 w-3.5" />
            Start session
          </button>
        ) : (
          <>
            <button
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-60",
                running
                  ? "border-amber-400/30 bg-amber-500/10 text-amber-100 hover:bg-amber-500/15"
                  : "border-white/15 bg-white/[0.04] text-white/75 hover:bg-white/10",
              )}
              disabled={busyAction.length > 0 || !running}
              onClick={onPause}
              type="button"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
            <button
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-60",
                paused
                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/15"
                  : "border-white/15 bg-white/[0.04] text-white/75 hover:bg-white/10",
              )}
              disabled={busyAction.length > 0 || !paused}
              onClick={onResume}
              type="button"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </button>
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white/75 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busyAction.length > 0}
              onClick={onRefresh}
              type="button"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", busyAction === "refresh" && "animate-spin")} />
              Refresh
            </button>
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busyAction.length > 0}
              onClick={onEnd}
              type="button"
            >
              <Square className="h-3.5 w-3.5" />
              End session
            </button>
            <button
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white/75 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busyAction.length > 0}
              onClick={onStart}
              type="button"
              title="Start a new session (ends the current one)"
            >
              New session
            </button>
          </>
        )}
      </div>

      {session ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-white/65">
            Replay speed (ms between candles)
            <input
              className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              defaultValue={session.replay_speed_ms}
              min={200}
              onBlur={(event) => onSpeedChange(Number(event.target.value))}
              step={100}
              type="number"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/65">
            Active asset
            <select
              className="rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              disabled={session.position.size !== 0}
              onChange={(event) => onAssetChange(event.target.value)}
              value={session.active_asset}
            >
              {[session.active_asset, ...session.watchlist.filter((a) => a !== session.active_asset)].map(
                (asset) => (
                  <option key={asset} value={asset}>
                    {asset}
                  </option>
                ),
              )}
            </select>
            {session.position.size !== 0 ? (
              <span className="text-[11px] text-white/40">
                Close the live position before switching assets.
              </span>
            ) : null}
          </label>
        </div>
      ) : null}
    </section>
  )
}
