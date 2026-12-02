from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from life_app.apps.notes import markdown, templates
from life_app.apps.notes import schemas as s
from life_app.apps.notes import service as svc
from life_app.core.database import Database
from life_app.platform.auth.service import CurrentUser

router = APIRouter(prefix="/notes", tags=["Notes"])
Offset = Annotated[int, Query(ge=0, le=100_000)]
Limit = Annotated[int, Query(ge=1, le=100)]


@router.get("/state", response_model=s.State)
def state(user: CurrentUser, db: Database):
    return svc.state(db, user)


@router.get("/search", response_model=s.SearchResult)
def search(
    user: CurrentUser,
    db: Database,
    q: Annotated[str, Query(max_length=200)] = "",
    offset: Offset = 0,
    limit: Limit = 50,
    include_archived: bool = False,
):
    return svc.search(db, user, q, offset, limit, include_archived)


@router.post("/pages", response_model=s.PageOutput, status_code=201)
def create_page(payload: s.CreatePage, user: CurrentUser, db: Database):
    result = svc.create_page(db, user, payload)
    db.commit()
    return result


@router.get("/pages/{id}", response_model=s.PageOutput)
def get_page(id: UUID, user: CurrentUser, db: Database):
    return svc.get_page(db, user, id)


@router.put("/pages/{id}", response_model=s.PageOutput)
def save_page(id: UUID, payload: s.SavePage, user: CurrentUser, db: Database):
    result = svc.save_page(db, user, id, payload)
    db.commit()
    return result


@router.put("/pages/{id}/archive", response_model=s.PageOutput)
def archive(id: UUID, payload: s.ArchiveInput, user: CurrentUser, db: Database):
    result = svc.archive_page(db, user, id, payload)
    db.commit()
    return result


@router.put("/pages/{id}/location", response_model=s.PageOutput)
def move(id: UUID, payload: s.MoveInput, user: CurrentUser, db: Database):
    result = svc.move_page(db, user, id, payload)
    db.commit()
    return result


@router.post("/pages/{id}/duplicate", response_model=s.PageOutput, status_code=201)
def duplicate(id: UUID, payload: s.DuplicateInput, user: CurrentUser, db: Database):
    result = svc.duplicate_page(db, user, id, payload)
    db.commit()
    return result


@router.get("/pages/{id}/revisions", response_model=list[s.RevisionSummary])
def revisions(id: UUID, user: CurrentUser, db: Database, offset: Offset = 0, limit: Limit = 50):
    return svc.revisions(db, user, id, offset, limit)


@router.get("/pages/{id}/revisions/{revision_id}", response_model=s.RevisionOutput)
def revision(id: UUID, revision_id: UUID, user: CurrentUser, db: Database):
    return svc.get_revision(db, user, id, revision_id)


@router.post("/pages/{id}/revisions/{revision_id}/restore", response_model=s.PageOutput)
def restore(id: UUID, revision_id: UUID, payload: s.VersionInput, user: CurrentUser, db: Database):
    result = svc.restore_revision(db, user, id, revision_id, payload)
    db.commit()
    return result


@router.put("/preferences", response_model=s.State)
def preferences(payload: s.SavePreferences, user: CurrentUser, db: Database):
    result = svc.save_preferences(db, user, payload)
    db.commit()
    return result


@router.post("/import", response_model=s.PageOutput, status_code=201)
def import_page(payload: s.ImportInput, user: CurrentUser, db: Database):
    result = markdown.import_page(db, user, payload)
    db.commit()
    return result


@router.get("/pages/{id}/export", response_model=s.ExportOutput)
def export_page(id: UUID, user: CurrentUser, db: Database):
    return markdown.export_page(db, user, id)


@router.post("/images", response_model=s.ImageOutput, status_code=201)
def upload_image(payload: s.ImageInput, user: CurrentUser, db: Database):
    result = svc.upload_image(db, user, payload)
    db.commit()
    return result


@router.get("/images/{id}", response_class=Response)
def image(id: UUID, user: CurrentUser, db: Database):
    row = svc.get_image(db, user, id)
    return Response(
        content=row.data,
        media_type=row.mime,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/templates", response_model=list[s.Template])
def template_catalogue(user: CurrentUser):
    return templates.catalogue()
