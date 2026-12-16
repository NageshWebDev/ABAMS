from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.file_node import FileNode
from app.models.project import Project
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectUpdate

ROLE_ADMIN = "ADMIN"
ROLE_USER = "USER"


def get_user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


def is_admin(user: User) -> bool:
    return user.role == ROLE_ADMIN


def require_admin(user: User) -> None:
    if not is_admin(user):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            detail="Only an admin can change projects, folders, or files",
        )


def _admin_owner_ids():
    return select(User.id).where(User.role == ROLE_ADMIN)


def list_projects_for_user(db: Session, user_id: int) -> list[Project]:
    get_user_or_404(db, user_id)
    return list(
        db.scalars(
            select(Project)
            .where(
                (Project.user_id == user_id) | Project.user_id.in_(_admin_owner_ids())
            )
            .order_by(Project.id)
        ).all()
    )


def create_project(db: Session, payload: ProjectCreate, user_id: int) -> Project:
    get_user_or_404(db, user_id)
    project = Project(name=payload.name.strip(), user_id=user_id)
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def get_project_or_404(db: Session, project_id: int) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def project_is_shared(db: Session, project: Project) -> bool:
    owner = db.get(User, project.user_id)
    return owner is not None and owner.role == ROLE_ADMIN


def assert_can_access_project(db: Session, project_id: int, user_id: int) -> Project:
    """Owner, or any signed-in user when the project belongs to an admin."""
    project = get_project_or_404(db, project_id)
    if project.user_id == user_id or project_is_shared(db, project):
        return project
    raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Not allowed")


def assert_owns_project(db: Session, project_id: int, user_id: int) -> Project:
    return assert_can_access_project(db, project_id, user_id)


def assert_owns_node(db: Session, node_id: int, user_id: int) -> FileNode:
    node = db.get(FileNode, node_id)
    if not node:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="File/folder not found")
    assert_can_access_project(db, node.project_id, user_id)
    return node


def assert_can_change_structure(db: Session, project_id: int, user: User) -> Project:
    require_admin(user)
    return assert_can_access_project(db, project_id, user.id)


def assert_can_edit_node(db: Session, node_id: int, user: User) -> FileNode:
    """Admins can edit any node. Other users can only edit or delete an asset."""
    node = assert_owns_node(db, node_id, user.id)
    if is_admin(user) or node.type == "asset":
        return node
    raise HTTPException(
        status.HTTP_403_FORBIDDEN,
        detail="Only an admin can change folders and files",
    )


def rename_project(db: Session, project_id: int, payload: ProjectUpdate) -> Project:
    project = get_project_or_404(db, project_id)
    project.name = payload.name.strip()
    db.commit()
    db.refresh(project)
    return project


def delete_project(db: Session, project_id: int) -> None:
    project = get_project_or_404(db, project_id)
    # File nodes cascade via FK ondelete=CASCADE.
    db.delete(project)
    db.commit()


def assert_node_in_project(db: Session, node_id: int, project_id: int) -> FileNode:
    node = db.get(FileNode, node_id)
    if not node or node.project_id != project_id:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Parent/file does not belong to this project",
        )
    return node
