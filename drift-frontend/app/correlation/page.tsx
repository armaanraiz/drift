"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, Loader2, Network, Plus, RefreshCw, X } from "lucide-react"

import { AppShell } from "@/components/app-shell"
import { EmptyState } from "@/components/ui/empty-state"
import {
  fetchPriceHistory,
  listPortfolios,
  searchSymbols,
  type PortfolioResponse,
  type SearchResult,
} from "@/lib/api"
import { clearAuth, readToken } from "@/lib/auth"
import { cn } from "@/lib/utils"

type PriceSeries = {
  symbol: string
  returns: { date: string; value: number }[]
}

const LOOKBACK_DAYS = 120

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length)
  if (n < 2) return 0
  const xs = a.slice(-n)
  const ys = b.slice(-n)
  const meanX = xs.reduce((acc, value) => acc + value, 0) / n
  const meanY = ys.reduce((acc, value) => acc + value, 0) / n
  let num = 0
  let denomX = 0
  let denomY = 0
  for (let index = 0; index < n; index += 1) {
    const dx = xs[index] - meanX
    const dy = ys[index] - meanY
    num += dx * dy
    denomX += dx * dx
    denomY += dy * dy
  }
  const denom = Math.sqrt(denomX * denomY)
  if (denom === 0) return 0
  return num / denom
}

function alignReturns(seriesA: PriceSeries, seriesB: PriceSeries): {
  a: number[]
  b: number[]
} {
  const mapA = new Map(seriesA.returns.map((entry) => [entry.date, entry.value]))
  const dates: string[] = []
  for (const entry of seriesB.returns) {
    if (mapA.has(entry.date)) {
      dates.push(entry.date)
    }
  }
  const a = dates.map((date) => mapA.get(date) ?? 0)
  const b = dates.map((date) => seriesB.returns.find((entry) => entry.date === date)?.value ?? 0)
  return { a, b }
}

function correlationColor(value: number): string {
  if (Number.isNaN(value)) return "rgba(255,255,255,0.08)"
  if (value >= 0) {
    const intensity = Math.min(1, value)
    const alpha = 0.08 + intensity * 0.7
    return `rgba(16, 185, 129, ${alpha.toFixed(3)})`
  }
  const intensity = Math.min(1, -value)
  const alpha = 0.08 + intensity * 0.7
  return `rgba(244, 63, 94, ${alpha.toFixed(3)})`
}

function edgeColor(value: number): string {
  if (value >= 0) {
    const intensity = Math.min(1, Math.abs(value))
    return `rgba(56, 189, 248, ${0.2 + 0.6 * intensity})`
  }
  const intensity = Math.min(1, Math.abs(value))
  return `rgba(244, 63, 94, ${0.2 + 0.6 * intensity})`
}

