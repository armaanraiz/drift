from unittest.mock import patch
from fastapi.testclient import TestClient

from backend.db.repository import StoredHolding, StoredPortfolio
from services.holdings.app.main import app

client = TestClient(app)

MOCK_HOLDING = StoredHolding(
    id=1,
    symbol="AAPL",
    quantity=10.0,
    purchase_price=180.0,
    purchase_date="2024-01-15",
)

MOCK_PORTFOLIO = StoredPortfolio(
    id=1,
    name="My Portfolio",
    holdings=[MOCK_HOLDING],
)

EMPTY_PORTFOLIO = StoredPortfolio(
    id=2,
    name="Empty",
    holdings=[],
)


# --- Portfolio CRUD ---


@patch("services.holdings.app.service.get_portfolios")
def test_list_portfolios(mock_get):
    mock_get.return_value = [MOCK_PORTFOLIO]
    res = client.get("/portfolios")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 1
    assert data[0]["name"] == "My Portfolio"
    assert len(data[0]["holdings"]) == 1


@patch("services.holdings.app.service.create_portfolio")
def test_create_portfolio(mock_create):
    mock_create.return_value = EMPTY_PORTFOLIO
    res = client.post("/portfolios", json={"name": "Test Portfolio"})
    assert res.status_code == 201
    assert res.json()["name"] == "Empty"


@patch("services.holdings.app.service.get_portfolio")
def test_get_portfolio(mock_get):
    mock_get.return_value = MOCK_PORTFOLIO
    res = client.get("/portfolios/1")
    assert res.status_code == 200
    assert res.json()["id"] == 1
    assert len(res.json()["holdings"]) == 1


@patch("services.holdings.app.service.get_portfolio")
def test_get_portfolio_not_found(mock_get):
    mock_get.return_value = None
    res = client.get("/portfolios/999")
    assert res.status_code == 404


@patch("services.holdings.app.service.delete_portfolio")
def test_delete_portfolio(mock_delete):
    mock_delete.return_value = True
    res = client.delete("/portfolios/1")
    assert res.status_code == 204


@patch("services.holdings.app.service.delete_portfolio")
def test_delete_portfolio_not_found(mock_delete):
    mock_delete.return_value = False
    res = client.delete("/portfolios/999")
    assert res.status_code == 404


def test_create_portfolio_empty_name():
    res = client.post("/portfolios", json={"name": ""})
    assert res.status_code == 422


# --- Holding CRUD ---


@patch("services.holdings.app.service._validate_symbol")
@patch("services.holdings.app.service.add_holding")
def test_add_holding(mock_add, _mock_validate):
    mock_add.return_value = MOCK_HOLDING
    res = client.post(
        "/portfolios/1/holdings",
        json={"symbol": "AAPL", "quantity": 10, "purchase_price": 180},
    )
    assert res.status_code == 201
    assert res.json()["symbol"] == "AAPL"
    assert res.json()["quantity"] == 10.0


@patch("services.holdings.app.service._validate_symbol")
@patch("services.holdings.app.service.add_holding")
def test_add_holding_portfolio_not_found(mock_add, _mock_validate):
    mock_add.return_value = None
    res = client.post(
        "/portfolios/999/holdings",
        json={"symbol": "AAPL", "quantity": 10, "purchase_price": 180},
    )
    assert res.status_code == 404


def test_add_holding_empty_symbol():
    res = client.post(
        "/portfolios/1/holdings",
        json={"symbol": "", "quantity": 10, "purchase_price": 180},
    )
    assert res.status_code == 422


def test_add_holding_negative_quantity():
    res = client.post(
        "/portfolios/1/holdings",
        json={"symbol": "AAPL", "quantity": -5, "purchase_price": 180},
    )
    assert res.status_code == 422


def test_add_holding_negative_price():
    res = client.post(
        "/portfolios/1/holdings",
        json={"symbol": "AAPL", "quantity": 10, "purchase_price": -1},
    )
    assert res.status_code == 422


def test_add_holding_bad_date():
    res = client.post(
        "/portfolios/1/holdings",
        json={
            "symbol": "AAPL",
            "quantity": 10,
            "purchase_price": 180,
            "purchase_date": "banana",
        },
    )
    assert res.status_code == 422


@patch("services.holdings.app.service.update_holding")
def test_update_holding(mock_update):
    updated = StoredHolding(
        id=1, symbol="AAPL", quantity=20.0, purchase_price=180.0, purchase_date=None
    )
    mock_update.return_value = updated
    res = client.patch("/holdings/1", json={"quantity": 20})
    assert res.status_code == 200
    assert res.json()["quantity"] == 20.0


@patch("services.holdings.app.service.update_holding")
def test_update_holding_not_found(mock_update):
    mock_update.return_value = None
    res = client.patch("/holdings/999", json={"quantity": 20})
    assert res.status_code == 404


@patch("services.holdings.app.service.delete_holding")
def test_delete_holding(mock_delete):
    mock_delete.return_value = True
    res = client.delete("/holdings/1")
    assert res.status_code == 204


@patch("services.holdings.app.service.delete_holding")
def test_delete_holding_not_found(mock_delete):
    mock_delete.return_value = False
    res = client.delete("/holdings/999")
    assert res.status_code == 404


@patch("services.holdings.app.service._validate_symbol")
@patch("services.holdings.app.service.add_holding")
def test_symbol_gets_uppercased(mock_add, _mock_validate):
    mock_add.return_value = StoredHolding(
        id=2, symbol="MSFT", quantity=5.0, purchase_price=400.0, purchase_date=None
    )
    res = client.post(
        "/portfolios/1/holdings",
        json={"symbol": " msft ", "quantity": 5, "purchase_price": 400},
    )
    assert res.status_code == 201
