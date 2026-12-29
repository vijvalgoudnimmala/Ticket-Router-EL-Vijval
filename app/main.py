import base64
import hashlib
import hmac
import json
import os
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import IS_SQLITE, AuditLog, Ticket, TicketEvent, User, get_db, init_db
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
ALLOWED_ROLES = ["Customer", "Agent", "Manager", "Admin"]
SLA_HOURS = {"Urgent": 2, "High": 6, "Medium": 24, "Low": 48}
TICKET_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # Excludes confusing 0/O/1/I

AUTH_SECRET = os.getenv("AUTH_SECRET", "ticketrouter-change-this-secret").encode()
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@ticketrouter.app").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin@1234")


def generate_ticket_number(db: Session) -> str:
    for _ in range(20):
        code = "".join(secrets.choice(TICKET_ALPHABET) for _ in range(8))
        candidate = f"TKT-{code}"
        if not db.query(Ticket.id).filter(Ticket.ticket_number == candidate).first():
            return candidate
    return f"TKT-{secrets.token_hex(5).upper()}"


def log_event(db: Session, ticket_id: int, step: str, detail: str, actor: str = "System"):
    db.add(TicketEvent(ticket_id=ticket_id, step=step, detail=detail, actor=actor))


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000)
    return f"{salt}:{dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, digest = stored.split(":", 1)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000)
        return hmac.compare_digest(dk.hex(), digest)
    except Exception:
        return False


