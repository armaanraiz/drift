from datetime import date, timedelta

import numpy as np
import cvxpy as cp
from scipy.stats import norm
from fastapi import HTTPException

from backend.observability import emit_application_metric, log_event
from services.data_retrieval.app.schemas import RetrievalRequest
from services.data_retrieval.app.service import fetch_price_history

from .risk_free_rate import get_risk_free_rate
from .schemas import (
    OptimizationRequest,
    OptimizationResponse,
    AssetStats,
    EfficientFrontierPoint,
)

TRADING_DAYS_PER_YEAR = 252
DEFAULT_LOOKBACK_YEARS = 3


def _default_start_date() -> str:
    return (date.today() - timedelta(days=DEFAULT_LOOKBACK_YEARS * 365)).isoformat()


def _fetch_close_prices(
    symbols: list[str], start_date: str | None, end_date: str | None
) -> dict[str, list[float]]:
    """Fetch closing prices for each symbol via the data retrieval service."""
    if start_date is None:
        start_date = _default_start_date()

    prices: dict[str, list[float]] = {}
    for symbol in symbols:
        try:
            result = fetch_price_history(
                RetrievalRequest(
                    symbol=symbol,
                    start_date=start_date,
                    end_date=end_date,
                )
            )
            prices[symbol] = [p.close for p in result.prices]
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Failed to fetch data for '{symbol}': {exc}",
            )
    return prices


def _compute_returns_and_covariance(
    prices: dict[str, list[float]],
) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """Compute annualised expected returns and covariance matrix from close prices."""
    symbols = list(prices.keys())
    min_len = min(len(v) for v in prices.values())
    if min_len < 2:
        raise HTTPException(
            status_code=422,
            detail="Not enough price data to compute returns (need at least 2 data points).",
        )

    price_matrix = np.column_stack([np.array(prices[s][:min_len]) for s in symbols])
    log_returns = np.diff(np.log(price_matrix), axis=0)

    mean_daily = log_returns.mean(axis=0)
    cov_daily = np.cov(log_returns, rowvar=False)

    expected_annual = mean_daily * TRADING_DAYS_PER_YEAR
    cov_annual = cov_daily * TRADING_DAYS_PER_YEAR

    return expected_annual, cov_annual, symbols


def _portfolio_performance(
    weights: np.ndarray,
    expected_returns: np.ndarray,
    cov_matrix: np.ndarray,
    risk_free_rate: float,
) -> tuple[float, float, float]:
    """Return (expected_return, volatility, sharpe_ratio) for given weights."""
    ret = float(weights @ expected_returns)
    vol = float(np.sqrt(weights @ cov_matrix @ weights))
    sharpe = (ret - risk_free_rate) / vol if vol > 0 else 0.0
    return ret, vol, sharpe


def _min_variance_portfolio(cov_matrix: np.ndarray, n: int) -> np.ndarray:
    """Find the global minimum-variance portfolio using cvxpy."""
    w = cp.Variable(n, nonneg=True)
    objective = cp.Minimize(cp.quad_form(w, cov_matrix))
    constraints = [cp.sum(w) == 1]
    problem = cp.Problem(objective, constraints)
    problem.solve(solver=cp.OSQP)
    if w.value is None:
        return np.ones(n) / n
    return np.array(w.value).flatten()


def _max_sharpe_portfolio(
    expected_returns: np.ndarray, cov_matrix: np.ndarray, n: int, risk_free_rate: float
) -> np.ndarray:
    """Find the max Sharpe ratio portfolio using cvxpy.

    Uses the Cornuejols & Tutuncu reformulation: minimize variance subject to
    excess return == 1, then re-normalise weights.
    """
    excess = expected_returns - risk_free_rate
    if np.all(excess <= 0):
        # All assets have negative excess return — fall back to min variance
        return _min_variance_portfolio(cov_matrix, n)

    y = cp.Variable(n, nonneg=True)
    objective = cp.Minimize(cp.quad_form(y, cov_matrix))
    constraints = [excess @ y == 1]
    problem = cp.Problem(objective, constraints)
    problem.solve(solver=cp.OSQP)

    if y.value is None or np.sum(y.value) <= 0:
        return _min_variance_portfolio(cov_matrix, n)

    weights = np.array(y.value).flatten()
    return weights / weights.sum()


def _optimize_for_target_return(
    target_return: float, expected_returns: np.ndarray, cov_matrix: np.ndarray, n: int
) -> np.ndarray | None:
    """Find minimum-variance portfolio for a given target return using cvxpy."""
    w = cp.Variable(n, nonneg=True)
    objective = cp.Minimize(cp.quad_form(w, cov_matrix))
    constraints = [cp.sum(w) == 1, expected_returns @ w == target_return]
    problem = cp.Problem(objective, constraints)
    problem.solve(solver=cp.OSQP)
    if w.value is None:
        return None
    return np.array(w.value).flatten()


