"""Local calendar series, stable occurrences and resource references."""

from alembic import op
from sqlalchemy import text

revision = "0026_agenda"
down_revision = "0025_vault"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
CREATE TABLE agenda_entries (
    id UUID NOT NULL,
    owner_id UUID NOT NULL,
    title VARCHAR(200) NOT NULL,
    kind VARCHAR(20) NOT NULL,
    date DATE NOT NULL,
    start_time TIME WITHOUT TIME ZONE NOT NULL,
    end_time TIME WITHOUT TIME ZONE NOT NULL,
    timezone VARCHAR(100) NOT NULL,
    recurrence JSONB,
    version INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (id, owner_id),
    CHECK (kind IN ('appointment','work')),
    CHECK (length(trim(title)) BETWEEN 1 AND 200 AND version > 0),
    CHECK (end_time > start_time),
    CHECK (recurrence IS NULL OR jsonb_typeof(recurrence) = 'object'),
    FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_agenda_entries_owner_id ON agenda_entries (owner_id)
""")
    op.execute("""
CREATE TABLE agenda_occurrences (
    id UUID NOT NULL,
    owner_id UUID NOT NULL,
    entry_id UUID NOT NULL,
    key DATE NOT NULL,
    cancelled BOOLEAN NOT NULL,
    overrides JSONB,
    PRIMARY KEY (id),
    UNIQUE (id, owner_id),
    UNIQUE (entry_id, key) DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY(entry_id, owner_id) REFERENCES agenda_entries (id, owner_id) ON DELETE CASCADE,
    CHECK (overrides IS NULL OR jsonb_typeof(overrides) = 'object'),
    FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_agenda_occurrences_entry_id ON agenda_occurrences (entry_id)
""")
    op.execute("""
CREATE INDEX ix_agenda_occurrences_owner_id ON agenda_occurrences (owner_id)
""")
    op.execute("""
CREATE TABLE agenda_assignments (
    occurrence_id UUID NOT NULL,
    task_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    PRIMARY KEY (occurrence_id, task_id),
    FOREIGN KEY(occurrence_id, owner_id)
        REFERENCES agenda_occurrences (id, owner_id) ON DELETE CASCADE,
    FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_agenda_assignments_owner_id ON agenda_assignments (owner_id)
""")


def downgrade():
    if op.get_bind().scalar(text("SELECT EXISTS (SELECT 1 FROM agenda_entries)")):
        raise RuntimeError("Agenda data exists; restore a compatible backup instead of deleting it")
    for name in ("agenda_assignments", "agenda_occurrences", "agenda_entries"):
        op.drop_table(name)
