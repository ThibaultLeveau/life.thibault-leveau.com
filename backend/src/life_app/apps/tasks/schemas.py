from datetime import UTC, date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from life_app.apps.tasks.messages import tr
from life_app.apps.tasks.recurrence import Recurrence

Name = Annotated[str, Field(min_length=1, max_length=120)]
Color = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]
Description = Annotated[str, Field(max_length=20000)]
UTCInstant = Annotated[
    AwareDatetime,
    AfterValidator(lambda value: value.astimezone(UTC)),
    Field(description="Instant UTC, sérialisé au format ISO 8601 avec le suffixe Z."),
]


class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True, str_strip_whitespace=True)


class Patch(Schema):
    @model_validator(mode="after")
    def reject_null_required_fields(self):
        for field in self.model_fields_set - {"section_id", "due_date", "parent_id", "recurrence"}:
            if getattr(self, field) is None:
                raise ValueError(tr("field_cannot_be_null", field=field))
        return self


class WorkspaceCreate(Schema):
    name: Name
    parent_id: UUID | None = Field(
        default=None, description="Espace parent actif ; null à la racine."
    )
    description: Description = ""
    color: Color = "#c05a45"


class EntityPatch(Patch):
    name: Name | None = None
    description: Description | None = None
    color: Color | None = None
    archived: bool | None = None


class WorkspacePatch(EntityPatch):
    parent_id: UUID | None = Field(
        default=None, description="Omis : inchangé ; null : racine ; UUID : parent actif."
    )


class WorkspaceOutput(WorkspaceCreate):
    id: UUID
    position: int
    archived_at: UTCInstant | None
    created_at: UTCInstant


class SectionCreate(Schema):
    name: Name
    description: Description = ""
    color: Color = "#748b79"
    visibility: Literal["list", "board", "both"] = "both"


class SectionPatch(EntityPatch):
    visibility: Literal["list", "board", "both"] | None = None


class SectionOutput(SectionCreate):
    id: UUID
    workspace_id: UUID
    position: int
    archived_at: UTCInstant | None


class StatusCreate(Schema):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    color: Color = "#748b79"
    is_completed: bool = False


class StatusPatch(Patch):
    name: Annotated[str, Field(min_length=1, max_length=80)] | None = None
    color: Color | None = None
    is_completed: bool | None = None


class StatusOutput(StatusCreate):
    id: UUID
    workspace_id: UUID
    position: int


class LabelCreate(Schema):
    name: Annotated[str, Field(min_length=1, max_length=50)]
    color: Color = "#748b79"


class LabelOutput(LabelCreate):
    id: UUID
    workspace_id: UUID


class Reorder(Schema):
    ids: list[UUID] = Field(max_length=10000)


class ViewSettings(Schema):
    layout: Literal["list", "board"] = "list"
    density: Literal["comfortable", "compact"] = "comfortable"
    show_completed: bool = False
    search: str = Field(default="", max_length=500)
    sort: Literal["manual", "priority", "due_date"] = "manual"
    status_id: UUID | None = None
    priority: int | None = Field(default=None, ge=1, le=4)
    label_id: UUID | None = None
    due: Literal["all", "overdue", "today", "upcoming", "none"] = "all"


class TaskCreate(Schema):
    workspace_id: UUID
    section_id: UUID | None = None
    status_id: UUID | None = None
    title: Annotated[str, Field(min_length=1, max_length=500)]
    description: Description = ""
    priority: int = Field(default=4, ge=1, le=4)
    due_date: date | None = None
    recurrence: Recurrence | None = None
    label_ids: list[UUID] = Field(default_factory=list, max_length=100)


class TaskImport(Schema):
    tasks: list[TaskCreate] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def bounded_import(self):
        # Keep receipts/previews comfortably within the existing streaming envelope.
        if len(self.model_dump_json(exclude_unset=True)) > 200000:
            raise ValueError(tr("task_import_too_large"))
        return self


class TaskPatch(Patch):
    expected_version: int = Field(ge=1)
    section_id: UUID | None = None
    status_id: UUID | None = None
    title: Annotated[str, Field(min_length=1, max_length=500)] | None = None
    description: Description | None = None
    priority: int | None = Field(default=None, ge=1, le=4)
    due_date: date | None = None
    recurrence: Recurrence | None = None
    label_ids: list[UUID] | None = Field(default=None, max_length=100)
    archived: bool | None = None


class VersionInput(Schema):
    expected_version: int = Field(ge=1)


class MoveInput(VersionInput):
    workspace_id: UUID
    section_id: UUID | None = None
    status_id: UUID
    before_id: UUID | None = None


class TaskReference(VersionInput):
    id: UUID


class BulkTasks(Schema):
    tasks: list[TaskReference] = Field(min_length=1, max_length=500)

    @model_validator(mode="after")
    def unique_tasks(self):
        if len({item.id for item in self.tasks}) != len(self.tasks):
            raise ValueError(tr("a_task_can_appear_only_once_in_a_batch"))
        return self


class BulkReschedule(BulkTasks):
    action: Literal["reschedule"]
    due_date: date | None = Field(
        default=None,
        description="Nouvelle échéance ; null la retire. Omettre avec next_occurrence=true.",
    )
    next_occurrence: bool = Field(
        default=False,
        description="Prochaine date de chaque tâche récurrente ouverte, sans résolution.",
    )

    @model_validator(mode="after")
    def one_target(self):
        if self.next_occurrence == ("due_date" in self.model_fields_set):
            raise ValueError(tr("choose_reschedule_target"))
        return self


