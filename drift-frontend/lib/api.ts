const FALLBACK_API_BASE_URL = "https://api.drift.financial/prod"

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, "")
}

export function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL || FALLBACK_API_BASE_URL
  return normalizeBaseUrl(raw)
}

export type SignupPayload = {
  email: string
  password: string
  full_name?: string
}

export type LoginPayload = {
  email: string
  password: string
}

export type UserProfile = {
  id: number
  email: string
  full_name: string | null
  created_at: string
}

export type AuthResponse = {
  access_token: string
  token_type: string
  user: UserProfile
}

export type PlaygroundCandle = {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type PlaygroundTrade = {
  id: number
  side: "buy" | "sell"
  asset: string
  quantity: number
  price: number
  realized_pnl: number
  candle_index: number
  order_type: "market" | "limit"
  fee_paid: number
  slippage_paid: number
  trigger_reason: "manual" | "limit" | "stop_loss" | "take_profit"
  stop_loss_price: number | null
  take_profit_price: number | null
  created_at: string
}

export type PlaygroundOrder = {
  id: number
  side: "buy" | "sell"
  asset: string
  order_type: "market" | "limit"
  limit_price: number | null
  stop_loss_price: number | null
  take_profit_price: number | null
  notional: number
  close_fraction: number
  status: "pending" | "filled" | "cancelled" | "expired"
  created_candle_index: number
  filled_candle_index: number | null
  filled_price: number | null
  latency_remaining_ticks: number
  created_at: string
  updated_at: string
}

export type PlaygroundRiskSettings = {
  max_position_notional: number
  max_drawdown_pct: number
  max_trades: number
  auto_halt_on_risk: boolean
}

export type PlaygroundRealismSettings = {
  fee_bps: number
  slippage_bps: number
  latency_ticks: number
}

export type PlaygroundAnalytics = {
  expectancy: number
  avg_win: number
  avg_loss: number
  profit_factor: number
  max_drawdown_pct: number
  current_win_streak: number
  current_loss_streak: number
  equity_curve: number[]
  mistakes: string[]
}

export type PlaygroundBadge = {
  slug: string
  title: string
  description: string
  earned_at?: string | null
}

export type PlaygroundProgression = {
  xp_points: number
  level: number
  session_grade: string
  missions_completed: number
  badges: PlaygroundBadge[]
}

export type PlaygroundSessionState = {
  session_id: number
  status: "not_started" | "running" | "paused" | "ended"
  asset: string
  timeframe: string
  start_index: number
  current_index: number
  starting_balance: number
  current_balance: number
  realized_pnl: number
  watchlist: string[]
  active_asset: string
  market_prices: Record<string, number>
  replay_speed_ms: number
  halted_reason: string | null
  risk_settings: PlaygroundRiskSettings
  realism_settings: PlaygroundRealismSettings
  position: {
    size: number
    entry_price: number | null
    current_price: number | null
    unrealized_pnl: number
    stop_loss_price: number | null
    take_profit_price: number | null
  }
  summary: {
    total_pnl: number
    trade_count: number
    win_rate: number
  }
  analytics: PlaygroundAnalytics
  progression: PlaygroundProgression
  visible_candles: PlaygroundCandle[]
  trades: PlaygroundTrade[]
  pending_orders: PlaygroundOrder[]
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: string | Array<{ msg?: string }> }
    if (typeof data.detail === "string") return data.detail
    if (Array.isArray(data.detail)) {
      return data.detail.map((e) => e.msg || "Validation error").join("; ")
    }
    return "Request failed."
  } catch {
    return "Request failed."
  }
}

export async function signup(payload: SignupPayload): Promise<AuthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as AuthResponse
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as AuthResponse
}

// --- Holdings types ---

export type HoldingResponse = {
  id: number
  symbol: string
  quantity: number
  purchase_price: number
  purchase_date: string | null
}

export type PortfolioResponse = {
  id: number
  name: string
  holdings: HoldingResponse[]
}

