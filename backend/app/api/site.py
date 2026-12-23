"""Profile, social links, contact form, messages, dashboard overview."""

from datetime import timedelta

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.common import admin_router, count, get_or_404, next_position
from app.core import security
from app.core.config import get_settings
from app.database.session import get_db
from app.models import ContactMessage, Idea, Profile, Project, Skill, SocialLink
from app.services.storage import delete_image, save_image

public = APIRouter()
admin = admin_router()


def load_profile(db: Session) -> Profile:
    profile = db.get(Profile, 1)
    if profile is None:  # an intentionally empty profile
        db.add(Profile(id=1))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
        profile = db.get(Profile, 1)
    return profile


@public.get("/api/profile", response_model=s.ProfileOut, tags=["Profile"])
def get_profile(db: Session = Depends(get_db)):
    return load_profile(db)


@admin.put("/api/profile", response_model=s.ProfileOut, tags=["Profile"])
def update_profile(data: s.ProfileIn, db: Session = Depends(get_db)):
    profile = load_profile(db)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    db.commit()
    return profile


@admin.post("/api/profile/image", response_model=s.ProfileOut, tags=["Profile"])
def upload_picture(file: UploadFile = File(...), db: Session = Depends(get_db)):
    profile = load_profile(db)
    img, old = save_image(file, "profile", max_side=1200), profile.image_key
    profile.image_url, profile.image_key = img.url, img.key
    db.commit()
    delete_image(old)
    return profile


@admin.delete("/api/profile/image", response_model=s.ProfileOut, tags=["Profile"])
def delete_picture(db: Session = Depends(get_db)):
    profile = load_profile(db)
    old, profile.image_url, profile.image_key = profile.image_key, "", ""
    db.commit()
    delete_image(old)
    return profile


@public.get("/api/social-links", response_model=list[s.SocialOut], tags=["Social links"])
def list_links(db: Session = Depends(get_db)):
    return db.scalars(select(SocialLink).order_by(SocialLink.position, SocialLink.id)).all()


@admin.post("/api/social-links", response_model=s.SocialOut, status_code=201, tags=["Social links"])
def create_link(data: s.SocialIn, db: Session = Depends(get_db)):
    link = SocialLink(label=data.label, url=data.url,
                      position=data.position or next_position(db, SocialLink.position))
    db.add(link)
    db.commit()
    return link


@admin.put("/api/social-links/{link_id}", response_model=s.SocialOut, tags=["Social links"])
def update_link(link_id: int, data: s.SocialIn, db: Session = Depends(get_db)):
    link = get_or_404(db, SocialLink, link_id, "Link")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(link, field, value)
    db.commit()
    return link


@admin.delete("/api/social-links/{link_id}", response_model=s.Detail, tags=["Social links"])
def delete_link(link_id: int, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, SocialLink, link_id, "Link"))
    db.commit()
    return {"detail": "Link deleted"}


@public.post("/api/contact", response_model=s.Detail, status_code=201, tags=["Contact"])
def contact(data: s.ContactIn, request: Request, db: Session = Depends(get_db)):
    limit = get_settings().contact_limit_per_hour
    security.rate_limit(db, f"contact:{security.client_ip(request)}", limit, timedelta(hours=1))
    security.rate_limit(db, "contact:all", limit * 20, timedelta(hours=1))
    if data.website:
        raise HTTPException(400, "Your message was rejected by the spam filter and was not sent.")
    db.add(ContactMessage(**data.model_dump(exclude={"website"})))
    db.commit()
    return {"detail": "Message received. Thank you."}


@admin.get("/api/admin/messages", response_model=s.MessagePage, tags=["Messages"])
def list_messages(page: int = Query(1, ge=1, le=10000), page_size: int = Query(10, ge=1, le=50),
                  search: str = Query("", max_length=100), unread_only: bool = False,
                  db: Session = Depends(get_db)):
    base = select(ContactMessage)
    if search.strip():
        term = search.strip()
        base = base.where(or_(*[
            col.icontains(term, autoescape=True)
            for col in (ContactMessage.name, ContactMessage.email, ContactMessage.subject, ContactMessage.message)
        ]))
    if unread_only:
        base = base.where(ContactMessage.is_read.is_(False))
    items = db.scalars(
        base.order_by(ContactMessage.created_at.desc(), ContactMessage.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    unread = db.scalar(select(func.count()).select_from(ContactMessage).where(ContactMessage.is_read.is_(False)))
    return {"items": items, "total": count(db, base), "unread": unread, "page": page, "page_size": page_size}


@admin.put("/api/admin/messages/{message_id}", response_model=s.MessageOut, tags=["Messages"])
def mark_message(message_id: int, data: s.MessageUpdate, db: Session = Depends(get_db)):
    message = get_or_404(db, ContactMessage, message_id, "Message")
    message.is_read = data.is_read
    db.commit()
    return message


@admin.delete("/api/admin/messages/{message_id}", response_model=s.Detail, tags=["Messages"])
def delete_message(message_id: int, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, ContactMessage, message_id, "Message"))
    db.commit()
    return {"detail": "Message deleted"}


@admin.get("/api/admin/overview", response_model=s.Overview, tags=["Dashboard"])
def overview(db: Session = Depends(get_db)):
    total = lambda model, *where: db.scalar(select(func.count()).select_from(model).where(*where))
    recent = db.scalars(select(Project).order_by(Project.created_at.desc(), Project.id.desc()).limit(5)).all()
    updated = []
    for kind, model in (("project", Project), ("skill", Skill), ("idea", Idea)):
        for row in db.scalars(select(model).order_by(model.updated_at.desc()).limit(6)):
            updated.append({"kind": kind, "id": row.id, "name": row.name, "at": row.updated_at})
    profile = db.get(Profile, 1)
    if profile and profile.updated_at > profile.created_at + timedelta(seconds=1):
        updated.append({"kind": "profile", "id": 1, "name": "Profile", "at": profile.updated_at})
    return {
        "projects": total(Project), "skills": total(Skill), "ideas": total(Idea),
        "messages": total(ContactMessage),
        "unread_messages": total(ContactMessage, ContactMessage.is_read.is_(False)),
        "recent_projects": [{"kind": "project", "id": p.id, "name": p.name, "at": p.created_at} for p in recent],
        "recently_updated": sorted(updated, key=lambda i: i["at"], reverse=True)[:6],
    }


@admin.get("/api/admin/client-ip", tags=["Dashboard"])
def detected_ip(request: Request):
    """Deployment check: use it to set TRUSTED_PROXY_HOPS so rate limits apply per visitor."""
    return {"detected": security.client_ip(request),
            "x_forwarded_for": request.headers.get("x-forwarded-for", "")}
