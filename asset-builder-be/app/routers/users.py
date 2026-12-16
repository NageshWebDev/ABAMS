from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import ProjectOut
from app.services import project_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/{user_id}/projects", response_model=list[ProjectOut])
def get_user_projects(user_id: int, db: Session = Depends(get_db)) -> list[ProjectOut]:
    return project_service.list_projects_for_user(db, user_id)
