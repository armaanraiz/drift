from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ReplayStatus = Literal["not_started", "running", "paused", "ended"]
TradeSide = Literal["buy", "sell"]
OrderType = Literal["market", "limit"]
OrderStatus = Literal["pending", "filled", "cancelled", "expired"]
TriggerReason = Literal["manual", "limit", "stop_loss", "take_profit"]


class Candle(BaseModel):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: int


class ReplayTrade(BaseModel):
    id: int
    side: TradeSide
    asset: str
    quantity: float
    price: float
    realized_pnl: float
    candle_index: int
    order_type: OrderType
    fee_paid: float
    slippage_paid: float
    trigger_reason: TriggerReason = "manual"
    stop_loss_price: float | None = None
    take_profit_price: float | None = None
    created_at: datetime


class ReplayOrder(BaseModel):
    id: int
    side: TradeSide
    asset: str
    order_type: OrderType
    limit_price: float | None = None
    stop_loss_price: float | None = None
    take_profit_price: float | None = None
    notional: float
    close_fraction: float = 1.0
    status: OrderStatus
    created_candle_index: int
    filled_candle_index: int | None = None
    filled_price: float | None = None
    latency_remaining_ticks: int = 0
    created_at: datetime
    updated_at: datetime


class PositionState(BaseModel):
    size: float = 0.0
    entry_price: float | None = None
    current_price: float | None = None
    unrealized_pnl: float = 0.0
    stop_loss_price: float | None = None
    take_profit_price: float | None = None


class RiskSettings(BaseModel):
    max_position_notional: float = Field(default=5_000, gt=0)
    max_drawdown_pct: float = Field(default=20, ge=0, le=100)
    max_trades: int = Field(default=25, ge=1, le=500)
    auto_halt_on_risk: bool = True


class RealismSettings(BaseModel):
    fee_bps: float = Field(default=0, ge=0, le=200)
    slippage_bps: float = Field(default=0, ge=0, le=300)
    latency_ticks: int = Field(default=0, ge=0, le=10)


class AnalyticsSummary(BaseModel):
    expectancy: float = 0.0
    avg_win: float = 0.0
    avg_loss: float = 0.0
    profit_factor: float = 0.0
    max_drawdown_pct: float = 0.0
    current_win_streak: int = 0
    current_loss_streak: int = 0
    equity_curve: list[float] = Field(default_factory=list)
    mistakes: list[str] = Field(default_factory=list)


class Badge(BaseModel):
    slug: str
    title: str
    description: str
    earned_at: datetime | None = None


class ProgressionState(BaseModel):
    xp_points: int = 0
    level: int = 1
    session_grade: str = "C"
    missions_completed: int = 0
    badges: list[Badge] = Field(default_factory=list)


class ReplaySummary(BaseModel):
    total_pnl: float
    trade_count: int
    win_rate: float


class ReplaySessionState(BaseModel):
    session_id: int
    status: ReplayStatus
    asset: str
    timeframe: str
    start_index: int
    current_index: int
    starting_balance: float
    current_balance: float
    realized_pnl: float
    watchlist: list[str]
    active_asset: str
    market_prices: dict[str, float]
    replay_speed_ms: int
    halted_reason: str | None = None
    risk_settings: RiskSettings
    realism_settings: RealismSettings
    position: PositionState
    summary: ReplaySummary
    analytics: AnalyticsSummary
    progression: ProgressionState
    visible_candles: list[Candle]
    trades: list[ReplayTrade]
    pending_orders: list[ReplayOrder]


class StartSessionRequest(BaseModel):
    asset: str = Field(default="AAPL", min_length=1, max_length=16)
    timeframe: str = Field(default="1d", min_length=1, max_length=16)
    starting_balance: float = Field(default=10_000, gt=0)
    watchlist: list[str] = Field(default_factory=list, max_length=8)
    risk_settings: RiskSettings = Field(default_factory=RiskSettings)
    realism_settings: RealismSettings = Field(default_factory=RealismSettings)
    replay_speed_ms: int = Field(default=1300, ge=200, le=10000)


class ReplayTradeRequest(BaseModel):
    side: TradeSide
    notional: float = Field(default=1_000, gt=0, le=100_000)
    order_type: OrderType = "market"
    limit_price: float | None = Field(default=None, gt=0)
    close_fraction: float = Field(default=1.0, gt=0, le=1.0)
    stop_loss: float | None = Field(default=None, gt=0)
    take_profit: float | None = Field(default=None, gt=0)


class ReplayControlsRequest(BaseModel):
    replay_speed_ms: int | None = Field(default=None, ge=200, le=10000)
    seek_index: int | None = Field(default=None, ge=0)
    seek_date: str | None = None
    active_asset: str | None = None


class ReplayOrderCancelRequest(BaseModel):
    reason: str | None = None


class ReplayAchievementView(BaseModel):
    slug: str
    title: str
    description: str
    earned_at: datetime


class ReplayProgressionResponse(BaseModel):
    session_id: int
    progression: ProgressionState
    achievements: list[ReplayAchievementView]
