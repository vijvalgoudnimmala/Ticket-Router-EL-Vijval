import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import IS_SQLITE, Ticket, get_db, init_db
from app.predictor import TicketPredictor

CONFIDENCE_THRESHOLD = 0.60
AVAILABLE_AGENTS = [
    "Unassigned",
    "Vijval (Manager)",
    "Tech Support Lead",
    "IT Support Agent",
    "Billing Specialist",
    "Product Specialist",
    "Customer Success",
]
ALLOWED_STATUSES = ["Open", "In Progress", "Pending", "Resolved", "Closed"]
ALLOWED_PRIORITIES = ["Low", "Medium", "High", "Urgent"]


def serialize_ticket(row: Ticket) -> dict:
    return {
        "id": row.id,
        "ticket_number": row.ticket_number,
        "subject": row.subject,
        "description": row.description,
        "customer_name": row.customer_name,
        "customer_email": row.customer_email,
        "priority": row.priority,
        "status": row.status,
        "predicted_queue": row.predicted_queue,
        "confidence": row.confidence,
        "top_predictions": json.loads(row.top_predictions or "[]"),
        "assigned_queue": row.assigned_queue,
        "assigned_agent": row.assigned_agent or "Unassigned",
        "resolution_note": row.resolution_note,
        "needs_review": bool(row.needs_review),
        "model_version": row.model_version,
        "inference_latency_ms": row.inference_latency_ms,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "resolved_at": row.resolved_at.isoformat() if row.resolved_at else None,
    }


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    app.state.predictor = TicketPredictor()
    yield


app = FastAPI(
    title="TicketRouter API",
    description="AI-powered customer support ticket management",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "TICKETROUTER_CORS_ORIGINS",
            "http://127.0.0.1:5173,http://localhost:5173,https://ticket-router-el-vijval.onrender.com",
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TicketCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5)
    customer_name: str = Field(min_length=2, max_length=100)
    customer_email: str = Field(min_length=5, max_length=200)
    priority: str = "Medium"


class TicketUpdate(BaseModel):
    status: str | None = None
    priority: str | None = None
    assigned_queue: str | None = None
    assigned_agent: str | None = None
    resolution_note: str | None = None


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "TicketRouter",
        "database": "sqlite" if IS_SQLITE else "postgres",
        "model_loaded": hasattr(app.state, "predictor"),
    }


@app.get("/api/agents")
def list_agents():
    return {"agents": AVAILABLE_AGENTS}


