"""Exercise both builds and independently inspect the generated application."""

import os
from base64 import b64encode
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject


def check_package(path, version):
    """Match the original pages, power totals, decision and source files."""
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        for file in Path("frontend/src/grid/files").iterdir():
            assert (
                archive.read("Intern/Quellen/" + file.name)
                == file.read_bytes()
            )
        external = {
            n for n in archive.namelist() if n.startswith("Netzbetreiber/")
        }
        assert external == {
            "Netzbetreiber/Anfrage.pdf",
            "Netzbetreiber/Pachtvertrag.pdf",
            "Netzbetreiber/Lageplan.pdf",
            f"Netzbetreiber/Anlagenplanung_{version}.xlsx",
        }
        assert len(archive.namelist()) == 16
        reader = PdfReader(BytesIO(archive.read("Netzbetreiber/Anfrage.pdf")))
        assert len(reader.pages) == 3
        text = reader.pages[0].extract_text()
        assert "Photovoltaikanlage" in text
        assert "Sonnenried Demo GmbH" in text and "174/2, 175/1" in text
        assert "DEMO" in text
        report = archive.read("Intern/Validierung.txt").decode()
        refs = archive.read("Intern/Quellen.csv").decode()
        assert version in archive.read("Intern/Freigabe.txt").decode()
        assert "Anlagenplanung_" + version + ".xlsx" in refs
        assert "Projekt!C11" in refs
        assert (
            "Einheitenzertifikat.pdf · V1 · S. 2 · AC je Einheit (kW)" in refs
        )
        for name, count in (
            ("Pachtvertrag", 3),
            ("Einheitenzertifikat", 2),
            ("Lageplan", 1),
            ("Vollmacht", 1),
            ("Messkonzept", 1),
        ):
            pages = PdfReader(
                BytesIO(archive.read("Intern/Quellen/" + name + ".pdf"))
            ).pages
            assert len(pages) == count
            for page in pages:
                body = page.extract_text()
                assert "FIKTIV" in body and "Netze BW" not in body
        for n in (
            ["2200", "2640", "2400"]
            if version == "V1"
            else ["2200", "2200", "2000"]
        ):
            assert n in text and n in report


def check_rotation(page, agent):
    """Confirm that the active green ring rotates between browser frames."""
    ring = page.locator(".agent").nth(agent).locator(".spin")
    ring.wait_for(timeout=18000)
    transform = "el => getComputedStyle(el).transform"
    panel = page.locator(".agent").nth(agent)
    task = panel.locator(".task-spinner")
    task.wait_for()
    assert page.locator(".subtasks ol:has(li)").count() == 1
    assert (
        task.evaluate("el => getComputedStyle(el).color")
        == "rgb(104, 115, 111)"
    )
    phase = task.evaluate(transform)
    assert phase != "none"
    page.wait_for_function(
        """initial => {
          const el = document.querySelector('.task-spinner');
          return el && getComputedStyle(el).transform !== initial;
        }""",
        arg=phase,
        timeout=1000,
    )
    start = ring.evaluate(transform)
    assert start != "none"
    assert (
        ring.evaluate("el => getComputedStyle(el).color") == "rgb(6, 97, 72)"
    )
    page.wait_for_function(
        """initial => {
          const el = document.querySelector('.running .spin');
          return el && getComputedStyle(el).transform !== initial;
        }""",
        arg=start,
        timeout=1200,
    )


