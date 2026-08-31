"use client"

import { useState } from "react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"

import type { PlaygroundSessionState } from "@/lib/api"
import { cn } from "@/lib/utils"

type TradePanelProps = {
  session: PlaygroundSessionState
  busyAction: string
  formatMoney: (value: number) => string
  onMarketBuy: (
    notional: number,
    protection?: { stopLoss?: number; takeProfit?: number },
  ) => Promise<void> | void
  onMarketSell: (
    notional: number,
    fraction: number,
    protection?: { stopLoss?: number; takeProfit?: number },
  ) => Promise<void> | void
  onLimitOrder: (
    side: "buy" | "sell",
    notional: number,
    limitPrice: number,
    closeFraction?: number,
    protection?: { stopLoss?: number; takeProfit?: number },
  ) => Promise<void> | void
}

export function TradePanel({
  session,
  busyAction,
  formatMoney,
  onMarketBuy,
  onMarketSell,
  onLimitOrder,
}: TradePanelProps) {
  const [notional, setNotional] = useState(1000)
  const [limitPrice, setLimitPrice] = useState<number | "">("")
  const [fraction, setFraction] = useState(1)
  const [stopLoss, setStopLoss] = useState<number | "">("")
  const [takeProfit, setTakeProfit] = useState<number | "">("")

  const disabled = busyAction.length > 0 || session.status === "ended"
  const positionSize = session.position.size
  const isFlat = positionSize === 0
  const isLong = positionSize > 0
  const isShort = positionSize < 0
  const direction = isLong ? "Long" : isShort ? "Short" : "Flat"

  const unrealizedTone =
    session.position.unrealized_pnl > 0
      ? "text-emerald-300"
      : session.position.unrealized_pnl < 0
        ? "text-rose-300"
        : "text-white/70"

  const protectionPayload = () => ({
    stopLoss: stopLoss === "" ? undefined : Number(stopLoss),
    takeProfit: takeProfit === "" ? undefined : Number(takeProfit),
  })

  return (
    <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Execution</h2>
        <div className="flex items-center gap-2 text-xs text-white/50">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.14em]",
              isLong
                ? "border-emerald-300/40 bg-emerald-500/10 text-emerald-200"
                : isShort
                  ? "border-rose-300/40 bg-rose-500/10 text-rose-200"
                  : "border-white/15 bg-white/5 text-white/55",
            )}
          >
            {direction}
          </span>
          <span>{session.active_asset}</span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-white/55">Size</dt>
          <dd className="text-white">{positionSize.toFixed(4)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Entry</dt>
          <dd className="text-white">
            {session.position.entry_price ? formatMoney(session.position.entry_price) : "—"}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Current</dt>
          <dd className="text-white">
            {session.position.current_price ? formatMoney(session.position.current_price) : "—"}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Unrealized</dt>
          <dd className={unrealizedTone}>{formatMoney(session.position.unrealized_pnl)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Stop-loss</dt>
          <dd className="text-white">
            {session.position.stop_loss_price
              ? formatMoney(session.position.stop_loss_price)
              : "—"}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Take-profit</dt>
          <dd className="text-white">
            {session.position.take_profit_price
              ? formatMoney(session.position.take_profit_price)
              : "—"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-2">
        <label className="text-xs text-white/65">
          Notional
          <input
            className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
            min={100}
            onChange={(event) => setNotional(Number(event.target.value))}
            step={100}
            type="number"
            value={notional}
          />
        </label>
        <label className="text-xs text-white/65">
          Close fraction (when reducing an open position)
          <select
            className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
            onChange={(event) => setFraction(Number(event.target.value))}
            value={fraction}
          >
            <option value={0.25}>25%</option>
            <option value={0.5}>50%</option>
            <option value={0.75}>75%</option>
            <option value={1}>100%</option>
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">
          Optional protection for new entries
        </p>
        <p className="text-[11px] text-white/40">
          For longs SL must sit below entry and TP above. For shorts SL must sit above entry and TP below.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-white/65">
            Stop-loss price
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={0.01}
              onChange={(event) =>
                setStopLoss(event.target.value === "" ? "" : Number(event.target.value))
              }
              placeholder="Optional"
              step={0.01}
              type="number"
              value={stopLoss}
            />
          </label>
          <label className="text-xs text-white/65">
            Take-profit price
            <input
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
              min={0.01}
              onChange={(event) =>
                setTakeProfit(event.target.value === "" ? "" : Number(event.target.value))
              }
              placeholder="Optional"
              step={0.01}
              type="number"
              value={takeProfit}
            />
          </label>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-white shadow-[0_12px_30px_rgba(16,185,129,0.25)] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50",
          )}
          disabled={disabled || isLong}
          onClick={() =>
            isShort
              ? onMarketBuy(notional)
              : onMarketBuy(notional, protectionPayload())
          }
          title={isLong ? "Already long — close the position first" : undefined}
          type="button"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
          {isShort ? "Cover short (buy)" : "Market buy"}
        </button>
        <button
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-sm font-medium text-white shadow-[0_12px_30px_rgba(244,63,94,0.25)] transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-50",
          )}
          disabled={disabled || isShort}
          onClick={() =>
            isLong
              ? onMarketSell(notional, fraction)
              : onMarketSell(notional, 1, protectionPayload())
          }
          title={isShort ? "Already short — cover before flipping direction" : undefined}
          type="button"
        >
          <ArrowDownRight className="h-3.5 w-3.5" />
          {isFlat ? "Short (sell)" : isLong ? "Close long (sell)" : "Market sell"}
        </button>
      </div>

      <div className="mt-4 grid gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <label className="text-xs text-white/65">
          Limit price
          <input
            className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-400/50"
            min={0.01}
            onChange={(event) =>
              setLimitPrice(event.target.value === "" ? "" : Number(event.target.value))
            }
            step={0.01}
            type="number"
            value={limitPrice}
            placeholder="—"
          />
        </label>
        <div className="flex gap-2">
          <button
            className="flex-1 rounded-xl border border-emerald-300/40 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-100 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled || !limitPrice || isLong}
            onClick={() =>
              limitPrice &&
              onLimitOrder(
                "buy",
                notional,
                Number(limitPrice),
                isShort ? fraction : 1,
                isShort ? undefined : protectionPayload(),
              )
            }
            type="button"
          >
            {isShort ? "Cover limit" : "Buy limit"}
          </button>
          <button
            className="flex-1 rounded-xl border border-rose-300/40 bg-rose-500/5 px-3 py-2 text-xs text-rose-100 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled || !limitPrice || isShort}
            onClick={() =>
              limitPrice &&
              onLimitOrder(
                "sell",
                notional,
                Number(limitPrice),
                isLong ? fraction : 1,
                isLong ? undefined : protectionPayload(),
              )
            }
            type="button"
          >
            {isLong ? "Sell limit" : "Short limit"}
          </button>
        </div>
      </div>
    </section>
  )
}
