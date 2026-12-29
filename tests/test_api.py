import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, Ticket, engine
from app.main import app


class MockPredictor:
    def predict(self, text: str) -> dict:
        return {
            "predicted_queue": "Technical Support",
            "confidence": 0.92,
            "top_predictions": [
                {"queue": "Technical Support", "probability": 0.92},
                {"queue": "IT Support", "probability": 0.08},
            ],
            "model_version": "mock-v1",
            "inference_latency_ms": 0.5,
        }


@pytest.fixture
def client(monkeypatch):
    # Reset tickets table cleanly before every test
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        db.query(Ticket).delete()
        db.commit()

    import app.main as main_mod

    if hasattr(main_mod, "TicketPredictor"):
        monkeypatch.setattr(main_mod, "TicketPredictor", MockPredictor)
    monkeypatch.setattr("app.predictor.TicketPredictor", MockPredictor)

    with TestClient(app) as test_client:
        app.state.predictor = MockPredictor()
        yield test_client


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["model_loaded"] is True


def test_create_ticket(client):
    payload = {
        "subject": "Login issue",
        "description": "Cannot access my account since morning.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
        "priority": "High",
    }
    response = client.post("/api/tickets", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["ticket_number"].startswith("TKT-")
    assert data["assigned_queue"] == "Technical Support"
    assert data["assigned_agent"] == "Unassigned"
    assert data["needs_review"] is False


def test_get_ticket(client):
    payload = {
        "subject": "Billing question",
        "description": "Need an invoice copy for last month.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
    }
    created = client.post("/api/tickets", json=payload).json()
    response = client.get(f"/api/tickets/{created['id']}")
    assert response.status_code == 200
    assert response.json()["id"] == created["id"]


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


def test_invalid_priority(client):
    payload = {
        "subject": "Urgent problem",
        "description": "System is down completely right now.",
        "customer_name": "Test User",
        "customer_email": "test@example.com",
        "priority": "SuperHigh",
    }
    response = client.post("/api/tickets", json=payload)
    assert response.status_code == 400


def test_missing_ticket(client):
    response = client.get("/api/tickets/999999")
    assert response.status_code == 404


def test_update_and_resolve_ticket(client):
    created = client.post(
        "/api/tickets",
        json={
            "subject": "Password reset failed",
            "description": "Reset link returns a 500 error.",
            "customer_name": "Test User",
            "customer_email": "test@example.com",
        },
    ).json()

    response = client.patch(
        f"/api/tickets/{created['id']}",
        json={
            "assigned_agent": "Vijval (Manager)",
            "status": "Resolved",
            "resolution_note": "Cleared expired token and issued fresh reset link.",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["assigned_agent"] == "Vijval (Manager)"
    assert data["status"] == "Resolved"
    assert data["resolution_note"] is not None
    assert data["resolved_at"] is not None


def test_delete_ticket(client):
    created = client.post(
        "/api/tickets",
        json={
            "subject": "Duplicate ticket",
            "description": "Submitted twice by mistake.",
            "customer_name": "Test User",
            "customer_email": "test@example.com",
        },
    ).json()

    del_res = client.delete(f"/api/tickets/{created['id']}")
    assert del_res.status_code == 204
    assert client.get(f"/api/tickets/{created['id']}").status_code == 404
