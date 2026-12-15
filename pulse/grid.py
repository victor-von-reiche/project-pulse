"""Serve the isolated application without portfolio jobs or mail routes."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

DIST = Path(__file__).resolve().parents[1] / "frontend/dist"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"]
)
app.mount("/assets", StaticFiles(directory=DIST / "assets"))


@app.middleware("http")
async def headers(request: Request, call_next):
    """Limit the application to local scripts and embedded assets."""
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; "
        "font-src 'self' data: blob:; img-src 'self' data: blob:; "
        "frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/")
def frontend():
    """Return the production bundle."""
    return FileResponse(DIST / "index.html")


@app.get("/health")
def health():
    """Verify that the application was built."""
    return {"ready": (DIST / "index.html").is_file()}
