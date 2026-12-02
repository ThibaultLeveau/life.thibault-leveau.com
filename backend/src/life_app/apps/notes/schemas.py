from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from life_app.apps.notes.documents import EMPTY, validate_document
from life_app.apps.notes.messages import tr

Version = Annotated[int, Field(strict=True, ge=1)]
Font = Literal["sans", "serif", "mono"]
Cover = Literal["none", "sage", "ocean", "clay", "lavender", "ink"]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


class PageFields(Contract):
    title: str = Field("", max_length=200)
    icon: str = Field("", max_length=16)
    cover: Cover = "none"
    content: dict = Field(
        default_factory=lambda: EMPTY.copy(),
        description=(
            "Validated Tiptap document (doc root). Kanban block: "
            "{type: 'kanban', attrs: {columns: [{id, title, cards: [{id, text}]}]}}. "
            "Array order is display order. 1–20 columns per board, 500 cards total; "
            "nonblank column titles up to 100 characters and card text up to 2000. "
            "Column/card IDs are unique within each board, 1–64 ASCII letters, digits, "
            "underscores or hyphens. No extra fields or rich text in cards. "
            "Document limits: 1 MB JSON, 200000 text characters, 10000 nodes, depth 16. "
            "Save complete page fields with expected_version; see the Notes API guide."
        ),
    )
    tags: list[str] = Field(default_factory=list, max_length=12)
    favorite: bool = False
    is_template: bool = False
    locked: bool = False
    font: Font = "sans"
    full_width: bool = False

    @field_validator("content")
    @classmethod
    def document(cls, value):
        return validate_document(value)

    @field_validator("title", "icon")
    @classmethod
    def clean_string(cls, value):
        if any(ord(c) < 32 for c in value):
            raise ValueError(tr("document"))
        return value.strip()

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, value):
        result = [t.strip() for t in value]
        if any(not t or len(t) > 30 or any(ord(c) < 32 for c in t) for t in result) or len(
            {t.casefold() for t in result}
        ) != len(result):
            raise ValueError(tr("tags"))
        return result


class CreatePage(PageFields):
    id: UUID
    parent_id: UUID | None = None


class SavePage(PageFields):
    expected_version: Version


class VersionInput(Contract):
    expected_version: Version


class ArchiveInput(VersionInput):
    archived: bool


class MoveInput(VersionInput):
    parent_id: UUID | None = None
    before_id: UUID | None = None


class DuplicateInput(VersionInput):
    id: UUID
    expected_workspace_version: Version
    include_children: bool = True


class PageSummary(Contract):
    id: UUID
    parent_id: UUID | None
    title: str
    icon: str
    cover: Cover
    tags: list[str]
    favorite: bool
    is_template: bool
    locked: bool
    position: int
    version: int
    archived_at: datetime | None
    effective_archived: bool
    created_at: datetime
    updated_at: datetime
    excerpt: str
    word_count: int


class PageOutput(PageFields):
    id: UUID
    parent_id: UUID | None
    position: int
    version: int
    workspace_version: int
    archived_at: datetime | None
    effective_archived: bool
    created_at: datetime
    updated_at: datetime
    backlinks: list[PageSummary]


class Preferences(Contract):
    font: Font = "sans"
    full_width: bool = False
    sort: Literal["manual", "updated", "title"] = "manual"


class SavePreferences(Preferences):
    expected_version: Annotated[int, Field(strict=True, ge=0)]


class State(Contract):
    version: int
    pages: list[PageSummary]
    preferences: Preferences
    image_bytes: int


class SearchResult(Contract):
    pages: list[PageSummary]
    total: int


class RevisionSummary(Contract):
    id: UUID
    version: int
    title: str
    reason: str
    created_at: datetime


class RevisionOutput(RevisionSummary):
    snapshot: PageFields


class ImportInput(Contract):
    id: UUID
    title: str = Field("", max_length=200)
    markdown: str = Field(max_length=200_000)
    parent_id: UUID | None = None


class ExportOutput(Contract):
    filename: str
    markdown: str
    document: PageFields


class ImageInput(Contract):
    id: UUID
    data: str = Field(max_length=7_000_000)


class ImageOutput(Contract):
    id: UUID
    src: str
    size: int


class Template(Contract):
    id: str
    title: str
    description: str
    icon: str
    content: dict