def create_token(user: User) -> str:
    payload = base64.urlsafe_b64encode(
        json.dumps(
            {"id": user.id, "email": user.email, "role": user.role, "name": user.name}
        ).encode()
    ).decode()
    sig = hmac.new(AUTH_SECRET, payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def decode_token(authorization: str | None) -> dict | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload, sig = token.split(".", 1)
        expected = hmac.new(AUTH_SECRET, payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        return json.loads(base64.urlsafe_b64decode(payload.encode()).decode())
    except Exception:
        return None


def require_user(authorization: str | None = Header(default=None)) -> dict:
    user = decode_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Please log in to continue")
    return user


def require_staff(user: dict = Depends(require_user)) -> dict:
    if user.get("role") not in ["Admin", "Manager", "Agent"]:
        raise HTTPException(status_code=403, detail="Admin, Manager, or Agent access required")
    return user


def require_admin(user: dict = Depends(require_user)) -> dict:
    if user.get("role") not in ["Admin", "Manager"]:
        raise HTTPException(status_code=403, detail="Admin or Manager access required")
    return user


def seed_admin():
    db = next(get_db())
    try:
        existing = db.query(User).filter(User.email == ADMIN_EMAIL).first()
        if not existing:
            db.add(
                User(
                    name="Vijval (Admin)",
                    email=ADMIN_EMAIL,
                    password_hash=hash_password(ADMIN_PASSWORD),
                    role="Admin",
                )
            )
            db.commit()
    finally:
        db.close()


def serialize_ticket(row: Ticket) -> dict:
    sla_h = SLA_HOURS.get(row.priority, 24)
    created = row.created_at
    if created and created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    sla_due = (created + timedelta(hours=sla_h)).isoformat() if created else None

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
        "sla_hours": sla_h,
        "sla_due_at": sla_due,
        "created_at": created.isoformat() if created else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "resolved_at": row.resolved_at.isoformat() if row.resolved_at else None,
    }


def serialize_event(ev: TicketEvent) -> dict:
    return {
        "id": ev.id,
        "step": ev.step,
        "detail": ev.detail,
        "actor": ev.actor,
        "created_at": ev.created_at.isoformat() if ev.created_at else None,
    }


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_admin()
    app.state.predictor = TicketPredictor()
    yield


app = FastAPI(
    title="TicketRouter API",
    description="AI-powered support ticket platform with Auth, RBAC, Timeline Tracking & Audit Logs",
    version="2.2.0",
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


class SignupRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=200)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class RoleUpdate(BaseModel):
    role: str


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


@app.post("/api/auth/signup", status_code=201)
def signup(body: SignupRequest, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        name=body.name.strip(),
        email=email,
        password_hash=hash_password(body.password),
        role="Customer",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {
        "token": create_token(user),
        "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role},
    }


@app.post("/api/auth/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {
        "token": create_token(user),
        "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role},
    }


@app.get("/api/auth/me")
def me(user: dict = Depends(require_user)):
    return {"user": user}


@app.get("/api/agents")
def list_agents():
    return {"agents": AVAILABLE_AGENTS}




class PredictPreviewRequest(BaseModel):
    subject: str = ""
    description: str = ""


@app.post("/api/predict-preview")
def predict_preview(body: PredictPreviewRequest):
    combined = f"{body.subject} {body.description}".strip()
    if len(combined) < 5:
        raise HTTPException(status_code=400, detail="Provide more text for preview")
    prediction = app.state.predictor.predict(combined)
    needs_review = prediction["confidence"] < CONFIDENCE_THRESHOLD
    return {
        "predicted_queue": prediction["predicted_queue"],
        "assigned_queue": "Manual Review" if needs_review else prediction["predicted_queue"],
        "confidence": float(prediction["confidence"]),
        "needs_review": needs_review,
        "top_predictions": prediction["top_predictions"],
        "inference_latency_ms": prediction.get("inference_latency_ms"),
    }


@app.post("/api/tickets", status_code=201)
def create_ticket(
    ticket: TicketCreate,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    if ticket.priority not in ALLOWED_PRIORITIES:
        raise HTTPException(status_code=400, detail="Invalid priority")

    auth_user = decode_token(authorization)
    customer_email = ticket.customer_email.strip().lower()
    customer_name = ticket.customer_name.strip()
    actor = customer_name
    if auth_user and auth_user.get("role") == "Customer":
        customer_email = auth_user["email"]
        customer_name = auth_user.get("name") or customer_name
        actor = customer_name

    prediction = app.state.predictor.predict(ticket.subject + " " + ticket.description)
    needs_review = prediction["confidence"] < CONFIDENCE_THRESHOLD
    assigned_queue = "Manual Review" if needs_review else prediction["predicted_queue"]

    row = Ticket(
        ticket_number=generate_ticket_number(db),
        subject=ticket.subject.strip(),
        description=ticket.description.strip(),
        customer_name=customer_name,
        customer_email=customer_email,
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

    # Record initial timeline steps for Amazon-style tracker
    log_event(db, row.id, "Ticket Submitted", f"Received from {customer_name} ({ticket.priority} priority)", actor)
    conf_pct = round(float(prediction["confidence"]) * 100)
    if needs_review:
        log_event(
            db,
            row.id,
            "Flagged for Manual Review",
            f"AI predicted {prediction['predicted_queue']} at {conf_pct}% confidence (< {int(CONFIDENCE_THRESHOLD * 100)}% threshold)",
            "AI Router",
        )
    else:
        log_event(
            db,
            row.id,
            "AI Routed",
            f"Assigned to {assigned_queue} queue ({conf_pct}% confidence)",
            "AI Router",
        )
    db.commit()
    return serialize_ticket(row)


@app.get("/api/tickets")
def list_tickets(
    status: str | None = None,
    queue: str | None = None,
    agent: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(Ticket)
    auth_user = decode_token(authorization)
    if auth_user and auth_user.get("role") == "Customer":
        q = q.filter(Ticket.customer_email == auth_user["email"])

    if status:
        q = q.filter(Ticket.status == status)
    if queue:
        q = q.filter(Ticket.assigned_queue == queue)
    if agent:
        q = q.filter(Ticket.assigned_agent == agent)

    rows = q.order_by(Ticket.id.desc()).limit(limit).all()
    results = [serialize_ticket(r) for r in rows]
    return {"count": len(results), "tickets": results}


@app.get("/api/tickets/{ticket_ref}/track")
def track_ticket(
    ticket_ref: str,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    ref = ticket_ref.strip()
    if ref.isdigit():
        row = db.query(Ticket).filter(Ticket.id == int(ref)).first()
    else:
        row = db.query(Ticket).filter(Ticket.ticket_number == ref.upper()).first()
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")

    auth_user = decode_token(authorization)
    if auth_user and auth_user.get("role") == "Customer" and row.customer_email != auth_user["email"]:
        raise HTTPException(status_code=403, detail="You can only track your own tickets")

    events = (
        db.query(TicketEvent)
        .filter(TicketEvent.ticket_id == row.id)
        .order_by(TicketEvent.created_at.asc(), TicketEvent.id.asc())
        .all()
    )
    return {
        "ticket": serialize_ticket(row),
        "events": [serialize_event(ev) for ev in events],
    }


@app.get("/api/tickets/{ticket_id}")
def get_ticket(
    ticket_id: int,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    row = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")
    auth_user = decode_token(authorization)
    if auth_user and auth_user.get("role") == "Customer" and row.customer_email != auth_user["email"]:
        raise HTTPException(status_code=403, detail="You can only view your own tickets")
    return serialize_ticket(row)


@app.patch("/api/tickets/{ticket_id}")
def update_ticket(
    ticket_id: int,
    update: TicketUpdate,
    user: dict = Depends(require_staff),
    db: Session = Depends(get_db),
):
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

    actor = user.get("name") or user.get("email") or "Staff"

    if "assigned_agent" in changes and changes["assigned_agent"] != row.assigned_agent:
        log_event(db, row.id, "Agent Assigned", f"Assigned to {changes['assigned_agent']}", actor)
    if "assigned_queue" in changes and changes["assigned_queue"] != row.assigned_queue:
        log_event(db, row.id, "Queue Updated", f"Moved to {changes['assigned_queue']}", actor)
    if "priority" in changes and changes["priority"] != row.priority:
        log_event(db, row.id, "Priority Changed", f"Changed to {changes['priority']}", actor)
    if "status" in changes and changes["status"] != row.status:
        note = changes.get("resolution_note") or ""
        step_name = (
            "Ticket Resolved"
            if changes["status"] == "Resolved"
            else "Ticket Reopened"
            if changes["status"] == "Open" and row.status in ["Resolved", "Closed"]
            else f"Status: {changes['status']}"
        )
        detail = note if note else f"Status updated from {row.status} to {changes['status']}"
        log_event(db, row.id, step_name, detail, actor)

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
def delete_ticket(
    ticket_id: int,
    user: dict = Depends(require_staff),
    db: Session = Depends(get_db),
):
    row = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Ticket not found")

    db.add(
        AuditLog(
            entity_type="ticket",
            entity_ref=row.ticket_number,
            summary=f"Deleted ticket '{row.subject}' ({row.customer_email})",
            deleted_by=user.get("email") or "admin",
        )
    )
    db.query(TicketEvent).filter(TicketEvent.ticket_id == row.id).delete()
    db.delete(row)
    db.commit()
    return Response(status_code=204)


# ---------------- Admin User Management & Audit Log ----------------
@app.get("/api/admin/users")
def list_users(user: dict = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.id.desc()).all()
    counts = dict(
        db.query(Ticket.customer_email, func.count(Ticket.id))
        .group_by(Ticket.customer_email)
        .all()
    )
    return {
        "count": len(users),
        "users": [
            {
                "id": u.id,
                "name": u.name,
                "email": u.email,
                "role": u.role,
                "ticket_count": counts.get(u.email, 0),
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in users
        ],
    }


@app.patch("/api/admin/users/{user_id}")
def update_user_role(
    user_id: int,
    body: RoleUpdate,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if body.role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail=f"Role must be one of {ALLOWED_ROLES}")
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.role = body.role
    db.commit()
    db.refresh(target)
    return {"id": target.id, "name": target.name, "email": target.email, "role": target.role}


@app.delete("/api/admin/users/{user_id}", status_code=204)
def delete_user(
    user_id: int,
    admin: dict = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == admin.get("id"):
        raise HTTPException(status_code=400, detail="You cannot delete your own active admin account")

    db.add(
        AuditLog(
            entity_type="user",
            entity_ref=target.email,
            summary=f"Permanently deleted {target.role} account '{target.name}'",
            deleted_by=admin.get("email") or "admin",
        )
    )
    db.delete(target)
    db.commit()
    return Response(status_code=204)


@app.get("/api/admin/audit")
def list_audit_logs(admin: dict = Depends(require_admin), db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(50).all()
    return {
        "count": len(logs),
        "logs": [
            {
                "id": l.id,
                "entity_type": l.entity_type,
                "entity_ref": l.entity_ref,
                "summary": l.summary,
                "deleted_by": l.deleted_by,
                "deleted_at": l.deleted_at.isoformat() if l.deleted_at else None,
            }
            for l in logs
        ],
    }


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
