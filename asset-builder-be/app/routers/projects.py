from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas.file_node import (
    FileNodeCreate,
    FileNodeOut,
    FileNodeTree,
    SourceFolderCreate,
)
from app.schemas.project import ProjectCreate, ProjectOut, ProjectUpdate
from app.services import file_service, project_service

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectOut:
    project_service.require_admin(user)
    return project_service.create_project(db, payload, user.id)


@router.patch("/{project_id}", response_model=ProjectOut)
def rename_project(
    project_id: int,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectOut:
    project_service.assert_can_change_structure(db, project_id, user)
    return project_service.rename_project(db, project_id, payload)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    project_service.assert_can_change_structure(db, project_id, user)
    project_service.delete_project(db, project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/files", response_model=list[FileNodeTree])
def get_project_files(
    project_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FileNodeTree]:
    project_service.assert_owns_project(db, project_id, user.id)
    return file_service.build_file_tree(db, project_id)


@router.post(
    "/{project_id}/source-folders",
    response_model=FileNodeOut,
    status_code=status.HTTP_201_CREATED,
)
def create_source_folder(
    project_id: int,
    payload: SourceFolderCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileNodeOut:
    project_service.assert_owns_project(db, project_id, user.id)
    return file_service.create_source_folder(db, project_id, payload.parent_id)


@router.post(
    "/{project_id}/files",
    response_model=FileNodeOut,
    status_code=status.HTTP_201_CREATED,
)
def create_project_file(
    project_id: int,
    payload: FileNodeCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileNodeOut:
    project_service.assert_can_change_structure(db, project_id, user)
    return file_service.create_file_node(db, project_id, payload)
