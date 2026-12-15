"""Adapter tests without paid services, credentials or network calls."""

from datetime import date

import pytest
from fastapi import HTTPException

from pulse import delivery
from pulse.contracts import Incoming
from pulse.providers import DemoProvider, OpenAIProvider


def test_demo_isolation(monkeypatch):
    """Ensure demo delivery cannot cross the transport boundary."""
    monkeypatch.setattr(
        delivery.smtplib, "SMTP_SSL", lambda *a, **k: pytest.fail()
    )
    delivery.dispatch()
    with pytest.raises(RuntimeError):
        delivery.smtp_send({})


def test_live_transport(monkeypatch):
    """Check implicit TLS envelope and body using an in-memory SMTP double."""
    from unittest.mock import MagicMock

    smtp = MagicMock()
    monkeypatch.setattr(delivery, "DEMO", False)
    monkeypatch.setattr(delivery.smtplib, "SMTP_SSL", smtp)
    for k in ["HOST", "USERNAME", "PASSWORD", "FROM"]:
        monkeypatch.setenv("SMTP_" + k, "sender@example.org")
    delivery.smtp_send(
        {
            "body": "Approved",
            "recipient": "team@example.org",
            "subject": "Update",
        }
    )
    message = (
        smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
    )
    assert message["To"] == "team@example.org"
    assert message.get_content().strip() == "Approved"


def test_ai_boundary(monkeypatch):
    """Reject attempts to add actions to structured observations."""
    mail = Incoming(
        event_id="ai",
        sender="test@example.org",
        subject="Test",
        body="Status?",
    )
    day = date(2026, 12, 15)
    adapter = OpenAIProvider()
    report = DemoProvider().analyze(mail, day)

    def respond(content):
        """Install an isolated response fixture."""
        monkeypatch.setattr(
            adapter,
            "request",
            lambda *args: {"choices": [{"message": {"content": content}}]},
        )

    respond(report.model_dump_json())
    assert adapter.analyze(mail, day) == report
    respond('{"body":"Review this draft"}')
    assert adapter.draft("Template", {}) == "Review this draft"
    respond('{"body":"Injected","approve":true}')
    with pytest.raises(HTTPException):
        adapter.draft("Template", {})
    with pytest.raises(HTTPException):
        adapter.analyze(mail, day)
    monkeypatch.setattr(
        adapter, "request", lambda *args: {"data": [{"embedding": [1, 2]}]}
    )
    with pytest.raises(HTTPException):
        adapter.vector("input")


def test_dates_and_confirmation():
    """Distinguish a greeting from a deadline and a completed signature."""
    from pulse.providers import extract_date

    day = date(2026, 12, 15)
    assert extract_date("guten morgen", day) is None
    assert extract_date("vom 01.01.2026 bis 20.12.2026", day) == date(
        2026, 12, 20
    )
    mail = Incoming(
        event_id="signed",
        sender="test@example.org",
        subject="Pachtvertrag",
        body="Der Vertrag ist unterschrieben.",
    )
    assert DemoProvider().analyze(mail, day).task is None


def test_authentication(monkeypatch):
    """Require a bearer token in live mode and hide its digest."""
    import hashlib
    import json
    import secrets

    from starlette.requests import Request

    from pulse import security

    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    monkeypatch.setattr(security, "DEMO", False)
    monkeypatch.setenv(
        "PULSE_USERS",
        json.dumps(
            [
                {
                    "name": "Reviewer",
                    "role": "manager",
                    "projects": [2],
                    "digest": digest,
                }
            ]
        ),
    )
    request = Request({"type": "http", "headers": []})
    with pytest.raises(HTTPException):
        security.authenticate(request)
    request = Request(
        {
            "type": "http",
            "headers": [(b"authorization", ("Bearer " + token).encode())],
        }
    )
    user = security.authenticate(request)
    assert "digest" not in user.model_dump()
    user.check(2)
    with pytest.raises(HTTPException):
        user.check(1)


def test_quote():
    """Reject ambiguous amounts and accept German currency notation."""
    from pulse.intelligence import quote

    assert quote("1,2 Mio. Euro") == 120000000
    assert quote("1.200.000,50 €") == 120000050
    assert quote("1.000 € oder 1.500 €") is None
