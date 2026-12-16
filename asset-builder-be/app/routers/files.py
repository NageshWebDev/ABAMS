from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models.user import User
from app.schemas.file_node import (
    FileNodeContentUpdate,
    FileNodeMove,
    FileNodeOut,
    FileNodeUpdate,
    SourceImageCreate,
    SourceColorCreate,
    SourceColorsOut,
    SourceFontsOut,
    SourceImagesOut,
    SourceLogosOut,
)
from app.services import asset_service, file_service, project_service

router = APIRouter(prefix="/api/files", tags=["files"])


def _visible(db: Session, file_id: int, user: User):
    return project_service.assert_owns_node(db, file_id, user.id)


@router.get("/{file_id}", response_model=FileNodeOut)
def get_file(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileNodeOut:
    return _visible(db, file_id, user)


@router.get("/{file_id}/source-images", response_model=SourceImagesOut)
def get_source_images(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SourceImagesOut:
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    folder = file_service.get_file_or_404(db, folder_id)
    return SourceImagesOut(
        images=file_service.list_source_images(db, folder.project_id, folder.parent_id)
    )


@router.post("/{file_id}/source-images", response_model=SourceImagesOut)
def add_source_image(
    file_id: int,
    payload: SourceImageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SourceImagesOut:
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    folder = file_service.get_file_or_404(db, folder_id)
    return SourceImagesOut(
        images=file_service.append_source_image(
            db,
            folder.project_id,
            folder.parent_id,
            name=payload.name,
            url=payload.url,
        )
    )


@router.get("/{file_id}/source-logos", response_model=SourceLogosOut)
def get_source_logos(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SourceLogosOut:
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    folder = file_service.get_file_or_404(db, folder_id)
    return SourceLogosOut(
        logos=file_service.list_source_logos(db, folder.project_id, folder.parent_id)
    )


@router.get("/{file_id}/source-fonts", response_model=SourceFontsOut)
def get_source_fonts(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SourceFontsOut:
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    folder = file_service.get_file_or_404(db, folder_id)
    return SourceFontsOut(
        fonts=file_service.list_source_fonts(db, folder.project_id, folder.parent_id)
    )


@router.get("/{file_id}/source-colors", response_model=SourceColorsOut)
def get_source_colors(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SourceColorsOut:
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    folder = file_service.get_file_or_404(db, folder_id)
    return SourceColorsOut(
        colors=file_service.list_source_colors(db, folder.project_id, folder.parent_id)
    )


@router.post("/{file_id}/source-colors", response_model=SourceColorsOut)
def add_source_color(
    file_id: int,
    payload: SourceColorCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SourceColorsOut:
    project_service.assert_owns_node(db, file_id, user.id)
    folder_id = asset_service.resolve_package_folder_id(db, file_id)
    folder = file_service.get_file_or_404(db, folder_id)
    return SourceColorsOut(
        colors=file_service.append_source_color(
            db,
            folder.project_id,
            folder.parent_id,
            name=payload.name,
            value=payload.value,
        )
    )


@router.put("/{file_id}/content", response_model=FileNodeOut)
def put_file_content(
    file_id: int,
    payload: FileNodeContentUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileNodeOut:
    node = project_service.assert_owns_node(db, file_id, user.id)
    # Anyone who can open the project may fill the shared image list.
    if not (
        file_service.is_source_image_file(db, node)
        or file_service.is_source_font_file(db, node)
        or file_service.is_source_color_file(db, node)
        or file_service.is_source_logo_file(db, node)
    ):
        project_service.assert_can_edit_node(db, file_id, user)
    return file_service.set_file_content(db, file_id, payload.content)


@router.patch("/{file_id}", response_model=FileNodeOut)
def rename_file(
    file_id: int,
    payload: FileNodeUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileNodeOut:
    project_service.assert_can_edit_node(db, file_id, user)
    return file_service.rename_file_node(db, file_id, payload)


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file(
    file_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    project_service.assert_can_edit_node(db, file_id, user)
    file_service.delete_file_node(db, file_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{file_id}/move", response_model=FileNodeOut)
def move_file(
    file_id: int,
    payload: FileNodeMove,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileNodeOut:
    node = _visible(db, file_id, user)
    project_service.assert_can_change_structure(db, node.project_id, user)
    return file_service.move_file_node(db, file_id, payload)
