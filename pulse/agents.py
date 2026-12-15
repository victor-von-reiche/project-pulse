"""Intake, task extraction, communication, risk and monitoring."""

from datetime import timedelta

from fastapi import HTTPException
from psycopg.types.json import Jsonb

from .contracts import Analysis, Incoming
from .db import log
from .intelligence import assess, observed, response_detail
from .providers import provider, retrieve


def match_project(db, mail):
    """Require one unambiguous project across all available signals."""
    text = f"{mail.subject} {mail.body}".casefold()
    ids = {
        row["id"]
        for row in db.execute("SELECT id,name FROM projects")
        if row["name"].casefold() in text
    }
    ids.update(
        row["project_id"]
        for row in db.execute(
            "SELECT project_id FROM contacts WHERE email=%s", (mail.sender,)
        )
    )
    return ids.pop() if len(ids) == 1 else None


def intake(db, mail: Incoming, rules, engine=None):
    """Process a gateway event once and defer uncertain assignments."""
    old = db.execute(
        "SELECT * FROM messages WHERE event_id=%s", (mail.event_id,)
    ).fetchone()
    if old:
        if any(
            old[key] != getattr(mail, key)
            for key in ("subject", "body", "sender")
        ):
            raise HTTPException(409, "Ereignis-ID bereits verwendet")
        return {"id": old["id"], "duplicate": True}
    today = rules["today"]
    pid = match_project(db, mail)
    report = observed((engine or provider()).analyze(mail, today), mail)
    msg = db.execute(
        """INSERT INTO messages
        (project_id,event_id,sender,subject,body,received,analysis)
        VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
        (
            pid,
            mail.event_id,
            mail.sender,
            mail.subject,
            mail.body,
            today,
            Jsonb(report.model_dump(mode="json")),
        ),
    ).fetchone()
    log(
        db,
        pid,
        today,
        "Intake",
        "Nachricht zugeordnet" if pid else "Zuordnung offen",
        "Eindeutiger Absender oder Projektname"
        if pid
        else "Zuordnung unklar. Bitte manuell prüfen.",
        message=msg["id"],
        intent=report.intent,
        model=(engine or provider()).model,
    )
    if pid:
        if mail.reply_to_task:
            reply = db.execute(
                """SELECT t.id FROM tasks t JOIN contacts c
                ON c.id=t.contact_id WHERE t.id=%s AND t.waiting
                AND t.completed IS NULL
                AND t.project_id=%s AND c.email=%s""",
                (mail.reply_to_task, pid, mail.sender),
            ).fetchone()
            if reply:
                db.execute(
                    "UPDATE tasks SET waiting=false WHERE id=%s",
                    (reply["id"],),
                )
                db.execute(
                    """UPDATE actions SET status='cancelled',
                    version=version+1 WHERE task_id=%s AND status IN
                    ('pending','deferred','queued')""",
                    (reply["id"],),
                )
                log(
                    db,
                    pid,
                    today,
                    "Monitoring",
                    "Rückfrage gestoppt",
                    "Antwort erhalten. Inhaltliche Prüfung bleibt offen.",
                    task=reply["id"],
                    message=msg["id"],
                )
        create_task(db, msg, today)
    return {"id": msg["id"], "project_id": pid}


def create_task(db, msg, today):
    """Persist actionable requirements and link dependent work."""
    report = Analysis.model_validate(msg["analysis"])
    if not report.task:
        return
    pid = msg["project_id"]
    contact = db.execute(
        "SELECT id FROM contacts WHERE project_id=%s AND email=%s",
        (pid, msg["sender"]),
    ).fetchone()
    try:
        docs = retrieve(db, pid, report.task)
    except HTTPException:
        docs = []
    facts = assess(db, msg, report, today, docs)
    due = report.deadline or today + timedelta(days=1 if report.urgent else 7)
    task = db.execute(
        """INSERT INTO tasks
        (project_id,message_id,contact_id,title,started,due)
        VALUES(%s,%s,%s,%s,%s,%s) RETURNING *""",
        (pid, msg["id"], contact and contact["id"], report.task, today, due),
    ).fetchone()
    log(
        db,
        pid,
        today,
        "Task",
        report.task,
        report.recommendation,
        message=msg["id"],
        task=task["id"],
        due=str(due),
        source="Nachricht" if report.deadline else "Interne Zielfrist",
    )
    critical = facts.get("grid") in {"over_budget", "rejected"}
    if critical:
        db.execute(
            "UPDATE tasks SET escalated=%s WHERE id=%s", (today, task["id"])
        )
    log(
        db,
        pid,
        today,
        "Monitoring",
        "Frist überwacht",
        f"Fällig am {due:%d.%m.%Y}",
        message=msg["id"],
        task=task["id"],
    )
    if report.missing or report.intent in {
        "objection",
        "land",
        "offer",
        "rejection",
        "conditional",
        "acceptance",
    }:
        dependency = {
            "document": "Vollständigkeit prüfen",
            "contract": "Vertragsprüfung",
            "objection": "Vertragsunterzeichnung",
            "land": "Übergabe an die Projektentwicklung",
            "offer": "Investitionsentscheidung",
            "rejection": "Investitionsentscheidung",
            "conditional": "Investitionsentscheidung",
            "acceptance": "Investitionsentscheidung",
        }
        title = dependency.get(report.intent, "Unterlagen prüfen")
        db.execute(
            """INSERT INTO tasks(project_id,title,started,due,dependency)
            VALUES(%s,%s,%s,%s,%s)""",
            (pid, title, today, due + timedelta(days=3), task["id"]),
        )
        log(
            db,
            pid,
            today,
            "Risk",
            f"{title} blockiert",
            f"Offene Voraussetzung · {report.missing or report.task}",
            message=msg["id"],
            critical=critical,
            task=task["id"],
        )
    if contact:
        prepare(db, task, today, report, docs, facts)
    else:
        log(
            db,
            pid,
            today,
            "Communication",
            "Empfänger ungeprüft",
            "Ohne bestätigten Projektkontakt ist kein Versand möglich.",
            message=msg["id"],
        )


def prepare(db, task, today, report=None, docs=None, facts=None):
    """Draft a contextual reply without disclosing raw retrieved content."""
    pid = task["project_id"]
    project = db.execute(
        "SELECT * FROM projects WHERE id=%s", (pid,)
    ).fetchone()
    contact = db.execute(
        "SELECT * FROM contacts WHERE id=%s AND project_id=%s",
        (task["contact_id"], pid),
    ).fetchone()
    if docs is None:
        try:
            docs = retrieve(db, pid, task["title"])
        except HTTPException:
            docs = []
    kind = "reply" if report else "follow_up"
    if report:
        detail = response_detail(report, project, facts or {}, task["due"])
        text = f"vielen Dank für Ihre Nachricht zu {project['name']}. {detail}"
    else:
        text = (
            f"am {task['last_contact']:%d.%m.%Y} haben wir Sie zu "
            f"„{task['title']}“ kontaktiert. Können Sie uns den Stand "
            f"für {project['name']} mitteilen?"
        )
    body = (
        f"Guten Tag {contact['name']},\n\n{text}\n\nFreundliche Grüße\n"
        f"{project['owner']}"
    )
    history = db.execute(
        """SELECT subject,body FROM messages
        WHERE project_id=%s AND sender=%s ORDER BY id DESC LIMIT 3""",
        (pid, contact["email"]),
    ).fetchall()
    try:
        body = provider().draft(
            body,
            {
                "intent": report.intent if report else kind,
                "documents": [
                    {"title": d["title"], "body": d["body"][:1200]}
                    for d in docs
                ],
                "history": [
                    {"subject": m["subject"], "body": m["body"][:1000]}
                    for m in history
                ],
            },
        )
    except HTTPException:
        log(
            db,
            pid,
            today,
            "Communication",
            "Vorlage verwendet",
            "KI-Entwurf nicht verfügbar. Text vor Freigabe prüfen.",
            task=task["id"],
        )
    aid = db.execute(
        """INSERT INTO actions
        (project_id,task_id,kind,recipient,subject,body,created)
        VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
        (
            pid,
            task["id"],
            kind,
            contact["email"],
            f"{project['name']} · {task['title']}",
            body,
            today,
        ),
    ).fetchone()["id"]
    log(
        db,
        pid,
        today,
        "Communication",
        "Antwort vorbereitet" if report else "Follow-up vorbereitet",
        "Externer Versand erfordert Freigabe. "
        + ("Kontext: " + docs[0]["title"] if docs else ""),
        message=task["message_id"],
        action=aid,
        task=task["id"],
        documents=[doc["id"] for doc in docs],
    )


