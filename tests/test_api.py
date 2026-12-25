
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    # Use an isolated temporary SQLite database
    db_path = tmp_path / "test_ticketrouter.db"
    monkeypatch.setenv("TICKETROUTER_DB", str(db_path))

    from app.database import init_db
    init_db()

    # Mock the ML predictor
    class MockPredictor:
        def predict(self, text):
            return {
                "predicted_queue": "Technical Support",
                "confidence": 0.92,
                "top_predictions": [
                    {"queue": "Technical Support", "confidence": 0.92},
                    {"queue": "IT Support", "confidence": 0.08},
                ],
                "model_version": "test-model-v1",
                "inference_latency_ms": 5.0,
            }

    import app.main as main_mod
    if hasattr(main_mod, "TicketPredictor"):
        monkeypatch.setattr(main_mod, "TicketPredictor", MockPredictor)
    monkeypatch.setattr("app.predictor.TicketPredictor", MockPredictor)

    with TestClient(app) as test_client:
        # Ensure mock predictor is active
        app.state.predictor = MockPredictor()
        yield test_client


def test_health_endpoint(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
    assert response.json()["model_loaded"] is True


def test_create_ticket(client):
    payload = {
        "subject": "Unable to access account",
        "description": "I cannot log in to my account.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
        "priority": "High",
    }

    response = client.post("/api/tickets", json=payload)

    assert response.status_code == 201

    data = response.json()
    assert data["ticket_number"].startswith("TKT-")
    assert data["predicted_queue"] == "Technical Support"
    assert data["assigned_queue"] == "Technical Support"
    assert data["needs_review"] is False


def test_get_ticket(client):
    payload = {
        "subject": "Payment failure",
        "description": "My payment was not processed.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
    }

    created = client.post("/api/tickets", json=payload)
    ticket_id = created.json()["id"]

    response = client.get(f"/api/tickets/{ticket_id}")

    assert response.status_code == 200
    assert response.json()["id"] == ticket_id


def test_list_tickets(client):
    payload = {
        "subject": "Network issue",
        "description": "Internet connection is not working.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
    }

    client.post("/api/tickets", json=payload)

    response = client.get("/api/tickets")

    assert response.status_code == 200
    assert response.json()["count"] == 1
    assert len(response.json()["tickets"]) == 1


def test_invalid_priority(client):
    payload = {
        "subject": "Account issue",
        "description": "Unable to access my account.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
        "priority": "Critical",
    }

    response = client.post("/api/tickets", json=payload)

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid priority"


def test_missing_ticket(client):
    response = client.get("/api/tickets/99999")

    assert response.status_code == 404
    assert response.json()["detail"] == "Ticket not found"
