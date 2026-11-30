from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from life_app.apps.wealth.messages import tr

Kind = Literal["account", "debt"]
Category = Literal["cash", "savings", "investment", "property", "other", "one_off", "monthly"]
Cents = Annotated[int, Field(strict=True, ge=-100_000_000_000_00, le=100_000_000_000_00)]
PositiveCents = Annotated[int, Field(strict=True, ge=1, le=100_000_000_000_00)]
Version = Annotated[int, Field(strict=True, ge=0)]
Day = Annotated[date, Field(ge=date(1900, 1, 1), le=date(2199, 12, 31))]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True, str_strip_whitespace=True)


class TypeInput(Contract):
    id: UUID
    name: str = Field(min_length=1, max_length=80)
    kind: Kind
    category: Category

    @model_validator(mode="after")
    def category_matches(self):
        if (self.kind == "debt") != (self.category in ("one_off", "monthly")):
            raise ValueError(tr("category"))
        return self


class TypeOutput(TypeInput):
    builtin_key: str | None = None


class TypesInput(Contract):
    expected_version: Version
    types: list[TypeInput] = Field(max_length=100)


class Schedule(Contract):
    payment_cents: PositiveCents
    annual_rate_bps: Annotated[int, Field(strict=True, ge=0, le=5000)] = 0
    first_payment_on: Day


class EntryInput(Contract):
    id: UUID
    name: str = Field(min_length=1, max_length=120)
    type_id: UUID
    balance_cents: Cents
    schedule: Schedule | None = None


class ItemOutput(EntryInput):
    kind: Kind
    balance_date: date
    archived: bool


class ReportInput(Contract):
    expected_version: Version
    request_id: UUID
    as_of: Day
    entries: list[EntryInput] = Field(max_length=200)
    removed_ids: list[UUID] = Field(default_factory=list, max_length=200)
    note: str = Field("", max_length=1000)


class SnapshotEntry(EntryInput):
    kind: Kind
    type_name: str
    category: Category
    builtin_key: str | None = None


class Totals(Contract):
    assets_cents: int
    debts_cents: int
    net_cents: int
    savings_cents: int


class ReportSummary(Totals):
    id: UUID
    as_of: date
    revision: int
    created_at: datetime
    note: str


class ReportOutput(ReportSummary):
    entries: list[SnapshotEntry]


class State(Contract):
    version: int
    currency: Literal["EUR"] = "EUR"
    today: date
    types: list[TypeOutput]
    items: list[ItemOutput]
    history: list[ReportSummary]


class Projection(Contract):
    id: UUID
    balance_cents: int
    payments: int
    estimated: bool


class ProjectionOutput(Contract):
    version: int
    as_of: date
    items: list[Projection]


class Installment(Contract):
    on: date
    payment_cents: int
    interest_cents: int
    principal_cents: int
    remaining_cents: int


class ScheduleOutput(Contract):
    item_id: UUID
    balance_date: date
    installments: list[Installment]
    truncated: bool