def exercise(page, version, missing):
    """Reject early release, inspect provenance and verify both branches."""

    def click(text):
        """Activate one exact control."""
        page.get_by_text(text, exact=True).first.click()

    button = page.locator("aside .primary")
    assert page.locator(".list>button").count() == 9
    for width in (360, 390, 768, 1024, 1440):
        page.set_viewport_size({"width": width, "height": 920})
        assert page.evaluate(
            "document.documentElement.scrollWidth <= innerWidth"
        )
    if missing:
        page.locator("aside input").check()
        assert page.locator(".list>button").count() == 8
    button.click()
    for agent in range(3):
        check_rotation(page, agent)
        page.locator(".running li svg.green").first.wait_for(timeout=4000)
        assert page.locator("li[aria-current=step]").count() == 1
    page.locator(".compare").wait_for(timeout=15000)
    assert (
        "Expertenentscheidung erforderlich"
        in page.locator(".agent").nth(2).inner_text()
    )
    assert "Ausstehend" in page.locator(".agent").nth(3).inner_text()
    assert page.locator(".subtasks li").count() == 0
    assert "2.640 kVA" in page.locator(".compare").inner_text()
    assert "2.000 kW" in page.locator(".compare").inner_text()
    assert button.is_disabled()
    assert "12 Stück" in page.locator(".compare").inner_text()
    assert "10 Stück" in page.locator(".compare").inner_text()
    assert "– kVA" in page.locator(".metrics").inner_text()
    for width in (360, 390, 768, 1280, 1440):
        page.set_viewport_size({"width": width, "height": 920})
        assert page.evaluate(
            "document.documentElement.scrollWidth <= innerWidth"
        )
    click(version + " übernehmen")
    page.locator(".agent").nth(2).locator(".spin").wait_for()
    if missing:
        page.locator("aside p.red").first.wait_for()
        assert button.is_disabled()
        click("Pachtvertrag ergänzen")
        page.get_by_text("9 von 9 Dateien gelesen").wait_for()
    check_rotation(page, 3)
    page.locator("canvas").wait_for()
    assert "Fachfreigabe offen" in page.locator(".agent").last.inner_text()
    page.locator('[title="Wirkleistung"]').click()
    assert "Projekt!C11" in page.locator("dialog").inner_text()
    page.locator("dialog .citation").filter(
        has_text="Einheitenzertifikat.pdf"
    ).click()
    page.locator(".tools").filter(has_text="2/2").wait_for()
    click("Antrag")
    page.get_by_label("Weiter").click()
    page.locator('[title="Hinweis"]').wait_for()
    page.get_by_label("Vergrößern").click()
    assert "125%" in page.locator(".tools").inner_text()
    button.click()
    assert page.locator("dialog .primary").is_disabled()
    page.locator("dialog input").check()
    page.locator("dialog .primary").click()
    check_rotation(page, 3)
    page.get_by_text("Antragspaket herunterladen").wait_for()
    assert page.locator('.agent[title="Abgeschlossen"]').count() == 4
    with TemporaryDirectory() as folder, page.expect_download() as download:
        button.click()
        path = Path(folder) / "result.zip"
        download.value.save_as(path)
        check_package(path, version)
    click("Zurücksetzen")
    assert page.locator(".list>button").count() == 9


def changed_rating(source):
    """Change only the active power entry on the certificate's second page."""
    writer = PdfWriter(clone_from=BytesIO(source))
    page = writer.pages[1]
    content = page.get_contents().get_data()
    assert content.count(b": 200)") == 1
    stream = DecodedStreamObject()
    stream.set_data(content.replace(b": 200)", b": 201)"))
    page.replace_contents(stream)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def verify():
    """Run the application without any external data service."""
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(locale="de-DE")
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(os.environ["PULSE_TEST_URL"])
        page.locator(".list").wait_for()
        assert "Modellrechnung" not in page.locator("nav").inner_text()
        page.get_by_text("Pachtvertrag.pdf", exact=True).click()
        page.locator(".tools").filter(has_text="1/3").wait_for()
        for number in [2, 3]:
            page.get_by_label("Weiter").click()
            page.locator(".tools").filter(has_text=f"{number}/3").wait_for()
        page.get_by_text("Alle Dokumente", exact=False).click()
        exercise(page, "V1", True)
        page.context.set_offline(True)
        page.goto(Path("docs/Project-Pulse.html").resolve().as_uri())
        page.locator(".list").wait_for()
        exercise(page, "V2", False)
        source = Path("frontend/src/grid/files/Flächendaten.csv").read_bytes()
        html = Path("docs/Project-Pulse.html").read_bytes()
        with TemporaryDirectory() as folder:
            for old, new in [(b"174/2", b"777/1"), (b"70000 Sonnenried", b"")]:
                altered = source.replace(old, new)
                assert altered != source
                target = Path(folder) / "altered.html"
                target.write_bytes(
                    html.replace(b64encode(source), b64encode(altered))
                )
                page.goto(target.as_uri() + "?" + old.decode())
                page.locator("aside .primary").click()
                page.get_by_text("V2 übernehmen").click()
                page.locator("aside p.red").first.wait_for()
                assert not page.locator("canvas").count()
                assert page.locator("aside .primary").is_disabled()
                assert page.locator("aside p.red").count() > 0
            certificate = Path(
                "frontend/src/grid/files/Einheitenzertifikat.pdf"
            ).read_bytes()
            target.write_bytes(
                html.replace(
                    b64encode(certificate),
                    b64encode(changed_rating(certificate)),
                )
            )
            page.goto(target.as_uri() + "?rating")
            page.locator("aside .primary").click()
            page.get_by_text("V2 übernehmen").click()
            page.get_by_text(
                "AC je Einheit (kW) weicht vom Zertifikat ab"
            ).wait_for()
            assert page.locator("aside .primary").is_disabled()
        assert not errors, errors
        browser.close()
        print("Browser and package checks passed")


if __name__ == "__main__":
    verify()
