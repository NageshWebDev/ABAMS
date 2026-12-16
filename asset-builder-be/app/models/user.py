from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    username: Mapped[str | None] = mapped_column(String(80), unique=True, nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # ADMIN manages projects, folders, and files. USER can only work on assets.
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="USER", server_default="USER")

    # One user owns many projects.
    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")