class BulkMove(BulkTasks):
    action: Literal["move"]
    workspace_id: UUID
    section_id: UUID | None = None


class BulkArchive(BulkTasks):
    action: Literal["archive"]


class BulkLifecycle(BulkTasks):
    action: Literal["complete", "reopen", "duplicate", "restore"]


class BulkPriority(BulkTasks):
    action: Literal["priority"]
    priority: int = Field(ge=1, le=4)


class BulkStatus(BulkTasks):
    action: Literal["status"]
    status_ids: dict[UUID, UUID] = Field(
        min_length=1,
        max_length=500,
        description="Statut cible par espace ; exactement les espaces des tâches du lot.",
    )


class BulkLabels(BulkTasks):
    action: Literal["labels"]
    operation: Literal["add", "remove"]
    label_ids: dict[UUID, Annotated[list[UUID], Field(max_length=100)]] = Field(
        min_length=1,
        max_length=500,
        description="Étiquettes par espace ; exactement les espaces des tâches du lot.",
    )


BulkInput = Annotated[
    BulkReschedule
    | BulkMove
    | BulkArchive
    | BulkLifecycle
    | BulkPriority
    | BulkStatus
    | BulkLabels,
    Field(discriminator="action"),
]


class TaskOutput(Schema):
    id: UUID
    workspace_id: UUID
    section_id: UUID | None
    status_id: UUID
    title: str
    description: str
    priority: int
    due_date: date | None
    recurrence: Recurrence | None
    recurrence_completed: int
    label_ids: list[UUID] = Field(default_factory=list)
    position: int
    version: int
    created_at: UTCInstant
    updated_at: UTCInstant
    completed_at: UTCInstant | None
    archived_at: UTCInstant | None
    workspace_name: str = ""
    section_name: str | None = None
    status_name: str = ""
    parent_archived: bool = False


class TaskQuery(Schema):
    ids: list[UUID] = Field(default_factory=list, max_length=200)
    include_archived: bool = False
    workspace_id: UUID | None = None
    section_id: UUID | None = None
    status_id: UUID | None = None
    priority: int | None = Field(None, ge=1, le=4)
    label_id: UUID | None = None
    search: str = Field("", max_length=500)
    completed: bool | None = None
    archived: bool = False
    due: Literal["all", "overdue", "today", "upcoming", "none"] = "all"
    today: date | None = None
    due_start: date | None = None
    due_end: date | None = None
    include_overdue: bool = False
    sort: Literal["manual", "priority", "due_date"] = "manual"


class TaskPage(Schema):
    items: list[TaskOutput]
    total: int
    offset: int
    limit: int
    query: TaskQuery | None = None


class TaskContext(Schema):
    workspace_id: UUID | None = None
    archived: bool = False
    workspaces: list[WorkspaceOutput]
    sections: list[SectionOutput]
    statuses: list[StatusOutput]
    labels: list[LabelOutput]
    total: int
    offset: int
    limit: int


class AgendaSettings(Schema):
    search: str = Field(default="", max_length=500)
    workspace_id: UUID | None = None
    priority: int | None = Field(default=None, ge=1, le=4)
    label_id: UUID | None = None
    period: Literal["today", "tomorrow", "week", "custom"] = "today"
    custom_days: int = Field(default=14, ge=1, le=90)
    include_overdue: bool = True
    show_completed: bool = False


class AgendaPage(TaskPage):
    today: date
    start_date: date
    end_date: date


class EventOutput(Schema):
    id: UUID
    task_id: UUID
    kind: str
    occurred_at: UTCInstant
    workspace_id: UUID
    section_id: UUID | None
    previous_status_id: UUID | None
    status_id: UUID
    was_completed: bool
    is_completed: bool
    context: dict


class EventPage(Schema):
    items: list[EventOutput]
    total: int
    offset: int
    limit: int


class ScheduleParseInput(Schema):
    model_config = ConfigDict(str_strip_whitespace=False)
    text: str = Field(max_length=1000)
    today: date = Field(description="Date locale du client, base des expressions relatives.")
    timezone: str = Field(default="Europe/Paris", max_length=100)


class ScheduleParseOutput(Schema):
    model_config = ConfigDict(str_strip_whitespace=False)
    status: Literal["none", "recognized", "incomplete", "invalid"] = Field(
        description="Une expression incomplète ou invalide n’applique aucune partie du calendrier."
    )
    diagnostic: str | None = Field(description="Explication française, sans modification du titre.")
    title: str
    due_date: date | None
    recurrence: Recurrence | None
    matched_text: str | None
    start: int | None
    end: int | None
    label: str | None
    dates: list[date]


class SchedulePreviewInput(Schema):
    next_occurrence: bool = Field(
        default=False,
        description="Une date après max(after, aujourd’hui dans le fuseau de la règle).",
    )
    recurrence: Recurrence
    after: date | None = Field(default=None, description="Borne inclusive ; début si omise.")
    limit: int = Field(default=6, ge=1, le=12)
    completed: int = Field(default=0, ge=0, le=10000)


class SchedulePreviewOutput(Schema):
    label: str
    dates: list[date]
    explanation: str
