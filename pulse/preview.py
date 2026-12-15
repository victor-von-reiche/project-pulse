"""Bundle the same grid application for offline use and static hosting."""

import re
from html import escape
from pathlib import Path


def export():
    """Inline the compiled application and its local assets."""
    root = Path(__file__).resolve().parents[1]
    dist = root / "frontend/dist"
    files = dist / "assets"
    script = next(files.glob("index-*.js")).read_text()
    css = next(files.glob("index-*.css")).read_text()
    page = (dist / "index.html").read_text()
    page = re.sub(r"<script .*?</script>", "", page)
    page = re.sub(r'<link rel="stylesheet".*?>', "", page)
    page = page.replace("</head>", f"<style>{css}</style></head>")
    script = script.replace("</script", r"<\/script")
    target = root / "docs/Project-Pulse.html"
    notices = escape((root / "docs/NOTICES.txt").read_text())
    page = page.replace("</body>", f"<pre hidden>{notices}</pre></body>")
    target.write_text(
        page.replace(
            "</body>", f'<script type="module">{script}</script></body>'
        )
    )


if __name__ == "__main__":
    export()
