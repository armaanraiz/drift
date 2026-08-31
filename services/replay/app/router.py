from fastapi import APIRouter, Depends

from backend.auth import get_current_user
from backend.db.models import User

from .schemas import (
    AnalyticsSummary,
    RealismSettings,
    ReplayControlsRequest,
    ReplayOrderCancelRequest,
    ReplayProgressionResponse,
    ReplaySessionState,
    ReplayTradeRequest,
    RiskSettings,
    StartSessionRequest,
)
from .service import (
    advance_session,
    cancel_order,
    end_session,
    get_analytics,
    get_progression,
    get_session_state,
    pause_session,
    place_trade,
    resume_session,
    start_session,
    update_controls,
    update_realism_settings,
    update_risk_settings,
)

router = APIRouter(prefix="/playground", dependencies=[Depends(get_current_user)])


@router.post(
    "/sessions/start",
    response_model=ReplaySessionState,
    summary="Start a playground trading session",
)
def start_playground(
    payload: StartSessionRequest,
    current_user: User = Depends(get_current_user),
):
    return start_session(current_user, payload)


@router.get("/sessions/{session_id}", response_model=ReplaySessionState)
def fetch_replay_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return get_session_state(session_id, current_user)


@router.post("/sessions/{session_id}/advance", response_model=ReplaySessionState)
def advance_replay_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return advance_session(session_id, current_user)


@router.post("/sessions/{session_id}/pause", response_model=ReplaySessionState)
def pause_replay_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return pause_session(session_id, current_user)


@router.post("/sessions/{session_id}/resume", response_model=ReplaySessionState)
def resume_replay_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return resume_session(session_id, current_user)


@router.post("/sessions/{session_id}/end", response_model=ReplaySessionState)
def end_replay_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return end_session(session_id, current_user)


@router.post("/sessions/{session_id}/trades", response_model=ReplaySessionState)
def execute_replay_trade(
    session_id: int,
    payload: ReplayTradeRequest,
    current_user: User = Depends(get_current_user),
):
    return place_trade(session_id, current_user, payload)


@router.post("/sessions/{session_id}/controls", response_model=ReplaySessionState)
def patch_replay_controls(
    session_id: int,
    payload: ReplayControlsRequest,
    current_user: User = Depends(get_current_user),
):
    return update_controls(session_id, current_user, payload)


@router.patch("/sessions/{session_id}/risk", response_model=ReplaySessionState)
def patch_replay_risk(
    session_id: int,
    payload: RiskSettings,
    current_user: User = Depends(get_current_user),
):
    return update_risk_settings(session_id, current_user, payload)


@router.patch("/sessions/{session_id}/realism", response_model=ReplaySessionState)
def patch_replay_realism(
    session_id: int,
    payload: RealismSettings,
    current_user: User = Depends(get_current_user),
):
    return update_realism_settings(session_id, current_user, payload)


@router.post(
    "/sessions/{session_id}/orders/{order_id}/cancel", response_model=ReplaySessionState
)
def cancel_pending_order(
    session_id: int,
    order_id: int,
    payload: ReplayOrderCancelRequest,
    current_user: User = Depends(get_current_user),
):
    return cancel_order(session_id, order_id, current_user, payload)


@router.get("/sessions/{session_id}/analytics", response_model=AnalyticsSummary)
def get_session_analytics(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return get_analytics(session_id, current_user)


@router.get(
    "/sessions/{session_id}/progression", response_model=ReplayProgressionResponse
)
def get_session_progression(
    session_id: int,
    current_user: User = Depends(get_current_user),
):
    return get_progression(session_id, current_user)
