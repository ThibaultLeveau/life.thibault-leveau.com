"""Private originals, revisions and organization; no browser-side persistence."""

from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from life_app.core.database import Base, utcnow


class Folder(Base):
    __tablename__ = "vault_folders"
    __table_args__ = (
        UniqueConstraint("id", "owner_id"),
        ForeignKeyConstraint(
            ["parent_id", "owner_id"], ["vault_folders.id", "vault_folders.owner_id"]
        ),
        CheckConstraint("length(trim(name)) BETWEEN 1 AND 80 AND version > 0"),
        CheckConstraint("parent_id IS NULL OR parent_id <> id"),
        Index("ix_vault_folders_owner", "owner_id"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    parent_id: Mapped[UUID | None]
    name: Mapped[str] = mapped_column(String(80))
    version: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


Index(
    "uq_vault_folder_name",
    Folder.owner_id,
    Folder.parent_id,
    func.lower(Folder.name),
    unique=True,
    postgresql_nulls_not_distinct=True,
)


class Document(Base):
    __tablename__ = "vault_documents"
    __table_args__ = (
        UniqueConstraint("id", "owner_id"),
        ForeignKeyConstraint(
            ["folder_id", "owner_id"], ["vault_folders.id", "vault_folders.owner_id"]
        ),
        CheckConstraint("length(trim(title)) BETWEEN 1 AND 200 AND version > 0 AND revision > 0"),
        CheckConstraint("jsonb_typeof(tags) = 'array' AND jsonb_array_length(tags) <= 12"),
        Index("ix_vault_documents_owner", "owner_id", "deleted_at", "updated_at"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    folder_id: Mapped[UUID | None]
    title: Mapped[str] = mapped_column(String(200))
    notes: Mapped[str] = mapped_column(String(5000), default="")
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    favorite: Mapped[bool] = mapped_column(default=False)
    document_date: Mapped[date | None]
    expires_on: Mapped[date | None]
    version: Mapped[int] = mapped_column(default=1)
    revision: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Revision(Base):
    __tablename__ = "vault_revisions"
    __table_args__ = (
        UniqueConstraint("document_id", "number"),
        ForeignKeyConstraint(
            ["document_id", "owner_id"],
            ["vault_documents.id", "vault_documents.owner_id"],
            ondelete="CASCADE",
        ),
        CheckConstraint("number BETWEEN 1 AND 25 AND size BETWEEN 1 AND 26214400"),
        CheckConstraint("octet_length(data) = size AND length(sha256) = 64"),
        CheckConstraint("text_status IN ('indexed','partial','empty','encrypted','unavailable')"),
        Index("ix_vault_revisions_owner_hash", "owner_id", "sha256"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    document_id: Mapped[UUID]
    number: Mapped[int]
    filename: Mapped[str] = mapped_column(String(255))
    media_type: Mapped[str] = mapped_column(String(120))
    size: Mapped[int] = mapped_column(BigInteger)
    sha256: Mapped[str] = mapped_column(String(64))
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    text: Mapped[str] = mapped_column(Text, default="", deferred=True)
    text_status: Mapped[str] = mapped_column(String(20))
    previewable: Mapped[bool]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Event(Base):
    __tablename__ = "vault_events"
    __table_args__ = (
        ForeignKeyConstraint(
            ["document_id", "owner_id"],
            ["vault_documents.id", "vault_documents.owner_id"],
            ondelete="CASCADE",
        ),
        CheckConstraint("kind IN ('uploaded','updated','replaced','trashed','restored')"),
        Index("ix_vault_events_document", "document_id", "created_at"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    document_id: Mapped[UUID]
    kind: Mapped[str] = mapped_column(String(20))
    version: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Upload(Base):
    __tablename__ = "vault_uploads"
    __table_args__ = (
        CheckConstraint("reserved_bytes BETWEEN 1 AND 26214400"),
        Index("ix_vault_uploads_owner", "owner_id"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    reserved_bytes: Mapped[int] = mapped_column(BigInteger)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Preference(Base):
    __tablename__ = "vault_preferences"
    __table_args__ = (CheckConstraint("view IN ('list','grid')"),)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    view: Mapped[str] = mapped_column(String(10), default="list")
