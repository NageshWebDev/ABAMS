from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas.asset_package import (
    AssetPackageCreate,
    AssetPackageOut,
    AssetPackageUpdate,
)
from app.services import asset_service, project_service

router = APIRouter(tags=["asset-packages"])


@router.post(
    "/api/projects/{project_id}/asset-packages",
    response_model=AssetPackageOut,
    status_code=status.HTTP_201_CREATED,
)
def create_asset_package(
    project_id: int,
    payload: AssetPackageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetPackageOut:
    project_service.assert_owns_project(db, project_id, user.id)
    return asset_service.create_asset_package(db, project_id, payload)


@router.get("/api/asset-packages/{folder_id}", response_model=AssetPackageOut)
def get_asset_package(
    folder_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetPackageOut:
    project_service.assert_owns_node(db, folder_id, user.id)
    return asset_service.get_asset_package(db, folder_id)


@router.put("/api/asset-packages/{folder_id}", response_model=AssetPackageOut)
def update_asset_package(
    folder_id: int,
    payload: AssetPackageUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetPackageOut:
    project_service.assert_owns_node(db, folder_id, user.id)
    return asset_service.update_asset_package(db, folder_id, payload)


@router.get(
    "/api/files/{file_id}/asset-package",
    response_model=AssetPackageOut,
)
def get_asset_package_for_node(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssetPackageOut:
    """Resolve package from folder, asset.json, metadata.json, or asset.html node id."""
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    return asset_service.get_asset_package(db, folder_id)
