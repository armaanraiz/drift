"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  Check,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react"

import { AppShell } from "@/components/app-shell"
import { PortfolioGrowthChart } from "@/components/finance/portfolio-growth-chart"
import { MarketTicker } from "@/components/finance/market-ticker"
import { EmptyState } from "@/components/ui/empty-state"
import { StatCard } from "@/components/ui/card"
import {
  addStock,
  deleteHolding,
  fetchMe,
  getQuote,
  listPortfolios,
  searchSymbols,
  snaptradeConnect,
  snaptradeSync,
  updateHolding,
  type PortfolioResponse,
  type QuoteResponse,
  type SearchResult,
  type UserProfile,
} from "@/lib/api"
import { clearAuth, readStoredUser, readToken } from "@/lib/auth"
import {
  type CpiData,
  adjustForInflation,
  fetchInflationData,
  marketFromPortfolioName,
} from "@/lib/inflation"
import { cn } from "@/lib/utils"

function formatCurrency(value: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export default function DashboardPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [portfolios, setPortfolios] = useState<PortfolioResponse[]>([])

  const [showAddStock, setShowAddStock] = useState(false)
  const [holdingSymbol, setHoldingSymbol] = useState("")
  const [holdingQuantity, setHoldingQuantity] = useState("")
  const [holdingPrice, setHoldingPrice] = useState("")
  const [holdingDate, setHoldingDate] = useState("")
  const [adding, setAdding] = useState(false)

  const [inflationOn, setInflationOn] = useState(false)
  const [cpiData, setCpiData] = useState<CpiData | null>(null)

  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [editingHolding, setEditingHolding] = useState<number | null>(null)
  const [editQuantity, setEditQuantity] = useState("")
  const [editPrice, setEditPrice] = useState("")

  const [quotes, setQuotes] = useState<Record<string, QuoteResponse>>({})
  const [quotesLoading, setQuotesLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<string | null>(null)

  const quotesRef = useRef<Record<string, QuoteResponse>>({})
  quotesRef.current = quotes

  const fetchQuotes = useCallback(async (t: string, pfList: PortfolioResponse[], force = false) => {
    const symbols = new Set<string>()
    for (const p of pfList) {
      for (const h of p.holdings) symbols.add(h.symbol)
    }
    if (symbols.size === 0) {
      setQuotesLoading(false)
      return
    }

    // Only fetch quotes we don't already have (unless forced)
    const toFetch = force
      ? Array.from(symbols)
      : Array.from(symbols).filter((s) => !quotesRef.current[s])

    if (toFetch.length === 0) return

    setQuotesLoading(true)
    const newQuotes: Record<string, QuoteResponse> = {}
    await Promise.allSettled(
      toFetch.map(async (sym) => {
        try {
          newQuotes[sym] = await getQuote(t, sym)
        } catch {
          /* ignore individual quote failure */
        }
      }),
    )
    setQuotes((prev) => ({ ...prev, ...newQuotes }))
    setQuotesLoading(false)
  }, [])

  const reloadPortfolios = useCallback(
    async (t: string) => {
      try {
        const data = await listPortfolios(t)
        setPortfolios(data)
        await fetchQuotes(t, data)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load portfolios.")
      }
    },
    [fetchQuotes],
  )

  useEffect(() => {
    const storedToken = readToken()
    if (!storedToken) {
      router.replace("/signin")
      return
    }
    setToken(storedToken)
    setUser(readStoredUser())

    fetchMe(storedToken)
      .then((profile) => setUser(profile))
      .catch((fetchError) => {
        clearAuth()
        setError(fetchError instanceof Error ? fetchError.message : "Session expired.")
        router.replace("/signin")
      })
      .finally(() => setLoading(false))

    reloadPortfolios(storedToken)
  }, [router, reloadPortfolios])

  useEffect(() => {
    if (inflationOn && !cpiData) {
      fetchInflationData().then(setCpiData)
    }
  }, [inflationOn, cpiData])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  function handleSymbolInput(value: string) {
    setHoldingSymbol(value.toUpperCase())
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!token || value.trim().length < 1) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }

    debounceRef.current = setTimeout(async () => {
      setSearchLoading(true)
      try {
        const results = await searchSymbols(token, value.trim())
        setSearchResults(results)
        setShowDropdown(results.length > 0)
      } finally {
        setSearchLoading(false)
      }
    }, 400)
  }

  async function selectSymbol(result: SearchResult) {
    setHoldingSymbol(result.symbol)
    setShowDropdown(false)
    setSearchResults([])
    if (!holdingPrice && token) {
      try {
        const quote = await getQuote(token, result.symbol)
        setHoldingPrice(quote.current_price.toFixed(2))
      } catch {
        /* ignore quote fail on prefill */
      }
    }
  }

  async function handleAddStock() {
    if (!token || !holdingSymbol.trim() || !holdingQuantity || !holdingPrice) return
    const qty = parseFloat(holdingQuantity)
    const price = parseFloat(holdingPrice)
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setError("Quantity and price must be positive numbers.")
      return
    }
    setAdding(true)
    setError("")
    try {
      await addStock(token, {
        symbol: holdingSymbol.trim(),
        quantity: qty,
        purchase_price: price,
        purchase_date: holdingDate || undefined,
      })
      setShowAddStock(false)
      setHoldingSymbol("")
      setHoldingQuantity("")
      setHoldingPrice("")
      setHoldingDate("")
      setSearchResults([])
      setShowDropdown(false)
      await reloadPortfolios(token)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add stock.")
    } finally {
      setAdding(false)
    }
  }

  async function handleDeleteHolding(holdingId: number, symbol: string) {
    if (!token) return
    if (!window.confirm(`Remove ${symbol} from your portfolio?`)) return
    try {
      await deleteHolding(token, holdingId)
      await reloadPortfolios(token)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete holding.")
    }
  }

  async function handleUpdateHolding(holdingId: number) {
    if (!token) return
    try {
      await updateHolding(token, holdingId, {
        quantity: editQuantity ? parseFloat(editQuantity) : undefined,
        purchase_price: editPrice ? parseFloat(editPrice) : undefined,
      })
      setEditingHolding(null)
      setEditQuantity("")
      setEditPrice("")
      await reloadPortfolios(token)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update holding.")
    }
  }

  async function handleSnaptradeConnect() {
    if (!token) return
    try {
      const { redirect_url } = await snaptradeConnect(token)
      const popup = window.open(redirect_url, "_blank")

      // When user comes back to this tab, auto-sync their holdings
      function onFocus() {
        window.removeEventListener("focus", onFocus)
        // Small delay to let SnapTrade finalize on their end
        setTimeout(() => handleSnaptradeSync(), 1500)
      }
      window.addEventListener("focus", onFocus)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect broker.")
    }
  }

  async function handleSnaptradeSync() {
    if (!token || syncing) return
    setSyncing(true)
    setSyncResult(null)
    setError("")
    try {
      const result = await snaptradeSync(token)
      if (result.imported > 0) {
        setSyncResult(`Imported ${result.imported} holding${result.imported !== 1 ? "s" : ""} from your broker.`)
        await reloadPortfolios(token)
      } else {
        setSyncResult("No new holdings found in connected broker.")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync holdings.")
    } finally {
      setSyncing(false)
    }
  }

  async function handleRefresh() {
    if (!token || refreshing) return
    setRefreshing(true)
    try {
      const data = await listPortfolios(token)
      setPortfolios(data)
      await fetchQuotes(token, data, true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to refresh.")
    } finally {
      setRefreshing(false)
    }
  }

  function startEditing(holding: { id: number; quantity: number; purchase_price: number }) {
    setEditingHolding(holding.id)
    setEditQuantity(holding.quantity.toString())
    setEditPrice(holding.purchase_price.toString())
  }

  function onSignOut() {
    clearAuth()
    router.push("/signin")
  }

  const usPortfolio = portfolios.find((p) => p.name === "US Holdings")
  const ausPortfolio = portfolios.find((p) => p.name === "AUS Holdings")

  // Map holding ID → portfolio name so we know which CPI to use
  const holdingMarketMap = useMemo(() => {
    const m = new Map<number, "US" | "AUS">()
    for (const p of portfolios) {
      const market = marketFromPortfolioName(p.name)
      for (const h of p.holdings) m.set(h.id, market)
    }
    return m
  }, [portfolios])

  const allHoldings = useMemo(
    () => portfolios.flatMap((p) => p.holdings),
    [portfolios],
  )
  const hasHoldings = allHoldings.length > 0

  /** Effective cost basis for a holding — inflation-adjusted if toggle is on. */
  function holdingCost(h: { id: number; quantity: number; purchase_price: number; purchase_date: string | null }): number {
    const raw = h.quantity * h.purchase_price
    if (!inflationOn || !cpiData || !h.purchase_date) return raw
    const market = holdingMarketMap.get(h.id) ?? "US"
    return adjustForInflation(raw, h.purchase_date, market, cpiData)
  }

  const totalCost = allHoldings.reduce((sum, h) => sum + holdingCost(h), 0)
  const quotesReady = !quotesLoading && Object.keys(quotes).length > 0
  const totalMarket = allHoldings.reduce((sum, holding) => {
    const quote = quotes[holding.symbol]
    return sum + holding.quantity * (quote ? quote.current_price : holding.purchase_price)
  }, 0)
  const totalPnl = totalMarket - totalCost
  const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0

  const tickerItems = Object.entries(quotes)
    .slice(0, 12)
    .map(([symbol, quote]) => ({
      symbol,
      price: quote.current_price,
      currency: quote.currency,
    }))

  const topHolding = useMemo(() => {
    if (allHoldings.length === 0 || totalMarket <= 0) return null
    const withValues = allHoldings.map((h) => {
      const quote = quotes[h.symbol]
      const value = h.quantity * (quote ? quote.current_price : h.purchase_price)
      return { symbol: h.symbol, value }
    })
    withValues.sort((a, b) => b.value - a.value)
    const top = withValues[0]
    return { symbol: top.symbol, weightPct: (top.value / totalMarket) * 100 }
  }, [allHoldings, quotes, totalMarket])

  function renderHoldingsTable(portfolio: PortfolioResponse | undefined, label: string) {
    if (!portfolio || portfolio.holdings.length === 0) return null

    const totalMarketValue = portfolio.holdings.reduce((sum, h) => {
      const q = quotes[h.symbol]
      return sum + h.quantity * (q ? q.current_price : h.purchase_price)
    }, 0)
    const totalCostBasis = portfolio.holdings.reduce(
      (sum, h) => sum + holdingCost(h),
      0,
    )
    const totalGain = totalMarketValue - totalCostBasis
    const totalGainPct = totalCostBasis > 0 ? (totalGain / totalCostBasis) * 100 : 0

    return (
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/25">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold">{label}</h3>
            <p className="text-xs text-white/50">
              {portfolio.holdings.length} position{portfolio.holdings.length !== 1 ? "s" : ""}{quotesReady ? ` · $${formatCurrency(totalMarketValue)}` : ""}
            </p>
          </div>
          {quotesReady ? (
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium",
                totalGain >= 0
                  ? "bg-emerald-400/10 text-emerald-200"
                  : "bg-rose-400/10 text-rose-200",
              )}
            >
              {totalGain >= 0 ? "+" : ""}
              {totalGainPct.toFixed(2)}%
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-white/40">
              <Loader2 className="h-3 w-3 animate-spin" />
              Updating prices
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/10 text-left text-xs uppercase tracking-[0.14em] text-white/45">
                <th className="px-5 py-2.5">Symbol</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Avg cost</th>
                <th className="px-3 py-2.5 text-right">Price</th>
                <th className="px-3 py-2.5 text-right">Value</th>
                <th className="px-3 py-2.5 text-right">P&amp;L</th>
                <th className="px-5 py-2.5 text-right" />
              </tr>
            </thead>
            <tbody>
              {portfolio.holdings.map((holding) => {
                const quote = quotes[holding.symbol]
                const currentPrice = quote ? quote.current_price : null
                const marketValue = currentPrice
                  ? holding.quantity * currentPrice
                  : holding.quantity * holding.purchase_price
                const costBasis = holdingCost(holding)
                const pnl = currentPrice !== null ? marketValue - costBasis : null
                const pnlPct = pnl !== null && costBasis > 0 ? (pnl / costBasis) * 100 : null

                const editing = editingHolding === holding.id

                return (
                  <tr
                    key={holding.id}
                    className="border-b border-white/5 transition hover:bg-white/[0.02]"
                  >
                    {editing ? (
                      <>
                        <td className="px-5 py-2.5 font-medium">{holding.symbol}</td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            value={editQuantity}
                            onChange={(e) => setEditQuantity(e.target.value)}
                            className="w-20 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-right text-sm outline-none focus:border-cyan-400/50"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <input
                            type="number"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            step="0.01"
                            className="w-24 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-right text-sm outline-none focus:border-cyan-400/50"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right text-white/40">—</td>
                        <td className="px-3 py-2.5 text-right text-white/40">—</td>
                        <td className="px-3 py-2.5 text-right text-white/40">—</td>
                        <td className="px-5 py-2.5 text-right">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => handleUpdateHolding(holding.id)}
                              className="rounded-md p-1.5 text-emerald-300 transition hover:bg-emerald-500/10"
                              aria-label="Save"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingHolding(null)}
                              className="rounded-md p-1.5 text-white/50 transition hover:bg-white/10"
                              aria-label="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-5 py-2.5">
                          <div>
                            <Link
                              href={`/playground?asset=${encodeURIComponent(holding.symbol)}`}
                              className="font-medium text-white transition hover:text-cyan-200"
                            >
                              {holding.symbol}
                            </Link>
                            {quote ? (
                              <span className="ml-2 text-xs text-white/45">{quote.name}</span>
                            ) : null}
                            <div>
                              <Link
                                href={`/playground?asset=${encodeURIComponent(holding.symbol)}`}
                                className="text-[11px] text-cyan-200/70 transition hover:text-cyan-100"
                              >
                                Open in playground
                              </Link>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-white/75">{holding.quantity}</td>
                        <td className="px-3 py-2.5 text-right text-white/75">
                          ${(costBasis / holding.quantity).toFixed(2)}
                          {inflationOn && holding.purchase_date ? (
                            <span className="ml-1 text-[10px] text-amber-300/60">adj.</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {currentPrice !== null ? (
                            <span className="text-white">${currentPrice.toFixed(2)}</span>
                          ) : (
                            <span className="text-white/35">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right text-white">
                          {currentPrice !== null ? `$${formatCurrency(marketValue)}` : <span className="text-white/35">—</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {pnl !== null ? (
                            <span className={pnl >= 0 ? "text-emerald-300" : "text-rose-300"}>
                              {pnl >= 0 ? "+" : ""}${formatCurrency(pnl)}
                              {pnlPct !== null ? (
                                <span className="ml-1 text-xs text-white/60">
                                  ({pnlPct >= 0 ? "+" : ""}
                                  {pnlPct.toFixed(2)}%)
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="text-white/35">—</span>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => startEditing(holding)}
                              className="rounded-md p-1.5 text-white/45 transition hover:bg-white/10 hover:text-white"
                              aria-label="Edit holding"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteHolding(holding.id, holding.symbol)}
                              className="rounded-md p-1.5 text-white/45 transition hover:bg-rose-500/15 hover:text-rose-300"
                              aria-label="Remove holding"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <AppShell title="Portfolio Dashboard" subtitle="Loading your holdings..." onSignOut={onSignOut}>
        <div className="flex items-center gap-3 text-sm text-white/60">
          <Loader2 className="h-4 w-4 animate-spin" />
          Connecting to your session...
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell
      eyebrow="Control Room"
      headerActions={
        <>
          <button
            onClick={() => setInflationOn((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm transition",
              inflationOn
                ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                : "border-white/15 bg-white/[0.04] hover:border-white/25 hover:bg-white/10",
            )}
            type="button"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            {inflationOn ? "Inflation on" : "Inflation off"}
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm transition hover:border-white/25 hover:bg-white/10 disabled:opacity-60"
            type="button"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            Refresh
          </button>
        
        </>
      }
      onSignOut={onSignOut}
      subtitle="Track holdings, watch PnL update live, and move ideas straight into the playground or optimizer."
      title="Portfolio Dashboard"
    >
      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </span>
          <button onClick={() => setError("")} className="text-rose-200 transition hover:text-white" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {tickerItems.length > 0 ? <MarketTicker items={tickerItems} /> : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Market value"
          value={hasHoldings && !quotesReady ? "—" : `$${formatCurrency(totalMarket)}`}
          hint={hasHoldings ? (quotesReady ? `${inflationOn ? "Adj. cost" : "Cost"} basis $${formatCurrency(totalCost)}` : "Fetching live prices…") : "Add stocks to begin"}
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="Total P&L"
          value={hasHoldings && !quotesReady ? "—" : `${totalPnl >= 0 ? "+" : ""}$${formatCurrency(Math.abs(totalPnl))}`}
          hint={hasHoldings && !quotesReady ? "Waiting for quotes…" : `${totalPnl >= 0 ? "+" : ""}${totalPnlPct.toFixed(2)}%${inflationOn ? " (inflation-adj.)" : " since entry"}`}
          tone={hasHoldings ? (quotesReady ? (totalPnl >= 0 ? "positive" : "negative") : "neutral") : "neutral"}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Positions"
          value={allHoldings.length}
          hint={`${portfolios.length} portfolio${portfolios.length !== 1 ? "s" : ""}`}
          icon={<Briefcase className="h-4 w-4" />}
        />
        <StatCard
          label="Top weight"
          value={topHolding ? topHolding.symbol : "—"}
          hint={
            topHolding
              ? `${topHolding.weightPct.toFixed(1)}% of portfolio`
              : "Requires at least one position"
          }
          tone="accent"
          icon={<BarChart3 className="h-4 w-4" />}
        />
      </section>

      {hasHoldings ? (
        <div className="relative">
          {!quotesReady ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-black/60 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-sm text-white/70">
                <Loader2 className="h-4 w-4 animate-spin" />
                Fetching live prices…
              </div>
            </div>
          ) : null}
          <PortfolioGrowthChart
            totalCost={totalCost}
            totalMarket={totalMarket}
            totalPnlPct={totalPnlPct}
          />
        </div>
      ) : null}

      <section>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Holdings</h2>
            <p className="text-xs text-white/50">
              Added tickers are auto-routed into US or AUS books based on exchange.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAddStock((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm transition hover:border-white/25 hover:bg-white/10"
              type="button"
            >
              {showAddStock ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddStock ? "Cancel" : "Add stock"}
            </button>
            <button
              onClick={handleSnaptradeConnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2 text-sm text-cyan-200 transition hover:border-cyan-400/40 hover:bg-cyan-400/10"
              type="button"
            >
              <Link2 className="h-3.5 w-3.5" />
              Connect Broker
            </button>
            <button
              onClick={handleSnaptradeSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm transition hover:border-white/25 hover:bg-white/10 disabled:opacity-60"
              type="button"
            >
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {syncing ? "Syncing…" : "Sync Broker"}
            </button>
          </div>
        </div>

        {showAddStock ? (
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/25 p-5">
            <p className="mb-3 text-xs text-white/55">
              Search for a ticker (e.g. AAPL, NVDA, BHP.AX). We&apos;ll prefill the last price and
              route the position into the correct book.
            </p>
            <div className="flex flex-wrap gap-2">
              <div ref={searchRef} className="relative">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                  <input
                    type="text"
                    value={holdingSymbol}
                    onChange={(e) => handleSymbolInput(e.target.value)}
                    onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
                    placeholder="Ticker or name"
                    className="w-56 rounded-lg border border-white/15 bg-white/5 py-2 pl-8 pr-8 text-sm outline-none transition focus:border-cyan-400/50"
                    autoComplete="off"
                  />
                  {searchLoading ? (
                    <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-white/35" />
                  ) : null}
                </div>
                {showDropdown ? (
                  <div className="absolute z-50 mt-1 max-h-60 w-80 overflow-auto rounded-lg border border-white/15 bg-[#0f0f16] shadow-xl">
                    {searchResults.map((result) => (
                      <button
                        key={`${result.symbol}-${result.exchange}`}
                        onClick={() => selectSymbol(result)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm transition hover:bg-white/10"
                        type="button"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-white">{result.symbol}</span>
                          <span className="ml-2 truncate text-white/55">{result.name}</span>
                        </div>
                        <span className="shrink-0 text-xs text-white/35">{result.exchange}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <input
                type="number"
                value={holdingQuantity}
                onChange={(e) => setHoldingQuantity(e.target.value)}
                placeholder="Qty"
                min="0"
                step="any"
                className="w-24 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none transition focus:border-cyan-400/50"
              />
              <input
                type="number"
                value={holdingPrice}
                onChange={(e) => setHoldingPrice(e.target.value)}
                placeholder="Buy price"
                min="0"
                step="0.01"
                className="w-28 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none transition focus:border-cyan-400/50"
              />
              <input
                type="date"
                value={holdingDate}
                onChange={(e) => setHoldingDate(e.target.value)}
                max={new Date().toISOString().split("T")[0]}
                className="w-36 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white/75 outline-none transition focus:border-cyan-400/50"
              />
              <button
                onClick={handleAddStock}
                disabled={adding || !holdingSymbol || !holdingQuantity || !holdingPrice}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-900 transition disabled:cursor-not-allowed disabled:opacity-60"
                type="button"
              >
                {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                {adding ? "Adding" : "Add"}
              </button>
            </div>
          </div>
        ) : null}

        {syncResult ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
            <span className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" />
              {syncResult}
            </span>
            <button onClick={() => setSyncResult(null)} className="text-emerald-200 transition hover:text-white" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {!hasHoldings ? (
          <div className="mt-4">
            <EmptyState
              icon={<Briefcase className="h-5 w-5" />}
              title="No holdings yet"
              description="Add your first ticker to see live PnL, optimize an allocation, or run a replay. You can also connect your broker via SnapTrade."
              action={
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowAddStock(true)}
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-900 transition hover:translate-y-[-1px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add stock
                  </button>
                  <button
                    onClick={handleSnaptradeConnect}
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.08] px-4 py-2 text-sm font-medium text-cyan-200 transition hover:translate-y-[-1px] hover:bg-cyan-400/15"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Connect Broker
                  </button>
                </div>
              }
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {renderHoldingsTable(usPortfolio, "US Holdings")}
            {renderHoldingsTable(ausPortfolio, "AUS Holdings")}
          </div>
        )}
      </section>
    </AppShell>
  )
}
