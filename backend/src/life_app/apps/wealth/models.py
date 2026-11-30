from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from life_app.core.database import Base, utcnow


class Portfolio(Base):
    __tablename__ = "wealth_portfolios"
    __table_args__ = (CheckConstraint("version > 0"),)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    version: Mapped[int] = mapped_column(default=1)


class AssetType(Base):
    __tablename__ = "wealth_types"
    __table_args__ = (
        UniqueConstraint("id", "owner_id"),
        CheckConstraint("kind IN ('account','debt')"),
        CheckConstraint(
            "(kind = 'account' AND category IN "
            "('cash','savings','investment','property','other')) OR (kind = 'debt' "
            "AND category IN ('one_off','monthly'))"
        ),
        CheckConstraint("name IS NULL OR length(trim(name)) > 0"),
        CheckConstraint("name IS NOT NULL OR builtin_key IS NOT NULL"),
        Index("ix_wealth_types_owner", "owner_id"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    name: Mapped[str | None] = mapped_column(String(80))
    builtin_key: Mapped[str | None] = mapped_column(String(30))
    kind: Mapped[str] = mapped_column(String(10))
    category: Mapped[str] = mapped_column(String(20))
    deleted: Mapped[bool] = mapped_column(default=False)


class Item(Base):
    __tablename__ = "wealth_items"
    __table_args__ = (
        ForeignKeyConstraint(["type_id", "owner_id"], ["wealth_types.id", "wealth_types.owner_id"]),
        UniqueConstraint("id", "owner_id"),
        CheckConstraint("length(trim(name)) > 0"),
        CheckConstraint("kind IN ('account','debt') AND (kind <> 'debt' OR balance_cents >= 0)"),
        CheckConstraint("balance_cents BETWEEN -10000000000000 AND 10000000000000"),
        CheckConstraint(
            "schedule IS NULL OR (kind = 'debt' AND jsonb_typeof(schedule) = "
            "'object' AND schedule ?& "
            "ARRAY['payment_cents','annual_rate_bps','first_payment_on'] AND "
            "(schedule->>'payment_cents')::bigint > 0 AND "
            "(schedule->>'annual_rate_bps')::int BETWEEN 0 AND 5000)"
        ),
        Index("ix_wealth_items_owner", "owner_id", "archived"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    type_id: Mapped[UUID]
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(10))
    balance_cents: Mapped[int] = mapped_column(BigInteger)
    balance_date: Mapped[date]
    schedule: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    archived: Mapped[bool] = mapped_column(default=False)


class Report(Base):
    __tablename__ = "wealth_reports"
    __table_args__ = (
        UniqueConstraint("owner_id", "request_id"),
        UniqueConstraint("owner_id", "revision"),
        CheckConstraint("revision > 0"),
        CheckConstraint("jsonb_typeof(entries) = 'array' AND jsonb_array_length(entries) <= 200"),
        Index("ix_wealth_reports_owner_date", "owner_id", "as_of", "revision"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    request_id: Mapped[UUID]
    request_hash: Mapped[str] = mapped_column(String(64))
    as_of: Mapped[date]
    revision: Mapped[int]
    entries: Mapped[list] = mapped_column(JSONB)
    note: Mapped[str] = mapped_column(String(1000), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
