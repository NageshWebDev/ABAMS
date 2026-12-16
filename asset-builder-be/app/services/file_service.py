import json

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.file_node import FileNode
from app.schemas.file_node import (
    FileNodeCreate,
    FileNodeMove,
    FileNodeTree,
    FileNodeUpdate,
    SourceColorOut,
    SourceImageOut,
    SourceFontOut,
)
from app.services.project_service import assert_node_in_project, get_project_or_404


ALLOWED_TYPES = {"file", "folder", "asset"}
# Generic create/move only under plain folders — asset packages are sealed.
CONTAINER_TYPES = {"folder"}
SOURCE_TYPE = "source"
SOURCE_IMAGE_FILE = "srcImageCDN.json"
SOURCE_FONT_FILE = "srcFonts.json"
SOURCE_COLOR_FILE = "srcColors.json"
SOURCE_LOGO_FILE = "srcLogos.json"
# Sample links matching the Image panel, so the file shape is obvious.
SOURCE_IMAGE_SAMPLE: dict = {
    "images": [
        {
            "name": "Summer Hero Banner",
            "url": "https://images.unsplash.com/photo-1529139574466-a303027c1d8b",
        },
        {
            "name": "Summer Hero Banner",
            "url": "https://images.unsplash.com/photo-1525507119028-ed4c629a60a3",
        },
        {
            "name": "Summer Hero Banner",
            "url": "https://images.unsplash.com/photo-1441986300917-64674bd600d8",
        },
        {
            "name": "Product Lifestyle",
            "url": "https://images.unsplash.com/photo-1445205170230-053b83016050",
        },
    ]
}

# Built-in faces need no file. Add "url" in the JSON for a hosted .woff2.
SOURCE_FONT_SAMPLE: dict = {
    "fonts": [
        {"name": "Arial"},
        {"name": "Helvetica"},
        {"name": "Georgia"},
        {"name": "Times New Roman"},
        {"name": "Verdana"},
    ]
}

# Named swatches shared by every asset next to this source folder.
SOURCE_COLOR_SAMPLE: dict = {
    "colors": [
        {"name": "Lenovo Red", "value": "#e1140a"},
        {"name": "Ink", "value": "#1a1a1a"},
        {"name": "Paper", "value": "#ffffff"},
    ]
}

SOURCE_LOGO_SAMPLE: dict = {"logos": []}


def _validate_parent(
    db: Session,
    *,
    project_id: int,
    parent_id: int | None,
    moving_node_id: int | None = None,
    container_types: set[str] | None = None,
) -> None:
    """
    Ensure parent is usable for this project.

    Cross-project parents are rejected via project_id match — this is why every
    file_node stores project_id even though parent_id already implies a tree.
    """
    if parent_id is None:
        return

    if moving_node_id is not None and parent_id == moving_node_id:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="A node cannot be its own parent",
        )

    parent = assert_node_in_project(db, parent_id, project_id)
    allowed = container_types or CONTAINER_TYPES

    if parent.type not in allowed:
        if parent.type == SOURCE_TYPE:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="A source folder cannot contain folders, assets, or another source folder",
            )
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Parent must be a folder",
        )

    # Prevent cycles: walking ancestors must never reach the node being moved.
    if moving_node_id is not None:
        cursor: FileNode | None = parent
        while cursor is not None:
            if cursor.id == moving_node_id:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    detail="Cannot move a folder into its own descendant",
                )
            cursor = cursor.parent


def _json_size(content: object) -> int:
    if content is None:
        return 0
    if isinstance(content, str):
        return len(content.encode("utf-8"))
    try:
        return len(json.dumps(content, ensure_ascii=False).encode("utf-8"))
    except TypeError:
        return 0


