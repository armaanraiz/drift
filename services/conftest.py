from types import SimpleNamespace

import pytest

from backend.auth import get_current_user
from services.dashboard.app.main import app as dashboard_app
from services.data_collection.app.main import app as collection_app
from services.data_retrieval.app.main import app as retrieval_app
from services.replay.app.main import app as replay_app
from services.holdings.app.main import app as holdings_app
from services.portfolio_optimizer.app.main import app as optimizer_app


@pytest.fixture(autouse=True)
def override_service_auth():
    def fake_current_user():
        return SimpleNamespace(id=1, email="test@example.com", full_name="Test User")

    protected_apps = (
        collection_app,
        retrieval_app,
        dashboard_app,
        holdings_app,
        optimizer_app,
        replay_app,
    )

    for app in protected_apps:
        app.dependency_overrides[get_current_user] = fake_current_user

    yield

    for app in protected_apps:
        app.dependency_overrides.clear()
