import hashlib
import secrets
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.models import AdminSession, AdminUser, RateLimitHit, now

COOKIE_NAME = "portfolio_session"
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "portfolio-admin"

hasher = PasswordHasher()
# Verified when the username is unknown, so both cases take the same time.
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db: Session, user: AdminUser) -> str:
    db.execute(delete(AdminSession).where(AdminSession.expires_at < now()))
    token = secrets.token_urlsafe(32)
    db.add(AdminSession(
        token_hash=_digest(token),
        user_id=user.id,
        expires_at=now() + timedelta(hours=get_settings().session_hours),
    ))
    db.commit()
    return token


def end_session(db: Session, request: Request) -> None:
    token = request.cookies.get(COOKIE_NAME)
    if token:
        db.execute(delete(AdminSession).where(AdminSession.token_hash == _digest(token)))
        db.commit()


def require_csrf_header(request: Request) -> None:
    """A custom header cannot be sent cross-site without passing the CORS preflight."""
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        raise HTTPException(403, "Missing request verification header")


def current_admin(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(401, "Sign in required")
    session = db.get(AdminSession, _digest(token))
    if session is None:
        raise HTTPException(401, "Session is no longer valid. Sign in again.")
    moment = now()
    idle_limit = timedelta(minutes=get_settings().session_idle_minutes)
    if session.expires_at <= moment or moment - session.last_seen_at > idle_limit:
        db.delete(session)
        db.commit()
        raise HTTPException(401, "Session expired. Sign in again.")
    require_csrf_header(request)
    if moment - session.last_seen_at > timedelta(seconds=30):
        session.last_seen_at = moment
        db.commit()
    return session.user


def client_ip(request: Request) -> str:
    hops = get_settings().trusted_proxy_hops
    if hops > 0:
        chain = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
        if len(chain) >= hops:
            return chain[-hops][:64]
    return request.client.host if request.client else "unknown"


def rate_limit(db: Session, key: str, limit: int, window: timedelta) -> None:
    """Database-backed sliding window, so it survives restarts and multiple workers."""
    cutoff = now() - window
    db.execute(delete(RateLimitHit).where(RateLimitHit.created_at < now() - timedelta(days=1)))
    count = db.scalar(
        select(func.count()).select_from(RateLimitHit)
        .where(RateLimitHit.key == key, RateLimitHit.created_at >= cutoff)
    )
    if count >= limit:
        db.commit()
        raise HTTPException(
            429, "Too many attempts. Please wait a while and try again.",
            headers={"Retry-After": str(int(window.total_seconds()))},
        )
    db.add(RateLimitHit(key=key))
    db.commit()


def clear_rate_limit(db: Session, key: str) -> None:
    db.execute(delete(RateLimitHit).where(RateLimitHit.key == key))
    db.commit()