def build_file_tree(db: Session, project_id: int) -> list[FileNodeTree]:
    """
    Load all nodes for a project once, then assemble a nested tree in memory.

    Flat fetch + dict index avoids N+1 queries while keeping the adjacency-list
    storage model simple.
    """
    get_project_or_404(db, project_id)
    nodes = list(
        db.scalars(
            select(FileNode)
            .where(FileNode.project_id == project_id)
            .order_by(FileNode.name, FileNode.id)
        ).all()
    )

    asset_ids = {n.id for n in nodes if n.type == "asset"}
    asset_type_by_id: dict[int, str] = {}
    created_by_id: dict[int, str] = {}
    updated_by_id: dict[int, str] = {}
    size_by_id: dict[int, int] = {}
    for n in nodes:
        if n.type != "file" or n.parent_id not in asset_ids:
            continue
        size_by_id[n.parent_id] = size_by_id.get(n.parent_id, 0) + _json_size(n.content)
        if not isinstance(n.content, dict):
            continue
        if n.name == "asset.json":
            asset_type = n.content.get("assetType")
            if isinstance(asset_type, str) and asset_type:
                asset_type_by_id[n.parent_id] = asset_type
        elif n.name == "metadata.json":
            created_at = n.content.get("createdAt")
            updated_at = n.content.get("updatedAt")
            if isinstance(created_at, str) and created_at:
                created_by_id[n.parent_id] = created_at
            if isinstance(updated_at, str) and updated_at:
                updated_by_id[n.parent_id] = updated_at

    by_id: dict[int, FileNodeTree] = {
        n.id: FileNodeTree(
            id=n.id,
            name=n.name,
            type=n.type,
            asset_type=asset_type_by_id.get(n.id) if n.type == "asset" else None,
            created_at=created_by_id.get(n.id) if n.type == "asset" else None,
            updated_at=updated_by_id.get(n.id) if n.type == "asset" else None,
            size_bytes=size_by_id.get(n.id) if n.type == "asset" else None,
            children=[],
        )
        for n in nodes
    }
    roots: list[FileNodeTree] = []

    for n in nodes:
        tree_node = by_id[n.id]
        if n.parent_id is None:
            roots.append(tree_node)
        else:
            parent = by_id.get(n.parent_id)
            if parent is None:
                # Orphaned parent_id — treat as root so the UI still shows the node.
                roots.append(tree_node)
            else:
                parent.children.append(tree_node)

    return roots


def create_file_node(db: Session, project_id: int, payload: FileNodeCreate) -> FileNode:
    get_project_or_404(db, project_id)

    if payload.type not in ALLOWED_TYPES:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail=f"type must be one of {sorted(ALLOWED_TYPES)}",
        )

    _validate_parent(
        db,
        project_id=project_id,
        parent_id=payload.parent_id,
        container_types={"folder", SOURCE_TYPE} if payload.type == "file" else None,
    )

    if payload.type == "asset":
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Use the asset-package API to create asset packages",
        )

    if payload.type != "file" and payload.content is not None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Only file nodes may store content",
        )

    node = FileNode(
        name=payload.name.strip(),
        type=payload.type,
        project_id=project_id,
        parent_id=payload.parent_id,
        content=payload.content if payload.type == "file" else None,
    )
    db.add(node)
    db.commit()
    db.refresh(node)
    return node


def get_file_or_404(db: Session, file_id: int) -> FileNode:
    node = db.get(FileNode, file_id)
    if not node:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="File/folder not found")
    return node


def set_file_content(db: Session, file_id: int, content) -> FileNode:
    node = get_file_or_404(db, file_id)
    if node.type != "file":
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Only file nodes may store content",
        )
    if is_source_image_file(db, node):
        content = _validate_source_image_content(content)
    elif is_source_font_file(db, node):
        content = _validate_source_font_content(content)
    elif is_source_color_file(db, node):
        content = _validate_source_color_content(content)
    elif is_source_logo_file(db, node):
        content = _validate_source_logo_content(content)
    node.content = content
    db.commit()
    db.refresh(node)
    return node


def rename_file_node(db: Session, file_id: int, payload: FileNodeUpdate) -> FileNode:
    node = get_file_or_404(db, file_id)
    node.name = payload.name.strip()
    db.commit()
    db.refresh(node)
    return node


def delete_file_node(db: Session, file_id: int) -> None:
    node = get_file_or_404(db, file_id)
    # Folder delete removes descendants via ON DELETE CASCADE on parent_id.
    db.delete(node)
    db.commit()


def move_file_node(db: Session, file_id: int, payload: FileNodeMove) -> FileNode:
    node = get_file_or_404(db, file_id)
    if node.type == SOURCE_TYPE:
        _assert_source_destination(db, node, payload.parent_id)
    containers = {"folder", SOURCE_TYPE} if node.type == "file" else None
    _validate_parent(
        db,
        project_id=node.project_id,
        parent_id=payload.parent_id,
        moving_node_id=node.id,
        container_types=containers,
    )
    node.parent_id = payload.parent_id
    db.commit()
    db.refresh(node)
    return node


