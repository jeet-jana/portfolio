from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.common import admin_router, get_or_404, next_position, reorder
from app.database.session import get_db
from app.models import Skill, SkillCategory
from app.services.storage import delete_image, save_image

public = APIRouter(tags=["Skills"])
admin = admin_router(tags=["Skills (admin)"])


@public.get("/api/skills", response_model=s.SkillsOut)
def list_skills(db: Session = Depends(get_db)):
    return {
        "categories": db.scalars(select(SkillCategory).order_by(SkillCategory.position, SkillCategory.id)).all(),
        "skills": db.scalars(select(Skill).order_by(Skill.position, Skill.id)).all(),
    }


def _check_category(db: Session, category_id: int | None):
    if category_id is not None:
        get_or_404(db, SkillCategory, category_id, "Category")


def _unique_category(db: Session, name: str, ignore_id: int | None = None):
    found = db.scalar(select(SkillCategory).where(func.lower(SkillCategory.name) == name.lower()))
    if found and found.id != ignore_id:
        raise HTTPException(409, "A category with that name already exists")


def _commit_category(db: Session):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A category with that name already exists")


@admin.post("/api/skill-categories", response_model=s.CategoryOut, status_code=201)
def create_category(data: s.CategoryIn, db: Session = Depends(get_db)):
    _unique_category(db, data.name)
    category = SkillCategory(name=data.name, position=next_position(db, SkillCategory.position))
    db.add(category)
    _commit_category(db)
    return category


@admin.put("/api/skill-categories/reorder", response_model=s.Detail)
def reorder_categories(data: s.ReorderIn, db: Session = Depends(get_db)):
    reorder(db, SkillCategory, data.ids)
    return {"detail": "Order saved"}


@admin.put("/api/skill-categories/{category_id}", response_model=s.CategoryOut)
def update_category(category_id: int, data: s.CategoryIn, db: Session = Depends(get_db)):
    category = get_or_404(db, SkillCategory, category_id, "Category")
    _unique_category(db, data.name, category_id)
    category.name = data.name
    _commit_category(db)
    return category


@admin.delete("/api/skill-categories/{category_id}", response_model=s.Detail)
def delete_category(category_id: int, db: Session = Depends(get_db)):
    category = get_or_404(db, SkillCategory, category_id, "Category")
    for skill in db.scalars(select(Skill).where(Skill.category_id == category_id)):
        skill.category_id = None
    db.delete(category)
    db.commit()
    return {"detail": "Category deleted; its skills are now uncategorised"}


@admin.post("/api/skills", response_model=s.SkillOut, status_code=201)
def create_skill(data: s.SkillIn, db: Session = Depends(get_db)):
    _check_category(db, data.category_id)
    skill = Skill(**data.model_dump(), position=next_position(db, Skill.position))
    db.add(skill)
    db.commit()
    return skill


@admin.put("/api/skills/reorder", response_model=s.Detail)
def reorder_skills(data: s.ReorderIn, db: Session = Depends(get_db)):
    reorder(db, Skill, data.ids)
    return {"detail": "Order saved"}


@admin.put("/api/skills/{skill_id}", response_model=s.SkillOut)
def update_skill(skill_id: int, data: s.SkillIn, db: Session = Depends(get_db)):
    skill = get_or_404(db, Skill, skill_id, "Skill")
    _check_category(db, data.category_id)
    for field, value in data.model_dump().items():
        setattr(skill, field, value)
    db.commit()
    return skill


@admin.delete("/api/skills/{skill_id}", response_model=s.Detail)
def delete_skill(skill_id: int, db: Session = Depends(get_db)):
    skill = get_or_404(db, Skill, skill_id, "Skill")
    key = skill.icon_key
    db.delete(skill)
    db.commit()
    delete_image(key)
    return {"detail": "Skill deleted"}


@admin.post("/api/skills/{skill_id}/icon", response_model=s.SkillOut)
def upload_icon(skill_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    skill = get_or_404(db, Skill, skill_id, "Skill")
    img, old = save_image(file, "skills", max_side=256), skill.icon_key
    skill.icon_url, skill.icon_key = img.url, img.key
    db.commit()
    delete_image(old)
    return skill


@admin.delete("/api/skills/{skill_id}/icon", response_model=s.SkillOut)
def delete_icon(skill_id: int, db: Session = Depends(get_db)):
    skill = get_or_404(db, Skill, skill_id, "Skill")
    old, skill.icon_url, skill.icon_key = skill.icon_key, "", ""
    db.commit()
    delete_image(old)
    return skill
