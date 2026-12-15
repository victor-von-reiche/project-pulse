"""Strict API and inference contracts."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Title = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=180,
        pattern=r"^[^\r\n\x00]+$",
    ),
]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=254,
        pattern=r"^[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$",
    ),
]
Body = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=12000,
        pattern=r"^[^\x00]+$",
    ),
]


class Strict(BaseModel):
    """Reject undeclared fields in requests and model outputs."""

    model_config = ConfigDict(extra="forbid")


class Incoming(Strict):
    """A stable gateway identifier deduplicates retries."""

    event_id: Title
    sender: Email
    subject: Title
    body: Body
    reply_to_task: int | None = None


class Analysis(Strict):
    """Semantic observations without executable commands or recipients."""

    intent: Literal[
        "offer",
        "rejection",
        "land",
        "objection",
        "conditional",
        "acceptance",
        "document",
        "contract",
        "deadline",
        "grid",
        "status",
        "information",
        "request",
    ]
    summary: Title
    missing: Title | None
    deadline: date | None
    urgent: bool
    task: Title | None
    recommendation: Title


class Decision(Strict):
    """Guard against approval from a stale browser tab."""

    version: int = Field(ge=1)
    decision: Literal["save", "approve", "reject", "defer"]
    body: Body


class Rules(Strict):
    """Administrative monitoring limits."""

    interval_days: int = Field(ge=1, le=90)
    alert_days: int = Field(ge=0, le=30)
    max_reminders: int = Field(ge=1, le=5)
    auto_follow: bool


class Project(Strict):
    """Manually verified portfolio information."""

    name: Title
    kind: Title
    owner: Title
    phase: Title
    operator: Title | None = None
    megawatts: float | None = Field(default=None, gt=0, le=100000)
    latitude: float | None = Field(default=None, ge=47, le=55.15)
    longitude: float | None = Field(default=None, ge=5.8, le=15.1)
    grid_budget: int | None = Field(default=None, ge=1, le=10000000000)
    progress: int = Field(ge=0, le=100)


class Contact(Strict):
    """Verified destination for outgoing correspondence."""

    name: Title
    email: Email
    company: Title
    role: Title


class Document(Strict):
    """A searchable project note, decision or document excerpt."""

    title: Title
    body: Body


class WorkItem(Strict):
    """Manually verified task or outbound request."""

    title: Title
    due: date
    contact_id: int | None = None
    dependency: int | None = None
    last_contact: date | None = None


class DraftText(Strict):
    """Unprivileged model output for human review."""

    body: Body