def finish_task(db, tid, today, actor, reason="Aufgabe abgeschlossen"):
    """Complete an unblocked task and retire its pending correspondence."""
    row = db.execute(
        """UPDATE tasks SET completed=%s WHERE id=%s AND completed IS NULL
        AND NOT EXISTS(SELECT 1 FROM tasks p WHERE p.id=tasks.dependency
        AND p.completed IS NULL) AND NOT EXISTS(SELECT 1 FROM actions a
        WHERE a.task_id=tasks.id
        AND status IN ('queued','sending','uncertain'))
        RETURNING project_id,title""",
        (today, tid),
    ).fetchone()
    if not row:
        raise HTTPException(
            409, "Aufgabe abgeschlossen, blockiert oder im Versand"
        )
    db.execute(
        """UPDATE actions SET status='cancelled',version=version+1
        WHERE task_id=%s AND status IN ('pending','deferred')""",
        (tid,),
    )
    log(db, row["project_id"], today, actor, reason, row["title"], task=tid)


def monitor(db, rules):
    """Evaluate dates, dependencies and reminder limits."""
    today = rules["today"]
    for row in db.execute(
        """UPDATE actions SET status='pending',wake=NULL,version=version+1
        WHERE status='deferred' AND wake<=%s RETURNING project_id,id""",
        (today,),
    ):
        log(
            db,
            row["project_id"],
            today,
            "Monitoring",
            "Wiedervorlage",
            "Aufschub beendet",
            action=row["id"],
        )
    tasks = db.execute("""SELECT t.*,p.completed IS NULL
        AND p.id IS NOT NULL AS blocked
        FROM tasks t LEFT JOIN tasks p ON p.id=t.dependency
        WHERE t.completed IS NULL ORDER BY t.id""").fetchall()
    for task in tasks:
        tid, pid = task["id"], task["project_id"]
        late = (today - task["due"]).days
        if late >= rules["alert_days"] and not task["escalated"]:
            db.execute(
                "UPDATE tasks SET escalated=%s WHERE id=%s", (today, tid)
            )
            after = db.execute(
                """WITH RECURSIVE children AS (
                SELECT id,title FROM tasks WHERE dependency=%s
                AND completed IS NULL
                UNION SELECT t.id,t.title FROM tasks t JOIN children c
                ON t.dependency=c.id
                WHERE t.completed IS NULL) SELECT title FROM children""",
                (tid,),
            ).fetchall()
            impact = ", ".join(r["title"] for r in after)
            log(
                db,
                pid,
                today,
                "Risk",
                f"Eskalation · {task['title']}",
                f"Frist seit {late} Tagen erreicht."
                + (f" Blockiert: {impact}" if impact else ""),
                task=tid,
            )
        if (
            rules["auto_follow"]
            and task["waiting"]
            and not task["blocked"]
            and task["reminders"] < rules["max_reminders"]
            and (today - task["last_contact"]).days >= rules["interval_days"]
            and not db.execute(
                """SELECT id FROM actions WHERE task_id=%s
                AND status NOT IN ('sent','cancelled')""",
                (tid,),
            ).fetchone()
        ):
            log(
                db,
                pid,
                today,
                "Monitoring",
                "Rückmeldung ausstehend",
                f"Seit {task['last_contact']:%d.%m.%Y} ohne Antwort",
                task=tid,
            )
            prepare(db, task, today)
    db.execute("UPDATE settings SET last_check=clock_timestamp()")