export async function listPortfolios(token: string): Promise<PortfolioResponse[]> {
  const response = await fetch(`${getApiBaseUrl()}/portfolios`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as PortfolioResponse[]
}

export async function createPortfolio(
  token: string,
  name: string
): Promise<PortfolioResponse> {
  const response = await fetch(`${getApiBaseUrl()}/portfolios`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ name }),
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as PortfolioResponse
}

export async function deletePortfolio(
  token: string,
  portfolioId: number
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/portfolios/${portfolioId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await parseError(response))
}

export async function addStock(
  token: string,
  payload: { symbol: string; quantity: number; purchase_price: number; purchase_date?: string }
): Promise<HoldingResponse> {
  const response = await fetch(`${getApiBaseUrl()}/stocks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as HoldingResponse
}

export async function addHolding(
  token: string,
  portfolioId: number,
  payload: { symbol: string; quantity: number; purchase_price: number; purchase_date?: string }
): Promise<HoldingResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/portfolios/${portfolioId}/holdings`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  )
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as HoldingResponse
}

export async function updateHolding(
  token: string,
  holdingId: number,
  payload: { quantity?: number; purchase_price?: number }
): Promise<HoldingResponse> {
  const response = await fetch(`${getApiBaseUrl()}/holdings/${holdingId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as HoldingResponse
}

export async function deleteHolding(
  token: string,
  holdingId: number
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/holdings/${holdingId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await parseError(response))
}

// --- SnapTrade ---

export type SnapTradeConnectResponse = {
  redirect_url: string
}

export type SnapTradeSyncResponse = {
  imported: number
  holdings: Array<{ symbol: string; quantity: number; purchase_price: number; market: string }>
}

export async function snaptradeConnect(
  token: string,
  broker: string = "",
): Promise<SnapTradeConnectResponse> {
  const response = await fetch(`${getApiBaseUrl()}/snaptrade/connect`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ broker }),
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as SnapTradeConnectResponse
}

export async function snaptradeSync(
  token: string,
): Promise<SnapTradeSyncResponse> {
  const response = await fetch(`${getApiBaseUrl()}/snaptrade/sync`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as SnapTradeSyncResponse
}

// --- Optimizer types ---

export type OptimizationRequest = {
  symbols: string[]
  risk_tolerance: number
  risk_free_rate?: number
  start_date?: string
  end_date?: string
}

export type EfficientFrontierPoint = {
  expected_return: number
  volatility: number
  sharpe_ratio: number
  weights: Record<string, number>
}

export type AssetStats = {
  symbol: string
  expected_annual_return: number
  annual_volatility: number
  weight: number
}

export type OptimizationResponse = {
  symbols: string[]
  market: string
  risk_tolerance: number
  risk_free_rate: number
  var_95: number
  optimal_portfolio: EfficientFrontierPoint
  asset_stats: AssetStats[]
  efficient_frontier: EfficientFrontierPoint[]
}

export async function optimizePortfolio(
  token: string,
  payload: OptimizationRequest
): Promise<OptimizationResponse> {
  const response = await fetch(`${getApiBaseUrl()}/optimizer/optimize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as OptimizationResponse
}

// --- Search & Quote ---

export type SearchResult = {
  symbol: string
  name: string
  exchange: string
  type: string
}

export type QuoteResponse = {
  symbol: string
  name: string
  current_price: number
  currency: string
}

export type PricePoint = {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
  daily_return: number | null
  spread: number | null
}

export type PriceHistoryResponse = {
  symbol: string
  records: number
  prices: PricePoint[]
}

export async function fetchPriceHistory(
  token: string,
  payload: { symbol: string; start_date?: string; end_date?: string },
): Promise<PriceHistoryResponse> {
  const response = await fetch(`${getApiBaseUrl()}/retrieve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as PriceHistoryResponse
}

export async function searchSymbols(
  token: string,
  query: string,
  limit: number = 8
): Promise<SearchResult[]> {
  const params = new URLSearchParams({ q: query, limit: limit.toString() })
  const response = await fetch(`${getApiBaseUrl()}/search?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) return []
  return (await response.json()) as SearchResult[]
}

export async function getQuote(
  token: string,
  symbol: string
): Promise<QuoteResponse> {
  const response = await fetch(`${getApiBaseUrl()}/quote/${encodeURIComponent(symbol)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as QuoteResponse
}

// --- User ---

export async function fetchMe(token: string): Promise<UserProfile> {
  const response = await fetch(`${getApiBaseUrl()}/auth/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as UserProfile
}

async function parsePlaygroundState(response: Response): Promise<PlaygroundSessionState> {
  if (!response.ok) {
    throw new Error(await parseError(response))
  }
  return (await response.json()) as PlaygroundSessionState
}

export async function startPlaygroundSession(
  token: string,
  payload: {
    asset?: string
    timeframe?: string
    starting_balance?: number
    watchlist?: string[]
    replay_speed_ms?: number
    risk_settings?: Partial<PlaygroundRiskSettings>
    realism_settings?: Partial<PlaygroundRealismSettings>
  } = {},
): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  return parsePlaygroundState(response)
}

export async function fetchPlaygroundSession(token: string, sessionId: number): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return parsePlaygroundState(response)
}

