import io
import os
import shutil
import tempfile

import pytest

TMP = tempfile.mkdtemp(prefix="portfolio-test-")
# Set before the app is imported. TEST_DATABASE_URL runs the suite against PostgreSQL.
os.environ.update(
    ENVIRONMENT="development",
    DATABASE_URL=os.environ.get("TEST_DATABASE_URL", f"sqlite:///{TMP}/test.db"),
    ADMIN_USERNAME="admin",
    ADMIN_INITIAL_PASSWORD="initial-test-password",
    STORAGE_BACKEND="local",
    UPLOAD_DIR=f"{TMP}/uploads",
    COOKIE_SECURE="false",
    TRUSTED_PROXY_HOPS="0",
    CONTACT_LIMIT_PER_HOUR="5",
    LOGIN_LIMIT_PER_15_MIN="5",
)

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app.database.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "initial-test-password"
CSRF = {"X-Requested-With": "portfolio-admin"}


@pytest.fixture(autouse=True)
def fresh_database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    shutil.rmtree(f"{TMP}/uploads", ignore_errors=True)
    os.makedirs(f"{TMP}/uploads", exist_ok=True)


@pytest.fixture
def anon():
    with TestClient(app, headers=CSRF) as client:
        yield client


@pytest.fixture
def admin():
    with TestClient(app, headers=CSRF) as client:
        response = client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD})
        assert response.status_code == 200, response.text
        yield client


def png(width=40, height=30, fmt="PNG"):
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), (120, 125, 135)).save(buffer, fmt)
    return buffer.getvalue()
