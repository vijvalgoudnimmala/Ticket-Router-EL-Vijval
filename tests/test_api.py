import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, Ticket, User, engine
from app.main import ADMIN_EMAIL, ADMIN_PASSWORD, app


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
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        db.query(Ticket).delete()
        db.query(User).delete()
        db.commit()

    import app.main as main_mod

    if hasattr(main_mod, "TicketPredictor"):
        monkeypatch.setattr(main_mod, "TicketPredictor", MockPredictor)
    monkeypatch.setattr("app.predictor.TicketPredictor", MockPredictor)

    with TestClient(app) as test_client:
        app.state.predictor = MockPredictor()
        yield test_client


def _admin_headers(client):
    res = client.post("/api/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
    assert response.json()["model_loaded"] is True


def test_signup_forces_customer_role(client):
    res = client.post(
        "/api/auth/signup",
        json={"name": "Alice", "email": "alice@example.com", "password": "Password123"},
    )
    assert res.status_code == 201
    assert res.json()["user"]["role"] == "Customer"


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
    assert response.json()["ticket_number"].startswith("TKT-")
    assert response.json()["assigned_queue"] == "Technical Support"


def test_get_ticket(client):
    created = client.post(
        "/api/tickets",
        json={
            "subject": "Billing question",
            "description": "Need an invoice copy for last month.",
            "customer_name": "Test User",
            "customer_email": "test@example.com",
        },
    ).json()
    response = client.get(f"/api/tickets/{created['id']}")
    assert response.status_code == 200
    assert response.json()["id"] == created["id"]


def test_list_tickets(client):
    client.post(
        "/api/tickets",
        json={
            "subject": "Network issue",
            "description": "Internet connection is not working.",
            "customer_name": "Test User",
            "customer_email": "test@example.com",
        },
    )
    response = client.get("/api/tickets")
    assert response.status_code == 200
    assert response.json()["count"] == 1


def test_invalid_priority(client):
    response = client.post(
        "/api/tickets",
        json={
            "subject": "Urgent problem",
            "description": "System is down completely right now.",
            "customer_name": "Test User",
            "customer_email": "test@example.com",
            "priority": "SuperHigh",
        },
    )
    assert response.status_code == 400


def test_missing_ticket(client):
    assert client.get("/api/tickets/999999").status_code == 404


def test_customer_cannot_update_or_delete(client):
    cust = client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "Password123"},
    ).json()
    headers = {"Authorization": f"Bearer {cust['token']}"}
    created = client.post(
        "/api/tickets",
        json={
            "subject": "Bob issue",
            "description": "Something is broken here.",
            "customer_name": "Bob",
            "customer_email": "bob@example.com",
        },
        headers=headers,
    ).json()
    assert client.patch(f"/api/tickets/{created['id']}", json={"status": "Resolved"}, headers=headers).status_code == 403
    assert client.delete(f"/api/tickets/{created['id']}", headers=headers).status_code == 403


def test_admin_update_resolve_and_delete(client):
    headers = _admin_headers(client)
    created = client.post(
        "/api/tickets",
        json={
            "subject": "Password reset failed",
            "description": "Reset link returns a 500 error.",
            "customer_name": "Test User",
            "customer_email": "test@example.com",
        },
    ).json()
    upd = client.patch(
        f"/api/tickets/{created['id']}",
        json={
            "assigned_agent": "Vijval (Manager)",
            "status": "Resolved",
            "resolution_note": "Issued fresh reset link.",
        },
        headers=headers,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "Resolved"
    assert upd.json()["resolution_note"] == "Issued fresh reset link."

    assert client.delete(f"/api/tickets/{created['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/tickets/{created['id']}").status_code == 404
