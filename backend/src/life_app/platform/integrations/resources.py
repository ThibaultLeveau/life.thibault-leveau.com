"""Neutral, injected references to business resources; no copied business state."""

from typing import Protocol
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from life_app.platform.auth.models import User


class Resource(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    title: str
    context: str
    completed: bool
    archived: bool
    version: int
    href: str
    completion_advances: bool = False


class ResourcePage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[Resource]
    total: int
    offset: int
    limit: int


class ResourceProvider(Protocol):
    def search(self, db: Session, user: User, q: str, offset: int, limit: int) -> ResourcePage: ...

    def resolve(self, db: Session, user: User, ids: list[UUID]) -> list[Resource]: ...

    def complete(self, db: Session, user: User, id: UUID, expected_version: int) -> Resource: ...
