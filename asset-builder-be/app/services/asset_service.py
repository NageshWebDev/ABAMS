"""Create / load / update asset packages (folder + asset.json + metadata.json + asset.html)."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.file_node import FileNode
from app.schemas.asset_package import (
    AssetPackageCreate,
    AssetPackageOut,
    AssetPackageUpdate,
)
from app.services.file_service import _validate_parent, get_file_or_404
from app.services.project_service import get_project_or_404

ASSET_JSON = "asset.json"
METADATA_JSON = "metadata.json"
ASSET_HTML = "asset.html"
PACKAGE_FILE_NAMES = {ASSET_JSON, METADATA_JSON, ASSET_HTML}


def _strip_nulls(value: str) -> str:
    """Postgres JSONB cannot store U+0000 in text."""
    return value.replace("\x00", "")


def _sanitize_json_value(value: object) -> object:
    if isinstance(value, str):
        return _strip_nulls(value)
    if isinstance(value, list):
        return [_sanitize_json_value(item) for item in value]
    if isinstance(value, dict):
        return {k: _sanitize_json_value(v) for k, v in value.items()}
    return value


def _child_by_name(db: Session, parent_id: int, name: str) -> FileNode | None:
    return db.scalars(
        select(FileNode).where(
            FileNode.parent_id == parent_id,
            FileNode.name == name,
        )
    ).first()


def _require_package_files(db: Session, folder: FileNode) -> tuple[FileNode, FileNode]:
    if folder.type not in {"asset", "folder"}:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Node is not an asset package",
        )

    asset_file = _child_by_name(db, folder.id, ASSET_JSON)
    meta_file = _child_by_name(db, folder.id, METADATA_JSON)
    if asset_file is None or meta_file is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Asset package must contain asset.json and metadata.json",
        )
    if asset_file.type != "file" or meta_file.type != "file":
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="asset.json and metadata.json must be files",
        )
    return asset_file, meta_file


def _read_html_content(node: FileNode | None) -> str | None:
    if node is None or node.content is None:
        return None
    if isinstance(node.content, dict) and "html" in node.content:
        value = node.content.get("html")
        return value if isinstance(value, str) else None
    if isinstance(node.content, str):
        return node.content
    return None


def _html_payload(html: str) -> dict[str, str]:
    return {"html": _strip_nulls(html)}


def _upsert_html_file(
    db: Session,
    *,
    project_id: int,
    folder_id: int,
    html: str | None,
    existing: FileNode | None,
) -> FileNode | None:
    """Create or update asset.html when html is provided; leave alone when None."""
    if html is None:
        return existing

    if existing is None:
        node = FileNode(
            name=ASSET_HTML,
            type="file",
            project_id=project_id,
            parent_id=folder_id,
            content=_html_payload(html),
        )
        db.add(node)
        return node

    existing.content = _html_payload(html)
    return existing


def _to_out(
    folder: FileNode,
    asset_file: FileNode,
    meta_file: FileNode,
    html_file: FileNode | None = None,
) -> AssetPackageOut:
    asset = asset_file.content if isinstance(asset_file.content, dict) else {}
    metadata = meta_file.content if isinstance(meta_file.content, dict) else {}
    return AssetPackageOut(
        id=folder.id,
        name=folder.name,
        project_id=folder.project_id,
        parent_id=folder.parent_id,
        asset_file_id=asset_file.id,
        metadata_file_id=meta_file.id,
        html_file_id=html_file.id if html_file is not None else None,
        asset=asset,
        metadata=metadata,
        html=_read_html_content(html_file),
    )


def create_asset_package(
    db: Session, project_id: int, payload: AssetPackageCreate
) -> AssetPackageOut:
    get_project_or_404(db, project_id)
    _validate_parent(db, project_id=project_id, parent_id=payload.parent_id)

    name = payload.name.strip()
    if not name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Name is required")

    folder = FileNode(
        name=name,
        type="asset",
        project_id=project_id,
        parent_id=payload.parent_id,
        content=None,
    )
    db.add(folder)
    db.flush()

    asset_file = FileNode(
        name=ASSET_JSON,
        type="file",
        project_id=project_id,
        parent_id=folder.id,
        content=_sanitize_json_value(payload.asset),
    )
    meta_file = FileNode(
        name=METADATA_JSON,
        type="file",
        project_id=project_id,
        parent_id=folder.id,
        content=_sanitize_json_value(payload.metadata),
    )
    db.add(asset_file)
    db.add(meta_file)

    html_file = _upsert_html_file(
        db,
        project_id=project_id,
        folder_id=folder.id,
        html=payload.html,
        existing=None,
    )

    db.commit()
    db.refresh(folder)
    db.refresh(asset_file)
    db.refresh(meta_file)
    if html_file is not None:
        db.refresh(html_file)
    return _to_out(folder, asset_file, meta_file, html_file)


def get_asset_package(db: Session, folder_id: int) -> AssetPackageOut:
    folder = get_file_or_404(db, folder_id)
    asset_file, meta_file = _require_package_files(db, folder)
    html_file = _child_by_name(db, folder.id, ASSET_HTML)
    return _to_out(folder, asset_file, meta_file, html_file)


def update_asset_package(
    db: Session, folder_id: int, payload: AssetPackageUpdate
) -> AssetPackageOut:
    folder = get_file_or_404(db, folder_id)
    asset_file, meta_file = _require_package_files(db, folder)
    html_file = _child_by_name(db, folder.id, ASSET_HTML)

    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Name is required")
        folder.name = name
        # Promote legacy folder packages to typed asset packages on first save.
        if folder.type == "folder":
            folder.type = "asset"

    asset_file.content = _sanitize_json_value(payload.asset)
    meta_file.content = _sanitize_json_value(payload.metadata)
    html_file = _upsert_html_file(
        db,
        project_id=folder.project_id,
        folder_id=folder.id,
        html=payload.html,
        existing=html_file,
    )

    db.commit()
    db.refresh(folder)
    db.refresh(asset_file)
    db.refresh(meta_file)
    if html_file is not None:
        db.refresh(html_file)
    return _to_out(folder, asset_file, meta_file, html_file)


def resolve_package_folder_id(db: Session, node_id: int) -> int:
    """
    Given a package folder, asset.json, metadata.json, or asset.html node id,
    return the package folder id.
    """
    node = get_file_or_404(db, node_id)
    if node.type == "asset":
        return node.id
    if node.type == "file" and node.name in PACKAGE_FILE_NAMES:
        if node.parent_id is None:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Orphaned package file",
            )
        parent = get_file_or_404(db, node.parent_id)
        _require_package_files(db, parent)
        return parent.id
    if node.type == "folder":
        # Legacy: folder that already has the package children.
        try:
            _require_package_files(db, node)
            return node.id
        except HTTPException:
            pass
    raise HTTPException(
        status.HTTP_400_BAD_REQUEST,
        detail="Node is not part of an asset package",
    )
