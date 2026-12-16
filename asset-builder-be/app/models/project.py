from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)

    owner = relationship("User", back_populates="projects")
    # All nodes for this project, flat. Hierarchy is expressed via FileNode.parent_id.
    files = relationship(
        "FileNode",
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
