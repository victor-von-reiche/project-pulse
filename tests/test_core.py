"""Integration checks against a transaction isolated PostgreSQL schema."""

import os
from datetime import date

import pytest
from fastapi import HTTPException

from pulse.agents import intake
from pulse.contracts import Decision, Incoming
from pulse.db import connect, migrate, settings
from pulse.delivery import decide


@pytest.fixture
def db():
    """Use a rollback-only database transaction for each example."""
    assert os.getenv("PGDATABASE", "").endswith("_test")
    with connect() as conn, conn.transaction(force_rollback=True):
        migrate(conn)
        conn.execute("""TRUNCATE projects,contacts,documents,messages,tasks,
            actions,audit RESTART IDENTITY""")
        conn.execute(
            "INSERT INTO projects VALUES(1,'Wiesenau','PV','Planung','Mia',20)"
        )
        conn.execute("""INSERT INTO contacts VALUES
            (1,1,'Eva','eva@example.org','Netz','Betrieb')""")
        yield conn


def test_approval(db):
    """Deduplicate intake and refuse a second approval."""
    rules = settings(db, True)
    mail = Incoming(
        event_id="one",
        sender="eva@example.org",
        subject="Antrag",
        body="Bitte Lageplan bis 18.12.2026 nachreichen.",
    )
    assert intake(db, mail, rules)["project_id"] == 1
    assert intake(db, mail, rules)["duplicate"]
    assert db.execute("SELECT count(*) n FROM tasks").fetchone()["n"] == 2
    assert db.execute("SELECT due FROM tasks WHERE message_id=1").fetchone()[
        "due"
    ] == date(2026, 12, 18)
    action = db.execute("SELECT * FROM actions").fetchone()
    assert action["status"] == "pending"
    decision = Decision(decision="approve", body="Manuell geprüft", version=1)
    decide(db, action, decision, rules["today"], "Test")
    sent = db.execute("SELECT * FROM actions").fetchone()
    assert sent["status"] == "sent" and sent["body"] == decision.body
    with pytest.raises(HTTPException):
        decide(db, sent, decision, rules["today"], "Test")