def find_source_folder(
    db: Session, project_id: int, parent_id: int | None
) -> FileNode | None:
    parent_match = (
        FileNode.parent_id.is_(None)
        if parent_id is None
        else FileNode.parent_id == parent_id
    )
    return db.scalars(
        select(FileNode).where(
            FileNode.project_id == project_id,
            FileNode.type == SOURCE_TYPE,
            parent_match,
        )
    ).first()


def is_source_image_file(db: Session, node: FileNode) -> bool:
    return _is_named_source_file(db, node, SOURCE_IMAGE_FILE)


def is_source_font_file(db: Session, node: FileNode) -> bool:
    return _is_named_source_file(db, node, SOURCE_FONT_FILE)


def is_source_color_file(db: Session, node: FileNode) -> bool:
    return _is_named_source_file(db, node, SOURCE_COLOR_FILE)


def is_source_logo_file(db: Session, node: FileNode) -> bool:
    return _is_named_source_file(db, node, SOURCE_LOGO_FILE)


def _is_named_source_file(db: Session, node: FileNode, filename: str) -> bool:
    if node.type != "file" or node.name != filename or node.parent_id is None:
        return False
    parent = db.get(FileNode, node.parent_id)
    return parent is not None and parent.type == SOURCE_TYPE


def create_source_folder(
    db: Session, project_id: int, parent_id: int | None
) -> FileNode:
    get_project_or_404(db, project_id)
    if parent_id is not None:
        parent = assert_node_in_project(db, parent_id, project_id)
        if parent.type != "folder":
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="A source folder can only be added next to assets, inside a normal folder",
            )
    if find_source_folder(db, project_id, parent_id) is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="This folder already has a source folder",
        )

    folder = FileNode(
        name="Source",
        type=SOURCE_TYPE,
        project_id=project_id,
        parent_id=parent_id,
        content=None,
    )
    db.add(folder)
    db.flush()
    db.add(
        FileNode(
            name=SOURCE_IMAGE_FILE,
            type="file",
            project_id=project_id,
            parent_id=folder.id,
            content=SOURCE_IMAGE_SAMPLE,
        )
    )
    db.add(
        FileNode(
            name=SOURCE_FONT_FILE,
            type="file",
            project_id=project_id,
            parent_id=folder.id,
            content=SOURCE_FONT_SAMPLE,
        )
    )
    db.add(
        FileNode(
            name=SOURCE_COLOR_FILE,
            type="file",
            project_id=project_id,
            parent_id=folder.id,
            content=SOURCE_COLOR_SAMPLE,
        )
    )
    db.add(
        FileNode(
            name=SOURCE_LOGO_FILE,
            type="file",
            project_id=project_id,
            parent_id=folder.id,
            content=SOURCE_LOGO_SAMPLE,
        )
    )
    db.commit()
    db.refresh(folder)
    return folder


def append_source_image(
    db: Session,
    project_id: int,
    parent_id: int | None,
    *,
    name: str,
    url: str,
) -> list[SourceImageOut]:
    folder = find_source_folder(db, project_id, parent_id)
    if folder is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            detail="This folder has no source folder. Add one next to the assets first.",
        )
    image_file = db.scalars(
        select(FileNode).where(
            FileNode.parent_id == folder.id,
            FileNode.name == SOURCE_IMAGE_FILE,
            FileNode.type == "file",
        )
    ).first()
    current = _parse_source_images(image_file.content) if image_file else []
    cleaned_name = name.strip()[:200]
    cleaned_url = url.strip()[:2000]
    if not cleaned_url.lower().startswith(("http://", "https://")):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="CDN link must be an http(s) URL",
        )
    if any(item.url == cleaned_url for item in current):
        return current
    payload = _validate_source_image_content(
        {
            "images": [
                {"name": item.name, "url": item.url} for item in current
            ]
            + [{"name": cleaned_name, "url": cleaned_url}]
        }
    )
    if image_file is None:
        image_file = FileNode(
            name=SOURCE_IMAGE_FILE,
            type="file",
            project_id=project_id,
            parent_id=folder.id,
            content=payload,
        )
        db.add(image_file)
    else:
        image_file.content = payload
    db.commit()
    return _parse_source_images(payload)


