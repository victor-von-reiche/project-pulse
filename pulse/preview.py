"""Export an offline, read-only replay from an isolated synthetic workspace."""

import base64
import json
import os
import re
from html import escape

from fastapi.encoders import jsonable_encoder

from .api import state
from .db import DEMO, ROOT, connect, migrate, settings
from .demo import scenario, seed
from .security import User


def snapshot():
    """Generate an independent fixture without reading personal records."""
    if not DEMO or not os.getenv("PGDATABASE", "").endswith("_test"):
        raise RuntimeError("Export requires a dedicated demo test database")
    with connect() as db, db.transaction(force_rollback=True):
        migrate(db)
        db.execute("""TRUNCATE projects,contacts,documents,messages,tasks,
            actions,audit RESTART IDENTITY""")
        seed(db)
        for index in (6, 7):
            scenario(db, index, f"initial-{index}", settings(db))
        payload = state(User(name="Projektleitung Nord", role="admin"), db)
        payload.update(
            user=User(name="Projektleitung Nord", role="viewer"),
            users=[],
            ai_available=False,
            preview=True,
        )
        payload["messages"].sort(key=lambda m: m["event_id"] != "initial-5")
        return jsonable_encoder(payload)


def export():
    """Inline local assets and simulated data for a portable HTML file."""
    dist = ROOT / "frontend/dist"
    files = dist / "assets"
    script = next(files.glob("index-*.js")).read_text()
    css = next(files.glob("index-*.css")).read_text()
    for font in files.glob("*.woff2"):
        encoded = base64.b64encode(font.read_bytes()).decode()
        css = css.replace(
            "/assets/" + font.name, "data:font/woff2;base64," + encoded
        )
    data = json.dumps(snapshot(), ensure_ascii=False).replace("<", "\\u003c")
    html = (dist / "index.html").read_text()
    html = re.sub(r"<script .*?</script>", "", html)
    html = re.sub(r'<link rel="stylesheet".*?>', "", html)
    html = html.replace("</head>", f"<style>{css}</style></head>")
    html = html.replace(
        "</body>",
        f'<script type="application/json" id="fixture">{data}</script>'
        f'<script type="module">{script}</script></body>',
    )
    target = ROOT / "docs" / "Project-Pulse.html"
    notices = escape(target.with_name("NOTICES.txt").read_text())
    target.write_text(
        html.replace("</body>", f"<pre hidden>{notices}</pre></body>")
    )
    print(target)


if __name__ == "__main__":
    export()
