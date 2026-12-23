from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import schemas as s
from app.core import security
from app.core.config import get_settings
from app.database.session import get_db
from app.models import AdminSession, AdminUser

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _set_cookie(response: Response, token: str) -> None:
    cfg = get_settings()
    response.set_cookie(
        security.COOKIE_NAME, token, httponly=True, secure=cfg.secure_cookie,
        samesite=cfg.cookie_samesite, max_age=cfg.session_hours * 3600, path="/",
    )


@router.post("/login", response_model=s.UserOut, dependencies=[Depends(security.require_csrf_header)])
def login(data: s.LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    limit = get_settings().login_limit_per_15_min
    window = timedelta(minutes=15)
    key = f"login:{security.client_ip(request)}"
    security.rate_limit(db, key, limit, window)
    security.rate_limit(db, "login:all", limit * 10, window)
    user = db.scalar(select(AdminUser).where(AdminUser.username == data.username))
    valid = security.verify_password(user.password_hash if user else security.DUMMY_HASH, data.password)
    if not (user and valid):
        raise HTTPException(401, "Incorrect username or password")
    security.clear_rate_limit(db, key)
    security.end_session(db, request)
    _set_cookie(response, security.create_session(db, user))
    return user


@router.post("/logout", response_model=s.Detail, dependencies=[Depends(security.require_csrf_header)])
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    security.end_session(db, request)
    response.delete_cookie(security.COOKIE_NAME, path="/")
    return {"detail": "Signed out"}


@router.get("/me", response_model=s.UserOut)
def me(user: AdminUser = Depends(security.current_admin)):
    return user


@router.put("/change-password", response_model=s.Detail)
def change_password(
    data: s.PasswordIn, request: Request, response: Response,
    user: AdminUser = Depends(security.current_admin), db: Session = Depends(get_db),
):
    security.rate_limit(db, f"password:{user.id}", 10, timedelta(minutes=15))
    user = db.get(AdminUser, user.id)
    if not security.verify_password(user.password_hash, data.current_password):
        raise HTTPException(400, "Current password is incorrect")
    if data.new_password == data.current_password:
        raise HTTPException(400, "Choose a password different from the current one")
    user.password_hash = security.hasher.hash(data.new_password)
    user.must_change_password = False
    # Sign out every existing session, then start a fresh one for this browser.
    db.execute(delete(AdminSession).where(AdminSession.user_id == user.id))
    db.commit()
    _set_cookie(response, security.create_session(db, user))
    return {"detail": "Password changed. Other sessions were signed out."}
