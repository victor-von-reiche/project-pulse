"""Start a disposable local browser target with a dedicated test database."""

import os
import subprocess
import sys
import time
from urllib.request import urlopen


def run():
    """Run destructive browser cases only against a fresh loopback process."""
    assert os.environ["PGDATABASE"].endswith("_test")
    url = "http://127.0.0.1:18410"
    env = dict(
        os.environ,
        PULSE_MODE="demo",
        PULSE_TEST_URL=url,
        PULSE_MUTATING_TEST="1",
    )
    app = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "pulse.api:app",
            "--port",
            "18410",
            "--log-level",
            "warning",
        ],
        env=env,
    )
    try:
        for _ in range(50):
            time.sleep(0.2)
            if app.poll() is not None:
                raise RuntimeError("Test server exited")
            try:
                with urlopen(url + "/health", timeout=1):
                    break
            except OSError:
                continue
        else:
            raise TimeoutError("Test server did not start")
        subprocess.run(
            [sys.executable, "tests/browser.py"], check=True, env=env
        )
    finally:
        app.terminate()
        app.wait(timeout=10)


if __name__ == "__main__":
    run()
