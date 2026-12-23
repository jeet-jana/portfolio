"""Create or reset the admin account:  python -m app.cli set-password"""

import getpass
import sys

from sqlalchemy import delete, select

from app.core.config import get_settings
from app.core.security import hasher
from app.database.session import SessionLocal
from app.models import AdminSession, AdminUser, RateLimitHit


def set_password() -> None:
    username = get_settings().admin_username
    password = getpass.getpass(f"New password for '{username}' (10+ characters): ")
    if len(password) < 10 or password != getpass.getpass("Repeat it: "):
        sys.exit("Passwords must match and be at least 10 characters. Nothing changed.")
    with SessionLocal() as db:
        user = db.scalar(select(AdminUser).where(AdminUser.username == username))
        if user is None:
            user = AdminUser(username=username, password_hash="")
            db.add(user)
        user.password_hash = hasher.hash(password)
        user.must_change_password = False
        db.execute(delete(AdminSession))
        db.execute(delete(RateLimitHit))
        db.commit()
    print("Password saved. All sessions were signed out.")


if __name__ == "__main__":
    if sys.argv[1:] != ["set-password"]:
        sys.exit(__doc__)
    set_password()
