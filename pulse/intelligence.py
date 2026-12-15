"""Domain observations and deterministic financial review."""

import re
from decimal import Decimal

from psycopg.types.json import Jsonb

from .contracts import Analysis
from .db import log

PRICE = re.compile(
    r"(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d{1,12})(,\d{1,2})?"
    r"\s*(mio\.?|millionen)?\s*(?:€|eur(?:o)?\b)",
    re.IGNORECASE,
)
NEGATIVE = (
    r"kein\w* (?:freie\w* )?(?:einspeise|netz)?kapazität|"
    r"abgelehnt|absage|nicht möglich|keine zusage"
)
NETWORK = (
    r"netzanschluss|einspeis|netzzusage|anschlusskosten|"
    r"netzverknüpf|netzkapazität|netzbetreiber"
)


def quote(text):
    """Extract a single unambiguous German amount in cents."""
    matches = list(PRICE.finditer(text))
    if len(matches) != 1:
        return None
    whole, fraction, million = matches[0].groups()
    number = Decimal(
        whole.replace(".", "") + (fraction or "").replace(",", ".")
    )
    return int(number * 100 * (1000000 if million else 1))


def observed(report: Analysis, mail) -> Analysis:
    """Prioritize objections and financial terms over generic dates."""
    text = f"{mail.subject} {mail.body}".lower()
    if re.search(
        "durchfahrt|maschinenbreite|bewirtschaft|traktor|pächter", text
    ):
        intent, title = "objection", "Durchfahrt und Bewirtschaftung klären"
    elif re.search(
        "flächenangebot|fläche anbieten|biete.*hektar|biete.*\\bha\\b", text
    ):
        intent, title = "land", "Flächenangebot qualifizieren"
    elif re.search(NETWORK, text) and re.search(NEGATIVE, text):
        intent, title = "rejection", "Netzabsage prüfen"
    elif re.search(NETWORK, text) and PRICE.search(text):
        intent, title = "offer", "Anschlusskosten bewerten"
    elif re.search(NETWORK, text) and re.search(
        "unter vorbehalt|unter der bedingung|nur wenn", text
    ):
        intent, title = "conditional", "Anschlussbedingungen prüfen"
    elif re.search(NETWORK, text) and re.search(
        "verbindlich zugesagt|bestätigen den netzanschluss", text
    ):
        intent, title = "acceptance", "Netzzusage verifizieren"
    else:
        return report
    return Analysis(
        intent=intent,
        summary=mail.subject,
        task=title,
        missing=None,
        urgent=report.urgent or intent in {"offer", "rejection"},
        deadline=report.deadline,
        recommendation=title,
    )


def assess(db, msg, report, today, docs):
    """Evaluate document evidence, grid terms and costs for one case."""
    pid = msg["project_id"]
    mid = msg["id"]
    project = db.execute(
        "SELECT * FROM projects WHERE id=%s", (pid,)
    ).fetchone()
    facts = {}
    text = msg["body"]
    if report.intent == "land":
        area = re.search(
            r"(\d+(?:[,.]\d+)?)\s*(?:ha\b|Hektar)",
            text,
            re.IGNORECASE,
        )
        facts["area"] = area[1] if area else None
        facts["questions"] = [
            label
            for term, label in [
                ("flurstück", "Flurstück"),
                ("gemarkung", "Gemarkung"),
                ("eigentümer", "Eigentumsverhältnisse"),
            ]
            if term not in text.lower()
        ]
    if report.intent in {
        "offer",
        "rejection",
        "conditional",
        "acceptance",
        "grid",
    }:
        status = {
            "rejection": "rejected",
            "acceptance": "accepted",
            "grid": "pending",
        }.get(report.intent, "conditional")
        facts["grid"] = status
        log(
            db,
            pid,
            today,
            "Grid",
            report.task,
            "Netzantwort als Prüfhinweis erfasst. Keine Investitionsfreigabe.",
            message=mid,
            status=status,
        )
        if report.intent == "offer":
            price = quote(text)
            budget = project["grid_budget"]
            facts.update(price=price, budget=budget)
            if price is not None and budget:
                delta = price - budget * 100
                facts.update(delta=delta, percent=round(delta / budget, 2))
                if delta > 0:
                    facts["grid"] = "over_budget"
            log(
                db,
                pid,
                today,
                "Financial",
                "Budgetabgleich",
                "Angebot gegen freigegebenes Anschlussbudget geprüft."
                if "delta" in facts
                else "Betrag oder Budget unklar. Manuell prüfen.",
                message=mid,
                **facts,
            )
    matches = [
        d
        for d in docs
        if report.missing
        and report.missing.casefold() in d["title"].casefold()
    ]
    facts["matches"] = [d["id"] for d in matches]
    log(
        db,
        pid,
        today,
        "Document",
        "Projektunterlagen geprüft",
        "Passender Titel gefunden. Version und Vollständigkeit prüfen."
        if matches
        else f"{len(docs)} mögliche Quellen aus dem Projektgedächtnis.",
        message=mid,
        documents=[d["id"] for d in docs],
    )
    db.execute(
        "UPDATE messages SET analysis=analysis || %s WHERE id=%s",
        (Jsonb({"facts": facts}), mid),
    )
    return facts


def response_detail(report, project, facts, due):
    """Build a bounded response without promises or financial commitments."""
    document = report.missing or "Dokument"
    questions = ", ".join(facts.get("questions", []))
    return {
        "status": f"Wir sind in der Phase „{project['phase']}“.",
        "deadline": f"Wir prüfen die Frist zum {due:%d.%m.%Y}.",
        "contract": "Wann passt Ihnen ein Termin zur Unterschrift?",
        "document": f"Wir prüfen die aktuelle Fassung ({document}).",
        "objection": (
            "Welche Maschinenbreite und Durchfahrtshöhe benötigen "
            "Sie? Wir klären das vor einer Unterschrift."
        ),
        "land": f"Haben Sie noch Angaben zu {questions}?"
        if questions
        else "Wann können wir die Fläche gemeinsam besichtigen?",
        "offer": (
            "Welche alternativen Netzverknüpfungspunkte kommen infrage? "
            "Bitte schlüsseln Sie die Anschlusskosten auf. "
            "Eine Kostenübernahme ist damit nicht verbunden."
        ),
        "rejection": "Welche alternativen Anschlusspunkte können Sie prüfen?",
        "conditional": "Welche Bedingungen sind noch offen?",
        "acceptance": "Können Sie uns die Gültigkeitsdauer bestätigen?",
    }.get(report.intent, "Wir prüfen den Stand Ihrer Anfrage.")
