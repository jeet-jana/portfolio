import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api import auth, ideas, projects, site, skills
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.database.session import SessionLocal
from app.services.bootstrap import ensure_admin
from app.services.storage import get_storage

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


def create_app() -> FastAPI:
    cfg = get_settings()
    cfg.validate_for_production()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        get_storage()  # fail at startup, not at the first upload
        ensure_admin()
        yield

    app = FastAPI(title="Portfolio API", version="1.0.0", lifespan=lifespan,
                  docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
    register_exception_handlers(app)

    max_body = cfg.max_upload_mb * 1024 * 1024 * 12 + 1024 * 1024

    @app.middleware("http")
    async def guard(request: Request, call_next):
        length = request.headers.get("content-length", "")
        limit = max_body if request.url.path.endswith(("/images", "/image", "/icon")) else 256 * 1024
        if length.isdigit() and int(length) > limit:
            return JSONResponse({"detail": "Request is too large"}, 413)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.add_middleware(
        CORSMiddleware, allow_origins=cfg.origins, allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Content-Type", "X-Requested-With"],
    )

    for router in (auth.router, projects.public, projects.admin, skills.public, skills.admin,
                   ideas.public, ideas.admin, site.public, site.admin):
        app.include_router(router)

    @app.get("/api/health", tags=["Health"])
    def health():
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
        return {"status": "ok"}

    if cfg.storage_backend == "local":
        app.mount("/uploads", StaticFiles(directory=cfg.upload_dir, check_dir=False), name="uploads")
    return app


app = create_app()
