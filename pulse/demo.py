"""Reproducible fictional portfolio and simulation events."""

from datetime import timedelta

from fastapi import HTTPException
from psycopg.types.json import Jsonb

from .agents import intake, monitor
from .contracts import Analysis, Document, Incoming
from .db import DEMO, log, settings
from .providers import add_document

PORTFOLIO = [
    (
        "Hof Lindenau",
        "Agri-PV",
        "Netzprüfung",
        42,
        "Netzservice",
        "Westfeld Netz",
        "Netzbetreiber",
        "Lageplan für Netzanschluss",
        "Flur 18, vier Modulfelder, Einspeisepunkt Nord.",
    ),
    (
        "Speicher Havelblick",
        "Batteriespeicher",
        "Flächensicherung",
        26,
        "Flächenverwaltung",
        "Gut Havelaue",
        "Eigentümer",
        "Pachtvertrag",
        "Option für die Speicherfläche bis Ende März verlängert.",
    ),
    (
        "Solarpark Eichenfeld",
        "Agri-PV",
        "Genehmigung",
        65,
        "Genehmigungsstelle",
        "Bauamt Weidetal",
        "Behörde",
        "Bauantrag",
        "Stellungnahme zur Entwässerung noch offen.",
    ),
    (
        "Börde West",
        "Hybrid",
        "Netzprüfung",
        48,
        "Anschlussservice",
        "Landstrom Mitte",
        "Netzbetreiber",
        "Netzanfrage",
        "Antrag auf 18 MW Einspeiseleistung am Umspannwerk West.",
    ),
    (
        "Sonnenhof Altmühl",
        "Agri-PV",
        "Finanzierung",
        74,
        "Fondsmanagement",
        "Helio Fonds",
        "Investorin",
        "Quartalsbericht",
        "Finanzierungsrunde und Ertragsprüfung laufen.",
    ),
    (
        "Speicher Nordheide",
        "Batteriespeicher",
        "Bau",
        86,
        "Bauleitung",
        "Küstentiefbau",
        "Bauunternehmen",
        "Bauzeitenplan",
        "Fundament freigegeben. Kabelarbeiten ab Januar.",
    ),
    (
        "Wiesenbach",
        "Agri-PV",
        "Machbarkeit",
        15,
        "Hofbetrieb",
        "Hof am Bach",
        "Landwirtin",
        "Nutzungsplan",
        "Weidehaltung unter aufgeständerten Modulen vorgesehen.",
    ),
    (
        "Feldmark Süd",
        "Hybrid",
        "Gutachten",
        34,
        "Gutachterbüro",
        "Schallraum",
        "Gutachter",
        "Schallgutachten",
        "Messpunkte an der südlichen Grundstücksgrenze.",
    ),
    (
        "Kiefernhöhe",
        "Agri-PV",
        "Planung",
        38,
        "Planungsbüro",
        "Solarbüro Ost",
        "Projektteam",
        "Entwurfsplanung",
        "Abstände zur Baumreihe wurden angepasst.",
    ),
    (
        "Speicher Moorgrund",
        "Batteriespeicher",
        "Inbetriebnahme",
        94,
        "Abnahmeteam",
        "Energiewerk Au",
        "Projektteam",
        "Abnahmeprotokoll",
        "Technische Abnahme erfolgt. Übergabe steht aus.",
    ),
]
SCENARIOS = [
    "Fehlender Lageplan",
    "Unterschrift ausstehend",
    "Neue Behördenfrist",
    "Netzzusage ausstehend",
    "Status für Investor",
    "Anschlussangebot über Budget",
    "Flächenangebot eines Landwirts",
    "Einwand zur Bewirtschaftung",
]
TARGETS = [0, 1, 2, 3, 4, 0, 6, 1]
SITES = [
    (11.52, 48.64, 21, "Westfeld Netz", "conditional", 22, 650000),
    (12.74, 52.46, 32, "Landstrom Mitte", "pending", None, None),
    (8.02, 48.33, 14, "Westfeld Netz", "accepted", 19, 365000),
    (11.12, 52.07, 18, "Landstrom Mitte", "pending", None, None),
    (10.72, 49.19, 27, "Westfeld Netz", "accepted", 28, 580000),
    (9.75, 53.42, 45, "Nordring Netz", "accepted", 33, 970000),
    (7.61, 51.57, 12, "Rheinbogen", "pending", None, None),
    (13.38, 51.26, 36, "Landstrom Mitte", "rejected", 47, None),
    (9.17, 50.35, 16, "Rheinbogen", "conditional", 32, 430000),
    (8.16, 53.18, 54, "Nordring Netz", "accepted", 24, 920000),
]


