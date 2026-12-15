"""Chrome acceptance against the test workspace and read-only export."""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright


def capture(page, name):
    """Record a portfolio image after local font loading."""
    page.evaluate("document.fonts.ready")
    page.mouse.move(0, 0)
    page.wait_for_timeout(200)
    page.screenshot(path=f"docs/{name}.png")


def connection(page):
    """Check the isolated workflow, deadline transitions and approval gate."""
    page.set_viewport_size({"width": 1440, "height": 920})
    page.locator(".field").wait_for()
    button = page.locator(".controls .primary")
    forward = page.get_by_label("Zeit vorspulen")
    assert page.locator(".passed").count() == 3
    assert "1 fehlt" in page.locator(".stage").inner_text()
    capture(page, "overview")
    for width in (360, 390, 768, 1024, 1280, 1440):
        page.set_viewport_size({"width": width, "height": 920})
        assert page.evaluate(
            "document.documentElement.scrollWidth <= innerWidth"
        )
        if width == 390:
            page.screenshot(path="/tmp/pulse-show-phone.png", full_page=True)
    page.set_viewport_size({"width": 1280, "height": 720})
    assert button.bounding_box()["y"] + button.bounding_box()["height"] <= 720
    page.set_viewport_size({"width": 1440, "height": 920})
    page.get_by_text("Aufgaben", exact=True).click()
    assert "Offen" in page.locator("dialog").inner_text()
    page.keyboard.press("Escape")
    forward.click()
    page.locator(".worker").get_by_text("Task Agent", exact=True).click()
    assert "erinnert" in page.locator("dialog").inner_text()
    page.keyboard.press("Escape")
    forward.click()
    assert "Heute fällig" in page.locator(".stage").inner_text()
    forward.click()
    assert "Eskaliert" in page.locator(".stage").inner_text()
    page.get_by_text("Fall zurücksetzen").click()
    button.click()
    assert page.locator(".passed").count() == 4
    page.get_by_text("Aufgaben", exact=True).click()
    assert "Erledigt am" in page.locator("dialog").inner_text()
    page.keyboard.press("Escape")
    capture(page, "agents")
    button.click()
    send = page.get_by_text("Freigeben & Versand simulieren")
    assert send.is_disabled()
    assert page.locator("dialog .spec").count() == 2
    capture(page, "approval")
    page.get_by_role("checkbox").check()
    send.click()
    assert page.locator(".passed").count() == 5
    assert "Netzbetreiber" in page.locator(".facts").inner_text()
    page.get_by_label("Zeitsimulation").select_option("14")
    forward.click()
    assert "Eskaliert" in page.locator(".stage").inner_text()
    button.click()
    assert "Überwachung beendet" in page.locator(".stage").inner_text()
    page.get_by_text("Modellrechnung", exact=True).click()
    capture(page, "impact")
    page.keyboard.press("Escape")
    button.click()
    assert page.locator(".passed").count() == 3
    page.get_by_text("Portfolio", exact=True).click()
    page.locator("nav button").first.click()


