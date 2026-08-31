"use client"

import {
  CandlestickSeries,
  LineStyle,
  createSeriesMarkers,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesMarkersPluginApi,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts"
import { useEffect, useMemo, useRef } from "react"

import type { PlaygroundCandle, PlaygroundOrder, PlaygroundSessionState, PlaygroundTrade } from "@/lib/api"

type PlaygroundChartProps = {
  sessionId: number
  candles: PlaygroundCandle[]
  activeAsset: string
  currentIndex: number
  startIndex: number
  pendingOrders: PlaygroundOrder[]
  position: PlaygroundSessionState["position"]
  trades: PlaygroundTrade[]
}

export function PlaygroundChart({
  sessionId,
  candles,
  activeAsset,
  currentIndex,
  startIndex,
  pendingOrders,
  position,
  trades,
}: PlaygroundChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null)
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const priceLinesRef = useRef<IPriceLine[]>([])
  const initializedViewportRef = useRef<string | null>(null)

  const transformed = useMemo(
    () =>
      candles.map((candle) => ({
        time: candle.date,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      })),
    [candles],
  )

  const markers = useMemo<SeriesMarker<Time>[]>(
    () =>
      trades
        .filter(
          (trade) =>
            trade.asset === activeAsset &&
            trade.candle_index >= startIndex &&
            trade.candle_index < startIndex + candles.length,
        )
        .map((trade) => {
          const candle = candles[trade.candle_index - startIndex]
          const isBuy = trade.side === "buy"
          const text =
            trade.trigger_reason === "stop_loss"
              ? "SL"
              : trade.trigger_reason === "take_profit"
                ? "TP"
                : isBuy
                  ? trade.order_type === "limit"
                    ? "Buy Lmt"
                    : "Buy"
                  : trade.order_type === "limit"
                    ? "Sell Lmt"
                    : "Sell"

          return {
            time: candle.date,
            position: isBuy ? "belowBar" : "aboveBar",
            color:
              trade.trigger_reason === "stop_loss"
                ? "#f43f5e"
                : trade.trigger_reason === "take_profit"
                  ? "#a855f7"
                  : isBuy
                    ? "#22c55e"
                    : "#fb7185",
            shape: isBuy ? "arrowUp" : "arrowDown",
            text,
          }
        }),
    [activeAsset, candles, startIndex, trades],
  )

  useEffect(() => {
    if (!containerRef.current) {
      return
    }

    const chart = createChart(containerRef.current, {
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: "#cbd5e1",
      },
      grid: {
        vertLines: { color: "rgba(148, 163, 184, 0.15)" },
        horzLines: { color: "rgba(148, 163, 184, 0.15)" },
      },
      rightPriceScale: {
        borderVisible: false,
      },
      timeScale: {
        borderVisible: false,
        rightOffset: 6,
        barSpacing: 11,
        minBarSpacing: 8,
        lockVisibleTimeRangeOnResize: true,
        rightBarStaysOnScroll: true,
      },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderVisible: false,
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    })
    chartRef.current = chart
    seriesRef.current = series
    markersRef.current = createSeriesMarkers(series, [])

    return () => {
      priceLinesRef.current.forEach((line) => {
        series.removePriceLine(line)
      })
      priceLinesRef.current = []
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      markersRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!seriesRef.current || !chartRef.current) {
      return
    }
    seriesRef.current.setData(transformed)
    markersRef.current?.setMarkers(markers)
  }, [markers, transformed])

  useEffect(() => {
    if (!chartRef.current || transformed.length === 0) {
      return
    }

    const viewportKey = `${sessionId}:${activeAsset}`
    if (initializedViewportRef.current === viewportKey) {
      return
    }

    chartRef.current.timeScale().setVisibleLogicalRange({
      from: Math.max(-2, transformed.length - 72),
      to: transformed.length + 4,
    })
    initializedViewportRef.current = viewportKey
  }, [activeAsset, sessionId, transformed])

  useEffect(() => {
    if (!seriesRef.current) {
      return
    }

    priceLinesRef.current.forEach((line) => {
      seriesRef.current?.removePriceLine(line)
    })
    priceLinesRef.current = []

    if (position.stop_loss_price) {
      priceLinesRef.current.push(
        seriesRef.current.createPriceLine({
          price: position.stop_loss_price,
          color: "#f43f5e",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "SL",
        }),
      )
    }

    if (position.take_profit_price) {
      priceLinesRef.current.push(
        seriesRef.current.createPriceLine({
          price: position.take_profit_price,
          color: "#a855f7",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "TP",
        }),
      )
    }

    pendingOrders
      .filter((order) => order.asset === activeAsset && order.limit_price)
      .slice(0, 2)
      .forEach((order) => {
        priceLinesRef.current.push(
          seriesRef.current!.createPriceLine({
            price: order.limit_price as number,
            color: order.side === "buy" ? "#22c55e" : "#fb7185",
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: order.side === "buy" ? "Buy Lmt" : "Sell Lmt",
          }),
        )
      })
  }, [activeAsset, pendingOrders, position.stop_loss_price, position.take_profit_price])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/45">
        <span>{activeAsset} replay range</span>
        <span>
          Candle {currentIndex + 1} · Showing {candles.length} candles
        </span>
      </div>
      <div className="h-[560px] w-full" ref={containerRef} />
    </div>
  )
}
