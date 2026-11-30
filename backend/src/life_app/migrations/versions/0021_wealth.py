"""Private wealth types, balances and append-only dated reports."""

from alembic import op
from sqlalchemy import text

revision = "0021_wealth"
down_revision = "0020_life_ai"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
CREATE TABLE wealth_portfolios (
	owner_id UUID NOT NULL,
	version INTEGER NOT NULL,
	PRIMARY KEY (owner_id),
	CHECK (version > 0),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE TABLE wealth_types (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	name VARCHAR(80),
	builtin_key VARCHAR(30),
	kind VARCHAR(10) NOT NULL,
	category VARCHAR(20) NOT NULL,
	deleted BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (id, owner_id),
	CHECK (kind IN ('account','debt')),
	CHECK ((kind = 'account' AND category IN ('cash','savings','investment','property','other'))
        OR (kind = 'debt' AND category IN ('one_off','monthly'))),
	CHECK (name IS NULL OR length(trim(name)) > 0),
	CHECK (name IS NOT NULL OR builtin_key IS NOT NULL),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_wealth_types_owner ON wealth_types (owner_id)
""")
    op.execute("""
CREATE TABLE wealth_items (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	type_id UUID NOT NULL,
	name VARCHAR(120) NOT NULL,
	kind VARCHAR(10) NOT NULL,
	balance_cents BIGINT NOT NULL,
	balance_date DATE NOT NULL,
	schedule JSONB,
	archived BOOLEAN NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(type_id, owner_id) REFERENCES wealth_types (id, owner_id),
	UNIQUE (id, owner_id),
	CHECK (length(trim(name)) > 0),
	CHECK (kind IN ('account','debt') AND (kind <> 'debt' OR balance_cents >= 0)),
	CHECK (balance_cents BETWEEN -10000000000000 AND 10000000000000),
	CHECK (schedule IS NULL
        OR (kind = 'debt' AND jsonb_typeof(schedule) = 'object'
        AND schedule ?& ARRAY['payment_cents','annual_rate_bps','first_payment_on']
        AND (schedule->>'payment_cents')::bigint > 0
        AND (schedule->>'annual_rate_bps')::int BETWEEN 0 AND 5000)),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_wealth_items_owner ON wealth_items (owner_id, archived)
""")
    op.execute("""
CREATE TABLE wealth_reports (
	id UUID NOT NULL,
	owner_id UUID NOT NULL,
	request_id UUID NOT NULL,
	request_hash VARCHAR(64) NOT NULL,
	as_of DATE NOT NULL,
	revision INTEGER NOT NULL,
	entries JSONB NOT NULL,
	note VARCHAR(1000) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (owner_id, request_id),
	UNIQUE (owner_id, revision),
	CHECK (revision > 0),
	CHECK (jsonb_typeof(entries) = 'array' AND jsonb_array_length(entries) <= 200),
	FOREIGN KEY(owner_id) REFERENCES users (id)
)
""")
    op.execute("""
CREATE INDEX ix_wealth_reports_owner_date ON wealth_reports (owner_id, as_of, revision)
""")

    op.execute("""CREATE FUNCTION wealth_reports_immutable() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'Wealth reports are immutable'; END;
    $$ LANGUAGE plpgsql""")
    op.execute("""CREATE TRIGGER wealth_reports_immutable BEFORE UPDATE OR DELETE
    ON wealth_reports FOR EACH ROW EXECUTE FUNCTION wealth_reports_immutable()""")


def downgrade():
    if op.get_bind().scalar(
        text(
            "SELECT EXISTS (SELECT 1 FROM wealth_portfolios) "
            "OR EXISTS (SELECT 1 FROM wealth_reports) "
            "OR EXISTS (SELECT 1 FROM wealth_items) "
            "OR EXISTS (SELECT 1 FROM wealth_types)"
        )
    ):
        raise RuntimeError(
            "Wealth data exists; restore a compatible backup instead of losing history"
        )
    for name in ("wealth_reports", "wealth_items", "wealth_types", "wealth_portfolios"):
        op.drop_table(name)
    op.execute("DROP FUNCTION wealth_reports_immutable()")
