"""Bearer authentication and project-scoped role checks."""

import hashlib
import hmac
import os
from typing import Literal

from fastapi import HTTPException, Request
from pydantic import Field, TypeAdapter

from .contracts import Strict, Title
from .db import DEMO


class User(Strict):
    """Read-only identity provisioned outside the model and browser."""

    name: Title
    role: Literal["admin", "manager", "editor", "viewer", "intake"]
    projects: list[int] = Field(default_factory=list)
    digest: str = Field(default="", exclude=True)

    def require(self, *roles):
        """Check the operation independently of the visible interface."""
        if self.role != "admin" and self.role not in roles:
            raise HTTPException(403, "Berechtigung fehlt")

    def check(self, pid):
        """Enforce project membership for each record."""
        if self.role != "admin" and pid not in self.projects:
            raise HTTPException(403, "Kein Projektzugriff")


def users():
    """Load hashed API credentials from deployment configuration."""
    if DEMO:
        return [User(name="Projektleitung Nord", role="admin")]
    records = TypeAdapter(list[User]).validate_json(
        os.getenv("PULSE_USERS", "[]")
    )
    if not records or any(len(user.digest) != 64 for user in records):
        raise RuntimeError("Configure PULSE_USERS with SHA-256 token digests")
    return records


def authenticate(request: Request):
    """Resolve the current API principal without storing raw tokens."""
    if DEMO:
        return users()[0]
    auth = request.headers.get("authorization", "")
    if auth.startswith("Bearer ") and len(auth) > 30:
        key = hashlib.sha256(auth[7:].encode()).hexdigest()
        for user in users():
            if hmac.compare_digest(key, user.digest):
                return user
    raise HTTPException(401, "Zugangsschlüssel erforderlich")
