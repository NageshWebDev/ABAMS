from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class FileNode(Base):
    """
    Nested file/folder tree as an adjacency list.

    Why `project_id` exists on every row:
      The tree is scoped to a project. Storing project_id on each node lets us
      query/validate ownership without walking to the root, and prevents a node
      in Project A from using a parent that lives in Project B.

    Why `parent_id` references `file_nodes.id`:
      Folders contain files/folders. A self-FK is the simplest way to model
      arbitrary nesting without a separate tree table.

    Root nodes:
      parent_id IS NULL means the node sits at the project root.

    Content blobs:
      `content` holds JSON for file nodes (asset.json / metadata.json / asset.html).
      Folders and asset-package roots leave it NULL.

    Self-referencing ORM:
      `parent` / `children` use `remote_side` so SQLAlchemy knows which column
      is the "many" side of the one-to-many adjacency relationship.
    """

    __tablename__ = "file_nodes"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    # Stored as text so new node kinds can be added without a DB enum migration.
    # Kinds: file | folder | asset | source
    # asset = package folder (asset.json + metadata.json + asset.html)
    # source = one shared folder per parent; holds srcImageCDN.json, srcFonts.json, srcColors.json, srcLogos.json
    type: Mapped[str] = mapped_column(String(32), nullable=False)

    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("file_nodes.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    # JSONB blob for file payloads; NULL for folders / asset package roots.
    content: Mapped[dict | list | None] = mapped_column(JSONB, nullable=True)

    project = relationship("Project", back_populates="files")

    # remote_side marks the parent side of the adjacency list.
    parent = relationship(
        "FileNode",
        remote_side="FileNode.id",
        back_populates="children",
        foreign_keys=[parent_id],
    )
    # Descendants are removed by the DB FK ON DELETE CASCADE; avoid ORM orphan races.
    children = relationship(
        "FileNode",
        back_populates="parent",
        foreign_keys=[parent_id],
        passive_deletes=True,
    )
