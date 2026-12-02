from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from life_app.core.database import Base, utcnow


class Workspace(Base):
    __tablename__ = "notes_workspaces"
    __table_args__ = (CheckConstraint("version > 0"),)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    version: Mapped[int] = mapped_column(default=1)
    preferences: Mapped[dict] = mapped_column(JSONB, default=dict)


class Page(Base):
    __tablename__ = "notes_pages"
    __table_args__ = (
        UniqueConstraint("id", "owner_id"),
        ForeignKeyConstraint(["parent_id", "owner_id"], ["notes_pages.id", "notes_pages.owner_id"]),
        CheckConstraint("parent_id IS NULL OR parent_id <> id"),
        CheckConstraint("version > 0 AND position >= 0"),
        CheckConstraint("length(title) <= 200"),
        CheckConstraint("jsonb_typeof(content) = 'object' AND content->>'type' = 'doc'"),
        CheckConstraint("jsonb_typeof(tags) = 'array' AND jsonb_array_length(tags) <= 12"),
        CheckConstraint("font IN ('sans', 'serif', 'mono')"),
        CheckConstraint("cover IN ('none', 'sage', 'ocean', 'clay', 'lavender', 'ink')"),
        Index("ix_notes_pages_owner_parent", "owner_id", "parent_id", "position"),
        Index("ix_notes_pages_owner_updated", "owner_id", "updated_at"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    parent_id: Mapped[UUID | None]
    title: Mapped[str] = mapped_column(String(200), default="")
    icon: Mapped[str] = mapped_column(String(16), default="")
    cover: Mapped[str] = mapped_column(String(16), default="none")
    content: Mapped[dict] = mapped_column(JSONB)
    plain_text: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[list] = mapped_column(JSONB, default=list)
    favorite: Mapped[bool] = mapped_column(default=False)
    is_template: Mapped[bool] = mapped_column(default=False)
    locked: Mapped[bool] = mapped_column(default=False)
    font: Mapped[str] = mapped_column(String(10), default="sans")
    full_width: Mapped[bool] = mapped_column(default=False)
    position: Mapped[int] = mapped_column(default=0)
    version: Mapped[int] = mapped_column(default=1)
    request_hash: Mapped[str] = mapped_column(String(64))
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Revision(Base):
    __tablename__ = "notes_revisions"
    __table_args__ = (
        ForeignKeyConstraint(["page_id", "owner_id"], ["notes_pages.id", "notes_pages.owner_id"]),
        UniqueConstraint("page_id", "version"),
        CheckConstraint("version > 0"),
        Index("ix_notes_revisions_page", "owner_id", "page_id", "created_at"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    page_id: Mapped[UUID]
    version: Mapped[int]
    snapshot: Mapped[dict] = mapped_column(JSONB)
    reason: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Image(Base):
    __tablename__ = "notes_images"
    __table_args__ = (
        CheckConstraint("size > 0 AND size <= 5242880"),
        Index("ix_notes_images_owner", "owner_id"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    mime: Mapped[str] = mapped_column(String(20))
    size: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Link(Base):
    __tablename__ = "notes_links"
    __table_args__ = (
        ForeignKeyConstraint(["source_id", "owner_id"], ["notes_pages.id", "notes_pages.owner_id"]),
        ForeignKeyConstraint(["target_id", "owner_id"], ["notes_pages.id", "notes_pages.owner_id"]),
        Index("ix_notes_links_target", "owner_id", "target_id"),
    )
    owner_id: Mapped[UUID] = mapped_column(primary_key=True)
    source_id: Mapped[UUID] = mapped_column(primary_key=True)
    target_id: Mapped[UUID] = mapped_column(primary_key=True)
