"use client"

import { useRef, useEffect, useState } from "react"

type MarketTickerItem = {
  symbol: string
  price: number
  changePct?: number
  currency?: string
}

type MarketTickerProps = {
  items: MarketTickerItem[]
}

function formatPrice(value: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `$${value.toFixed(2)}`
  }
}

function TickerChip({ item }: { item: MarketTickerItem }) {
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-black/35 px-3 py-1.5">
      <span className="font-semibold text-white">{item.symbol}</span>
      <span className="text-white/70">{formatPrice(item.price, item.currency)}</span>
      {typeof item.changePct === "number" ? (
        <span className={item.changePct >= 0 ? "text-emerald-300" : "text-rose-300"}>
          {item.changePct >= 0 ? "+" : ""}
          {item.changePct.toFixed(2)}%
        </span>
      ) : null}
    </div>
  )
}

export function MarketTicker({ items }: MarketTickerProps) {
  if (items.length === 0) return null

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <Marquee items={items} pixelsPerSecond={50} gap={12} />
    </div>
  )
}

/**
 * CSS-only marquee. Renders 2 identical halves and animates translateX(-50%).
 * Because -50% is exactly one half, the loop point is mathematically seamless.
 * Each half repeats the items enough times to fill the viewport.
 */
function Marquee({
  items,
  pixelsPerSecond,
  gap,
}: {
  items: MarketTickerItem[]
  pixelsPerSecond: number
  gap: number
}) {
  const measureRef = useRef<HTMLDivElement>(null)
  const [config, setConfig] = useState<{ repeatsPerHalf: number; duration: number } | null>(null)

  useEffect(() => {
    function measure() {
      if (!measureRef.current) return
      const oneSetWidth = measureRef.current.offsetWidth
      if (oneSetWidth <= 0) return

      const viewportWidth = measureRef.current.closest("[data-ticker-viewport]")?.clientWidth ?? window.innerWidth
      // Each half needs enough repeats to fill the viewport with no gaps
      const repeatsPerHalf = Math.max(1, Math.ceil((viewportWidth + 200) / (oneSetWidth + gap)))
      // One half's total width determines scroll duration
      const halfWidth = repeatsPerHalf * (oneSetWidth + gap)
      const duration = halfWidth / pixelsPerSecond

      setConfig({ repeatsPerHalf, duration })
    }

    const raf = requestAnimationFrame(measure)
    window.addEventListener("resize", measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", measure)
    }
  }, [items, pixelsPerSecond, gap])

  return (
    <div data-ticker-viewport="">
      <style dangerouslySetInnerHTML={{ __html: `@keyframes ticker-slide{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}` }} />

      {/* Hidden measurer — only until first measurement */}
      {!config && (
        <div style={{ visibility: "hidden", position: "absolute", pointerEvents: "none" }}>
          <div ref={measureRef} className="flex shrink-0 w-max text-sm" style={{ gap: `${gap}px` }}>
            {items.map((item, j) => (
              <TickerChip key={j} item={item} />
            ))}
          </div>
        </div>
      )}

      {config && (
        <div
          className="flex w-max py-2 text-sm will-change-transform"
          style={{
            gap: `${gap}px`,
            animation: `ticker-slide ${config.duration}s linear infinite`,
          }}
        >
          {/* Two identical halves — animation scrolls by exactly -50% */}
          {[0, 1].map((half) => (
            <div key={half} className="flex shrink-0" style={{ gap: `${gap}px` }}>
              {Array.from({ length: config.repeatsPerHalf }).map((_, r) =>
                items.map((item, j) => (
                  <TickerChip key={`${half}-${r}-${j}`} item={item} />
                )),
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
