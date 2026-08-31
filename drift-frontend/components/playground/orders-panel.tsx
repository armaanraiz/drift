"use client"

import type { PlaygroundOrder } from "@/lib/api"
import { cn } from "@/lib/utils"

type OrdersPanelProps = {
  orders: PlaygroundOrder[]
  formatMoney: (value: number) => string
  onCancelOrder: (orderId: number) => Promise<void> | void
}

export function OrdersPanel({ orders, formatMoney, onCancelOrder }: OrdersPanelProps) {
  return (
    <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Pending orders</h2>
        <span className="text-xs text-white/50">{orders.length} open</span>
      </div>
      {orders.length === 0 ? (
        <p className="mt-3 text-sm text-white/60">No pending limit orders.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm text-white/80">
            <thead className="text-xs uppercase tracking-[0.14em] text-white/45">
              <tr>
                <th className="pb-2">Asset</th>
                <th className="pb-2">Side</th>
                <th className="pb-2">Type</th>
                <th className="pb-2">Limit</th>
                <th className="pb-2">Protection</th>
                <th className="pb-2">Notional</th>
                <th className="pb-2">Latency</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr className="border-t border-white/10" key={order.id}>
                  <td className="py-2 text-white">{order.asset}</td>
                  <td
                    className={cn(
                      "py-2 uppercase",
                      order.side === "buy" ? "text-emerald-300" : "text-rose-300",
                    )}
                  >
                    {order.side}
                  </td>
                  <td className="py-2 uppercase text-white/70">{order.order_type}</td>
                  <td className="py-2">{order.limit_price ? formatMoney(order.limit_price) : "—"}</td>
                  <td className="py-2 text-xs text-white/60">
                    {order.stop_loss_price || order.take_profit_price ? (
                      <span>
                        {order.stop_loss_price ? `SL ${formatMoney(order.stop_loss_price)}` : "SL —"}
                        {" / "}
                        {order.take_profit_price ? `TP ${formatMoney(order.take_profit_price)}` : "TP —"}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-2">{formatMoney(order.notional)}</td>
                  <td className="py-2 text-white/60">{order.latency_remaining_ticks}</td>
                  <td className="py-2 text-right">
                    <button
                      className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1 text-xs text-white/80 transition hover:bg-white/10"
                      onClick={() => onCancelOrder(order.id)}
                      type="button"
                    >
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