export async function advancePlaygroundSession(token: string, sessionId: number): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/advance`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })
  return parsePlaygroundState(response)
}

export async function pausePlaygroundSession(token: string, sessionId: number): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/pause`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })
  return parsePlaygroundState(response)
}

export async function resumePlaygroundSession(token: string, sessionId: number): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/resume`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })
  return parsePlaygroundState(response)
}

export async function endPlaygroundSession(token: string, sessionId: number): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/end`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })
  return parsePlaygroundState(response)
}

export async function placePlaygroundTrade(
  token: string,
  sessionId: number,
  side: "buy" | "sell",
  options: {
    notional?: number
    order_type?: "market" | "limit"
    limit_price?: number
    close_fraction?: number
    stop_loss?: number
    take_profit?: number
  } = {},
): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/trades`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      side,
      notional: options.notional ?? 1000,
      order_type: options.order_type ?? "market",
      limit_price: options.limit_price,
      close_fraction: options.close_fraction ?? 1,
      stop_loss: options.stop_loss,
      take_profit: options.take_profit,
    }),
  })
  return parsePlaygroundState(response)
}

export async function updatePlaygroundControls(
  token: string,
  sessionId: number,
  payload: {
    replay_speed_ms?: number
    seek_index?: number
    seek_date?: string
    active_asset?: string
  },
): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/controls`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  return parsePlaygroundState(response)
}

export async function updatePlaygroundRiskSettings(
  token: string,
  sessionId: number,
  payload: PlaygroundRiskSettings,
): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/risk`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  return parsePlaygroundState(response)
}

export async function updatePlaygroundRealismSettings(
  token: string,
  sessionId: number,
  payload: PlaygroundRealismSettings,
): Promise<PlaygroundSessionState> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/realism`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  return parsePlaygroundState(response)
}

export async function cancelPlaygroundOrder(
  token: string,
  sessionId: number,
  orderId: number,
  reason: string = "Cancelled by user",
): Promise<PlaygroundSessionState> {
  const response = await fetch(
    `${getApiBaseUrl()}/playground/sessions/${sessionId}/orders/${orderId}/cancel`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reason }),
    },
  )
  return parsePlaygroundState(response)
}

export async function fetchPlaygroundAnalytics(
  token: string,
  sessionId: number,
): Promise<PlaygroundAnalytics> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/analytics`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as PlaygroundAnalytics
}

export async function fetchPlaygroundProgression(
  token: string,
  sessionId: number,
): Promise<{ session_id: number; progression: PlaygroundProgression; achievements: PlaygroundBadge[] }> {
  const response = await fetch(`${getApiBaseUrl()}/playground/sessions/${sessionId}/progression`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await parseError(response))
  return (await response.json()) as {
    session_id: number
    progression: PlaygroundProgression
    achievements: PlaygroundBadge[]
  }
}
