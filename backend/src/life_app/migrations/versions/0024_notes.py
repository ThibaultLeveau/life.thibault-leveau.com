"""Private notes, hierarchy, immutable revisions and images (ADR 012)."""

from alembic import op
from sqlalchemy import text

revision = "0024_notes"
down_revision = "0023_shopping_archives"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
CREATE TABLE notes_images (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	data BYTEA NOT NULL,
	mime VARCHAR(20) NOT NULL,
	size INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CHECK (size > 0 AND size <= 5242880),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_notes_images_owner ON notes_images (owner_id)
""")
    op.execute("""
CREATE TABLE notes_pages (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	parent_id UUID,
	title VARCHAR(200) NOT NULL,
	icon VARCHAR(16) NOT NULL,
	cover VARCHAR(16) NOT NULL,
	content JSONB NOT NULL,
	plain_text TEXT NOT NULL,
	tags JSONB NOT NULL,
	favorite BOOLEAN NOT NULL,
	is_template BOOLEAN NOT NULL,
	locked BOOLEAN NOT NULL,
	font VARCHAR(10) NOT NULL,
	full_width BOOLEAN NOT NULL,
	position INTEGER NOT NULL,
	version INTEGER NOT NULL,
	request_hash VARCHAR(64) NOT NULL,
	archived_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (id, owner_id),
	FOREIGN KEY(parent_id, owner_id) REFERENCES notes_pages (id, owner_id),
	CHECK (parent_id IS NULL OR parent_id <> id),
	CHECK (version > 0 AND position >= 0),
	CHECK (length(title) <= 200),
	CHECK (jsonb_typeof(content) = 'object' AND content->>'type' = 'doc'),
	CHECK (jsonb_typeof(tags) = 'array' AND jsonb_array_length(tags) <= 12),
	CHECK (font IN ('sans', 'serif', 'mono')),
	CHECK (cover IN ('none', 'sage', 'ocean', 'clay', 'lavender', 'ink')),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_notes_pages_owner_parent ON notes_pages (owner_id, parent_id, position)
""")
    op.execute("""
CREATE INDEX ix_notes_pages_owner_updated ON notes_pages (owner_id, updated_at)
""")
    op.execute("""
CREATE TABLE notes_workspaces (
	owner_id UUID NOT NULL,
	version INTEGER NOT NULL,
	preferences JSONB NOT NULL,
	PRIMARY KEY (owner_id),
	CHECK (version > 0),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE TABLE notes_links (
	owner_id UUID NOT NULL,
	source_id UUID NOT NULL,
	target_id UUID NOT NULL,
	PRIMARY KEY (owner_id, source_id, target_id),
	FOREIGN KEY(source_id, owner_id) REFERENCES notes_pages (id, owner_id),
	FOREIGN KEY(target_id, owner_id) REFERENCES notes_pages (id, owner_id)
)
""")
    op.execute("""
CREATE INDEX ix_notes_links_target ON notes_links (owner_id, target_id)
""")
    op.execute("""
CREATE TABLE notes_revisions (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	page_id UUID NOT NULL,
	version INTEGER NOT NULL,
	snapshot JSONB NOT NULL,
	reason VARCHAR(20) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(page_id, owner_id) REFERENCES notes_pages (id, owner_id),
	UNIQUE (page_id, version),
	CHECK (version > 0),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_notes_revisions_page ON notes_revisions (owner_id, page_id, created_at)
""")
    op.execute("""CREATE FUNCTION notes_revisions_immutable() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'Notes revisions are immutable'; END;
    $$ LANGUAGE plpgsql""")
    op.execute("""CREATE TRIGGER notes_revisions_immutable BEFORE UPDATE OR DELETE
    ON notes_revisions FOR EACH ROW EXECUTE FUNCTION notes_revisions_immutable()""")


def downgrade():
    if any(
        op.get_bind().scalar(text(f"SELECT EXISTS (SELECT 1 FROM {name})"))
        for name in ("notes_pages", "notes_workspaces", "notes_images")
    ):
        raise RuntimeError(
            "Notes data exists; restore a compatible backup instead of losing writing"
        )
    for name in (
        "notes_links",
        "notes_revisions",
        "notes_pages",
        "notes_images",
        "notes_workspaces",
    ):
        op.drop_table(name)
    op.execute("DROP FUNCTION notes_revisions_immutable()")
