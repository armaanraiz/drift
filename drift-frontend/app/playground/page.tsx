"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useMemo, useState } from "react"
import { AlertCircle, Loader2, Play, Search, Star, Swords, X } from "lucide-react"

import { AppShell } from "@/components/app-shell"
import { MarketTicker } from "@/components/finance/market-ticker"
import { PlaygroundChart } from "@/components/playground-chart"
import { AnalyticsPanel } from "@/components/playground/analytics-panel"
import { ControlsPanel } from "@/components/playground/controls-panel"
import { EquityCurveCard } from "@/components/playground/equity-curve-card"
import { OrdersPanel } from "@/components/playground/orders-panel"
import { ProgressionPanel } from "@/components/playground/progression-panel"
import { SettingsPanel } from "@/components/playground/settings-panel"
import { TradePanel } from "@/components/playground/trade-panel"
import { StatCard } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import {
  advancePlaygroundSession,
  cancelPlaygroundOrder,
  endPlaygroundSession,
  fetchPlaygroundAnalytics,
  fetchPlaygroundProgression,
  fetchPlaygroundSession,
  type PlaygroundAnalytics,
  type PlaygroundBadge,
  type PlaygroundProgression,
  type SearchResult,
  pausePlaygroundSession,
  placePlaygroundTrade,
  resumePlaygroundSession,
  searchSymbols,
  startPlaygroundSession,
  type PlaygroundSessionState,
  updatePlaygroundControls,
  updatePlaygroundRealismSettings,
  updatePlaygroundRiskSettings,
} from "@/lib/api"
import { clearAuth, readToken } from "@/lib/auth"
import {
  isPlaygroundFavorite,
  readPlaygroundFavorites,
  togglePlaygroundFavorite,
} from "@/lib/playground-favorites"
import { readPreferences } from "@/lib/preferences"
import { cn } from "@/lib/utils"

function makeMoneyFormatter(currency: "USD" | "AUD") {
  const locale = currency === "AUD" ? "en-AU" : "en-US"
  return (value: number): string =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value)
}

const FEATURED_ASSETS = [
  { symbol: "AAPL", label: "Apple" },
  { symbol: "MSFT", label: "Microsoft" },
  { symbol: "NVDA", label: "NVIDIA" },
  { symbol: "TSLA", label: "Tesla" },
  { symbol: "SPY", label: "S&P 500 ETF" },
  { symbol: "QQQ", label: "Nasdaq 100 ETF" },
  { symbol: "AMZN", label: "Amazon" },
  { symbol: "META", label: "Meta" },
]

function rankSearchResults(query: string, results: SearchResult[]): SearchResult[] {
  const normalized = query.trim().toUpperCase()
  if (!normalized) return results

  return [...results].sort((left, right) => {
    const leftSymbol = left.symbol.toUpperCase()
    const rightSymbol = right.symbol.toUpperCase()

    const leftScore =
      leftSymbol === normalized ? 0 : leftSymbol.startsWith(normalized) ? 1 : 2
    const rightScore =
      rightSymbol === normalized ? 0 : rightSymbol.startsWith(normalized) ? 1 : 2

    if (leftScore !== rightScore) {
      return leftScore - rightScore
    }

    return leftSymbol.localeCompare(rightSymbol)
  })
}

function PlaygroundPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [token, setToken] = useState<string | null>(null)
  const [session, setSession] = useState<PlaygroundSessionState | null>(null)
  const [analytics, setAnalytics] = useState<PlaygroundAnalytics | null>(null)
  const [progression, setProgression] = useState<PlaygroundProgression | null>(null)
  const [achievements, setAchievements] = useState<PlaygroundBadge[]>([])
  const [busyAction, setBusyAction] = useState("")
  const [error, setError] = useState("")
  const [hydrating, setHydrating] = useState(true)
  const [starterAsset, setStarterAsset] = useState("")
  const [assetQuery, setAssetQuery] = useState("")
  const [assetResults, setAssetResults] = useState<SearchResult[]>([])
  const [searchingAssets, setSearchingAssets] = useState(false)
  const [favoriteAssets, setFavoriteAssets] = useState<string[]>([])
  const [starterBalance, setStarterBalance] = useState(100000)
  const [currency, setCurrency] = useState<"USD" | "AUD">("USD")

  const formatMoney = useMemo(() => makeMoneyFormatter(currency), [currency])
  const assetParam = searchParams.get("asset")?.trim().toUpperCase() ?? ""
  const featuredSymbols = useMemo(() => FEATURED_ASSETS.map((asset) => asset.symbol), [])
  const pendingAsset = starterAsset || assetQuery.trim().toUpperCase()
  const selectedAssetMeta =
    assetResults.find((result) => result.symbol === pendingAsset) ??
    FEATURED_ASSETS.find((asset) => asset.symbol === pendingAsset)

  useEffect(() => {
    const storedToken = readToken()
    if (!storedToken) {
      router.replace("/signin")
      return
    }
    setToken(storedToken)
    setCurrency(readPreferences().defaultCurrency)
    setFavoriteAssets(readPlaygroundFavorites())
    setHydrating(false)
  }, [router])

  useEffect(() => {
    if (hydrating) {
      return
    }

    const nextStarter = assetParam || ""
    setStarterAsset(nextStarter)
    setAssetQuery(nextStarter)
  }, [assetParam, hydrating])

  useEffect(() => {
    if (!token || session) {
      return
    }

    const query = assetQuery.trim()
    if (query.length < 1) {
      setAssetResults([])
      return
    }

    const timeout = window.setTimeout(async () => {
      setSearchingAssets(true)
      try {
        const results = await searchSymbols(token, query, 8)
        setAssetResults(rankSearchResults(query, results))
      } catch {
        setAssetResults([])
      } finally {
        setSearchingAssets(false)
      }
    }, 220)

    return () => window.clearTimeout(timeout)
  }, [assetQuery, session, token])

  useEffect(() => {
    if (!token || !session?.session_id || session.status !== "running") {
      return
    }

    const ticker = window.setInterval(async () => {
      try {
        const next = await advancePlaygroundSession(token, session.session_id)
        setSession(next)
        if (next.current_index % 3 === 0) {
          const latestAnalytics = await fetchPlaygroundAnalytics(token, session.session_id)
          setAnalytics(latestAnalytics)
        }
      } catch (advanceError) {
        const message =
          advanceError instanceof Error ? advanceError.message : "Failed to advance playground."
        setError(message)
      }
    }, session.replay_speed_ms || 1300)

    return () => window.clearInterval(ticker)
  }, [token, session?.session_id, session?.status, session?.replay_speed_ms])

  async function runAction(
    label: string,
    action: () => Promise<PlaygroundSessionState>,
  ): Promise<PlaygroundSessionState | null> {
    setBusyAction(label)
    setError("")
    try {
      const next = await action()
      setSession(next)
      return next
    } catch (actionError) {
      const message = actionError instanceof Error ? actionError.message : "Action failed."
      setError(message)
      if (message.toLowerCase().includes("token")) {
        clearAuth()
        router.push("/signin")
      }
      return null
    } finally {
      setBusyAction("")
    }
  }

  async function refreshDerivedData(currentSessionId: number, accessToken: string) {
    const [analyticsData, progressionData] = await Promise.all([
      fetchPlaygroundAnalytics(accessToken, currentSessionId),
      fetchPlaygroundProgression(accessToken, currentSessionId),
    ])
    setAnalytics(analyticsData)
    setProgression(progressionData.progression)
    setAchievements(progressionData.achievements)
  }

  async function onStartSession() {
    if (!token) return
    const selectedSymbol = pendingAsset
    if (!selectedSymbol) {
      setError("Choose a symbol before starting replay.")
      return
    }
    const watchlist = [
      ...favoriteAssets.filter((symbol) => symbol !== selectedSymbol),
      ...featuredSymbols.filter((symbol) => symbol !== selectedSymbol && !favoriteAssets.includes(symbol)),
    ].slice(0, 7)
    const next = await runAction("start", () =>
      startPlaygroundSession(token, {
        asset: selectedSymbol,
        timeframe: "1d",
        starting_balance: starterBalance,
        watchlist,
      }),
    )
    if (next?.session_id) {
      await refreshDerivedData(next.session_id, token)
    }
  }

  async function onPause() {
    if (!token || !session) return
    await runAction("pause", () => pausePlaygroundSession(token, session.session_id))
  }

  async function onResume() {
    if (!token || !session) return
    await runAction("resume", () => resumePlaygroundSession(token, session.session_id))
  }

  async function onEnd() {
    if (!token || !session) return
    if (!window.confirm("End this playground session? All open positions will be closed.")) return
    await runAction("end", () => endPlaygroundSession(token, session.session_id))
  }

  async function onRefresh() {
    if (!token || !session) return
    await runAction("refresh", () => fetchPlaygroundSession(token, session.session_id))
    await refreshDerivedData(session.session_id, token)
  }

  async function onMarketBuy(
    notional: number,
    protection?: { stopLoss?: number; takeProfit?: number },
  ) {
    if (!token || !session) return
    await runAction("buy", () =>
      placePlaygroundTrade(token, session.session_id, "buy", {
        notional,
        stop_loss: protection?.stopLoss,
        take_profit: protection?.takeProfit,
      }),
    )
  }

  async function onMarketSell(
    notional: number,
    fraction: number,
    protection?: { stopLoss?: number; takeProfit?: number },
  ) {
    if (!token || !session) return
    await runAction("sell", () =>
      placePlaygroundTrade(token, session.session_id, "sell", {
        notional,
        close_fraction: fraction,
        stop_loss: protection?.stopLoss,
        take_profit: protection?.takeProfit,
      }),
    )
  }

  async function onLimitOrder(
    side: "buy" | "sell",
    notional: number,
    limitPrice: number,
    closeFraction: number = 1,
    protection?: { stopLoss?: number; takeProfit?: number },
  ) {
    if (!token || !session) return
    await runAction("limit", () =>
      placePlaygroundTrade(token, session.session_id, side, {
        notional,
        order_type: "limit",
        limit_price: limitPrice,
        close_fraction: closeFraction,
        stop_loss: protection?.stopLoss,
        take_profit: protection?.takeProfit,
      }),
    )
  }

  async function onCancelOrder(orderId: number) {
    if (!token || !session) return
    await runAction("cancel-order", () =>
      cancelPlaygroundOrder(token, session.session_id, orderId),
    )
  }

  async function onSpeedChange(speed: number) {
    if (!token || !session || Number.isNaN(speed)) return
    await runAction("speed", () =>
      updatePlaygroundControls(token, session.session_id, {
        replay_speed_ms: speed,
      }),
    )
  }

  async function onAssetChange(asset: string) {
    if (!token || !session) return
    await runAction("asset", () =>
      updatePlaygroundControls(token, session.session_id, {
        active_asset: asset,
      }),
    )
  }

  async function onSaveRisk(settings: PlaygroundSessionState["risk_settings"]) {
    if (!token || !session) return
    await runAction("risk", () => updatePlaygroundRiskSettings(token, session.session_id, settings))
  }

  async function onSaveRealism(settings: PlaygroundSessionState["realism_settings"]) {
    if (!token || !session) return
    await runAction("realism", () =>
      updatePlaygroundRealismSettings(token, session.session_id, settings),
    )
  }

  function onSignOut() {
    clearAuth()
    router.push("/signin")
  }

  function toggleFavorite(symbol: string) {
    setFavoriteAssets(togglePlaygroundFavorite(symbol))
  }

  if (hydrating) {
    return (
      <AppShell title="Trading Playground" subtitle="Loading session..." onSignOut={onSignOut}>
        <p className="text-sm text-white/60">Loading playground...</p>
      </AppShell>
    )
  }

  const tickerItems = session
    ? Object.entries(session.market_prices).map(([symbol, price]) => ({
        symbol,
        price,
        currency,
      }))
    : []

  const statusLabel = session
    ? session.status === "running"
      ? "Live replay"
      : session.status === "paused"
        ? "Paused"
        : session.status === "ended"
          ? "Ended"
          : "Ready"
    : "Not started"
  const statusTone =
    session?.status === "running"
      ? "bg-emerald-400"
      : session?.status === "paused"
        ? "bg-amber-400"
        : session?.status === "ended"
          ? "bg-rose-400"
          : "bg-white/40"

  return (
    <AppShell
      eyebrow="Sandbox"
      subtitle="Replay market history candle-by-candle with realistic fees, slippage, and risk rails."
      title="Trading Playground"
      onSignOut={onSignOut}
    >
      {!session ? (
        <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-cyan-200/70">
                <Swords className="h-3 w-3" /> Session setup
              </p>
              <h2 className="mt-2 text-xl font-semibold">Start a new replay</h2>
              <p className="mt-1 text-sm text-white/55">
                Search any symbol, launch straight from a dashboard holding, and keep a fast
                fallback watchlist beside your chosen asset.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-white/45" htmlFor="asset-search">
                Search asset
              </label>
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input
                  id="asset-search"
                  type="text"
                  value={assetQuery}
                  onChange={(event) => setAssetQuery(event.target.value.toUpperCase())}
                  placeholder="Search symbols like AAPL, JPM, AMD..."
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2 pl-10 pr-3 text-sm outline-none transition focus:border-cyan-400/50"
                />
              </div>
              <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-white/40">Selected symbol</p>
                    <p className="mt-1 text-lg font-semibold text-white">
                      {pendingAsset || "No symbol selected"}
                    </p>
                    <p className="text-xs text-white/45">
                      {pendingAsset && selectedAssetMeta
                        ? "name" in selectedAssetMeta
                          ? selectedAssetMeta.name
                          : selectedAssetMeta.label
                        : assetParam
                          ? "Preselected from dashboard"
                          : "Search to launch any supported asset"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {pendingAsset ? (
                      <button
                        type="button"
                        onClick={() => toggleFavorite(pendingAsset)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition",
                          isPlaygroundFavorite(pendingAsset, favoriteAssets)
                            ? "border-amber-300/40 bg-amber-300/10 text-amber-100"
                            : "border-white/15 bg-white/[0.04] text-white/65 hover:bg-white/10",
                        )}
                      >
                        <Star
                          className={cn(
                            "h-3.5 w-3.5",
                            isPlaygroundFavorite(pendingAsset, favoriteAssets) && "fill-current",
                          )}
                        />
                        {isPlaygroundFavorite(pendingAsset, favoriteAssets) ? "Starred" : "Star"}
                      </button>
                    ) : null}
                    {searchingAssets ? (
                      <span className="inline-flex items-center gap-2 text-xs text-white/45">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Searching
                      </span>
                    ) : null}
                  </div>
                </div>
                {assetResults.length > 0 ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {assetResults.map((result) => (
                      <div
                        key={`${result.exchange}-${result.symbol}`}
                        className={cn(
                          "flex items-start justify-between gap-3 rounded-xl border px-3 py-2 transition",
                          pendingAsset === result.symbol
                            ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                            : "border-white/10 bg-white/[0.02] text-white/80 hover:border-white/20 hover:bg-white/[0.05]",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setStarterAsset(result.symbol)
                            setAssetQuery(result.symbol)
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="font-semibold">{result.symbol}</p>
                          <p className="truncate text-xs text-white/55">{result.name}</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(result.symbol)}
                          className={cn(
                            "rounded-full p-2 transition",
                            isPlaygroundFavorite(result.symbol, favoriteAssets)
                              ? "text-amber-200 hover:bg-amber-300/10"
                              : "text-white/40 hover:bg-white/10 hover:text-white/70",
                          )}
                          aria-label={
                            isPlaygroundFavorite(result.symbol, favoriteAssets)
                              ? `Unstar ${result.symbol}`
                              : `Star ${result.symbol}`
                          }
                        >
                          <Star
                            className={cn(
                              "h-4 w-4",
                              isPlaygroundFavorite(result.symbol, favoriteAssets) && "fill-current",
                            )}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-white/45">
                    {assetQuery.trim()
                      ? "No matching search results yet."
                      : "Search results will appear here as you type."}
                  </p>
                )}
              </div>

              <p className="mt-4 text-xs uppercase tracking-[0.18em] text-white/45">Starred symbols</p>
              {favoriteAssets.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {favoriteAssets.map((symbol) => (
                    <button
                      key={symbol}
                      type="button"
                      onClick={() => {
                        setStarterAsset(symbol)
                        setAssetQuery(symbol)
                      }}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition",
                        pendingAsset === symbol
                          ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                          : "border-white/15 bg-white/[0.03] text-white/80 hover:border-white/25 hover:bg-white/[0.06]",
                      )}
                    >
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {symbol}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-white/45">
                  Star symbols from search results and they will appear here.
                </p>
              )}
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.18em] text-white/45" htmlFor="starter-balance">
                Starting balance
              </label>
              <div className="relative mt-2">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45">
                  $
                </span>
                <input
                  id="starter-balance"
                  type="number"
                  min={1000}
                  step={1000}
                  value={starterBalance}
                  onChange={(e) => setStarterBalance(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2 pl-7 pr-3 text-sm outline-none transition focus:border-cyan-400/50"
                />
              </div>
              <p className="mt-1 text-[11px] text-white/40">
                Virtual cash only. No real money is ever moved.
              </p>
            </div>
          </div>

          <div className="mt-5">
            <button
              type="button"
              onClick={onStartSession}
              disabled={busyAction.length > 0}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-slate-900 shadow-[0_12px_40px_rgba(255,255,255,0.15)] transition hover:translate-y-[-1px] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {busyAction === "start" ? "Starting..." : "Start replay"}
            </button>
          </div>
        </section>
      ) : (
        <ControlsPanel
          busyAction={busyAction}
          onAssetChange={onAssetChange}
          onEnd={onEnd}
          onPause={onPause}
          onRefresh={onRefresh}
          onResume={onResume}
          onSpeedChange={onSpeedChange}
          onStart={onStartSession}
          session={session}
        />
      )}

      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100">
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            onClick={() => setError("")}
            className="text-rose-200 transition hover:text-white"
            aria-label="Dismiss"
            type="button"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {session ? (
        <>
          <section className="rounded-[1.75rem] border border-white/10 bg-black/25 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] text-cyan-200/70">
                  Active replay
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <h2 className="text-3xl font-semibold text-white">{session.active_asset}</h2>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/60">
                    {session.timeframe}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/70">
                    <span className={cn("h-2 w-2 rounded-full", statusTone)} />
                    {statusLabel}
                  </span>
                </div>
                <p className="mt-2 text-sm text-white/50">
                  Replay starts with historical context loaded and keeps the live candle framed as
                  the market moves.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-right">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Current replay value</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  {formatMoney(session.market_prices[session.active_asset] ?? 0)}
                </p>
                <p className="text-xs text-white/45">
                  {session.visible_candles.at(-1)?.date ?? "Latest candle"}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {[session.active_asset, ...session.watchlist.filter((asset) => asset !== session.active_asset)].map(
                (asset) => (
                  <div
                    key={asset}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-1 py-1 text-xs transition",
                      asset === session.active_asset
                        ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                        : "border-white/10 bg-white/[0.03] text-white/65",
                    )}
                  >
                    <button
                      type="button"
                      disabled={busyAction.length > 0 || session.position.size !== 0}
                      onClick={() => onAssetChange(asset)}
                      className="rounded-full px-2 py-0.5 transition disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {asset}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(asset)}
                      className={cn(
                        "rounded-full p-1 transition",
                        isPlaygroundFavorite(asset, favoriteAssets)
                          ? "text-amber-200 hover:bg-amber-300/10"
                          : "text-white/35 hover:bg-white/10 hover:text-white/70",
                      )}
                      aria-label={
                        isPlaygroundFavorite(asset, favoriteAssets)
                          ? `Unstar ${asset}`
                          : `Star ${asset}`
                      }
                    >
                      <Star
                        className={cn(
                          "h-3.5 w-3.5",
                          isPlaygroundFavorite(asset, favoriteAssets) && "fill-current",
                        )}
                      />
                    </button>
                  </div>
                ),
              )}
            </div>

            <div className="mt-5">
              <PlaygroundChart
                sessionId={session.session_id}
                activeAsset={session.active_asset}
                candles={session.visible_candles}
                currentIndex={session.current_index}
                pendingOrders={session.pending_orders}
                position={session.position}
                startIndex={session.start_index}
                trades={session.trades}
              />
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Session status"
              value={
                <span className="inline-flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", statusTone)} />
                  {statusLabel}
                </span>
              }
              hint={`${session.active_asset} · ${session.timeframe}`}
              tone="accent"
            />
            <StatCard
              label="Balance"
              value={formatMoney(session.current_balance)}
              hint={`Start: ${formatMoney(session.starting_balance)}`}
            />
            <StatCard
              label="Realized P&L"
              value={formatMoney(session.realized_pnl)}
              hint={`${session.summary.trade_count} trade${session.summary.trade_count !== 1 ? "s" : ""} · ${session.summary.win_rate.toFixed(1)}% win`}
              tone={session.realized_pnl >= 0 ? "positive" : "negative"}
            />
            <StatCard
              label="Unrealized"
              value={formatMoney(session.position.unrealized_pnl)}
              hint={
                session.position.size === 0
                  ? "Flat"
                  : `${session.position.size.toFixed(4)} @ ${session.position.entry_price ? formatMoney(session.position.entry_price) : "—"}`
              }
              tone={session.position.unrealized_pnl >= 0 ? "positive" : "negative"}
            />
          </section>

          {tickerItems.length > 0 ? <MarketTicker items={tickerItems} /> : null}

          <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
            <TradePanel
              busyAction={busyAction}
              formatMoney={formatMoney}
              onLimitOrder={onLimitOrder}
              onMarketBuy={onMarketBuy}
              onMarketSell={onMarketSell}
              session={session}
            />
            <AnalyticsPanel
              analytics={analytics ?? session.analytics}
              formatMoney={formatMoney}
              progression={progression ?? session.progression}
              session={session}
            />
          </div>

          <EquityCurveCard
            formatMoney={formatMoney}
            tradeCount={session.summary.trade_count}
            values={(analytics ?? session.analytics).equity_curve}
          />

          <SettingsPanel onSaveRealism={onSaveRealism} onSaveRisk={onSaveRisk} session={session} />

          <div className="grid gap-6 xl:grid-cols-[1.35fr_0.75fr]">
            <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
              <h2 className="text-base font-semibold">Trade history</h2>
              {session.trades.length === 0 ? (
                <EmptyState
                  className="mt-3"
                  title="No trades yet"
                  description="Hit market buy or place a limit order to log your first trade."
                />
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm text-white/80">
                    <thead className="text-xs uppercase tracking-[0.14em] text-white/45">
                      <tr>
                        <th className="pb-2">Asset</th>
                        <th className="pb-2">Side</th>
                        <th className="pb-2">Trigger</th>
                        <th className="pb-2">Price</th>
                        <th className="pb-2">Qty</th>
                        <th className="pb-2">Protection</th>
                        <th className="pb-2">PnL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {session.trades.map((trade) => (
                        <tr className="border-t border-white/10" key={trade.id}>
                          <td className="py-2 text-white">{trade.asset}</td>
                          <td
                            className={cn(
                              "py-2 uppercase",
                              trade.side === "buy" ? "text-emerald-300" : "text-rose-300",
                            )}
                          >
                            {trade.side}
                          </td>
                          <td className="py-2 uppercase text-white/70">
                            {trade.trigger_reason === "manual"
                              ? trade.order_type
                              : trade.trigger_reason.replace("_", " ")}
                          </td>
                          <td className="py-2">{formatMoney(trade.price)}</td>
                          <td className="py-2">{trade.quantity.toFixed(4)}</td>
                          <td className="py-2 text-xs text-white/60">
                            {trade.stop_loss_price || trade.take_profit_price ? (
                              <span>
                                {trade.stop_loss_price ? `SL ${formatMoney(trade.stop_loss_price)}` : "SL —"}
                                {" / "}
                                {trade.take_profit_price ? `TP ${formatMoney(trade.take_profit_price)}` : "TP —"}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td
                            className={cn(
                              "py-2",
                              trade.realized_pnl > 0
                                ? "text-emerald-300"
                                : trade.realized_pnl < 0
                                  ? "text-rose-300"
                                  : "text-white/60",
                            )}
                          >
                            {formatMoney(trade.realized_pnl)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <div className="space-y-6">
              <OrdersPanel
                formatMoney={formatMoney}
                onCancelOrder={onCancelOrder}
                orders={session.pending_orders}
              />
              <ProgressionPanel
                achievements={achievements}
                progression={progression ?? session.progression}
              />
            </div>
          </div>

          {session.halted_reason ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100">
              <strong>Session halted:</strong> {session.halted_reason}
            </div>
          ) : null}
        </>
      ) : null}
    </AppShell>
  )
}

function PlaygroundPageFallback() {
  return (
    <AppShell title="Trading Playground" subtitle="Loading session...">
      <p className="text-sm text-white/60">Loading playground...</p>
    </AppShell>
  )
}

export default function PlaygroundPage() {
  return (
    <Suspense fallback={<PlaygroundPageFallback />}>
      <PlaygroundPageContent />
    </Suspense>
  )
}
