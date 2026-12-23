from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.core import security
from app.core.config import Settings, get_settings
from app.database.session import SessionLocal, engine
from app.main import app
from app.models import AdminSession, AdminUser, now
from conftest import CSRF, PASSWORD, png

PROJECT = {"name": "Vision tool", "description": "Does things", "technologies": ["Python", "python", " "],
           "github_url": "https://github.com/x/y", "category": "ML"}


def stored(url: str) -> Path:
    return Path(get_settings().upload_dir) / url.removeprefix("/uploads/")


def upload(client, path, data=None, field="file"):
    return client.post(path, files={field: ("a.png", data or png(), "image/png")})


# ---------- authentication ----------
def test_starts_empty(anon):
    assert anon.get("/api/projects").json()["items"] == []
    assert anon.get("/api/skills").json() == {"categories": [], "skills": []}
    assert anon.get("/api/ideas").json()["items"] == []
    assert anon.get("/api/social-links").json() == []
    profile = anon.get("/api/profile").json()
    assert all(not profile[k] for k in ("name", "title", "about", "image_url", "email", "github_url"))


def test_password_is_hashed(anon):
    with SessionLocal() as db:
        user = db.scalar(select(AdminUser))
        assert user.password_hash.startswith("$argon2id$") and PASSWORD not in user.password_hash


@pytest.mark.parametrize("username,password", [("admin", "wrong"), ("nobody", PASSWORD)])
def test_bad_credentials(anon, username, password):
    r = anon.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 401 and "set-cookie" not in r.headers


def test_cookie_flags(anon):
    cookie = anon.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}).headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie


def test_login_rate_limit(anon):
    body = {"username": "admin", "password": "wrong"}
    assert [anon.post("/api/auth/login", json=body).status_code for _ in range(6)] == [401] * 5 + [429]


def admin_routes():
    public = {("POST", "/api/auth/login"), ("POST", "/api/auth/logout"), ("POST", "/api/contact"),
              ("GET", "/api/health")}
    for path, operations in app.openapi()["paths"].items():
        for method in operations:
            method = method.upper()
            is_public_read = method == "GET" and not path.startswith(("/api/admin", "/api/auth"))
            if not is_public_read and (method, path) not in public:
                yield method, path.replace("{project_id}", "1").replace("{image_id}", "1") \
                    .replace("{skill_id}", "1").replace("{category_id}", "1").replace("{idea_id}", "1") \
                    .replace("{link_id}", "1").replace("{message_id}", "1")


def test_every_admin_route_requires_login(anon):
    routes = list(admin_routes())
    assert len(routes) >= 35, routes
    for method, path in routes:
        assert anon.request(method, path).status_code == 401, (method, path)


def test_csrf_header_required(admin):
    cookies = dict(admin.cookies)
    with TestClient(app, cookies=cookies) as forged:
        assert forged.post("/api/projects", json=PROJECT).status_code == 403
        assert forged.post("/api/auth/logout").status_code == 403


def test_cors_rejects_unknown_origin(anon):
    ask = {"Access-Control-Request-Method": "POST"}
    bad = anon.options("/api/auth/login", headers={**ask, "Origin": "https://evil.example"})
    good = anon.options("/api/auth/login", headers={**ask, "Origin": "http://localhost:5173"})
    assert "access-control-allow-origin" not in bad.headers
    assert good.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_logout_revokes_session_server_side(admin):
    token = admin.cookies[security.COOKIE_NAME]
    assert admin.post("/api/auth/logout").status_code == 200
    with TestClient(app, headers=CSRF, cookies={security.COOKIE_NAME: token}) as replay:
        assert replay.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize("values", [{"expires_at": "past"}, {"last_seen_at": "past"}])
def test_session_expiry(admin, values):
    with SessionLocal() as db:
        db.execute(update(AdminSession).values({k: now() - timedelta(hours=2) for k in values}))
        db.commit()
    assert admin.get("/api/auth/me").status_code == 401


def test_change_password(admin):
    with TestClient(app, headers=CSRF) as other:
        other.post("/api/auth/login", json={"username": "admin", "password": PASSWORD})
        url = "/api/auth/change-password"
        assert admin.put(url, json={"current_password": "no", "new_password": "x" * 12}).status_code == 400
        assert admin.put(url, json={"current_password": PASSWORD, "new_password": "short"}).status_code == 422
        r = admin.put(url, json={"current_password": PASSWORD, "new_password": "a-brand-new-pass"})
        assert r.status_code == 200
        assert admin.get("/api/auth/me").json()["must_change_password"] is False
        assert other.get("/api/auth/me").status_code == 401
        assert other.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}).status_code == 401
        assert other.post("/api/auth/login",
                          json={"username": "admin", "password": "a-brand-new-pass"}).status_code == 200