def enrich_demo(db):
    """Add geographic fixtures once, preserving existing demo edits."""
    if not DEMO:
        raise HTTPException(403)
    for project, site in zip(PORTFOLIO, SITES, strict=True):
        db.execute(
            """UPDATE projects SET longitude=%s,latitude=%s,
            megawatts=%s,operator=%s,baseline=%s,response_days=%s,
            baseline_cost=%s,grid_budget=%s
            WHERE name=%s AND baseline IS NULL""",
            (*site, site[-1] or 700000, project[0]),
        )
    if not db.execute(
        "SELECT id FROM messages WHERE event_id='initial-5'"
    ).fetchone():
        scenario(db, 5, "initial-5", settings(db))


OWNERS = ["Projektleitung Nord", "Projektleitung Mitte", "Projektleitung Süd"]


def scenario(db, index, event, rules):
    """Run a message or an outstanding outbound request through the agents."""
    if not DEMO or index not in range(len(TARGETS)):
        raise HTTPException(404)
    today = rules["today"]
    name = PORTFOLIO[TARGETS[index]][0]
    contact = db.execute(
        """SELECT c.* FROM contacts c JOIN projects p ON p.id=c.project_id
        WHERE p.name=%s ORDER BY c.id LIMIT 1""",
        (name,),
    ).fetchone()
    pid = contact["project_id"]
    existing = db.execute(
        "SELECT id,project_id FROM messages WHERE event_id=%s", (event,)
    ).fetchone()
    if existing:
        if existing["project_id"] != pid:
            raise HTTPException(409, "Ereignis-ID bereits verwendet")
        return {**existing, "duplicate": True}
    if index == 3:
        log(
            db,
            pid,
            today,
            "Monitoring",
            "Netzanfrage erfasst",
            "Anfrage vor 14 Tagen gesendet. Investition blockiert.",
        )
        history = db.execute(
            """INSERT INTO messages
            (project_id,event_id,sender,subject,body,received,analysis)
            VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (
                pid,
                event,
                contact["email"],
                "Eingang Ihrer Netzanschlussanfrage",
                "Ihre Anfrage ist eingegangen. Die technische Prüfung läuft.",
                today - timedelta(days=14),
                Jsonb(
                    Analysis(
                        intent="information",
                        summary="Eingangsbestätigung",
                        recommendation="Rückmeldung überwachen",
                        urgent=False,
                        deadline=None,
                        missing=None,
                        task=None,
                    ).model_dump()
                ),
            ),
        ).fetchone()
        task = db.execute(
            """INSERT INTO tasks
            (project_id,contact_id,message_id,title,started,due,last_contact,waiting)
            VALUES(%s,%s,%s,%s,%s,%s,%s,true) RETURNING id""",
            (
                pid,
                contact["id"],
                history["id"],
                "Netzanschlusszusage einholen",
                today - timedelta(days=14),
                today - timedelta(days=1),
                today - timedelta(days=14),
            ),
        ).fetchone()
        db.execute(
            """INSERT INTO tasks(project_id,title,started,due,dependency)
            VALUES(%s,'Investitionsentscheidung',%s,%s,%s)""",
            (pid, today, today + timedelta(days=4), task["id"]),
        )
        monitor(db, rules)
        return history
    bodies = [
        (
            "Für die Prüfung des Netzanschlusses fehlt der aktuelle Lageplan. "
            f"Bitte bis {(today + timedelta(days=2)):%d.%m.%Y} nachreichen."
        ),
        (
            "Der Vertrag ist nicht unterschrieben. Bitte stimmen Sie "
            "einen Termin zur Unterschrift mit uns ab."
        ),
        (
            f"Stellungnahme bitte bis {(today + timedelta(days=5)):%d.%m.%Y}. "
            "Nach Ablauf der Frist schließen wir die Anhörung ab."
        ),
        "",
        (
            "Für die Investitionsrunde benötigen wir einen aktuellen "
            "Statusbericht. Wie weit ist das Projekt fortgeschritten?"
        ),
        (
            "Ein Netzanschluss ist nur mit einer Netzerweiterung möglich. "
            "Die Anschlusskosten betragen 1.200.000 €. Bitte bestätigen Sie "
            "die Kostenübernahme innerhalb von 14 Tagen."
        ),
        (
            "Ich biete 19 Hektar für Agri-PV an. Die Fläche liegt an einem "
            "Wirtschaftsweg. Welche Informationen benötigen Sie?"
        ),
        (
            "Ich unterschreibe den Pachtvertrag erst, wenn die Durchfahrt "
            "für die Maschinen meines Pächters geklärt ist. Bitte um Rückruf."
        ),
    ]
    return intake(
        db,
        Incoming(
            event_id=event,
            sender=contact["email"],
            subject=f"{SCENARIOS[index]} · {name}",
            body=bodies[index],
        ),
        rules,
    )


def seed(db):
    """Initialize a fixed demo date and project histories."""
    if not DEMO:
        raise HTTPException(403)
    db.execute("""UPDATE settings SET today='2026-12-15',interval_days=14,
        alert_days=3,max_reminders=2,auto_follow=true""")
    rules = settings(db)
    today = rules["today"]
    for i, (
        name,
        kind,
        phase,
        progress,
        person,
        company,
        role,
        title,
        text,
    ) in enumerate(PORTFOLIO):
        pid = db.execute(
            """INSERT INTO projects(name,kind,phase,progress,owner)
            VALUES(%s,%s,%s,%s,%s) RETURNING id""",
            (name, kind, phase, progress, OWNERS[i % 3]),
        ).fetchone()["id"]
        email = f"kontakt{i + 1}@pulse.example"
        cid = db.execute(
            """INSERT INTO contacts(project_id,name,company,role,email)
            VALUES(%s,%s,%s,%s,%s) RETURNING id""",
            (pid, person, company, role, email),
        ).fetchone()["id"]
        then = today - timedelta(days=23 - i)
        add_document(db, pid, Document(title=title, body=text), then)
        add_document(
            db,
            pid,
            Document(
                title="Projektbeschluss",
                body=f"{OWNERS[i % 3]} bestätigt Phase {phase} für {name}.",
            ),
            then,
        )
        intake(
            db,
            Incoming(
                event_id=f"history-{i}",
                sender=email,
                subject=f"Projektrunde · {name}",
                body=f"Wir bestätigen den Termin für {name}.",
            ),
            {**rules, "today": then},
        )
        db.execute(
            """INSERT INTO tasks
            (project_id,title,started,due,completed,automatic)
            VALUES(%s,%s,%s,%s,%s,false)""",
            (
                pid,
                "Standort prüfen",
                then,
                then + timedelta(days=7),
                then + timedelta(days=5),
            ),
        )
        if i >= 5:
            db.execute(
                """INSERT INTO tasks
                (project_id,contact_id,title,started,due,automatic,waiting,last_contact)
                VALUES(%s,%s,%s,%s,%s,false,%s,%s)""",
                (
                    pid,
                    cid,
                    [
                        "Bauzeitenplan abstimmen",
                        "Fläche vermessen",
                        "Schallgutachten prüfen",
                        "Modulbelegung prüfen",
                        "Übergabe vereinbaren",
                    ][i - 5],
                    today - timedelta(days=5),
                    today + timedelta(days=[10, 18, 3, 14, 9][i - 5]),
                    i == 5,
                    today - timedelta(days=5),
                ),
            )
    for index, age in [(1, 11), (2, 2), (4, 1), (3, 0), (0, 0)]:
        scenario(
            db,
            index,
            f"initial-{index}",
            {**rules, "today": today - timedelta(days=age)},
        )
    monitor(db, rules)
    enrich_demo(db)
