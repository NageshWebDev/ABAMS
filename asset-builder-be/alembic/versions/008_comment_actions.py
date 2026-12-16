"""resolve pins, edit comments, reactions

Revision ID: 008_comment_actions
Revises: 007_comment_pins
Create Date: 2026-09-30
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "008_comment_actions"
down_revision: Union[str, None] = "007_comment_pins"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "asset_comment_pins",
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "asset_comments",
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "asset_comment_reactions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("comment_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("emoji", sa.String(length=16), nullable=False),
        sa.ForeignKeyConstraint(
            ["comment_id"], ["asset_comments.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint(
            "comment_id",
            "user_id",
            "emoji",
            name="uq_asset_comment_reaction",
        ),
    )
    op.create_index(
        "ix_asset_comment_reactions_comment_id",
        "asset_comment_reactions",
        ["comment_id"],
    )
    op.create_index(
        "ix_asset_comment_reactions_user_id",
        "asset_comment_reactions",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_asset_comment_reactions_user_id", table_name="asset_comment_reactions"
    )
    op.drop_index(
        "ix_asset_comment_reactions_comment_id", table_name="asset_comment_reactions"
    )
    op.drop_table("asset_comment_reactions")
    op.drop_column("asset_comments", "updated_at")
    op.drop_column("asset_comment_pins", "resolved_at")
