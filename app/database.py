import os
import sqlite3
from pathlib import Path


DEFAULT_DB = Path(__file__).resolve().parents[1] / "ticketrouter.db"


def get_connection():
    db_path = os.getenv("TICKETROUTER_DB", str(DEFAULT_DB))

    connection = sqlite3.connect(db_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")

    return connection


def init_db():
    with get_connection() as connection:

        connection.execute("""
            CREATE TABLE IF NOT EXISTS tickets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ticket_number TEXT UNIQUE,
                subject TEXT NOT NULL,
                description TEXT NOT NULL,
                customer_name TEXT NOT NULL,
                customer_email TEXT NOT NULL,
                priority TEXT NOT NULL DEFAULT 'Medium',
                status TEXT NOT NULL DEFAULT 'Open',

                predicted_queue TEXT,
                confidence REAL,
                top_predictions TEXT,

                assigned_queue TEXT,
                assigned_agent TEXT,

                needs_review INTEGER NOT NULL DEFAULT 0,

                model_version TEXT,
                inference_latency_ms REAL,

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                resolved_at TEXT
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_tickets_status
            ON tickets(status)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_tickets_queue
            ON tickets(assigned_queue)
        """)

        connection.commit()
