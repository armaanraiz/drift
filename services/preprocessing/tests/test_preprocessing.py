from fastapi.testclient import TestClient
from services.preprocessing.app.main import app

client = TestClient(app)


def sample_payload():
    return {
        "records": [
            {
                "date": "2024-01-01",
                "open": 100,
                "high": 110,
                "low": 95,
                "close": 105,
                "volume": 1000,
            },
            {
                "date": "2024-01-02",
                "open": 105,
                "high": 115,
                "low": 100,
                "close": 110,
                "volume": 1500,
            },
        ]
    }


def test_preprocess_endpoint_works():
    response = client.post("/preprocess", json=sample_payload())
    assert response.status_code == 200


def test_spread_calculation():
    response = client.post("/preprocess", json=sample_payload())
    data = response.json()

    assert data["records"][0]["spread"] == 15
    assert data["records"][1]["spread"] == 15


def test_daily_return_calculation():
    response = client.post("/preprocess", json=sample_payload())
    data = response.json()

    assert data["records"][0]["daily_return"] is None

    expected = (110 - 105) / 105
    actual = data["records"][1]["daily_return"]

    assert abs(actual - expected) < 1e-6


def test_empty_records():
    response = client.post("/preprocess", json={"records": []})
    assert response.status_code == 200
    assert response.json()["records"] == []


def test_missing_records_field():
    res = client.post("/preprocess", json={})
    assert res.status_code == 422


def test_output_structure():
    res = client.post("/preprocess", json=sample_payload())
    record = res.json()["records"][0]

    assert "spread" in record
    assert "daily_return" in record
