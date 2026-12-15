"""Approval state machine and durable single-attempt SMTP outbox."""

import os
import smtplib
import ssl
from datetime import timedelta
from email.message import EmailMessage

from fastapi import HTTPException

from .db import DEMO, connect, log, settings


def available():
    """Report whether a delivery adapter has complete configuration."""
    return DEMO or all(
        os.getenv("SMTP_" + key)
        for key in ["HOST", "USERNAME", "PASSWORD", "FROM"]
    )


def decide(db, action, decision, today, actor):
    """Apply a versioned decision under the workspace lock."""
    if (
        action["status"] not in ("pending", "deferred")
        or decision.version != action["version"]
    ):
        raise HTTPException(409, "Entwurf bereits geändert. Bitte neu laden.")
    command = decision.decision
    if command == "approve" and not available():
        raise HTTPException(503, "SMTP nicht eingerichtet")
    status = {
        "save": action["status"],
        "approve": "queued",
        "reject": "rejected",
        "defer": "deferred",
    }[command]
    wake = today + timedelta(days=3) if command == "defer" else action["wake"]
    db.execute(
        """UPDATE actions SET status=%s,body=%s,wake=%s,decided=%s,
        version=version+1 WHERE id=%s""",
        (
            status,
            decision.body,
            wake,
            today if command in ("approve", "reject") else None,
            action["id"],
        ),
    )
    labels = {
        "save": "Entwurf gespeichert",
        "reject": "Abgelehnt",
        "approve": "Freigegeben",
        "defer": "Drei Tage zurückgestellt",
    }
    log(
        db,
        action["project_id"],
        today,
        actor,
        labels[command],
        action["subject"],
        action=action["id"],
        version=decision.version,
        edited=action["body"] != decision.body,
    )
    if command == "approve" and DEMO:
        delivered(db, action, today)


def delivered(db, action, today):
    """Persist the delivery receipt and restart monitoring for follow-ups."""
    db.execute(
        "UPDATE actions SET status='sent',sent=%s WHERE id=%s",
        (today, action["id"]),
    )
    if action["kind"] == "follow_up":
        db.execute(
            """UPDATE tasks SET last_contact=%s,reminders=reminders+1
            WHERE id=%s""",
            (today, action["task_id"]),
        )
    log(
        db,
        action["project_id"],
        today,
        "Communication",
        "Versand simuliert" if DEMO else "An SMTP übergeben",
        action["subject"],
        action=action["id"],
    )


def smtp_send(row):
    """Submit an approved plain-text message over authenticated TLS."""
    if DEMO:
        raise RuntimeError("Demo delivery is disabled")
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = row["recipient"]
    msg["Subject"] = row["subject"]
    msg.set_content(row["body"])
    with smtplib.SMTP_SSL(
        os.environ["SMTP_HOST"],
        int(os.getenv("SMTP_PORT", "465")),
        timeout=15,
        context=ssl.create_default_context(),
    ) as client:
        client.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        client.send_message(msg)


def dispatch():
    """Claim once and quarantine uncertain deliveries."""
    if DEMO or not available():
        return
    with connect() as db:
        row = db.execute("""UPDATE actions SET status='sending' WHERE id=(
            SELECT id FROM actions WHERE status='queued'
            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
            RETURNING *""").fetchone()
    if not row:
        return
    try:
        smtp_send(row)
    except (OSError, ValueError, smtplib.SMTPException):
        with connect() as db:
            db.execute(
                "UPDATE actions SET status='uncertain' WHERE id=%s",
                (row["id"],),
            )
            log(
                db,
                row["project_id"],
                settings(db)["today"],
                "Communication",
                "Versand prüfen",
                "SMTP-Status unklar. Kein automatischer Neuversand.",
                action=row["id"],
            )
    else:
        with connect() as db:
            delivered(db, row, settings(db)["today"])
