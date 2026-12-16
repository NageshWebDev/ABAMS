from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


NodeType = Literal["file", "folder", "asset", "source"]


class FileNodeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    type: Literal["file", "folder"]
    parent_id: int | None = None
    content: Any | None = None


class SourceFolderCreate(BaseModel):
    parent_id: int | None = None


class SourceImageCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=8, max_length=2000)


class SourceImageOut(BaseModel):
    name: str
    url: str


class SourceImagesOut(BaseModel):
    images: list[SourceImageOut] = Field(default_factory=list)


class SourceLogosOut(BaseModel):
    logos: list[SourceImageOut] = Field(default_factory=list)


class SourceFontOut(BaseModel):
    name: str
    url: str | None = None


class SourceFontsOut(BaseModel):
    fonts: list[SourceFontOut] = Field(default_factory=list)


class SourceColorCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    value: str = Field(min_length=4, max_length=7)


class SourceColorOut(BaseModel):
    name: str
    value: str


class SourceColorsOut(BaseModel):
    colors: list[SourceColorOut] = Field(default_factory=list)


class FileNodeUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class FileNodeMove(BaseModel):
    parent_id: int | None = None


class FileNodeContentUpdate(BaseModel):
    content: Any | None = None


class FileNodeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: str
    project_id: int
    parent_id: int | None
    content: Any | None = None


class FileNodeTree(BaseModel):
    """Nested tree node returned by GET /projects/{id}/files (no content blobs)."""

    id: int
    name: str
    type: str
    # Set on asset packages so the folder grid can group and sort.
    asset_type: str | None = None
    created_at: str | None = None
    updated_at: str | None = None
    size_bytes: int | None = None
    children: list["FileNodeTree"] = Field(default_factory=list)
