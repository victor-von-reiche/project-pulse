"""Transactional PostgreSQL connections and versioned schema installation."""

import hashlib
import os
from datetime import date
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
MODE = os.getenv("PULSE_MODE", "demo")
DEMO = MODE == "demo"
if MODE not in {"demo", "live"}:
    raise RuntimeError("Unknown PULSE_MODE")


def connect() -> psycopg.Connection:
    """Open one connection for an atomic unit of work."""
    return psycopg.connect(
        host=os.getenv("PGHOST", "127.0.0.1"),
        port=os.getenv("PGPORT", "55431"),
        user=os.getenv("PGUSER", "pulse"),
        dbname=os.getenv("PGDATABASE", "pulse"),
        password=os.environ["POSTGRES_PASSWORD"],
        connect_timeout=5,
        row_factory=dict_row,
        options="-c timezone=Europe/Berlin -c lock_timeout=15000",
    )


def migrate(db):
    """Serialize migrations and reject changes to installed versions."""
    db.execute("SELECT pg_advisory_xact_lock(8041001)")
    db.execute(
        "CREATE TABLE IF NOT EXISTS versions(name text PRIMARY KEY, sha text)"
    )
    for path in sorted((ROOT / "migrations/versions").glob("*.sql")):
        sql = path.read_text()
        sha = hashlib.sha256(sql.encode()).hexdigest()
        row = db.execute(
            "SELECT sha FROM versions WHERE name=%s", (path.name,)
        ).fetchone()
        if row and row["sha"] != sha:
            raise RuntimeError(f"Changed migration {path.name}")
        if not row:
            db.execute(sql)
            db.execute("INSERT INTO versions VALUES(%s,%s)", (path.name, sha))
    db.execute(
        "INSERT INTO settings(id,mode) VALUES(1,%s) ON CONFLICT DO NOTHING",
        (MODE,),
    )
    if settings(db)["mode"] != MODE:
        raise RuntimeError("Use separate databases for live and demo modes")


def settings(db, lock=False):
    """Fetch workspace rules and acquire the workflow lock for writes."""
    if lock:
        row = db.execute("SELECT * FROM settings FOR UPDATE").fetchone()
    else:
        row = db.execute("SELECT * FROM settings").fetchone()
    if not DEMO:
        row["today"] = db.execute("SELECT current_date AS day").fetchone()[
            "day"
        ]
    return row


def log(
    db,
    project: int | None,
    day: date,
    agent: str,
    title: str,
    reason: str,
    **evidence,
):
    """Record a decision together with references to its input data."""
    db.execute(
        """INSERT INTO audit
        (project_id,day,agent,title,reason,evidence,simulated)
        VALUES(%s,%s,%s,%s,%s,%s,%s)""",
        (project, day, agent, title, reason, Jsonb(evidence), DEMO),
    )
