"""Project Pulse REST API and background scheduler."""

import os
from contextlib import asynccontextmanager
from typing import Annotated

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from psycopg import Connection, errors, sql
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import delivery
from .agents import create_task, finish_task, intake, monitor
from .contracts import (
    Contact,
    Decision,
    Document,
    Incoming,
    Project,
    Rules,
    Strict,
    Title,
    WorkItem,
)
from .db import DEMO, MODE, ROOT, connect, log, migrate, settings
from .demo import SCENARIOS, TARGETS, enrich_demo, scenario, seed
from .providers import add_document, provider, retrieve
from .security import User, authenticate, users


def tick():
    """Recover scheduled work using the current database date."""
    with connect() as db:
        monitor(db, settings(db, True))


@asynccontextmanager
async def lifespan(app):
    """Prepare schema and run periodic, duplicate-safe monitoring."""
    users()
    provider()
    with connect() as db:
        if os.getenv("PULSE_MANAGED_SCHEMA") == "true":
            if settings(db, True)["mode"] != MODE:
                raise RuntimeError("Workspace mode does not match")
        else:
            migrate(db)
        if (
            DEMO
            and not db.execute("SELECT id FROM projects LIMIT 1").fetchone()
        ):
            seed(db)
        elif DEMO:
            enrich_demo(db)
    tick()
    scheduler = BackgroundScheduler()
    scheduler.add_job(
        tick, "interval", minutes=1, coalesce=True, max_instances=1
    )
    if not DEMO:
        scheduler.add_job(
            delivery.dispatch, "interval", seconds=5, max_instances=1
        )
    scheduler.start()
    yield
    scheduler.shutdown()


app = FastAPI(
    title="Project Pulse",
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/docs" if DEMO else None,
    redoc_url=None,
)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=os.getenv("PULSE_HOSTS", "localhost,127.0.0.1").split(","),
)


@app.middleware("http")
async def headers(request: Request, call_next):
    """Restrict browser writes to same-origin clients and prevent embedding."""
    if request.method not in {"GET", "HEAD"}:
        origin = request.headers.get("origin")
        if origin and origin != str(request.base_url).rstrip("/"):
            from fastapi.responses import JSONResponse

            return JSONResponse(
                {"detail": "Fremder Ursprung"}, status_code=403
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path != "/docs":
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
        )
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


def transaction(request: Request):
    """Serialize writes and provide consistent read snapshots."""
    try:
        with connect() as db:
            if request.method == "GET":
                db.execute(
                    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
                )
            else:
                settings(db, True)
            yield db
    except errors.UniqueViolation as exc:
        raise HTTPException(409, "Eintrag existiert bereits") from exc


DB = Annotated[Connection, Depends(transaction, scope="function")]
Actor = Annotated[User, Depends(authenticate)]


def record(db, table, key, user):
    """Load an authorized record from an internal table."""

    row = db.execute(
        sql.SQL("SELECT * FROM {} WHERE id=%s").format(sql.Identifier(table)),
        (key,),
    ).fetchone()
    if not row:
        raise HTTPException(404, "Eintrag nicht gefunden")
    user.check(row["id"] if table == "projects" else row["project_id"])
    return row


@app.get("/api/state")
def state(user: Actor, db: DB, project_id: int | None = None):
    """Return a project-scoped snapshot of the workspace."""
    user.require("manager", "editor", "viewer")
    if project_id is not None:
        record(db, "projects", project_id, user)
    admin = user.role == "admin" and project_id is None
    ids = user.projects if project_id is None else [project_id]
    result = {
        "rules": settings(db),
        "user": user,
        "users": users() if admin else [],
        "provider": provider().model,
        "smtp": delivery.available() and not DEMO,
        "scenarios": SCENARIOS if DEMO and project_id is None else [],
        "targets": TARGETS if DEMO and project_id is None else [],
        "ai_available": bool(
            DEMO
            and os.getenv("PULSE_DEMO_AI") == "yes"
            and os.getenv("OPENAI_API_KEY")
        ),
    }
    result["projects"] = db.execute(
        """SELECT * FROM projects
        WHERE %s OR id=ANY(%s) ORDER BY id""",
        (admin, ids),
    ).fetchall()
    for table in (
        "contacts",
        "messages",
        "tasks",
        "actions",
        "audit",
        "documents",
    ):
        columns = (
            "id,project_id,title,body,added" if table == "documents" else "*"
        )
        query = sql.SQL(
            "SELECT {} FROM {} WHERE %s OR project_id=ANY(%s) ORDER BY id DESC"
        ).format(sql.SQL(columns), sql.Identifier(table))
        if table == "audit":
            query += sql.SQL(" LIMIT 500")
        result[table] = db.execute(query, (admin, ids)).fetchall()
    return result


