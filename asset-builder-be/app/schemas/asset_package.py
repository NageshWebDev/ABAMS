from typing import Any

from pydantic import BaseModel, Field


class AssetPackageCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    parent_id: int | None = None
    asset: dict[str, Any]
    metadata: dict[str, Any]
    # Optional rendered HTML snapshot (stored as asset.html).
    html: str | None = None


class AssetPackageUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    asset: dict[str, Any]
    metadata: dict[str, Any]
    html: str | None = None


class AssetPackageOut(BaseModel):
    id: int
    name: str
    project_id: int
    parent_id: int | None
    asset_file_id: int
    metadata_file_id: int
    html_file_id: int | None = None
    asset: dict[str, Any]
    metadata: dict[str, Any]
    html: str | None = None