def list_source_logos(
    db: Session, project_id: int, parent_id: int | None
) -> list[SourceImageOut]:
    folder = find_source_folder(db, project_id, parent_id)
    if folder is None:
        return []
    logo_file = db.scalars(
        select(FileNode).where(
            FileNode.parent_id == folder.id,
            FileNode.name == SOURCE_LOGO_FILE,
            FileNode.type == "file",
        )
    ).first()
    if logo_file is None:
        return []
    return _parse_source_logos(logo_file.content)


def list_source_images(
    db: Session, project_id: int, parent_id: int | None
) -> list[SourceImageOut]:
    folder = find_source_folder(db, project_id, parent_id)
    if folder is None:
        return []
    image_file = db.scalars(
        select(FileNode).where(
            FileNode.parent_id == folder.id,
            FileNode.name == SOURCE_IMAGE_FILE,
            FileNode.type == "file",
        )
    ).first()
    if image_file is None:
        return []
    return _parse_source_images(image_file.content)


def list_source_fonts(
    db: Session, project_id: int, parent_id: int | None
) -> list[SourceFontOut]:
    folder = find_source_folder(db, project_id, parent_id)
    if folder is None:
        return []
    font_file = db.scalars(
        select(FileNode).where(
            FileNode.parent_id == folder.id,
            FileNode.name == SOURCE_FONT_FILE,
            FileNode.type == "file",
        )
    ).first()
    if font_file is None:
        return []
    return _parse_source_fonts(font_file.content)


def list_source_colors(
    db: Session, project_id: int, parent_id: int | None
) -> list[SourceColorOut]:
    folder = find_source_folder(db, project_id, parent_id)
    if folder is None:
        return []
    color_file = db.scalars(
        select(FileNode).where(
            FileNode.parent_id == folder.id,
            FileNode.name == SOURCE_COLOR_FILE,
            FileNode.type == "file",
        )
    ).first()
    if color_file is None:
        return []
    return _parse_source_colors(color_file.content)


def append_source_color(
    db: Session,
    project_id: int,
    parent_id: int | None,
    *,
    name: str,
    value: str,
) -> list[SourceColorOut]:
    folder = find_source_folder(db, project_id, parent_id)
    if folder is None:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            detail="This folder has no source folder. Add one next to the assets first.",
        )
    color_file = db.scalars(
        select(FileNode).where(
            FileNode.parent_id == folder.id,
            FileNode.name == SOURCE_COLOR_FILE,
            FileNode.type == "file",
        )
    ).first()
    current = _parse_source_colors(color_file.content) if color_file else []
    cleaned_name = name.strip()[:80]
    cleaned_value = _normalize_hex_color(value)
    if not cleaned_name or cleaned_value is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Each color needs a name and a hex value like #E1140A",
        )
    updated: list[SourceColorOut] = []
    replaced = False
    for item in current:
        if item.name.lower() == cleaned_name.lower():
            updated.append(SourceColorOut(name=cleaned_name, value=cleaned_value))
            replaced = True
        else:
            updated.append(item)
    if not replaced:
        updated.append(SourceColorOut(name=cleaned_name, value=cleaned_value))
    payload = _validate_source_color_content(
        {"colors": [{"name": item.name, "value": item.value} for item in updated]}
    )
    if color_file is None:
        color_file = FileNode(
            name=SOURCE_COLOR_FILE,
            type="file",
            project_id=project_id,
            parent_id=folder.id,
            content=payload,
        )
        db.add(color_file)
    else:
        color_file.content = payload
    db.commit()
    return _parse_source_colors(payload)


def _assert_source_destination(
    db: Session, node: FileNode, parent_id: int | None
) -> None:
    if parent_id is not None:
        parent = assert_node_in_project(db, parent_id, node.project_id)
        if parent.type != "folder":
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="A source folder cannot be nested inside another source folder",
            )
    existing = find_source_folder(db, node.project_id, parent_id)
    if existing is not None and existing.id != node.id:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="This folder already has a source folder",
        )


def _validate_source_image_content(content: object) -> dict:
    if not isinstance(content, dict) or not isinstance(content.get("images"), list):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail='Image file must be { "images": [ { "name": "Label", "url": "https://..." } ] }',
        )
    images: list[dict[str, str]] = []
    for item in content["images"]:
        if not isinstance(item, dict):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Each image needs a name and an https URL",
            )
        name = item.get("name")
        url = item.get("url")
        if not isinstance(name, str) or not isinstance(url, str):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Each image needs a name and an https URL",
            )
        name = name.strip()
        url = url.strip()
        if not name or not url.lower().startswith(("http://", "https://")):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Each image needs a name and an http(s) URL",
            )
        images.append({"name": name[:200], "url": url[:2000]})
    return {"images": images}


