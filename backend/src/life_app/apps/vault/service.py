"""Owner-scoped vault operations; routers/assistant own the transaction."""

import hashlib
from datetime import timedelta
from pathlib import PurePosixPath
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import String, cast, delete, func, or_, select

from life_app.apps.vault import files
from life_app.apps.vault import models as m
from life_app.apps.vault import schemas as s
from life_app.apps.vault.messages import tr
from life_app.core.database import utcnow
from life_app.platform.auth.models import User

QUOTA = 512 * 1024 * 1024
MAX_DOCUMENTS = 2000
MAX_REVISIONS = 25


def fail(code, status=422):
    raise HTTPException(status, tr(code))


def lock(db, user):
    db.execute(select(User.id).where(User.id == user.id).with_for_update())


def owned(db, user, model, id):
    item = db.scalar(select(model).where(model.id == id, model.owner_id == user.id))
    if item is None:
        fail("not_found", 404)
    return item


def check_version(item, version):
    if item.version != version:
        fail("conflict", 409)


def today():
    return utcnow().astimezone(ZoneInfo("Europe/Paris")).date()


def used(db, user):
    return db.scalar(
        select(func.coalesce(func.sum(m.Revision.size), 0)).where(m.Revision.owner_id == user.id)
    )


def folders(db, user):
    rows = db.scalars(
        select(m.Folder)
        .where(m.Folder.owner_id == user.id)
        .order_by(func.lower(m.Folder.name), m.Folder.id)
    )
    counts = dict(
        db.execute(
            select(m.Document.folder_id, func.count())
            .where(m.Document.owner_id == user.id, m.Document.deleted_at.is_(None))
            .group_by(m.Document.folder_id)
        ).all()
    )
    return [
        s.FolderOutput(
            **s.FolderInput.model_validate(row).model_dump(),
            id=row.id,
            version=row.version,
            count=counts.get(row.id, 0),
        )
        for row in rows
    ]


def folder_chain(db, user, parent_id, moving_id=None):
    visited = {moving_id} if moving_id else set()
    while parent_id:
        if parent_id in visited or len(visited) >= 8:
            fail("folder_cycle")
        visited.add(parent_id)
        parent_id = owned(db, user, m.Folder, parent_id).parent_id
    return len(visited) - (1 if moving_id else 0)


def save_folder(db, user, payload, id=None):
    lock(db, user)
    row = owned(db, user, m.Folder, id) if id else None
    if row:
        check_version(row, payload.expected_version)
    elif (
        db.scalar(select(func.count()).select_from(m.Folder).where(m.Folder.owner_id == user.id))
        >= 100
    ):
        fail("folder_limit", 409)
    depth = folder_chain(db, user, payload.parent_id, id)
    if depth >= 8:
        fail("folder_cycle")
    if row:
        # Moving a parent must also keep every descendant within the depth limit.
        all_rows = list(db.scalars(select(m.Folder).where(m.Folder.owner_id == user.id)))

        def height(current):
            return 1 + max((height(f.id) for f in all_rows if f.parent_id == current), default=0)

        if depth + height(row.id) > 8:
            fail("folder_cycle")
    duplicate = db.scalar(
        select(m.Folder).where(
            m.Folder.owner_id == user.id,
            m.Folder.parent_id == payload.parent_id,
            func.lower(m.Folder.name) == payload.name.lower(),
        )
    )
    if duplicate and duplicate.id != id:
        fail("folder_duplicate", 409)
    if row is None:
        row = m.Folder(owner_id=user.id, name=payload.name, parent_id=payload.parent_id)
        db.add(row)
    else:
        row.name, row.parent_id = payload.name, payload.parent_id
        row.version += 1
    db.flush()
    return next(f for f in folders(db, user) if f.id == row.id)


def delete_folder(db, user, id, expected_version):
    lock(db, user)
    row = owned(db, user, m.Folder, id)
    check_version(row, expected_version)
    if db.scalar(select(m.Document.id).where(m.Document.folder_id == id).limit(1)) or db.scalar(
        select(m.Folder.id).where(m.Folder.parent_id == id).limit(1)
    ):
        fail("folder_not_empty", 409)
    db.delete(row)
    db.flush()