# ---------- projects ----------
def test_project_crud_and_images(admin, anon):
    created = admin.post("/api/projects", json=PROJECT)
    assert created.status_code == 201
    pid = created.json()["id"]
    assert created.json()["technologies"] == ["Python"]
    assert anon.get(f"/api/projects/{pid}").json()["name"] == "Vision tool"

    r = admin.post(f"/api/projects/{pid}/images",
                   files=[("files", ("a.png", png(3000, 1000), "image/png")), ("files", ("b.png", png(), "image/png"))])
    images = r.json()["images"]
    assert len(images) == 2 and images[0]["width"] == 2000 and images[0]["url"].endswith(".webp")
    assert stored(images[0]["url"]).exists() and anon.get(images[0]["url"]).status_code == 200

    ids = [images[1]["id"], images[0]["id"]]
    r = admin.put(f"/api/projects/{pid}/images/order", json={"ids": ids})
    assert [i["id"] for i in r.json()["images"]] == ids

    r = admin.delete(f"/api/projects/{pid}/images/{ids[0]}")
    assert len(r.json()["images"]) == 1 and not stored(images[1]["url"]).exists()

    edited = {**PROJECT, "name": "Renamed", "visible": False}
    assert admin.put(f"/api/projects/{pid}", json=edited).json()["name"] == "Renamed"
    assert anon.get("/api/projects").json()["total"] == 0
    assert anon.get(f"/api/projects/{pid}").status_code == 404
    assert admin.get("/api/admin/projects").json()["total"] == 1

    assert admin.delete(f"/api/projects/{pid}").status_code == 200
    assert not stored(images[0]["url"]).exists()
    assert admin.get(f"/api/admin/projects/{pid}").status_code == 404


def test_upload_is_all_or_nothing(admin):
    pid = admin.post("/api/projects", json=PROJECT).json()["id"]
    r = admin.post(f"/api/projects/{pid}/images",
                   files=[("files", ("a.png", png(), "image/png")), ("files", ("b.png", b"<svg/>", "image/png"))])
    assert r.status_code == 415
    assert admin.get(f"/api/admin/projects/{pid}").json()["images"] == []
    assert not list(Path(get_settings().upload_dir).rglob("*.webp"))


def test_oversized_upload(admin):
    pid = admin.post("/api/projects", json=PROJECT).json()["id"]
    r = upload(admin, f"/api/projects/{pid}/images", b"x" * (9 * 1024 * 1024), "files")
    assert r.status_code == 413


@pytest.mark.parametrize("patch", [{"name": "  "}, {"github_url": "javascript:alert(1)"},
                                   {"status": "bogus"}, {"surprise": 1}])
def test_project_validation(admin, patch):
    r = admin.post("/api/projects", json={**PROJECT, **patch})
    assert r.status_code == 422 and r.json()["errors"]


def test_pagination_and_category(admin, anon):
    for i in range(4):
        admin.post("/api/projects", json={**PROJECT, "name": f"P{i}", "category": "ML" if i % 2 else "Web"})
    page = anon.get("/api/projects?page=2&page_size=3").json()
    assert page["total"] == 4 and len(page["items"]) == 1 and page["categories"] == ["ML", "Web"]
    assert anon.get("/api/projects?category=ML").json()["total"] == 2


# ---------- skills, ideas, profile, links ----------
def test_skills(admin, anon):
    cat = admin.post("/api/skill-categories", json={"name": "Languages"}).json()
    assert admin.post("/api/skill-categories", json={"name": "languages"}).status_code == 409
    a = admin.post("/api/skills", json={"name": "A", "category_id": cat["id"], "proficiency": 40}).json()
    b = admin.post("/api/skills", json={"name": "B"}).json()
    assert admin.post("/api/skills", json={"name": "C", "proficiency": 101}).status_code == 422
    assert admin.post("/api/skills", json={"name": "C", "category_id": 999}).status_code == 404
    admin.put(f"/api/skills/{a['id']}", json={"name": "A2", "category_id": cat["id"], "proficiency": 75})
    admin.put("/api/skills/reorder", json={"ids": [b["id"], a["id"]]})
    skills = anon.get("/api/skills").json()["skills"]
    assert [(s["name"], s["proficiency"]) for s in skills] == [("B", None), ("A2", 75)]

    first = upload(admin, f"/api/skills/{a['id']}/icon").json()["icon_url"]
    second = upload(admin, f"/api/skills/{a['id']}/icon").json()["icon_url"]
    assert not stored(first).exists() and stored(second).exists()
    assert admin.delete(f"/api/skills/{a['id']}/icon").json()["icon_url"] == ""

    admin.delete(f"/api/skill-categories/{cat['id']}")
    assert all(s["category_id"] is None for s in anon.get("/api/skills").json()["skills"])
    admin.delete(f"/api/skills/{a['id']}")
    assert len(anon.get("/api/skills").json()["skills"]) == 1