def _validate_source_font_content(content: object) -> dict:
    if not isinstance(content, dict) or not isinstance(content.get("fonts"), list):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail='Font file must be { "fonts": [ { "name": "Arial" } ] }. Add "url" for a hosted .woff2.',
        )
    fonts: list[dict[str, str]] = []
    for item in content["fonts"]:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Each font needs a name",
            )
        name = item["name"].strip()
        if not name or any(ch in name for ch in "\"';{}<>"):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Font name cannot include quotes or punctuation",
            )
        entry: dict[str, str] = {"name": name[:80]}
        url = item.get("url")
        if url is not None and url != "":
            if not isinstance(url, str) or not url.strip().lower().startswith(
                ("http://", "https://")
            ):
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    detail="Font url must be an http(s) link to the font file",
                )
            entry["url"] = url.strip()[:2000]
        fonts.append(entry)
    return {"fonts": fonts}


def _normalize_hex_color(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw.startswith("#"):
        raw = f"#{raw}"
    if len(raw) == 4 and all(ch in "0123456789abcdefABCDEF" for ch in raw[1:]):
        raw = "#" + "".join(ch * 2 for ch in raw[1:])
    if len(raw) == 7 and all(ch in "0123456789abcdefABCDEF" for ch in raw[1:]):
        return raw.lower()
    return None


def _validate_source_color_content(content: object) -> dict:
    if not isinstance(content, dict) or not isinstance(content.get("colors"), list):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail='Color file must be { "colors": [ { "name": "Lenovo Red", "value": "#E1140A" } ] }',
        )
    colors: list[dict[str, str]] = []
    for item in content["colors"]:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Each color needs a name and a hex value",
            )
        name = item["name"].strip()
        value = _normalize_hex_color(item.get("value"))
        if not name or any(ch in name for ch in "\"';{}<>") or value is None:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Each color needs a name and a hex value like #E1140A",
            )
        colors.append({"name": name[:80], "value": value})
    return {"colors": colors}


def _parse_source_colors(content: object) -> list[SourceColorOut]:
    if not isinstance(content, dict) or not isinstance(content.get("colors"), list):
        return []
    colors: list[SourceColorOut] = []
    for item in content["colors"]:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str):
            continue
        name = item["name"].strip()
        value = _normalize_hex_color(item.get("value"))
        if not name or any(ch in name for ch in "\"';{}<>") or value is None:
            continue
        colors.append(SourceColorOut(name=name[:80], value=value))
    return colors


def _parse_source_fonts(content: object) -> list[SourceFontOut]:
    if not isinstance(content, dict) or not isinstance(content.get("fonts"), list):
        return []
    fonts: list[SourceFontOut] = []
    for item in content["fonts"]:
        if not isinstance(item, dict) or not isinstance(item.get("name"), str):
            continue
        name = item["name"].strip()
        if not name or any(ch in name for ch in "\"';{}<>"):
            continue
        url = item.get("url")
        cleaned_url = None
        if isinstance(url, str) and url.strip().lower().startswith(("http://", "https://")):
            cleaned_url = url.strip()[:2000]
        fonts.append(SourceFontOut(name=name[:80], url=cleaned_url))
    return fonts


def _validate_source_logo_content(content: object) -> dict:
    if not isinstance(content, dict) or not isinstance(content.get("logos"), list):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail='Logo file must be { "logos": [ { "name": "Label", "url": "https://..." } ] }',
        )
    wrapped = _validate_source_image_content({"images": content["logos"]})
    return {"logos": wrapped["images"]}


def _parse_source_logos(content: object) -> list[SourceImageOut]:
    if not isinstance(content, dict):
        return []
    return _parse_source_images({"images": content.get("logos")})


def _parse_source_images(content: object) -> list[SourceImageOut]:
    if not isinstance(content, dict):
        return []
    raw = content.get("images")
    if not isinstance(raw, list):
        return []
    images: list[SourceImageOut] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        url = item.get("url")
        if not isinstance(name, str) or not isinstance(url, str):
            continue
        name = name.strip()
        url = url.strip()
        if not name or not url.lower().startswith(("http://", "https://")):
            continue
        images.append(SourceImageOut(name=name[:200], url=url[:2000]))
    return images