def overview(db, user):
    documents = list(
        db.execute(
            select(
                m.Document.folder_id,
                m.Document.favorite,
                m.Document.expires_on,
                m.Document.deleted_at,
                m.Document.tags,
            ).where(m.Document.owner_id == user.id)
        )
    )
    active = [d for d in documents if d.deleted_at is None]
    return s.Overview(
        folders=folders(db, user),
        tags=sorted({tag for d in active for tag in d.tags}),
        documents=len(active),
        favorites=sum(d.favorite for d in active),
        unfiled=sum(d.folder_id is None for d in active),
        expiring=sum(
            d.expires_on is not None and d.expires_on <= today() + timedelta(days=30)
            for d in active
        ),
        trash=len(documents) - len(active),
        used_bytes=used(db, user),
        quota_bytes=QUOTA,
        max_file_bytes=files.MAX_FILE_BYTES,
        max_revisions=MAX_REVISIONS,
        formats=list(files.FORMATS),
        preferences=s.Preferences.model_validate(db.get(m.Preference, user.id) or s.Preferences()),
    )


def preferences(db, user, payload):
    lock(db, user)
    db.merge(m.Preference(owner_id=user.id, view=payload.view))
    db.flush()
    return payload


def output(document, revision):
    values = {
        name: getattr(document, name) for name in s.DocumentOutput.model_fields if name != "current"
    }
    return s.DocumentOutput(**values, current=s.RevisionOutput.model_validate(revision))


def search(db, user, query):
    d, r = m.Document, m.Revision
    conditions = [
        d.owner_id == user.id,
        d.deleted_at.is_not(None) if query.view == "trash" else d.deleted_at.is_(None),
    ]
    if query.folder_id:
        owned(db, user, m.Folder, query.folder_id)
        conditions.append(d.folder_id == query.folder_id)
    if query.view == "favorites":
        conditions.append(d.favorite.is_(True))
    elif query.view == "unfiled":
        conditions.append(d.folder_id.is_(None))
    elif query.view == "expiring":
        conditions.append(d.expires_on <= today() + timedelta(days=30))
    elif query.view == "recent":
        conditions.append(d.created_at >= utcnow() - timedelta(days=30))
    if query.tag:
        conditions.append(d.tags.contains([query.tag.casefold()]))
    if query.q:
        conditions.append(
            or_(
                *(
                    column.icontains(query.q, autoescape=True)
                    for column in (d.title, d.notes, cast(d.tags, String), r.filename, r.text)
                )
            )
        )
    if query.kind != "all":
        conditions.append(
            {
                "pdf": r.media_type == "application/pdf",
                "image": r.media_type.startswith("image/"),
                "office": r.media_type.startswith("application/vnd.openxmlformats"),
                "text": or_(r.media_type.startswith("text/"), r.media_type == "application/json"),
            }[query.kind]
        )
    base = (
        select(d, r).join(r, (r.document_id == d.id) & (r.number == d.revision)).where(*conditions)
    )
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    order = {
        "updated": d.updated_at.desc(),
        "created": d.created_at.desc(),
        "name": func.lower(d.title),
        "size": r.size.desc(),
        "expiry": d.expires_on.asc().nulls_last(),
    }[query.sort]
    rows = db.execute(base.order_by(order, d.id).offset(query.offset).limit(query.limit)).all()
    return s.Results(
        items=[output(d, r) for d, r in rows], total=total, offset=query.offset, limit=query.limit
    )


def detail(db, user, id):
    d = owned(db, user, m.Document, id)
    revisions = list(
        db.scalars(
            select(m.Revision)
            .where(m.Revision.document_id == id, m.Revision.owner_id == user.id)
            .order_by(m.Revision.number.desc())
        )
    )
    current = next(r for r in revisions if r.number == d.revision)
    events = db.scalars(
        select(m.Event)
        .where(m.Event.document_id == id, m.Event.owner_id == user.id)
        .order_by(m.Event.version.desc(), m.Event.id)
        .limit(100)
    )
    return s.Detail(
        **output(d, current).model_dump(),
        revisions=[s.RevisionOutput.model_validate(r) for r in revisions],
        events=[s.EventOutput.model_validate(e) for e in events],
        text=current.text,
    )


def event(db, document, kind):
    db.add(
        m.Event(
            document_id=document.id, owner_id=document.owner_id, kind=kind, version=document.version
        )
    )


def update(db, user, id, payload):
    lock(db, user)
    row = owned(db, user, m.Document, id)
    check_version(row, payload.expected_version)
    if row.deleted_at:
        fail("in_trash", 409)
    if payload.folder_id:
        owned(db, user, m.Folder, payload.folder_id)
    for key, value in payload.model_dump(exclude={"expected_version"}).items():
        setattr(row, key, value)
    row.version += 1
    row.updated_at = utcnow()
    event(db, row, "updated")
    db.flush()
    return detail(db, user, id)


