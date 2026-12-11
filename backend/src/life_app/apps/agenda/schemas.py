from datetime import date as Date
from datetime import datetime, time
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from life_app.apps.agenda.messages import tr
from life_app.platform.integrations.resources import Resource

Version = Annotated[int, Field(strict=True, ge=1)]
CalendarDate = Annotated[Date, Field(ge=Date(1900, 1, 1), le=Date(9998, 12, 31))]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


class Recurrence(Contract):
    frequency: Literal["daily", "weekly", "monthly"]
    weekdays: list[Annotated[int, Field(strict=True, ge=0, le=6)]] = Field(
        default_factory=list, max_length=7, description="Monday=0 … Sunday=6; weekly only."
    )
    until: CalendarDate | None = Field(default=None, description="Inclusive local end date.")

    @model_validator(mode="after")
    def days(self):
        if (self.frequency == "weekly") != bool(self.weekdays):
            raise ValueError(tr("rule"))
        self.weekdays = sorted(set(self.weekdays))
        return self


class Fields(Contract):
    title: str = Field(min_length=1, max_length=200)
    kind: Literal["appointment", "work"]
    date: CalendarDate
    start_time: time
    end_time: time
    timezone: str = Field(min_length=1, max_length=100)

    @field_validator("title")
    @classmethod
    def title_text(cls, value):
        value = value.strip()
        if not value or any(ord(c) < 32 for c in value):
            raise ValueError(tr("title"))
        return value

    @field_validator("timezone")
    @classmethod
    def zone(cls, value):
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError) as error:
            raise ValueError(tr("zone")) from error
        return value

    @model_validator(mode="after")
    def times(self):
        if any(t.tzinfo or t.second or t.microsecond for t in (self.start_time, self.end_time)):
            raise ValueError(tr("time"))
        if self.end_time <= self.start_time:
            raise ValueError(tr("time"))
        return self


class EntryFields(Fields):
    recurrence: Recurrence | None = None

    @model_validator(mode="after")
    def rule_dates(self):
        if self.recurrence and (
            (self.recurrence.until and self.recurrence.until < self.date)
            or (
                self.recurrence.frequency == "weekly"
                and self.date.weekday() not in self.recurrence.weekdays
            )
        ):
            raise ValueError(tr("rule"))
        return self


class CreateEntry(EntryFields):
    task_ids: list[UUID] = Field(
        default_factory=list,
        max_length=100,
        description="Initial links on the first occurrence only; atomic with creation.",
    )
    id: UUID = Field(description="Client-generated UUID; retries cannot create duplicates.")


class UpdateEntry(EntryFields):
    expected_version: Version


class VersionInput(Contract):
    expected_version: Version


class UpdateOccurrence(Fields):
    expected_version: Version


class AssignmentInput(VersionInput):
    task_ids: list[UUID] = Field(
        max_length=100, description="Replace links for this occurrence only."
    )


class CompleteInput(VersionInput):
    task_version: Version


class Entry(EntryFields):
    id: UUID
    version: int


class Assignment(Contract):
    task_id: UUID
    state: Literal["available", "unavailable", "missing"]
    resource: Resource | None = None


class Occurrence(Fields):
    series: Entry
    key: Date = Field(description="Original local recurrence date, stable on occurrence moves.")
    starts_at: datetime
    ends_at: datetime
    exception: bool
    assignments: list[Assignment]


class Calendar(Contract):
    since: Date
    until: Date
    items: list[Occurrence]


class Removed(Contract):
    removed: bool = True
