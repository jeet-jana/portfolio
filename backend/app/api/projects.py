from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.api.common import admin_router, count, get_or_404
from app.database.session import get_db
from app.models import Project, ProjectImage, now
from app.services.storage import delete_image, save_image

public = APIRouter(prefix="/api/projects", tags=["Projects"])
admin = admin_router(tags=["Projects (admin)"])
MAX_IMAGES = 12


def _page(db: Session, page: int, page_size: int, category: str, visible_only: bool):
    base = select(Project)
    if visible_only:
        base = base.where(Project.visible.is_(True))
    cats = select(Project.category).where(Project.category != "").distinct().order_by(Project.category)
    if visible_only:
        cats = cats.where(Project.visible.is_(True))
    if category:
        base = base.where(Project.category == category)
    items = db.scalars(
        base.order_by(Project.created_at.desc(), Project.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {"items": items, "total": count(db, base), "page": page, "page_size": page_size,
            "categories": db.scalars(cats).all()}


@public.get("", response_model=s.ProjectPage)
def list_projects(page: int = Query(1, ge=1, le=10000), page_size: int = Query(9, ge=1, le=50),
                  category: str = Query("", max_length=80), db: Session = Depends(get_db)):
    return _page(db, page, page_size, category, True)


@public.get("/{project_id}", response_model=s.ProjectOut)
def get_project(project_id: int, db: Session = Depends(get_db)):
    project = get_or_404(db, Project, project_id, "Project")
    if not project.visible:
        raise HTTPException(404, "Project not found")
    return project


@admin.get("/api/admin/projects", response_model=s.ProjectPage)
def admin_list(page: int = Query(1, ge=1, le=10000), page_size: int = Query(10, ge=1, le=50),
               db: Session = Depends(get_db)):
    return _page(db, page, page_size, "", False)


@admin.get("/api/admin/projects/{project_id}", response_model=s.ProjectOut)
def admin_get(project_id: int, db: Session = Depends(get_db)):
    return get_or_404(db, Project, project_id, "Project")


@admin.post("/api/projects", response_model=s.ProjectOut, status_code=201)
def create_project(data: s.ProjectIn, db: Session = Depends(get_db)):
    project = Project(**data.model_dump(), images=[])
    db.add(project)
    db.commit()
    return project


@admin.put("/api/projects/{project_id}", response_model=s.ProjectOut)
def update_project(project_id: int, data: s.ProjectIn, db: Session = Depends(get_db)):
    project = get_or_404(db, Project, project_id, "Project")
    for field, value in data.model_dump().items():
        setattr(project, field, value)
    db.commit()
    return project


@admin.delete("/api/projects/{project_id}", response_model=s.Detail)
def delete_project(project_id: int, db: Session = Depends(get_db)):
    project = get_or_404(db, Project, project_id, "Project")
    keys = [i.key for i in project.images]
    db.delete(project)
    db.commit()
    for key in keys:
        delete_image(key)
    return {"detail": "Project deleted"}


@admin.post("/api/projects/{project_id}/images", response_model=s.ProjectOut)
def upload_images(project_id: int, files: list[UploadFile] = File(...), db: Session = Depends(get_db)):
    project = get_or_404(db, Project, project_id, "Project")
    if len(project.images) + len(files) > MAX_IMAGES:
        raise HTTPException(422, f"A project can have at most {MAX_IMAGES} images")
    saved = []
    try:  # all or nothing
        for f in files:
            saved.append(save_image(f, "projects"))
        position = max((i.position for i in project.images), default=0)
        for offset, img in enumerate(saved, start=1):
            project.images.append(ProjectImage(
                url=img.url, key=img.key, width=img.width, height=img.height,
                size_bytes=img.size_bytes, position=position + offset,
            ))
        project.updated_at = now()
        db.commit()
    except Exception:
        db.rollback()
        for img in saved:
            delete_image(img.key)
        raise
    return project


@admin.put("/api/projects/{project_id}/images/order", response_model=s.ProjectOut)
def order_images(project_id: int, data: s.ReorderIn, db: Session = Depends(get_db)):
    """The first image in the list becomes the cover."""
    project = get_or_404(db, Project, project_id, "Project")
    by_id = {i.id: i for i in project.images}
    if set(data.ids) != set(by_id):
        raise HTTPException(422, "Send every image of this project exactly once")
    for position, image_id in enumerate(data.ids, start=1):
        by_id[image_id].position = position
    project.updated_at = now()
    db.commit()
    db.refresh(project, ["images"])
    return project


@admin.delete("/api/projects/{project_id}/images/{image_id}", response_model=s.ProjectOut)
def remove_image(project_id: int, image_id: int, db: Session = Depends(get_db)):
    project = get_or_404(db, Project, project_id, "Project")
    image = next((i for i in project.images if i.id == image_id), None)
    if image is None:
        raise HTTPException(404, "Image not found")
    key = image.key
    project.images.remove(image)
    project.updated_at = now()
    db.commit()
    delete_image(key)
    return project
