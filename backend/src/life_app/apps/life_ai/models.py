"""Private assistant state, separate from the business objects it can operate on."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from life_app.core.database import Base, utcnow
from life_app.platform.assistant.models import AssistantSettings as AssistantSettings


class Conversation(Base):
    __tablename__ = "assistant_conversations"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    archived: Mapped[bool] = mapped_column(default=False)
    external_context: Mapped[bool] = mapped_column(default=False, server_default="false")
    summary: Mapped[str] = mapped_column(Text, default="")
    summary_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class Message(Base):
    __tablename__ = "assistant_messages"
    __table_args__ = (
        CheckConstraint("role IN ('user', 'assistant')"),
        CheckConstraint("status IN ('complete', 'running', 'interrupted', 'failed')"),
        CheckConstraint(
            "answer_blocks IS NULL OR (role = 'assistant' AND "
            "CASE WHEN jsonb_typeof(answer_blocks) = 'array' "
            "THEN jsonb_array_length(answer_blocks) BETWEEN 1 AND 16 ELSE false END)",
            name="assistant_answer_blocks_shape",
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("assistant_conversations.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[str] = mapped_column(String(16))
    content: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(16), default="complete")
    snippets: Mapped[list] = mapped_column(JSONB, default=list)
    answer_blocks: Mapped[list | None] = mapped_column(JSONB(none_as_null=True))
    sources: Mapped[list["Source"]] = relationship(
        lazy="selectin", order_by="Source.created_at, Source.id", passive_deletes=True
    )
    run_id: Mapped[UUID | None] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )


class Run(Base):
    __tablename__ = "assistant_runs"
    __table_args__ = (
        UniqueConstraint("user_id", "request_id"),
        CheckConstraint("status IN ('running', 'complete', 'interrupted', 'failed')"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("assistant_conversations.id", ondelete="CASCADE"), index=True
    )
    message_id: Mapped[UUID] = mapped_column(
        ForeignKey("assistant_messages.id", ondelete="CASCADE")
    )
    request_id: Mapped[UUID] = mapped_column()
    request_hash: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(16), default="running")
    cancelled: Mapped[bool] = mapped_column(default=False)
    memory_version: Mapped[int] = mapped_column()
    session_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RunEvent(Base):
    __tablename__ = "assistant_run_events"
    __table_args__ = (UniqueConstraint("run_id", "sequence"),)
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    run_id: Mapped[UUID] = mapped_column(
        ForeignKey("assistant_runs.id", ondelete="CASCADE"), index=True
    )
    sequence: Mapped[int] = mapped_column()
    data: Mapped[dict] = mapped_column(JSONB)


class Operation(Base):
    __tablename__ = "assistant_operations"
    __table_args__ = (
        UniqueConstraint("run_id", "step"),
        CheckConstraint("status IN ('preview', 'complete', 'failed')"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    run_id: Mapped[UUID] = mapped_column(
        ForeignKey("assistant_runs.id", ondelete="CASCADE"), index=True
    )
    step: Mapped[int] = mapped_column()
    application_id: Mapped[str] = mapped_column(String(50))
    action: Mapped[str] = mapped_column(String(100))
    arguments: Mapped[dict] = mapped_column(JSONB)
    argument_hash: Mapped[str] = mapped_column(String(64))
    precondition: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16))
    result: Mapped[dict | list | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Memory(Base):
    __tablename__ = "assistant_memories"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    content: Mapped[str] = mapped_column(String(1000))
    category: Mapped[str] = mapped_column(String(40), default="personal")
    source_conversation_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("assistant_conversations.id", ondelete="SET NULL")
    )
    source_message_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("assistant_messages.id", ondelete="SET NULL")
    )
    source_excerpt: Mapped[str | None] = mapped_column(String(1000))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Source(Base):
    """An immutable imported source; removing it erases content, retaining its receipt."""

    __tablename__ = "assistant_sources"
    __table_args__ = (
        CheckConstraint("kind IN ('file', 'web')"),
        CheckConstraint("size_bytes > 0"),
        CheckConstraint("page_count IS NULL OR page_count > 0"),
        CheckConstraint("(message_id IS NULL) = (conversation_id IS NULL)"),
        CheckConstraint("removed_at IS NULL OR (data IS NULL AND extracted_text IS NULL)"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    conversation_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("assistant_conversations.id", ondelete="CASCADE"), index=True
    )
    message_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("assistant_messages.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(10))
    name: Mapped[str] = mapped_column(String(200))
    media_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column()
    sha256: Mapped[str] = mapped_column(String(64))
    data: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    extracted_text: Mapped[str | None] = mapped_column(Text, deferred=True)
    url: Mapped[str | None] = mapped_column(String(2048))
    page_count: Mapped[int | None] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
