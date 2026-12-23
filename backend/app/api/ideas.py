from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.common import admin_router, count, get_or_404
from app.database.session import get_db
from app.models import Idea
from app.services.storage import delete_image, save_image

public = APIRouter(tags=["Upcoming ideas"])
admin = admin_router(tags=["Upcoming ideas (admin)"])


def _page(db: Session, page: int, page_size: int, published_only: bool):
    base = select(Idea)
    if published_only:
        base = base.where(Idea.published.is_(True))
    items = db.scalars(
        base.order_by(Idea.created_at.desc(), Idea.id.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {"items": items, "total": count(db, base), "page": page, "page_size": page_size}


@public.get("/api/ideas", response_model=s.IdeaPage)
def list_ideas(page: int = Query(1, ge=1, le=10000), page_size: int = Query(9, ge=1, le=50),
               db: Session = Depends(get_db)):
    return _page(db, page, page_size, True)


@admin.get("/api/admin/ideas", response_model=s.IdeaPage)
def admin_list(page: int = Query(1, ge=1, le=10000), page_size: int = Query(10, ge=1, le=50),
               db: Session = Depends(get_db)):
    return _page(db, page, page_size, False)


@admin.post("/api/ideas", response_model=s.IdeaOut, status_code=201)
def create_idea(data: s.IdeaIn, db: Session = Depends(get_db)):
    idea = Idea(**data.model_dump())
    db.add(idea)
    db.commit()
    return idea


@admin.put("/api/ideas/{idea_id}", response_model=s.IdeaOut)
def update_idea(idea_id: int, data: s.IdeaIn, db: Session = Depends(get_db)):
    idea = get_or_404(db, Idea, idea_id, "Idea")
    for field, value in data.model_dump().items():
        setattr(idea, field, value)
    db.commit()
    return idea


@admin.delete("/api/ideas/{idea_id}", response_model=s.Detail)
def delete_idea(idea_id: int, db: Session = Depends(get_db)):
    idea = get_or_404(db, Idea, idea_id, "Idea")
    key = idea.image_key
    db.delete(idea)
    db.commit()
    delete_image(key)
    return {"detail": "Idea deleted"}


@admin.post("/api/ideas/{idea_id}/image", response_model=s.IdeaOut)
def upload_cover(idea_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    idea = get_or_404(db, Idea, idea_id, "Idea")
    img, old = save_image(file, "ideas"), idea.image_key
    idea.image_url, idea.image_key = img.url, img.key
    db.commit()
    delete_image(old)
    return idea


@admin.delete("/api/ideas/{idea_id}/image", response_model=s.IdeaOut)
def delete_cover(idea_id: int, db: Session = Depends(get_db)):
    idea = get_or_404(db, Idea, idea_id, "Idea")
    old, idea.image_url, idea.image_key = idea.image_key, "", ""
    db.commit()
    delete_image(old)
    return idea
