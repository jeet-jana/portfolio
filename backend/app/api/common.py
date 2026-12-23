from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import current_admin


def admin_router(**kwargs) -> APIRouter:
    """Every route on this router requires a valid admin session."""
    return APIRouter(dependencies=[Depends(current_admin)], **kwargs)


def get_or_404(db: Session, model, item_id: int, label: str):
    item = db.get(model, item_id) if 0 < item_id < 2**31 else None
    if item is None:
        raise HTTPException(404, f"{label} not found")
    return item


def next_position(db: Session, column) -> int:
    return (db.scalar(select(func.max(column))) or 0) + 1


def count(db: Session, stmt) -> int:
    return db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))


def reorder(db: Session, model, ids: list[int]) -> None:
    rows = {r.id: r for r in db.scalars(select(model).where(model.id.in_(ids)))}
    if len(rows) != len(ids):
        raise HTTPException(422, "The list contains items that no longer exist")
    for position, item_id in enumerate(ids, start=1):
        rows[item_id].position = position
    db.commit()
