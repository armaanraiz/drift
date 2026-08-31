import os
from contextlib import asynccontextmanager
from time import perf_counter
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import Response

from .auth import router as auth_router
from .observability import configure_logging, emit_application_metric, log_event
from services.dashboard.app.router import router as dashboard_router
from services.data_collection.app.router import router as collection_router
from services.data_retrieval.app.router import router as retrieval_router
from services.holdings.app.router import router as holdings_router
from services.portfolio_optimizer.app.router import router as optimizer_router
from services.replay.app.router import router as playground_router

from .db.migrate import run_migrations
from .db.session import database_enabled


def _cors_origins() -> list[str]:
    raw_origins = os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
    )
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


@asynccontextmanager
async def _app_lifespan(_app: FastAPI):
    if database_enabled():
        applied = run_migrations()
        if applied:
            log_event("db_migrations_applied", versions=",".join(applied))
    yield


def create_app() -> FastAPI:
    configure_logging()
    root_path = os.getenv("API_ROOT_PATH", "")
    app = FastAPI(
        title="DRIFT API",
        version="0.1.0",
        description=(
            "Unified DRIFT API for authentication, market data collection, "
            "historical retrieval, and portfolio dashboard generation."
        ),
        root_path=root_path,
        lifespan=_app_lifespan,
        openapi_tags=[
            {
                "name": "auth",
                "description": (
                    "Create accounts, sign in with email and password, and inspect "
                    "the currently authenticated user."
                ),
            },
            {
                "name": "collection",
                "description": (
                    "Fetch market data from upstream providers and return the "
                    "normalized records."
                ),
            },
            {
                "name": "retrieval",
                "description": (
                    "Retrieve historical price data for a symbol, using cached "
                    "database records when available."
                ),
            },
            {
                "name": "dashboard",
                "description": (
                    "Generate portfolio analytics and dashboard-ready metrics from "
                    "submitted holdings."
                ),
            },
            {
                "name": "holdings",
                "description": (
                    "Manage user portfolios and holdings. Create portfolios, "
                    "add, update, and remove stock holdings."
                ),
            },
            {
                "name": "optimizer",
                "description": (
                    "Markowitz mean-variance portfolio optimization. Computes the "
                    "efficient frontier and suggests optimal allocations based on "
                    "risk tolerance."
                ),
            },
            {
                "name": "playground",
                "description": (
                    "Run a candle-by-candle market playground session and execute "
                    "simulated long-only market trades."
                ),
            },
            {
                "name": "health",
                "description": "Operational endpoints for checking API and database status.",
            },
        ],
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth_router)
    app.include_router(collection_router, prefix="/collection", tags=["collection"])
    app.include_router(retrieval_router, tags=["retrieval"])
    app.include_router(dashboard_router, tags=["dashboard"])
    app.include_router(holdings_router, tags=["holdings"])
    app.include_router(optimizer_router, prefix="/optimizer", tags=["optimizer"])
    app.include_router(playground_router, tags=["playground"])

    @app.middleware("http")
    async def observability_middleware(request: Request, call_next) -> Response:
        request_id = request.headers.get("x-request-id", str(uuid4()))
        start = perf_counter()

        try:
            response = await call_next(request)
        except Exception as exc:
            duration_ms = round((perf_counter() - start) * 1000, 2)
            route = request.scope.get("path", request.url.path)
            emit_application_metric(
                "RequestCount",
                service="api",
                operation=route,
                properties={
                    "method": request.method,
                    "status_code": 500,
                    "status_group": "5xx",
                },
            )
            emit_application_metric(
                "RequestLatencyMs",
                duration_ms,
                unit="Milliseconds",
                service="api",
                operation=route,
                properties={"method": request.method, "status_code": 500},
            )
            emit_application_metric(
                "RequestErrors",
                service="api",
                operation=route,
                properties={
                    "method": request.method,
                    "status_code": 500,
                    "status_group": "5xx",
                },
            )
            log_event(
                "request_failed",
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                route=route,
                status_code=500,
                duration_ms=duration_ms,
                error_type=type(exc).__name__,
            )
            raise

        duration_ms = round((perf_counter() - start) * 1000, 2)
        route = request.scope.get("path", request.url.path)
        status_group = f"{response.status_code // 100}xx"
        response.headers["x-request-id"] = request_id

        emit_application_metric(
            "RequestCount",
            service="api",
            operation=route,
            properties={
                "method": request.method,
                "status_code": response.status_code,
                "status_group": status_group,
            },
        )
        emit_application_metric(
            "RequestLatencyMs",
            duration_ms,
            unit="Milliseconds",
            service="api",
            operation=route,
            properties={"method": request.method, "status_code": response.status_code},
        )
        if response.status_code >= 400:
            emit_application_metric(
                "RequestErrors",
                service="api",
                operation=route,
                properties={
                    "method": request.method,
                    "status_code": response.status_code,
                    "status_group": status_group,
                },
            )

        log_event(
            "request_completed",
            request_id=request_id,
            method=request.method,
            path=request.url.path,
            route=route,
            status_code=response.status_code,
            duration_ms=duration_ms,
        )
        return response

    @app.get(
        "/health",
        tags=["health"],
        summary="Check API health",
        description=(
            "Returns whether the unified API is running and whether database access "
            "is currently configured."
        ),
        response_description="Current API and database health status.",
    )
    def health() -> dict[str, str]:
        status = "enabled" if database_enabled() else "disabled"
        emit_application_metric(
            "HealthChecks",
            service="api",
            operation="health",
            properties={"database": status},
        )
        return {"status": "ok", "database": status}

    return app


app = create_app()
