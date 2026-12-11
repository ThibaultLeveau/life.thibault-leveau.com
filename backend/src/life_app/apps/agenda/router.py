from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request

from life_app.apps.agenda import schemas as s
from life_app.apps.agenda import service as svc
from life_app.core.database import Database
from life_app.platform.auth.service import CurrentUser
from life_app.platform.integrations.resources import Resource, ResourcePage

router = APIRouter(prefix="/agenda", tags=["Agenda"])


@router.get("/occurrences", response_model=s.Calendar)
def listing(since: date, until: date, request: Request, user: CurrentUser, db: Database):
    """Expand a local calendar window (1–62 days); skipped DST gaps are never shifted."""
    return svc.listing(db, user, request.app.state.applications, since, until)


@router.post("/entries", response_model=s.Entry, status_code=201)
def create(payload: s.CreateEntry, request: Request, user: CurrentUser, db: Database):
    result = svc.create(db, user, request.app.state.applications, payload)
    db.commit()
    return result


@router.get("/entries/{id}", response_model=s.Entry)
def get_entry(id: UUID, user: CurrentUser, db: Database):
    return svc.entry_output(svc.entry(db, user, id))


@router.put("/entries/{id}", response_model=s.Entry)
def update(id: UUID, payload: s.UpdateEntry, user: CurrentUser, db: Database):
    """Edit the whole series. Moves retain assignment identities and shift saved exceptions."""
    result = svc.update(db, user, id, payload)
    db.commit()
    return result


@router.delete("/entries/{id}", response_model=s.Removed)
def remove(id: UUID, payload: s.VersionInput, user: CurrentUser, db: Database):
    """Delete entry/series and links only. Linked resources are never deleted."""
    result = svc.remove(db, user, id, payload)
    db.commit()
    return result


@router.get("/entries/{id}/occurrences/{key}", response_model=s.Occurrence)
def occurrence(id: UUID, key: s.CalendarDate, request: Request, user: CurrentUser, db: Database):
    return svc.occurrence(db, user, request.app.state.applications, id, key)


@router.put("/entries/{id}/occurrences/{key}", response_model=s.Occurrence)
def update_occurrence(
    id: UUID,
    key: s.CalendarDate,
    payload: s.UpdateOccurrence,
    request: Request,
    user: CurrentUser,
    db: Database,
):
    result = svc.update_occurrence(db, user, request.app.state.applications, id, key, payload)
    db.commit()
    return result


@router.delete("/entries/{id}/occurrences/{key}", response_model=s.Removed)
def remove_occurrence(
    id: UUID, key: s.CalendarDate, payload: s.VersionInput, user: CurrentUser, db: Database
):
    result = svc.remove_occurrence(db, user, id, key, payload)
    db.commit()
    return result


@router.put("/entries/{id}/occurrences/{key}/assignments", response_model=s.Occurrence)
def assign(
    id: UUID,
    key: s.CalendarDate,
    payload: s.AssignmentInput,
    request: Request,
    user: CurrentUser,
    db: Database,
):
    result = svc.assign(db, user, request.app.state.applications, id, key, payload)
    db.commit()
    return result


@router.post(
    "/entries/{id}/occurrences/{key}/assignments/{task_id}/complete", response_model=s.Occurrence
)
def complete(
    id: UUID,
    key: s.CalendarDate,
    task_id: UUID,
    payload: s.CompleteInput,
    request: Request,
    user: CurrentUser,
    db: Database,
):
    result = svc.complete(db, user, request.app.state.applications, id, key, task_id, payload)
    db.commit()
    return result


@router.get("/task-options", response_model=ResourcePage)
def search_tasks(
    request: Request,
    user: CurrentUser,
    db: Database,
    q: Annotated[str, Query(max_length=200)] = "",
    offset: Annotated[int, Query(ge=0, le=100000)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
):
    return svc.search_tasks(db, user, request.app.state.applications, q, offset, limit)


@router.get("/task-options/{task_id}", response_model=Resource)
def get_task(task_id: UUID, request: Request, user: CurrentUser, db: Database):
    return svc.get_task(db, user, request.app.state.applications, task_id)
