"""Initial administrator setup from environment variables."""

import logging

from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import hasher
from app.database.session import SessionLocal
from app.models import AdminUser

log = logging.getLogger("portfolio")


def ensure_admin() -> None:
    cfg = get_settings()
    with SessionLocal() as db:
        if db.scalar(select(AdminUser).limit(1)):
            return
        password = cfg.admin_initial_password
        if not password:
            log.warning("No admin account. Set ADMIN_INITIAL_PASSWORD or run: python -m app.cli set-password")
            return
        if cfg.is_production and len(password) < 12:
            raise RuntimeError("ADMIN_INITIAL_PASSWORD must be at least 12 characters in production")
        db.add(AdminUser(username=cfg.admin_username, password_hash=hasher.hash(password)))
        db.commit()
        log.info("Created initial admin account '%s'", cfg.admin_username)
