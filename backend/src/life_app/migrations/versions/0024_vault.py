"""Private document originals, organization, revision history and bounded uploads."""

from alembic import op
from sqlalchemy import text

revision = "0024_vault"
down_revision = "0023_shopping_archives"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
CREATE TABLE vault_folders (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	parent_id UUID,
	name VARCHAR(80) NOT NULL,
	version INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (id, owner_id),
	FOREIGN KEY(parent_id, owner_id) REFERENCES vault_folders (id, owner_id),
	CHECK (length(trim(name)) BETWEEN 1 AND 80 AND version > 0),
	CHECK (parent_id IS NULL OR parent_id <> id),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_vault_folders_owner ON vault_folders (owner_id)
""")
    op.execute("""
CREATE TABLE vault_documents (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	folder_id UUID,
	title VARCHAR(200) NOT NULL,
	notes VARCHAR(5000) NOT NULL,
	tags JSONB NOT NULL,
	favorite BOOLEAN NOT NULL,
	document_date DATE,
	expires_on DATE,
	version INTEGER NOT NULL,
	revision INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	deleted_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	UNIQUE (id, owner_id),
	FOREIGN KEY(folder_id, owner_id) REFERENCES vault_folders (id, owner_id),
	CHECK (length(trim(title)) BETWEEN 1 AND 200 AND version > 0 AND revision > 0),
	CHECK (jsonb_typeof(tags) = 'array' AND jsonb_array_length(tags) <= 12),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_vault_documents_owner ON vault_documents (owner_id, deleted_at, updated_at)
""")
    op.execute("""
CREATE TABLE vault_revisions (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	document_id UUID NOT NULL,
	number INTEGER NOT NULL,
	filename VARCHAR(255) NOT NULL,
	media_type VARCHAR(120) NOT NULL,
	size BIGINT NOT NULL,
	sha256 VARCHAR(64) NOT NULL,
	data BYTEA NOT NULL,
	text TEXT NOT NULL,
	text_status VARCHAR(20) NOT NULL,
	previewable BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (document_id, number),
	FOREIGN KEY(document_id, owner_id) REFERENCES vault_documents (id, owner_id) ON DELETE CASCADE,
	CHECK (number BETWEEN 1 AND 25 AND size BETWEEN 1 AND 26214400),
	CHECK (octet_length(data) = size AND length(sha256) = 64),
	CHECK (text_status IN ('indexed','partial','empty','encrypted','unavailable')),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_vault_revisions_owner_hash ON vault_revisions (owner_id, sha256)
""")
    op.execute("""
CREATE TABLE vault_events (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	document_id UUID NOT NULL,
	kind VARCHAR(20) NOT NULL,
	version INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(document_id, owner_id) REFERENCES vault_documents (id, owner_id) ON DELETE CASCADE,
	CHECK (kind IN ('uploaded','updated','replaced','trashed','restored')),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_vault_events_document ON vault_events (document_id, created_at)
""")
    op.execute("""
CREATE TABLE vault_uploads (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	reserved_bytes BIGINT NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CHECK (reserved_bytes BETWEEN 1 AND 26214400),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_vault_uploads_owner ON vault_uploads (owner_id)
""")
    op.execute("""
CREATE TABLE vault_preferences (
	owner_id UUID NOT NULL,
	view VARCHAR(10) NOT NULL,
	PRIMARY KEY (owner_id),
	CHECK (view IN ('list','grid')),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE UNIQUE INDEX uq_vault_folder_name ON vault_folders
(owner_id, parent_id, lower(name)) NULLS NOT DISTINCT
""")


def downgrade():
    if op.get_bind().scalar(
        text(
            "SELECT EXISTS (SELECT 1 FROM vault_documents) "
            "OR EXISTS (SELECT 1 FROM vault_folders) "
            "OR EXISTS (SELECT 1 FROM vault_preferences) "
            "OR EXISTS (SELECT 1 FROM vault_uploads)"
        )
    ):
        raise RuntimeError(
            "Vault data exists; restore a compatible backup instead of deleting private documents"
        )
    for name in (
        "vault_events",
        "vault_revisions",
        "vault_documents",
        "vault_folders",
        "vault_uploads",
        "vault_preferences",
    ):
        op.drop_table(name)
