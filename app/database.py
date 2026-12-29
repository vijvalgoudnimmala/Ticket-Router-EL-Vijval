import os
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import declarative_base, sessionmaker

RAW_URL = os.getenv("DATABASE_URL", "sqlite:///./tickets.db").strip()
if RAW_URL.startswith("postgres://"):
    DATABASE_URL = RAW_URL.replace("postgres://", "postgresql://", 1)
else:
    DATABASE_URL = RAW_URL

IS_SQLITE = DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if IS_SQLITE else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(200), unique=True, index=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(20), nullable=False, default="Customer")  # Admin, Manager, Agent, Customer
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Ticket(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    ticket_number = Column(String(32), unique=True, index=True, nullable=False)
    subject = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    customer_name = Column(String(100), nullable=False)
    customer_email = Column(String(200), nullable=False, index=True)
    priority = Column(String(20), nullable=False, default="Medium")
    status = Column(String(30), nullable=False, default="Open", index=True)

    predicted_queue = Column(String(100), nullable=False)
    confidence = Column(Float, nullable=False, default=0.0)
    top_predictions = Column(Text, nullable=False, default="[]")
    assigned_queue = Column(String(100), nullable=False, index=True)
    assigned_agent = Column(String(120), nullable=True, default="Unassigned")
    resolution_note = Column(Text, nullable=True)

    needs_review = Column(Boolean, nullable=False, default=False)
    model_version = Column(String(64), nullable=True)
    inference_latency_ms = Column(Float, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    resolved_at = Column(DateTime(timezone=True), nullable=True)


class TicketEvent(Base):
    __tablename__ = "ticket_events"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id", ondelete="CASCADE"), index=True, nullable=False)
    step = Column(String(80), nullable=False)
    detail = Column(Text, nullable=True)
    actor = Column(String(120), nullable=False, default="System")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(40), nullable=False)  # "ticket" | "user"
    entity_ref = Column(String(120), nullable=False)  # e.g. TKT-8F3K9A2Q or user email
    summary = Column(Text, nullable=False)
    deleted_by = Column(String(120), nullable=False)
    deleted_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


def init_db():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