export default function CorrelationPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [portfolios, setPortfolios] = useState<PortfolioResponse[]>([])
  const [symbols, setSymbols] = useState<string[]>([])
  const [series, setSeries] = useState<Record<string, PriceSeries>>({})
  const [loadingSeries, setLoadingSeries] = useState(false)
  const [error, setError] = useState("")
  const [threshold, setThreshold] = useState(0.3)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [hydrating, setHydrating] = useState(true)

  useEffect(() => {
    const stored = readToken()
    if (!stored) {
      router.replace("/signin")
      return
    }
    setToken(stored)
    setHydrating(false)
  }, [router])

  useEffect(() => {
    if (!token) return
    let cancelled = false

    async function loadPortfolios() {
      try {
        const data = await listPortfolios(token as string)
        if (cancelled) return
        setPortfolios(data)
        const unique: string[] = []
        for (const portfolio of data) {
          for (const holding of portfolio.holdings) {
            const normalized = holding.symbol.trim().toUpperCase()
            if (normalized && !unique.includes(normalized)) unique.push(normalized)
          }
        }
        setSymbols(unique.slice(0, 10))
      } catch (loadError) {
        if (cancelled) return
        setError(loadError instanceof Error ? loadError.message : "Failed to load portfolios.")
      }
    }

    loadPortfolios()
    return () => {
      cancelled = true
    }
  }, [token])

  const fetchSeriesFor = useCallback(
    async (accessToken: string, targets: string[]) => {
      const today = new Date()
      const lookback = new Date()
      lookback.setDate(today.getDate() - LOOKBACK_DAYS)
      const startIso = toIsoDate(lookback)
      const endIso = toIsoDate(today)

      const results = await Promise.all(
        targets.map(async (symbol) => {
          try {
            const response = await fetchPriceHistory(accessToken, {
              symbol,
              start_date: startIso,
              end_date: endIso,
            })
            const returns = response.prices
              .map((point) => ({
                date: point.date,
                value:
                  point.daily_return !== null && point.daily_return !== undefined
                    ? point.daily_return
                    : null,
              }))
              .filter(
                (entry): entry is { date: string; value: number } =>
                  entry.value !== null && Number.isFinite(entry.value),
              )
            return [symbol, { symbol, returns }] as const
          } catch (err) {
            if (err instanceof Error) {
              throw new Error(`${symbol}: ${err.message}`)
            }
            throw err
          }
        }),
      )

      const next: Record<string, PriceSeries> = {}
      for (const [key, value] of results) {
        next[key] = value
      }
      return next
    },
    [],
  )

  useEffect(() => {
    if (!token || symbols.length === 0) {
      setSeries({})
      return
    }
    let cancelled = false
    setLoadingSeries(true)
    setError("")

    fetchSeriesFor(token, symbols)
      .then((result) => {
        if (cancelled) return
        setSeries(result)
      })
      .catch((fetchError: unknown) => {
        if (cancelled) return
        const message =
          fetchError instanceof Error ? fetchError.message : "Failed to load price series."
        setError(message)
      })
      .finally(() => {
        if (!cancelled) setLoadingSeries(false)
      })

    return () => {
      cancelled = true
    }
  }, [token, symbols, fetchSeriesFor])

  useEffect(() => {
    if (!token) return
    const trimmed = query.trim()
    if (trimmed.length < 1) {
      setResults([])
      return
    }
    const timeout = window.setTimeout(async () => {
      setSearching(true)
      try {
        const data = await searchSymbols(token, trimmed, 6)
        setResults(data)
      } catch {
        setResults([])
      } finally {
        setSearching(false)
      }
    }, 220)
    return () => window.clearTimeout(timeout)
  }, [query, token])

  const correlationMatrix = useMemo(() => {
    if (symbols.length < 2) return null
    const matrix: number[][] = Array.from({ length: symbols.length }, () =>
      Array.from({ length: symbols.length }, () => 0),
    )
    for (let i = 0; i < symbols.length; i += 1) {
      for (let j = 0; j < symbols.length; j += 1) {
        if (i === j) {
          matrix[i][j] = 1
          continue
        }
        const seriesA = series[symbols[i]]
        const seriesB = series[symbols[j]]
        if (!seriesA || !seriesB) {
          matrix[i][j] = Number.NaN
          continue
        }
        const { a, b } = alignReturns(seriesA, seriesB)
        matrix[i][j] = pearson(a, b)
      }
    }
    return matrix
  }, [symbols, series])

  const nodes = useMemo(() => {
    if (symbols.length === 0) return []
    const radius = 160
    const cx = 220
    const cy = 220
    return symbols.map((symbol, index) => {
      const angle = (index / symbols.length) * Math.PI * 2 - Math.PI / 2
      return {
        symbol,
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      }
    })
  }, [symbols])

  const edges = useMemo(() => {
    if (!correlationMatrix) return []
    const list: { from: number; to: number; value: number }[] = []
    for (let i = 0; i < symbols.length; i += 1) {
      for (let j = i + 1; j < symbols.length; j += 1) {
        const value = correlationMatrix[i][j]
        if (!Number.isFinite(value)) continue
        if (Math.abs(value) >= threshold) {
          list.push({ from: i, to: j, value })
        }
      }
    }
    return list
  }, [correlationMatrix, symbols, threshold])

  function addSymbol(symbol: string) {
    const normalized = symbol.trim().toUpperCase()
    if (!normalized) return
    if (symbols.includes(normalized)) return
    if (symbols.length >= 12) {
      setError("The correlation canvas shows up to 12 symbols at a time. Remove one first.")
      return
    }
    setSymbols((current) => [...current, normalized])
    setQuery("")
    setResults([])
  }

  function removeSymbol(symbol: string) {
    setSymbols((current) => current.filter((item) => item !== symbol))
  }

  async function refreshSeries() {
    if (!token || symbols.length === 0) return
    setLoadingSeries(true)
    setError("")
    try {
      const result = await fetchSeriesFor(token, symbols)
      setSeries(result)
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : "Failed to refresh price series."
      setError(message)
    } finally {
      setLoadingSeries(false)
    }
  }

  function onSignOut() {
    clearAuth()
    router.push("/signin")
  }

  const holdingSymbols = useMemo(() => {
    const set = new Set<string>()
    for (const portfolio of portfolios) {
      for (const holding of portfolio.holdings) {
        set.add(holding.symbol.trim().toUpperCase())
      }
    }
    return Array.from(set)
  }, [portfolios])

  const missingHoldings = useMemo(
    () => holdingSymbols.filter((item) => !symbols.includes(item)),
    [holdingSymbols, symbols],
  )

  if (hydrating) {
    return (
      <AppShell title="Correlation Network" subtitle="Loading..." onSignOut={onSignOut}>
        <p className="text-sm text-white/60">Loading correlation workspace...</p>
      </AppShell>
    )
  }

  return (
    <AppShell
      eyebrow="Signals"
      subtitle="See how your holdings move together — strong clusters hint at concentration risk."
      title="Correlation Network"
      onSignOut={onSignOut}
    >
      <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-cyan-200/70">
              <Network className="h-3 w-3" /> Universe
            </p>
            <h2 className="mt-1.5 text-xl font-semibold">Symbols on the canvas</h2>
            <p className="mt-1 text-sm text-white/55">
              We prefill from your dashboard holdings. Add or remove tickers to explore how they
              co-move over the last {LOOKBACK_DAYS} days.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshSeries}
            disabled={loadingSeries || symbols.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white/75 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loadingSeries && "animate-spin")} />
            Refresh
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {symbols.length === 0 ? (
            <p className="text-sm text-white/50">No symbols yet — add your first ticker below.</p>
          ) : (
            symbols.map((symbol) => (
              <span
                key={symbol}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1.5 text-sm text-white/85"
              >
                {symbol}
                <button
                  type="button"
                  aria-label={`Remove ${symbol}`}
                  onClick={() => removeSymbol(symbol)}
                  className="text-white/50 transition hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <label className="text-[11px] uppercase tracking-[0.16em] text-white/45" htmlFor="correlation-search">
              Add a symbol
            </label>
            <input
              id="correlation-search"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value.toUpperCase())}
              placeholder="Search tickers like AAPL, TSLA..."
              className="mt-2 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none transition focus:border-cyan-400/50"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {searching ? (
                <span className="inline-flex items-center gap-2 text-xs text-white/45">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching
                </span>
              ) : null}
              {results.slice(0, 6).map((result) => (
                <button
                  key={`${result.exchange}-${result.symbol}`}
                  type="button"
                  onClick={() => addSymbol(result.symbol)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-white/85 transition hover:border-white/30 hover:bg-white/10"
                >
                  <Plus className="h-3 w-3" />
                  {result.symbol}
                </button>
              ))}
              {!searching && query && results.length === 0 ? (
                <span className="text-xs text-white/45">No matches.</span>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-white/45">From your holdings</p>
            {holdingSymbols.length === 0 ? (
              <p className="mt-2 text-sm text-white/55">
                Add holdings on the dashboard and they will appear here automatically.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {holdingSymbols.map((symbol) => (
                  <button
                    key={symbol}
                    type="button"
                    onClick={() =>
                      symbols.includes(symbol) ? removeSymbol(symbol) : addSymbol(symbol)
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition",
                      symbols.includes(symbol)
                        ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                        : "border-white/15 bg-white/[0.04] text-white/80 hover:border-white/30 hover:bg-white/10",
                    )}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
            )}
            {missingHoldings.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setSymbols((current) => {
                    const next = [...current]
                    for (const symbol of holdingSymbols) {
                      if (!next.includes(symbol) && next.length < 12) next.push(symbol)
                    }
                    return next
                  })
                }
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-100 transition hover:bg-cyan-400/20"
              >
                <Plus className="h-3 w-3" />
                Add all holdings
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100">
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setError("")}
            className="text-rose-200 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-cyan-200/70">Network</p>
            <h2 className="mt-1.5 text-xl font-semibold">Co-movement graph</h2>
            <p className="mt-1 text-sm text-white/55">
              Blue edges mark positive correlation, red shows inverse. Line weight tracks magnitude.
            </p>
          </div>
          <label className="flex items-center gap-3 text-xs text-white/65">
            Threshold
            <input
              type="range"
              min={0}
              max={0.9}
              step={0.05}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="accent-cyan-400"
            />
            <span className="w-10 text-right text-sm text-white">{threshold.toFixed(2)}</span>
          </label>
        </div>

        {symbols.length < 2 ? (
          <EmptyState
            className="mt-4"
            icon={<Network className="h-5 w-5" />}
            title="Add at least two symbols"
            description="Correlations require a pair. Load in your dashboard holdings or search for tickers above."
          />
        ) : loadingSeries && Object.keys(series).length === 0 ? (
          <div className="mt-6 flex items-center gap-2 text-sm text-white/60">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading {LOOKBACK_DAYS}-day returns...
          </div>
        ) : (
          <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_1fr]">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <svg viewBox="0 0 440 440" className="h-full w-full">
                {edges.map((edge) => {
                  const a = nodes[edge.from]
                  const b = nodes[edge.to]
                  return (
                    <line
                      key={`${edge.from}-${edge.to}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={edgeColor(edge.value)}
                      strokeWidth={1 + Math.abs(edge.value) * 4}
                      strokeLinecap="round"
                    />
                  )
                })}
                {nodes.map((node) => (
                  <g key={node.symbol}>
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={24}
                      fill="rgba(99, 102, 241, 0.18)"
                      stroke="rgba(165, 180, 252, 0.6)"
                      strokeWidth={1.4}
                    />
                    <text
                      x={node.x}
                      y={node.y + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="ui-sans-serif, system-ui"
                      fill="rgba(236, 239, 255, 0.95)"
                      fontWeight={600}
                    >
                      {node.symbol}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <p className="text-[11px] uppercase tracking-[0.16em] text-white/45">Correlation matrix</p>
              <p className="mt-1 text-xs text-white/50">Pearson correlation of daily returns.</p>
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full border-separate border-spacing-1 text-center text-xs">
                  <thead>
                    <tr>
                      <th className="p-1 text-white/45"></th>
                      {symbols.map((symbol) => (
                        <th key={symbol} className="p-1 font-medium text-white/60">
                          {symbol}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {symbols.map((rowSymbol, row) => (
                      <tr key={rowSymbol}>
                        <th className="p-1 text-right font-medium text-white/60">{rowSymbol}</th>
                        {symbols.map((colSymbol, col) => {
                          const value = correlationMatrix?.[row][col]
                          const display = Number.isFinite(value) ? (value as number).toFixed(2) : "—"
                          return (
                            <td
                              key={colSymbol}
                              className="rounded p-1 text-white/90"
                              style={{
                                backgroundColor: correlationColor(Number(value ?? NaN)),
                                minWidth: 42,
                              }}
                            >
                              {display}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </AppShell>
  )
}
