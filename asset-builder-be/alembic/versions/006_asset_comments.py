"""asset comments

Revision ID: 006_asset_comments
Revises: 005_user_role
Create Date: 2026-09-30
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "006_asset_comments"
down_revision: Union[str, None] = "005_user_role"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "asset_comments",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("package_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["package_id"], ["file_nodes.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_asset_comments_package_id", "asset_comments", ["package_id"])
    op.create_index("ix_asset_comments_user_id", "asset_comments", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_asset_comments_user_id", table_name="asset_comments")
    op.drop_index("ix_asset_comments_package_id", table_name="asset_comments")
    op.drop_table("asset_comments")
