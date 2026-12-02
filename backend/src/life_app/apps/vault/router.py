import asyncio
from typing import Annotated
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Query, Request, Response
from sqlalchemy import delete
from starlette.concurrency import run_in_threadpool

from life_app.apps.vault import files
from life_app.apps.vault import models as m
from life_app.apps.vault import schemas as s
from life_app.apps.vault import service as svc
from life_app.core.database import Database
from life_app.platform.applications.dependencies import require_application
from life_app.platform.auth.service import COOKIE, CurrentUser, current_user

router = APIRouter(prefix="/vault", tags=["Document vault"])


@router.get("/overview", response_model=s.Overview)
def overview(user: CurrentUser, db: Database):
    return svc.overview(db, user)


@router.put("/preferences", response_model=s.Preferences)
def preferences(payload: s.Preferences, user: CurrentUser, db: Database):
    result = svc.preferences(db, user, payload)
    db.commit()
    return result


@router.post("/folders", response_model=s.FolderOutput, status_code=201)
def create_folder(payload: s.FolderInput, user: CurrentUser, db: Database):
    result = svc.save_folder(db, user, payload)
    db.commit()
    return result


@router.put("/folders/{id}", response_model=s.FolderOutput)
def update_folder(id: UUID, payload: s.FolderEdit, user: CurrentUser, db: Database):
    result = svc.save_folder(db, user, payload, id)
    db.commit()
    return result


@router.delete("/folders/{id}", status_code=204)
def delete_folder(
    id: UUID, expected_version: Annotated[int, Query(ge=1)], user: CurrentUser, db: Database
):
    svc.delete_folder(db, user, id, expected_version)
    db.commit()


@router.get("/documents", response_model=s.Results)
def documents(query: Annotated[s.Search, Query()], user: CurrentUser, db: Database):
    return svc.search(db, user, query)


@router.get("/documents/{id}", response_model=s.Detail)
def document(id: UUID, user: CurrentUser, db: Database):
    return svc.detail(db, user, id)


@router.put("/documents/{id}", response_model=s.Detail)
def update_document(id: UUID, payload: s.DocumentEdit, user: CurrentUser, db: Database):
    result = svc.update(db, user, id, payload)
    db.commit()
    return result


@router.post("/documents/batch", response_model=s.BatchResult)
def batch(payload: s.Batch, user: CurrentUser, db: Database):
    result = svc.batch(db, user, payload)
    db.commit()
    return result


@router.post(
    "/files",
    response_model=s.Detail,
    status_code=201,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/octet-stream": {"schema": {"type": "string", "format": "binary"}}
            },
        }
    },
)
async def upload(
    request: Request,
    user: CurrentUser,
    db: Database,
    filename: str = Query(min_length=1, max_length=1000),
    folder_id: UUID | None = None,
    document_id: UUID | None = None,
    expected_version: Annotated[int | None, Query(ge=1)] = None,
):
    if (document_id is None) != (expected_version is None) or (document_id and folder_id):
        svc.fail("invalid_upload")
    try:
        name = files.filename(filename)
    except files.InvalidFile as error:
        svc.fail(error.code)
    try:
        size = int(request.headers.get("content-length", files.MAX_FILE_BYTES))
    except ValueError:
        svc.fail("invalid_file")
    if not 1 <= size <= files.MAX_FILE_BYTES:
        svc.fail("file_size", 413)
    owner_id = user.id
    admission = svc.reserve(db, user, size, folder_id, document_id, expected_version)
    db.commit()  # No owner lock/transaction during network I/O or parsing.
    try:
        data = bytearray()
        async with asyncio.timeout(45):
            async for chunk in request.stream():
                if len(data) + len(chunk) > size:
                    svc.fail("file_size", 413)
                data.extend(chunk)
        parsed = await run_in_threadpool(files.parse, bytes(data), name)
        if await request.is_disconnected():
            svc.fail("upload_expired", 400)
        db.expire_all()
        user = current_user(
            request, db, request.cookies.get(COOKIE), request.headers.get("X-CSRF-Token")
        )
        require_application("vault")(request, user, db)
        result = svc.finish(
            db, user, admission, parsed, bytes(data), folder_id, document_id, expected_version
        )
        db.commit()
        return result
    except files.InvalidFile as error:
        svc.fail(error.code)
    except TimeoutError:
        svc.fail("upload_expired", 408)
    finally:
        db.rollback()
        db.execute(delete(m.Upload).where(m.Upload.id == admission, m.Upload.owner_id == owner_id))
        db.commit()


@router.get(
    "/documents/{id}/content",
    response_class=Response,
    responses={
        200: {
            "content": {
                "application/octet-stream": {"schema": {"type": "string", "format": "binary"}}
            }
        }
    },
)
def content(
    id: UUID,
    user: CurrentUser,
    db: Database,
    revision: Annotated[int | None, Query(ge=1, le=25)] = None,
    preview: bool = False,
):
    row = svc.content(db, user, id, revision)
    if preview and not row.previewable:
        svc.fail("no_preview", 415)
    disposition = "inline" if preview else "attachment"
    return Response(
        content=row.data,
        media_type=row.media_type,
        headers={
            "Content-Disposition": disposition
            + "; filename*=UTF-8''"
            + quote(row.filename, safe=""),
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox; default-src 'none'; frame-ancestors 'self'",
        },
    )