@app.post("/api/demo/analyze")
def analyze_demo(mail: Incoming, user: Actor, db: DB):
    """Analyze an explicitly submitted example using the configured model."""
    from .providers import OpenAIProvider

    require_demo(user)
    if os.getenv("PULSE_DEMO_AI") != "yes" or not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(403, "KI-Zugang nicht konfiguriert")
    return intake(db, mail, settings(db), engine=OpenAIProvider())


@app.post("/api/messages")
def ingest(mail: Incoming, user: Actor, db: DB):
    """Accept an authenticated gateway event."""
    user.require("intake")
    rules = settings(db)
    result = intake(db, mail, rules)
    monitor(db, rules)
    return result


@app.post("/api/messages/{mid}/assign/{pid}")
def assign(mid: int, pid: int, user: Actor, db: DB):
    """Resolve an ambiguous event once after human review."""
    user.require()
    record(db, "projects", pid, user)
    msg = db.execute(
        """UPDATE messages SET project_id=%s WHERE id=%s
        AND project_id IS NULL RETURNING *""",
        (pid, mid),
    ).fetchone()
    if not msg:
        raise HTTPException(409, "Keine offene Zuordnung")
    today = settings(db)["today"]
    log(
        db,
        pid,
        today,
        user.name,
        "Projekt bestätigt",
        msg["subject"],
        message=mid,
    )
    create_task(db, msg, today)
    return {"id": mid}


@app.post("/api/actions/{aid}")
def review(aid: int, decision: Decision, user: Actor, db: DB):
    """Authorize and apply an explicit decision to one draft."""
    user.require("manager")
    row = record(db, "actions", aid, user)
    delivery.decide(db, row, decision, settings(db)["today"], user.name)
    return {"id": aid}


@app.post("/api/tasks/{tid}/complete")
def complete(tid: int, user: Actor, db: DB):
    """Mark a dependency as satisfied after explicit user input."""
    user.require("manager", "editor")
    record(db, "tasks", tid, user)
    if db.execute(
        """SELECT 1 FROM actions WHERE task_id=%s
        AND status IN ('pending','deferred')""",
        (tid,),
    ).fetchone():
        user.require("manager")
    finish_task(db, tid, settings(db)["today"], user.name)
    return {"id": tid}


@app.post("/api/projects")
def new_project(data: Project, user: Actor, db: DB):
    """Create an explicitly approved project."""
    user.require()
    if (data.latitude is None) != (data.longitude is None):
        raise HTTPException(422, "Beide Koordinaten angeben")
    item = db.execute(
        """INSERT INTO projects(name,kind,phase,owner,progress,grid_budget,
        operator,megawatts,latitude,longitude)
        VALUES(%(name)s,%(kind)s,%(phase)s,%(owner)s,%(progress)s,
        %(grid_budget)s,%(operator)s,%(megawatts)s,%(latitude)s,%(longitude)s)
        RETURNING id""",
        data.model_dump(),
    ).fetchone()
    log(
        db,
        item["id"],
        settings(db)["today"],
        user.name,
        "Projekt angelegt",
        data.name,
    )
    return item


@app.put("/api/projects/{pid}")
def update_project(pid: int, data: Project, user: Actor, db: DB):
    """Record a human-approved project status update."""
    user.require("manager")
    old = record(db, "projects", pid, user)
    if old["name"] != data.name:
        raise HTTPException(409, "Projektname ist festgelegt")
    fields = {**old, **data.model_dump(exclude_unset=True)}
    if (fields["latitude"] is None) != (fields["longitude"] is None):
        raise HTTPException(422, "Beide Koordinaten angeben")
    db.execute(
        """UPDATE projects SET kind=%(kind)s,phase=%(phase)s,
        owner=%(owner)s,progress=%(progress)s,grid_budget=%(grid_budget)s,
        operator=%(operator)s,megawatts=%(megawatts)s,
        latitude=%(latitude)s,longitude=%(longitude)s
        WHERE id=%(id)s""",
        fields,
    )
    log(
        db,
        pid,
        settings(db)["today"],
        user.name,
        "Projekt aktualisiert",
        data.phase,
        before=old,
        after=fields,
    )
    return {"id": pid}


@app.post("/api/projects/{pid}/contacts")
def contact(pid: int, data: Contact, user: Actor, db: DB):
    """Confirm a stakeholder destination for a project."""
    user.require("manager")
    record(db, "projects", pid, user)
    item = db.execute(
        """INSERT INTO contacts(project_id,name,email,role,company)
        VALUES(%(id)s,%(name)s,%(email)s,%(role)s,%(company)s) RETURNING id""",
        {**data.model_dump(), "id": pid},
    ).fetchone()
    log(
        db,
        pid,
        settings(db)["today"],
        user.name,
        "Kontakt bestätigt",
        data.name,
    )
    return item


