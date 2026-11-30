"""Versioned assistant HTTP contracts. Secrets are write-only."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from life_app.apps.life_ai.messages import tr
from life_app.apps.life_ai.source_schemas import SourceOutput
from life_app.platform.assistant.schemas import CheckOutput as CheckOutput
from life_app.platform.assistant.schemas import Input
from life_app.platform.assistant.schemas import SettingsInput as ProviderInput
from life_app.platform.assistant.schemas import SettingsOutput as ProviderOutput
from life_app.platform.assistant.schemas import Snippet as Snippet


class SettingsInput(ProviderInput):
    memory_enabled: bool | None = None


class SettingsOutput(ProviderOutput):
    memory_enabled: bool


class ConversationInput(Input):
    title: str = Field(default="", max_length=160)


class ConversationUpdate(Input):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    archived: bool | None = None


class ConversationOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    title: str
    archived: bool
    created_at: datetime
    updated_at: datetime


class ConversationPage(BaseModel):
    items: list[ConversationOutput]
    total: int


class AnswerBlock(Input):
    """One passage bound to receipts from exactly one application, or plain prose."""

    text: str = Field(min_length=1, max_length=12000)
    application_id: str | None
    snippet_ids: list[UUID] = Field(max_length=12)

    @model_validator(mode="after")
    def linked_context(self):
        if bool(self.snippet_ids) != bool(self.application_id):
            raise ValueError("An application passage must reference its receipts")
        return self


class AnswerInput(Input):
    blocks: list[AnswerBlock] = Field(min_length=1, max_length=16)

    @model_validator(mode="after")
    def bounded_unique(self):
        ids = [id for block in self.blocks for id in block.snippet_ids]
        if len(set(ids)) != len(ids):
            raise ValueError("A receipt may appear only once in the answer")
        if sum(len(block.text) for block in self.blocks) > 24000:
            raise ValueError("The answer is too long")
        return self


class MessageOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    role: Literal["user", "assistant"]
    content: str
    status: Literal["complete", "running", "interrupted", "failed"]
    snippets: list[Snippet]
    answer_blocks: list[AnswerBlock] | None = None
    sources: list[SourceOutput] = Field(default_factory=list)
    run_id: UUID | None
    created_at: datetime


class ConversationDetail(BaseModel):
    conversation: ConversationOutput
    messages: list[MessageOutput]
    has_more: bool = False


class SendMessage(Input):
    content: str = Field(default="", max_length=12000)
    source_ids: list[UUID] = Field(default_factory=list, max_length=4)
    request_id: UUID

    @model_validator(mode="after")
    def nonempty_message(self):
        if not self.content and not self.source_ids:
            raise ValueError(tr("empty_message"))
        if len(set(self.source_ids)) != len(self.source_ids):
            raise ValueError(tr("source_context_limit"))
        return self


class MemoryInput(Input):
    content: str = Field(min_length=1, max_length=1000)
    category: str = Field(default="personal", min_length=1, max_length=40)


class MemoryOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    content: str
    category: str
    source_conversation_id: UUID | None
    source_message_id: UUID | None
    source_excerpt: str | None
    created_at: datetime
    updated_at: datetime


class MemoryPage(BaseModel):
    items: list[MemoryOutput]
    total: int


class OperationOutput(BaseModel):
    operation_id: UUID
    status: str
    result: dict | list | None
    snippet: Snippet


class CapabilityOutput(BaseModel):
    application_id: str
    name: str
    label: str
    description: str
    input_schema: dict
    mutating: bool
    confirmation: bool
    method: str
    path: str
