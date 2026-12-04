from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from life_app.apps.vault.messages import tr

Version = Annotated[int, Field(strict=True, ge=1)]
Day = Annotated[date, Field(ge=date(1900, 1, 1), le=date(2199, 12, 31))]
View = Literal["all", "recent", "favorites", "unfiled", "expiring", "trash"]
Kind = Literal["all", "pdf", "image", "office", "text"]
Sort = Literal["updated", "created", "name", "size", "expiry"]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True, str_strip_whitespace=True)

    @field_validator("*")
    @classmethod
    def no_nul(cls, value):
        if isinstance(value, str) and "\x00" in value:
            raise ValueError(tr("invalid_text"))
        return value


class FolderInput(Contract):
    name: str = Field(min_length=1, max_length=80)
    parent_id: UUID | None = None


class FolderEdit(FolderInput):
    expected_version: Version


class FolderOutput(FolderInput):
    id: UUID
    version: int
    count: int = 0


class DocumentEdit(Contract):
    expected_version: Version
    title: str = Field(min_length=1, max_length=200)
    folder_id: UUID | None = None
    notes: str = Field("", max_length=5000)
    tags: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(
        default_factory=list, max_length=12
    )
    favorite: bool = False
    document_date: Day | None = None
    expires_on: Day | None = None

    @field_validator("tags", mode="before")
    @classmethod
    def clean_tags(cls, values):
        if (
            not isinstance(values, list)
            or len(values) > 12
            or not all(isinstance(value, str) for value in values)
        ):
            return values
        if any("\x00" in value for value in values):
            raise ValueError(tr("invalid_text"))
        return list(dict.fromkeys(value.strip().casefold() for value in values))


class RevisionOutput(Contract):
    id: UUID
    number: int
    filename: str
    media_type: str
    size: int
    sha256: str
    text_status: str
    previewable: bool
    created_at: datetime


class DocumentOutput(Contract):
    id: UUID
    title: str
    notes: str
    tags: list[str]
    folder_id: UUID | None
    favorite: bool
    document_date: date | None
    expires_on: date | None
    version: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None
    current: RevisionOutput


class EventOutput(Contract):
    id: UUID
    kind: str
    version: int
    created_at: datetime


class Detail(DocumentOutput):
    revisions: list[RevisionOutput]
    events: list[EventOutput]
    text: str


class Search(Contract):
    q: str = Field("", max_length=200)
    view: View = "all"
    kind: Kind = "all"
    sort: Sort = "updated"
    folder_id: UUID | None = None
    tag: str = Field("", max_length=40)
    offset: int = Field(0, ge=0, le=100000)
    limit: int = Field(40, ge=1, le=100)


class Results(Contract):
    items: list[DocumentOutput]
    total: int
    offset: int
    limit: int


class Reference(Contract):
    id: UUID
    expected_version: Version


class Batch(Contract):
    documents: list[Reference] = Field(default_factory=list, max_length=100)
    folders: list[Reference] = Field(default_factory=list, max_length=100)
    action: Literal["move", "favorite", "unfavorite", "trash", "restore", "delete"]
    folder_id: UUID | None = None

    @field_validator("documents", "folders")
    @classmethod
    def unique(cls, values):
        if len({v.id for v in values}) != len(values):
            raise ValueError(tr("duplicate_selection"))
        return values

    @model_validator(mode="after")
    def valid_selection(self):
        if not self.documents and not self.folders:
            raise ValueError(tr("empty_selection"))
        if self.folders and self.action != "move":
            raise ValueError(tr("folder_batch_action"))
        return self


class BatchResult(Contract):
    affected: int


class Preferences(Contract):
    view: Literal["list", "grid"] = "list"


class Overview(Contract):
    folders: list[FolderOutput]
    tags: list[str]
    documents: int
    favorites: int
    unfiled: int
    expiring: int
    trash: int
    used_bytes: int
    quota_bytes: int
    max_file_bytes: int
    max_revisions: int
    formats: list[str]
    preferences: Preferences