@app.post("/api/projects/{pid}/documents")
def document(pid: int, data: Document, user: Actor, db: DB):
    """Authorize, embed and persist project knowledge."""
    user.require("manager", "editor")
    record(db, "projects", pid, user)
    day = settings(db)["today"]
    item = add_document(db, pid, data, day)
    log(
        db,
        pid,
        day,
        user.name,
        "Dokument indexiert",
        data.title,
        document=item["id"],
    )
    return item


@app.get("/api/projects/{pid}/search")
def search(
    pid: int,
    q: Annotated[str, Query(min_length=1, max_length=500)],
    user: Actor,
    db: DB,
):
    """Retrieve the closest project excerpts by cosine distance."""
    record(db, "projects", pid, user)
    user.require("manager", "editor", "viewer")
    return retrieve(db, pid, q)


@app.put("/api/rules")
def update_rules(data: Rules, user: Actor, db: DB):
    """Apply validated rules and immediately evaluate pending work."""
    user.require()
    db.execute(
        """UPDATE settings SET interval_days=%(interval_days)s,
        alert_days=%(alert_days)s,max_reminders=%(max_reminders)s,
        auto_follow=%(auto_follow)s""",
        data.model_dump(),
    )
    rules = settings(db)
    log(
        db,
        None,
        rules["today"],
        user.name,
        "Regeln bestätigt",
        "Monitoring",
        **data.model_dump(),
    )
    monitor(db, rules)
    return rules


def require_demo(user):
    """Deny all simulation controls in live deployments."""
    user.require()
    if not DEMO:
        raise HTTPException(404)


class Simulation(Strict):
    """Replay-safe scenario identifier."""

    event_id: Title


@app.post("/api/demo/scenario/{index}")
def simulate(index: int, data: Simulation, user: Actor, db: DB):
    """Inject one labeled fictional event."""
    require_demo(user)
    if len(data.event_id) > 175:
        raise HTTPException(422, "Ereignis-ID zu lang")
    return scenario(db, index, "demo-" + data.event_id, settings(db))


@app.post("/api/demo/advance/{days}")
def advance(days: int, user: Actor, db: DB):
    """Fast-forward monitoring without waiting for the background job."""
    require_demo(user)
    if days not in (1, 7, 14, 30):
        raise HTTPException(422, "Ungültiger Zeitraum")
    db.execute("UPDATE settings SET today=today+%s", (days,))
    rules = settings(db)
    log(db, None, rules["today"], user.name, "Zeit simuliert", f"+{days} Tage")
    monitor(db, rules)
    return rules


@app.post("/api/demo/reset")
def reset(user: Actor, db: DB):
    """Restore only the dedicated demo database."""
    require_demo(user)
    db.execute("""TRUNCATE projects,contacts,documents,messages,tasks,
        actions,audit""")
    seed(db)
    return {"reset": True}


DIST = ROOT / "frontend/dist"
app.mount("/assets", StaticFiles(directory=DIST / "assets", check_dir=False))


@app.get("/", include_in_schema=False)
def frontend():
    """Serve the versioned React bundle from the same origin."""
    return FileResponse(DIST / "index.html")


@app.get("/health", include_in_schema=False)
def health():
    """Verify database readiness."""
    with connect() as db:
        db.execute("SELECT id FROM settings")
    return {"ok": True}


@app.post("/api/projects/{pid}/tasks")
def new_task(pid: int, data: WorkItem, user: Actor, db: DB):
    """Track a manual task or a previously sent request awaiting a reply."""
    user.require("manager", "editor")
    record(db, "projects", pid, user)
    rules = settings(db)
    today = rules["today"]
    if data.last_contact and (
        not data.contact_id or data.last_contact > today
    ):
        raise HTTPException(422, "Kontakt und bisheriges Versanddatum prüfen")
    for table, key in (
        ("contacts", data.contact_id),
        ("tasks", data.dependency),
    ):
        if (
            key is not None
            and record(db, table, key, user)["project_id"] != pid
        ):
            raise HTTPException(422, "Verweis gehört zu einem anderen Projekt")
    item = db.execute(
        """INSERT INTO tasks(project_id,title,started,due,contact_id,
        dependency,waiting,last_contact,automatic)
        VALUES(%s,%s,%s,%s,%s,%s,%s,%s,false) RETURNING id""",
        (
            pid,
            data.title,
            data.last_contact or today,
            data.due,
            data.contact_id,
            data.dependency,
            bool(data.last_contact),
            data.last_contact,
        ),
    ).fetchone()
    log(
        db,
        pid,
        today,
        user.name,
        "Aufgabe angelegt",
        data.title,
        task=item["id"],
    )
    monitor(db, rules)
    return item
