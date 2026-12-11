from datetime import date, datetime, time
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from life_app.core.database import Base, utcnow


class Entry(Base):
    __tablename__ = "agenda_entries"
    __table_args__ = (
        UniqueConstraint("id", "owner_id"),
        CheckConstraint("kind IN ('appointment','work')"),
        CheckConstraint("length(trim(title)) BETWEEN 1 AND 200 AND version > 0"),
        CheckConstraint("end_time > start_time"),
        CheckConstraint("recurrence IS NULL OR jsonb_typeof(recurrence) = 'object'"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20))
    date: Mapped[date]
    start_time: Mapped[time]
    end_time: Mapped[time]
    timezone: Mapped[str] = mapped_column(String(100))
    recurrence: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    version: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Occurrence(Base):
    __tablename__ = "agenda_occurrences"
    __table_args__ = (
        UniqueConstraint("id", "owner_id"),
        UniqueConstraint("entry_id", "key", deferrable=True, initially="DEFERRED"),
        ForeignKeyConstraint(
            ["entry_id", "owner_id"],
            ["agenda_entries.id", "agenda_entries.owner_id"],
            ondelete="CASCADE",
        ),
        CheckConstraint("overrides IS NULL OR jsonb_typeof(overrides) = 'object'"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    entry_id: Mapped[UUID] = mapped_column(index=True)
    key: Mapped[date]
    cancelled: Mapped[bool] = mapped_column(default=False)
    overrides: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))


class Assignment(Base):
    __tablename__ = "agenda_assignments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["occurrence_id", "owner_id"],
            ["agenda_occurrences.id", "agenda_occurrences.owner_id"],
            ondelete="CASCADE",
        ),
    )
    occurrence_id: Mapped[UUID] = mapped_column(primary_key=True)
    task_id: Mapped[UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
