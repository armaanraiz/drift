"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Info,
  Loader2,
  Sparkles,
  TrendingUp,
  Shield,
} from "lucide-react"
import {
  CartesianGrid,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  ResponsiveContainer,
} from "recharts"

import { AppShell } from "@/components/app-shell"
import { EmptyState } from "@/components/ui/empty-state"
import { StatCard } from "@/components/ui/card"
import {
  listPortfolios,
  optimizePortfolio,
  type EfficientFrontierPoint,
  type OptimizationResponse,
  type PortfolioResponse,
} from "@/lib/api"
import { clearAuth, readToken } from "@/lib/auth"
import { cn } from "@/lib/utils"

function formatDollars(value: number): string {
  return (
    "$" +
    value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  )
}

const PALETTE = [
  "#22d3ee",
  "#a78bfa",
  "#f472b6",
  "#34d399",
  "#facc15",
  "#fb7185",
  "#60a5fa",
  "#fdba74",
]

type FrontierDatum = {
  volatility: number
  expectedReturn: number
  sharpe: number
}

export default function OptimizerPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)

  const [portfolios, setPortfolios] = useState<PortfolioResponse[]>([])
  const [portfoliosLoading, setPortfoliosLoading] = useState(true)
  const [selectedPortfolioId, setSelectedPortfolioId] = useState<string>("")
  const [riskTolerance, setRiskTolerance] = useState(0.5)
  const [riskFreeRate, setRiskFreeRate] = useState("")

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<OptimizationResponse | null>(null)

  const selectedPortfolio = portfolios.find((p) => p.id.toString() === selectedPortfolioId)
  const investmentAmount = selectedPortfolio
    ? selectedPortfolio.holdings.reduce((sum, h) => sum + h.quantity * h.purchase_price, 0)
    : 0

  useEffect(() => {
    const t = readToken()
    if (!t) {
      router.replace("/signin")
      return
    }
    setToken(t)

    listPortfolios(t)
      .then((data) => {
        setPortfolios(data)
        const first = data.find((p) => p.holdings.length >= 2)
        if (first) setSelectedPortfolioId(first.id.toString())
      })
      .catch(() => {
        /* ignore */
      })
      .finally(() => setPortfoliosLoading(false))
  }, [router])

  async function handleOptimize(e: React.FormEvent) {
    e.preventDefault()
    if (!token || !selectedPortfolio) return

    if (selectedPortfolio.holdings.length < 2) {
      setError("You need at least 2 stocks in this portfolio to optimize.")
      return
    }

    setError("")
    setResult(null)
    setLoading(true)

    const symbols = Array.from(new Set(selectedPortfolio.holdings.map((h) => h.symbol)))

    try {
      const res = await optimizePortfolio(token, {
        symbols,
        risk_tolerance: riskTolerance,
        risk_free_rate: riskFreeRate ? parseFloat(riskFreeRate) : undefined,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Optimization failed.")
    } finally {
      setLoading(false)
    }
  }

  const riskLabel =
    riskTolerance <= 0.3 ? "Conservative" : riskTolerance <= 0.7 ? "Balanced" : "Aggressive"

  const eligiblePortfolios = portfolios.filter((p) => p.holdings.length >= 2)

  const frontierData: FrontierDatum[] = useMemo(
    () =>
      result
        ? result.efficient_frontier.map((point) => ({
            volatility: point.volatility * 100,
            expectedReturn: point.expected_return * 100,
            sharpe: point.sharpe_ratio,
          }))
        : [],
    [result],
  )

  const optimalPoint: FrontierDatum | null = useMemo(() => {
    if (!result) return null
    return {
      volatility: result.optimal_portfolio.volatility * 100,
      expectedReturn: result.optimal_portfolio.expected_return * 100,
      sharpe: result.optimal_portfolio.sharpe_ratio,
    }
  }, [result])

  const sortedAssets = useMemo(() => {
    if (!result) return []
    return [...result.asset_stats].sort((a, b) => b.weight - a.weight)
  }, [result])

  const isClosestToOptimal = (point: EfficientFrontierPoint): boolean => {
    if (!result) return false
    return (
      Math.abs(point.volatility - result.optimal_portfolio.volatility) < 1e-9 &&
      Math.abs(point.expected_return - result.optimal_portfolio.expected_return) < 1e-9
    )
  }

  function onSignOut() {
    clearAuth()
    router.push("/signin")
  }

  return (
    <AppShell
      eyebrow="Analysis"
      subtitle="Markowitz mean-variance optimization across your holdings. Find the allocation that matches your risk appetite."
      title="Portfolio Optimizer"
      onSignOut={onSignOut}
    >
      <form onSubmit={handleOptimize} className="space-y-6">
        <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Select portfolio</h2>
              <p className="text-xs text-white/50">
                Optimization uses 3 years of daily closes from your broker data.
              </p>
            </div>
            {selectedPortfolio ? (
              <p className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">
                {selectedPortfolio.holdings.length} symbols · {formatDollars(investmentAmount)}
              </p>
            ) : null}
          </div>

          {portfoliosLoading ? (
            <div className="mt-5 flex items-center gap-2 text-sm text-white/60">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading portfolios...
            </div>
          ) : eligiblePortfolios.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={<Briefcase className="h-5 w-5" />}
                title="Not enough holdings to optimize"
                description="Add at least 2 stocks to a portfolio before running an optimization."
                action={
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-900"
                  >
                    Go to dashboard
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <div className="grid gap-3 md:grid-cols-2">
                {portfolios
                  .filter((p) => p.holdings.length > 0)
                  .map((p) => {
                    const isSelected = selectedPortfolioId === p.id.toString()
                    const eligible = p.holdings.length >= 2
                    const total = p.holdings.reduce(
                      (sum, h) => sum + h.quantity * h.purchase_price,
                      0,
                    )

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => eligible && setSelectedPortfolioId(p.id.toString())}
                        disabled={!eligible}
                        className={cn(
                          "rounded-xl border p-4 text-left transition",
                          isSelected
                            ? "border-cyan-400/50 bg-cyan-400/10 shadow-[0_0_0_1px_rgba(34,211,238,0.25)]"
                            : eligible
                              ? "border-white/15 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]"
                              : "cursor-not-allowed border-white/10 bg-white/[0.02] opacity-50",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Briefcase className="h-4 w-4 text-white/55" />
                            <span className="font-medium">{p.name}</span>
                          </div>
                          {isSelected ? (
                            <span className="rounded-full bg-cyan-300/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-cyan-100">
                              Selected
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-2 text-sm text-white/55">
                          {p.holdings.length} symbol{p.holdings.length !== 1 ? "s" : ""} ·{" "}
                          {formatDollars(total)}
                        </p>
                        <p className="mt-1 truncate text-xs text-white/35">
                          {p.holdings.map((h) => h.symbol).join(", ")}
                        </p>
                        {!eligible ? (
                          <p className="mt-2 text-xs text-amber-300/70">
                            Needs at least 2 stocks
                          </p>
                        ) : null}
                      </button>
                    )
                  })}
              </div>

              <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
                <div>
                  <div className="flex items-end justify-between">
                    <label className="text-sm text-white/80">Risk tolerance</label>
                    <span className="text-xs text-white/60">
                      {riskTolerance.toFixed(2)} · {riskLabel}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={riskTolerance}
                    onChange={(e) => setRiskTolerance(parseFloat(e.target.value))}
                    className="mt-2 w-full accent-cyan-400"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-white/40">
                    <span>Minimize volatility</span>
                    <span>Maximize return</span>
                  </div>
                </div>

                <div>
                  <label className="text-sm text-white/80" htmlFor="risk-free-rate">
                    Risk-free rate (optional)
                  </label>
                  <input
                    id="risk-free-rate"
                    type="number"
                    min="0"
                    max="1"
                    step="0.001"
                    value={riskFreeRate}
                    onChange={(e) => setRiskFreeRate(e.target.value)}
                    placeholder="Auto-detect"
                    className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm outline-none transition focus:border-cyan-400/50"
                  />
                  <p className="mt-1 text-[11px] text-white/40">
                    As a decimal (e.g. 0.045 for 4.5%)
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !selectedPortfolio}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-slate-900 shadow-[0_12px_40px_rgba(255,255,255,0.15)] transition hover:translate-y-[-1px] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Optimizing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Run optimization
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      </form>

      {error ? (
        <div className="flex items-center gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      {result && optimalPoint ? (
        <div className="space-y-6">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Expected return"
              value={`${(result.optimal_portfolio.expected_return * 100).toFixed(2)}%`}
              hint={`${formatDollars(result.optimal_portfolio.expected_return * investmentAmount)} / yr`}
              icon={<TrendingUp className="h-4 w-4" />}
              tone="positive"
            />
            <StatCard
              label="Volatility"
              value={`${(result.optimal_portfolio.volatility * 100).toFixed(2)}%`}
              hint="Annualized standard deviation"
              icon={<BarChart3 className="h-4 w-4" />}
            />
            <StatCard
              label="Sharpe ratio"
              value={result.optimal_portfolio.sharpe_ratio.toFixed(3)}
              hint="Return per unit of risk"
              icon={<Shield className="h-4 w-4" />}
              tone="accent"
            />
            <StatCard
              label="VaR (95%)"
              value={formatDollars(result.var_95)}
              hint="Worst-case annual loss"
              icon={<AlertTriangle className="h-4 w-4" />}
              tone="negative"
            />
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">
                  Efficient frontier
                </p>
                <p className="mt-1 text-lg font-semibold">Risk vs return map</p>
                <p className="text-xs text-white/55">
                  Each dot is a valid allocation. The diamond shows the selected optimal mix.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-white/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#a78bfa]" /> Frontier
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rotate-45 bg-emerald-400" /> Optimal
                </span>
              </div>
            </div>
            <div className="h-[320px]">
              <ResponsiveContainer>
                <ScatterChart margin={{ left: 8, right: 16, top: 12, bottom: 8 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.08)" />
                  <XAxis
                    axisLine={false}
                    dataKey="volatility"
                    name="Volatility"
                    tick={{ fill: "rgba(255,255,255,0.55)", fontSize: 12 }}
                    tickFormatter={(v) => `${v.toFixed(1)}%`}
                    tickLine={false}
                    label={{
                      value: "Volatility",
                      position: "insideBottom",
                      offset: -4,
                      fill: "rgba(255,255,255,0.45)",
                      fontSize: 11,
                    }}
                    type="number"
                    domain={["dataMin - 0.5", "dataMax + 0.5"]}
                  />
                  <YAxis
                    axisLine={false}
                    dataKey="expectedReturn"
                    name="Return"
                    tick={{ fill: "rgba(255,255,255,0.55)", fontSize: 12 }}
                    tickFormatter={(v) => `${v.toFixed(1)}%`}
                    tickLine={false}
                    width={52}
                    label={{
                      value: "Return",
                      angle: -90,
                      position: "insideLeft",
                      offset: 12,
                      fill: "rgba(255,255,255,0.45)",
                      fontSize: 11,
                    }}
                    type="number"
                    domain={["dataMin - 0.5", "dataMax + 0.5"]}
                  />
                  <ZAxis type="number" dataKey="sharpe" range={[40, 120]} />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3", stroke: "rgba(255,255,255,0.18)" }}
                    contentStyle={{
                      backgroundColor: "rgba(15, 23, 42, 0.95)",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "white",
                    }}
                    formatter={(value, name) => {
                      if (typeof value !== "number") return String(value ?? "")
                      if (name === "Sharpe") return value.toFixed(3)
                      return `${value.toFixed(2)}%`
                    }}
                  />
                  <Scatter
                    data={frontierData}
                    fill="rgba(167,139,250,0.85)"
                    stroke="rgba(196,181,253,0.4)"
                    strokeWidth={1}
                  />
                  <Scatter
                    data={[optimalPoint]}
                    fill="rgba(52,211,153,0.95)"
                    shape="diamond"
                    stroke="rgba(52,211,153,0.4)"
                    strokeWidth={2}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Optimal allocation</h2>
                <p className="text-xs text-white/55">
                  How to split {formatDollars(investmentAmount)} for the selected risk appetite.
                </p>
              </div>
              <p className="rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-100">
                {riskLabel} · {riskTolerance.toFixed(2)}
              </p>
            </div>

            <div className="mt-5 space-y-5">
              {sortedAssets.map((asset, idx) => {
                const dollarAmount = asset.weight * investmentAmount
                const color = PALETTE[idx % PALETTE.length]
                return (
                  <div key={asset.symbol}>
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                        <span className="font-medium text-white">{asset.symbol}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-semibold text-white">
                          {formatDollars(dollarAmount)}
                        </span>
                        <span className="ml-2 text-xs text-white/55">
                          ({(asset.weight * 100).toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${asset.weight * 100}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-white/45">
                      <span>Return {(asset.expected_annual_return * 100).toFixed(2)}%</span>
                      <span>Vol {(asset.annual_volatility * 100).toFixed(2)}%</span>
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="mt-6 flex items-start gap-2 text-[11px] leading-5 text-white/40">
              <Info className="mt-0.5 h-3 w-3 shrink-0" />
              Market: {result.market} · Risk-free rate:{" "}
              {(result.risk_free_rate * 100).toFixed(2)}% · Inputs:{" "}
              {result.symbols.length} symbols
            </p>
          </section>

          {result.efficient_frontier.length > 0 ? (
            <section className="rounded-2xl border border-white/10 bg-black/25">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-6 py-4">
                <div>
                  <h2 className="text-base font-semibold">Alternative allocations</h2>
                  <p className="text-xs text-white/55">
                    Every row is a portfolio on the frontier. You can&apos;t get more return
                    without taking more risk.
                  </p>
                </div>
                <p className="text-[11px] text-white/40">
                  {result.efficient_frontier.length} points
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs uppercase tracking-[0.14em] text-white/45">
                      <th className="px-6 py-2.5">#</th>
                      <th className="px-3 py-2.5">Return</th>
                      <th className="px-3 py-2.5">Volatility</th>
                      <th className="px-3 py-2.5">Sharpe</th>
                      {result.symbols.map((s) => (
                        <th key={s} className="px-3 py-2.5">
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.efficient_frontier.map((point, i) => {
                      const optimal = isClosestToOptimal(point)
                      return (
                        <tr
                          key={i}
                          className={cn(
                            "border-b border-white/5",
                            optimal ? "bg-emerald-400/5" : "hover:bg-white/[0.03]",
                          )}
                        >
                          <td className="px-6 py-2.5 text-white/45">
                            {i + 1}
                            {optimal ? (
                              <span className="ml-2 rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-emerald-200">
                                Opt.
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5 text-white/80">
                            {(point.expected_return * 100).toFixed(2)}%
                          </td>
                          <td className="px-3 py-2.5 text-white/80">
                            {(point.volatility * 100).toFixed(2)}%
                          </td>
                          <td className="px-3 py-2.5 text-white/80">
                            {point.sharpe_ratio.toFixed(3)}
                          </td>
                          {result.symbols.map((s) => {
                            const weight = point.weights[s] || 0
                            return (
                              <td key={s} className="px-3 py-2.5 text-white/70">
                                {(weight * 100).toFixed(1)}%
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      ) : !loading && !portfoliosLoading && eligiblePortfolios.length > 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="Run your first optimization"
          description="Pick a portfolio above, dial in risk tolerance, and we'll compute the efficient frontier, Sharpe, and VaR."
        />
      ) : null}
    </AppShell>
  )
}