def _compute_var_95(
    weights: np.ndarray,
    expected_returns: np.ndarray,
    cov_matrix: np.ndarray,
    investment: float = 100_000,
) -> float:
    """Compute 95% annual Value at Risk for the portfolio.

    Returns the dollar amount at risk (positive = potential loss).
    """
    mu = weights @ expected_returns
    sigma = np.sqrt(weights @ cov_matrix @ weights)
    z_95 = norm.ppf(0.95)
    var = investment * (z_95 * sigma - mu)
    return float(max(var, 0.0))


def optimize_portfolio(req: OptimizationRequest) -> OptimizationResponse:
    emit_application_metric(
        "OptimizationRequests",
        service="portfolio_optimizer",
        operation="optimize_portfolio",
        properties={"symbols": ",".join(req.symbols), "market": req.market},
    )

    risk_free_rate = get_risk_free_rate(req.market, req.risk_free_rate)
    prices = _fetch_close_prices(req.symbols, req.start_date, req.end_date)
    expected_returns, cov_matrix, symbols = _compute_returns_and_covariance(prices)
    n = len(symbols)

    # Blend between min-variance (risk_tolerance=0) and max-sharpe (risk_tolerance=1)
    min_var_weights = _min_variance_portfolio(cov_matrix, n)
    max_sharpe_weights = _max_sharpe_portfolio(
        expected_returns, cov_matrix, n, risk_free_rate
    )
    optimal_weights = (
        1 - req.risk_tolerance
    ) * min_var_weights + req.risk_tolerance * max_sharpe_weights
    optimal_weights = optimal_weights / optimal_weights.sum()

    opt_ret, opt_vol, opt_sharpe = _portfolio_performance(
        optimal_weights, expected_returns, cov_matrix, risk_free_rate
    )

    var_95 = _compute_var_95(optimal_weights, expected_returns, cov_matrix)

    optimal_portfolio = EfficientFrontierPoint(
        expected_return=round(opt_ret, 6),
        volatility=round(opt_vol, 6),
        sharpe_ratio=round(opt_sharpe, 6),
        weights={s: round(float(w), 6) for s, w in zip(symbols, optimal_weights)},
    )

    # Per-asset statistics
    annual_vols = np.sqrt(np.diag(cov_matrix))
    asset_stats = [
        AssetStats(
            symbol=s,
            expected_annual_return=round(float(expected_returns[i]), 6),
            annual_volatility=round(float(annual_vols[i]), 6),
            weight=round(float(optimal_weights[i]), 6),
        )
        for i, s in enumerate(symbols)
    ]

    # Efficient frontier: 20 points from min-return to max-return
    frontier_points: list[EfficientFrontierPoint] = []
    ret_min = float(expected_returns.min())
    ret_max = float(expected_returns.max())
    if ret_min < ret_max:
        for target in np.linspace(ret_min, ret_max, 20):
            weights = _optimize_for_target_return(
                target, expected_returns, cov_matrix, n
            )
            if weights is not None:
                p_ret, p_vol, p_sharpe = _portfolio_performance(
                    weights, expected_returns, cov_matrix, risk_free_rate
                )
                frontier_points.append(
                    EfficientFrontierPoint(
                        expected_return=round(p_ret, 6),
                        volatility=round(p_vol, 6),
                        sharpe_ratio=round(p_sharpe, 6),
                        weights={
                            s: round(float(w), 6) for s, w in zip(symbols, weights)
                        },
                    )
                )

    emit_application_metric(
        "OptimizationCompleted",
        service="portfolio_optimizer",
        operation="optimize_portfolio",
        properties={
            "symbols": ",".join(symbols),
            "risk_tolerance": str(req.risk_tolerance),
            "market": req.market,
        },
    )
    log_event(
        "optimization_completed",
        symbols=symbols,
        market=req.market,
        risk_tolerance=req.risk_tolerance,
        risk_free_rate=risk_free_rate,
        optimal_return=opt_ret,
        optimal_volatility=opt_vol,
        var_95=var_95,
    )

    return OptimizationResponse(
        symbols=symbols,
        market=req.market,
        risk_tolerance=req.risk_tolerance,
        risk_free_rate=round(risk_free_rate, 6),
        var_95=round(var_95, 2),
        optimal_portfolio=optimal_portfolio,
        asset_stats=asset_stats,
        efficient_frontier=frontier_points,
    )