def verify():
    """Verify layout, review flows, offline access and simulation controls."""
    url = os.getenv("PULSE_TEST_URL", "http://127.0.0.1:8410")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(locale="de-DE")
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "response",
            lambda r: (
                errors.append(str(r.status)) if r.status >= 400 else None
            ),
        )
        if os.getenv("PULSE_MUTATING_TEST") == "1":
            if url != "http://127.0.0.1:18410" or not os.environ[
                "PGDATABASE"
            ].endswith("_test"):
                raise RuntimeError("Browser writes require the test server")
            reset = page.request.post(f"{url}/api/demo/reset")
            assert reset.ok
        page.goto(url)
        connection(page)
        page.get_by_text("Handlungsbedarf").wait_for()
        page.evaluate("document.fonts.ready")
        nav = page.locator("nav")
        for width, height in [
            (390, 844),
            (768, 1024),
            (1280, 720),
            (1440, 940),
        ]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            )
            if width == 390:
                page.screenshot(path="/tmp/pulse-phone.png")
        page.get_by_text("Communication Agent", exact=True).click()
        page.get_by_text("Communication Agent", exact=True).click()
        page.get_by_text("Agentennetzwerk anzeigen").click()
        page.locator(".station").nth(3).click()
        page.get_by_text("Budgetabgleich", exact=True).first.wait_for()
        page.locator(".station").nth(3).click()
        page.locator(".actionsbar .primary").click()
        page.locator("dialog textarea").wait_for()
        page.keyboard.press("Escape")
        page.get_by_label("Zeitvergleich", exact=True).click()
        assert "35 → 5" in page.locator("dialog").inner_text()
        page.keyboard.press("Escape")
        for index in range(9):
            nav.locator("button").nth(index).click()
            page.locator("h1").wait_for()
            if index == 2:
                capture(page, "grid")
                page.get_by_label("Alle Status").select_option("rejected")
                assert page.locator(".sitelist button").count() == 1
                page.locator(".filters button").click()
            if index == 3:
                page.locator("tbody button").first.click()
                page.locator(".scopeBar").wait_for()
                page.reload()
                page.locator(".scopeBar").wait_for()
                assert (
                    "Speicher Havelblick"
                    not in page.locator("article").inner_text()
                )
                nav.get_by_text("Posteingang").click()
                assert (
                    "Speicher Havelblick"
                    not in page.locator("article").inner_text()
                )
                page.get_by_text("Projektakte öffnen →").click()
                page.locator("dialog").get_by_text("Zeitachse").click()
                page.locator(".timeline").first.click()
                page.locator("dialog .taskrow").wait_for()
                page.locator("dialog").get_by_text("Gedächtnis").click()
                page.locator('dialog input[name="q"]').fill("Flurkarte")
                page.locator('dialog input[name="q"]').press("Enter")
                page.locator("dialog details").first.wait_for()
                page.keyboard.press("Escape")
                page.locator(".scopeBar button").first.click()
                page.locator("tbody button").first.wait_for()
            if index == 5:
                page.get_by_text("Eskalationen", exact=True).click()
                page.locator("article .taskrow").first.wait_for()
            if index == 7:
                content = page.locator("article").inner_text()
                for metric in ["138.000 €", "2.760 h", "345", "128.400 €"]:
                    assert metric in content
                page.get_by_label("Mitarbeitende", exact=True).fill("10")
                assert "69.000 €" in page.locator("article").inner_text()
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            )
        nav.locator("button").first.click()
        simulate = page.get_by_text("Simulation starten", exact=True)
        if os.getenv("PULSE_MUTATING_TEST") == "1":
            for i in range(8):
                simulate.click()
                page.locator(".scenario").nth(i).click()
                page.locator("dialog .replay").click()
                page.locator("dialog .actionsbar .primary").click()
                page.locator("dialog textarea").wait_for()
                if i == 0:
                    page.locator("dialog textarea").fill("Testfreigabe")
                    page.get_by_text("Freigeben & simulieren").click()
                    page.locator("dialog").wait_for(state="hidden")
                else:
                    page.keyboard.press("Escape")
            simulate.click()
            page.get_by_text("+14 Tage", exact=True).click()
            page.get_by_text("Fristen & Eskalationen", exact=True).wait_for()
            page.keyboard.press("Escape")
            simulate.click()
            page.get_by_text("Demo zurücksetzen", exact=True).click()
            page.get_by_text("Zurücksetzen bestätigen", exact=True).click()
            page.locator("dialog").wait_for(state="hidden")
        preview = Path("docs/Project-Pulse.html").resolve()
        if preview.exists():
            page.context.set_offline(True)
            page.goto(preview.as_uri())
            connection(page)
            page.get_by_text("Fälle ansehen").click()
            page.locator(".scenario").first.click()
            page.locator("dialog .replay").click()
            assert "550.000 €" in page.locator("dialog").inner_text()
            page.locator("dialog .actionsbar .primary").click()
            assert (
                page.locator("dialog textarea").get_attribute("readonly")
                is not None
            )
        browser.close()
        assert not errors, errors
        print("Browser OK")


if __name__ == "__main__":
    verify()