def test_ideas(admin, anon):
    idea = admin.post("/api/ideas", json={"name": "Arm", "description": "Robot arm"}).json()
    url = upload(admin, f"/api/ideas/{idea['id']}/image").json()["image_url"]
    admin.put(f"/api/ideas/{idea['id']}", json={"name": "Arm 2", "description": "d", "status": "planning",
                                                 "published": False})
    assert anon.get("/api/ideas").json()["total"] == 0
    assert admin.get("/api/admin/ideas").json()["items"][0]["name"] == "Arm 2"
    assert admin.delete(f"/api/ideas/{idea['id']}/image").json()["image_url"] == "" and not stored(url).exists()
    assert admin.delete(f"/api/ideas/{idea['id']}").status_code == 200


def test_profile(admin, anon):
    r = admin.put("/api/profile", json={"name": "Test Person", "email": "me@example.com", "interests": ["ML"],
                                        "education": [{"degree": "BTech", "institution": "Uni"}]})
    assert r.status_code == 200, r.text
    admin.put("/api/profile", json={"github_url": "https://github.com/test"})  # partial update
    profile = anon.get("/api/profile").json()
    assert profile["name"] == "Test Person" and profile["github_url"].endswith("/test")
    assert admin.put("/api/profile", json={"email": "nope"}).status_code == 422

    first = upload(admin, "/api/profile/image").json()["image_url"]
    second = upload(admin, "/api/profile/image").json()["image_url"]
    assert not stored(first).exists() and stored(second).exists()
    assert admin.delete("/api/profile/image").json()["image_url"] == "" and not stored(second).exists()


def test_social_links(admin, anon):
    link = admin.post("/api/social-links", json={"label": "Kaggle", "url": "https://kaggle.com/x"}).json()
    admin.put(f"/api/social-links/{link['id']}", json={"label": "K", "url": "https://kaggle.com/y"})
    assert anon.get("/api/social-links").json()[0]["url"].endswith("/y")
    admin.delete(f"/api/social-links/{link['id']}")
    assert anon.get("/api/social-links").json() == []


# ---------- contact ----------
MESSAGE = {"name": "Visitor", "email": "v@example.com", "subject": "Hi 100%", "message": "A long enough message."}


def test_contact_flow(anon, admin):
    assert anon.post("/api/contact", json=MESSAGE).status_code == 201
    page = admin.get("/api/admin/messages?search=100%25").json()
    assert page["total"] == 1 and page["unread"] == 1
    assert admin.get("/api/admin/messages?search=zzz").json()["total"] == 0
    mid = page["items"][0]["id"]
    assert admin.put(f"/api/admin/messages/{mid}", json={"is_read": True}).json()["is_read"]
    assert admin.get("/api/admin/messages?unread_only=true").json()["total"] == 0
    admin.delete(f"/api/admin/messages/{mid}")
    assert admin.get("/api/admin/messages").json()["total"] == 0


def test_contact_protection(anon, admin):
    assert anon.post("/api/contact", json={**MESSAGE, "website": "http://spam"}).status_code == 400
    assert anon.post("/api/contact", json={**MESSAGE, "email": "bad"}).status_code == 422
    codes = [anon.post("/api/contact", json=MESSAGE).status_code for _ in range(5)]
    assert codes == [201] * 4 + [429]
    assert admin.get("/api/admin/messages").json()["total"] == 4


# ---------- dashboard, persistence, config ----------
def test_overview_and_persistence(admin):
    admin.post("/api/projects", json=PROJECT)
    admin.post("/api/skills", json={"name": "A"})
    data = admin.get("/api/admin/overview").json()
    assert (data["projects"], data["skills"], data["ideas"], data["messages"]) == (1, 1, 0, 0)
    assert data["recent_projects"][0]["name"] == "Vision tool"
    assert {i["kind"] for i in data["recently_updated"]} == {"project", "skill"}

    engine.dispose()  # drop every connection, then start the app again
    with TestClient(app, headers=CSRF) as restarted:
        assert restarted.get("/api/projects").json()["total"] == 1
        assert restarted.get("/api/health").json() == {"status": "ok"}


def test_production_refuses_unsafe_settings():
    with pytest.raises(RuntimeError):
        Settings(environment="production", _env_file=None, database_url="sqlite:///x.db").validate_for_production()
    Settings(environment="production", _env_file=None, database_url="postgresql://u:p@h/db",
             storage_backend="s3", cors_origins="https://me.example",
             cookie_secure=None).validate_for_production()


def test_s3_storage(monkeypatch):
    from moto import mock_aws

    from app.services import storage

    with mock_aws():
        import boto3
        boto3.client("s3", region_name="us-east-1").create_bucket(Bucket="pics")
        cfg = get_settings()
        for key, value in {"s3_bucket": "pics", "s3_region": "us-east-1",
                           "s3_public_base_url": "https://cdn.example.com"}.items():
            monkeypatch.setattr(cfg, key, value)
        s3 = storage.S3Storage()
        assert s3.save("projects/a.webp", b"abc", "image/webp") == "https://cdn.example.com/projects/a.webp"
        assert s3.client.get_object(Bucket="pics", Key="projects/a.webp")["Body"].read() == b"abc"
        s3.delete("projects/a.webp")
        assert s3.client.list_objects_v2(Bucket="pics")["KeyCount"] == 0