@app.post("/api/tickets", status_code=201)
def create_ticket(ticket: TicketCreate, db: Session = Depends(get_db)):
    if ticket.priority not in ALLOWED_PRIORITIES:
        raise HTTPException(status_code=400, detail="Invalid priority")

    prediction = app.state.predictor.predict(ticket.subject + " " + ticket.description)
    needs_review = prediction["confidence"] < CONFIDENCE_THRESHOLD
    assigned_queue = "Manual Review" if needs_review else prediction["predicted_queue"]

    row = Ticket(
        subject=ticket.subject.strip(),
        description=ticket.description.strip(),
        customer_name=ticket.customer_name.strip(),
        customer_email=ticket.customer_email.strip(),
        priority=ticket.priority,
        status="Open",
        predicted_queue=prediction["predicted_queue"],
        confidence=float(prediction["confidence"]),
        top_predictions=json.dumps(prediction["top_predictions"]),
        assigned_queue=assigned_queue,
        assigned_agent="Unassigned",
        needs_review=needs_review,
        model_version=prediction.get("model_version"),
        inference_latency_ms=prediction.get("inference_latency_ms"),
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    row.ticket_number = f"TKT-{row.id:06d}"
    db.commit()
    db.refresh(row)

    return serialize_ticket(row)


@app.get("/api/tickets")
def list_tickets(
    status: str | None = None,
    queue: str | None = None,
    agent: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(Ticket)
    if status:
        q = q.filter(Ticket.status == status)
    if queue:
        q = q.filter(Ticket.assigned_queue == queue)
    if agent:
        q = q.filter(Ticket.assigned_agent == agent)

    rows = q.order_by(Ticket.id.desc()).limit(limit).all()
    results = [serialize_ticket(r) for r in rows]
    return {"count": len(results), "tickets": results}


@app.get("/api/tickets/{ticket_id}")
def get_ticket(ticket_id: int, db: Session = Depends(get_db)):
    row = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return serialize_ticket(row)


@app.patch("/api/tickets/{ticket_id}")
def update_ticket(ticket_id: int, update: TicketUpdate, db: Session = Depends(get_db)):
    changes = update.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No updates provided")
    if "status" in changes and changes["status"] not in ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status")
    if "priority" in changes and changes["priority"] not in ALLOWED_PRIORITIES:
        raise HTTPException(status_code=400, detail="Invalid priority")

    row = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")

    for field, value in changes.items():
        setattr(row, field, value)

    if changes.get("assigned_queue"):
        row.needs_review = False
    if changes.get("status") in ["Resolved", "Closed"]:
        row.resolved_at = datetime.now(timezone.utc)
    elif changes.get("status"):
        row.resolved_at = None

    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return serialize_ticket(row)


@app.delete("/api/tickets/{ticket_id}", status_code=204)
def delete_ticket(ticket_id: int, db: Session = Depends(get_db)):
    row = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")
    db.delete(row)
    db.commit()
    return Response(status_code=204)


@app.get("/api/reports/summary")
def report_summary(db: Session = Depends(get_db)):
    rows = db.query(Ticket).all()
    totals = {
        "total_tickets": len(rows),
        "open_tickets": sum(1 for r in rows if r.status == "Open"),
        "in_progress": sum(1 for r in rows if r.status == "In Progress"),
        "pending": sum(1 for r in rows if r.status == "Pending"),
        "resolved": sum(1 for r in rows if r.status == "Resolved"),
        "closed": sum(1 for r in rows if r.status == "Closed"),
        "needs_review": sum(1 for r in rows if r.needs_review),
    }

    res_hours = []
    for r in rows:
        if r.resolved_at and r.created_at:
            c = r.created_at.replace(tzinfo=timezone.utc) if r.created_at.tzinfo is None else r.created_at
            res = r.resolved_at.replace(tzinfo=timezone.utc) if r.resolved_at.tzinfo is None else r.resolved_at
            res_hours.append((res - c).total_seconds() / 3600.0)

    cutoff = (datetime.now(timezone.utc) - timedelta(days=6)).date()
    daily_counts: dict[str, int] = {}
    for r in rows:
        if r.created_at:
            d = r.created_at.date()
            if d >= cutoff:
                key = d.isoformat()
                daily_counts[key] = daily_counts.get(key, 0) + 1

    return {
        "summary": totals,
        "average_resolution_hours": round(sum(res_hours) / len(res_hours), 2) if res_hours else None,
        "daily_volume": [{"date": k, "ticket_count": v} for k, v in sorted(daily_counts.items())],
    }


@app.get("/api/reports/queues")
def report_queues(db: Session = Depends(get_db)):
    rows = db.query(Ticket).all()
    buckets: dict[str, dict] = {}
    for r in rows:
        q = r.assigned_queue or "Unassigned"
        b = buckets.setdefault(
            q,
            {
                "queue": q,
                "total_tickets": 0,
                "open_tickets": 0,
                "in_progress": 0,
                "resolved": 0,
                "_confs": [],
            },
        )
        b["total_tickets"] += 1
        if r.status == "Open":
            b["open_tickets"] += 1
        elif r.status == "In Progress":
            b["in_progress"] += 1
        elif r.status == "Resolved":
            b["resolved"] += 1
        if r.confidence is not None:
            b["_confs"].append(r.confidence)

    results = []
    for b in buckets.values():
        confs = b.pop("_confs")
        b["average_ai_confidence"] = round(sum(confs) / len(confs), 4) if confs else None
        results.append(b)
    results.sort(key=lambda x: x["total_tickets"], reverse=True)
    return {"queue_count": len(results), "queues": results}
