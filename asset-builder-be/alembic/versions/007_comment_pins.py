"""comment pins on the artboard

Revision ID: 007_comment_pins
Revises: 006_asset_comments
Create Date: 2026-09-30
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "007_comment_pins"
down_revision: Union[str, None] = "006_asset_comments"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "asset_comment_pins",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("package_id", sa.Integer(), nullable=False),
        sa.Column("page_key", sa.String(length=128), nullable=True),
        sa.Column("x", sa.Float(), nullable=False),
        sa.Column("y", sa.Float(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["package_id"], ["file_nodes.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_asset_comment_pins_package_id", "asset_comment_pins", ["package_id"]
    )
    op.create_index(
        "ix_asset_comment_pins_user_id", "asset_comment_pins", ["user_id"]
    )
    op.add_column(
        "asset_comments",
        sa.Column("pin_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_asset_comments_pin_id",
        "asset_comments",
        "asset_comment_pins",
        ["pin_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_asset_comments_pin_id", "asset_comments", ["pin_id"])


def downgrade() -> None:
    op.drop_index("ix_asset_comments_pin_id", table_name="asset_comments")
    op.drop_constraint(
        "fk_asset_comments_pin_id", "asset_comments", type_="foreignkey"
    )
    op.drop_column("asset_comments", "pin_id")
    op.drop_index("ix_asset_comment_pins_user_id", table_name="asset_comment_pins")
    op.drop_index("ix_asset_comment_pins_package_id", table_name="asset_comment_pins")
    op.drop_table("asset_comment_pins")
