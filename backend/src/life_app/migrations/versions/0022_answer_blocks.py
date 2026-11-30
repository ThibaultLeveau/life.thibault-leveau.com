"""Persist Life AI passages and their explicit receipt references."""

from alembic import op
from sqlalchemy import text

revision = "0022_answer_blocks"
down_revision = "0021_wealth"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE assistant_messages ADD COLUMN answer_blocks JSONB")
    op.execute("""
        ALTER TABLE assistant_messages ADD CONSTRAINT assistant_answer_blocks_shape
        CHECK (answer_blocks IS NULL OR
          (role = 'assistant' AND CASE WHEN jsonb_typeof(answer_blocks) = 'array'
           THEN jsonb_array_length(answer_blocks) BETWEEN 1 AND 16 ELSE false END))
    """)


def downgrade():
    if op.get_bind().scalar(
        text("SELECT EXISTS (SELECT 1 FROM assistant_messages WHERE answer_blocks IS NOT NULL)")
    ):
        raise RuntimeError("Cannot discard saved answer-to-receipt associations")
    op.execute("ALTER TABLE assistant_messages DROP COLUMN answer_blocks")