def batch(db, user, payload):
    lock(db, user)
    if payload.folder_id:
        owned(db, user, m.Folder, payload.folder_id)
    folder_rows = []
    for ref in payload.folders:
        row = owned(db, user, m.Folder, ref.id)
        check_version(row, ref.expected_version)
        # Validate against the original tree before any selected parent moves.
        folder_chain(db, user, payload.folder_id, row.id)
        folder_rows.append(row)
    rows = []
    for ref in payload.documents:
        row = owned(db, user, m.Document, ref.id)
        check_version(row, ref.expected_version)
        if (payload.action in {"restore", "delete"}) != (row.deleted_at is not None):
            fail("lifecycle", 409)
        rows.append(row)
    moved_folders = 0
    for row in folder_rows:
        if row.parent_id != payload.folder_id:
            save_folder(
                db,
                user,
                s.FolderEdit(
                    name=row.name, parent_id=payload.folder_id, expected_version=row.version
                ),
                row.id,
            )
            moved_folders += 1
    for row in rows:
        if payload.action == "delete":
            db.delete(row)
            continue
        if payload.action == "move":
            row.folder_id = payload.folder_id
        elif payload.action in {"favorite", "unfavorite"}:
            row.favorite = payload.action == "favorite"
        elif payload.action == "trash":
            row.deleted_at = utcnow()
        elif payload.action == "restore":
            row.deleted_at = None
        row.version += 1
        row.updated_at = utcnow()
        event(db, row, {"trash": "trashed", "restore": "restored"}.get(payload.action, "updated"))
    db.flush()
    return s.BatchResult(affected=len(rows) + moved_folders)


def reserve(db, user, size, folder_id=None, document_id=None, expected_version=None):
    lock(db, user)
    db.execute(delete(m.Upload).where(m.Upload.expires_at <= utcnow()))
    pending = list(db.scalars(select(m.Upload).where(m.Upload.owner_id == user.id)))
    if len(pending) >= 2:
        fail("upload_busy", 429)
    if used(db, user) + sum(u.reserved_bytes for u in pending) + size > QUOTA:
        fail("quota", 413)
    if folder_id:
        owned(db, user, m.Folder, folder_id)
    if document_id:
        document = owned(db, user, m.Document, document_id)
        check_version(document, expected_version)
        if document.deleted_at:
            fail("in_trash", 409)
        if document.revision >= MAX_REVISIONS:
            fail("revision_limit", 409)
    elif (
        db.scalar(
            select(func.count()).select_from(m.Document).where(m.Document.owner_id == user.id)
        )
        + len(pending)
        >= MAX_DOCUMENTS
    ):
        fail("document_limit", 409)
    row = m.Upload(
        owner_id=user.id, reserved_bytes=size, expires_at=utcnow() + timedelta(minutes=5)
    )
    db.add(row)
    db.flush()
    return row.id


def finish(
    db, user, upload_id, parsed, data, folder_id=None, document_id=None, expected_version=None
):
    lock(db, user)
    admission = owned(db, user, m.Upload, upload_id)
    if admission.expires_at <= utcnow() or len(data) > admission.reserved_bytes:
        fail("upload_expired", 409)
    if folder_id:
        owned(db, user, m.Folder, folder_id)
    digest = hashlib.sha256(data).hexdigest()
    duplicate = db.scalar(
        select(m.Revision)
        .where(m.Revision.owner_id == user.id, m.Revision.sha256 == digest)
        .limit(1)
    )
    if duplicate:
        fail("duplicate", 409)
    if document_id:
        document = owned(db, user, m.Document, document_id)
        check_version(document, expected_version)
        if document.deleted_at:
            fail("in_trash", 409)
        if document.revision >= MAX_REVISIONS:
            fail("revision_limit", 409)
        document.revision += 1
        document.version += 1
        document.updated_at = utcnow()
        kind = "replaced"
    else:
        document = m.Document(
            id=uuid4(),
            owner_id=user.id,
            folder_id=folder_id,
            title=PurePosixPath(parsed["filename"]).stem[:200].strip() or parsed["filename"][:200],
        )
        db.add(document)
        db.flush()
        kind = "uploaded"
    db.add(
        m.Revision(
            owner_id=user.id,
            document_id=document.id,
            number=document.revision,
            size=len(data),
            sha256=digest,
            data=data,
            **parsed,
        )
    )
    event(db, document, kind)
    db.delete(admission)
    db.flush()
    return detail(db, user, document.id)


def content(db, user, id, revision=None):
    document = owned(db, user, m.Document, id)
    row = db.scalar(
        select(m.Revision).where(
            m.Revision.document_id == document.id,
            m.Revision.owner_id == user.id,
            m.Revision.number == (revision or document.revision),
        )
    )
    if row is None:
        fail("not_found", 404)
    return row
