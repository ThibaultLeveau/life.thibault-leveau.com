"""Owner-serialized writes, optimistic page versions and append-only snapshots."""

import base64
import binascii
import hashlib
import io
import json
from copy import deepcopy
from uuid import uuid4

from fastapi import HTTPException
from PIL import Image as PillowImage
from PIL import ImageOps, UnidentifiedImageError
from sqlalchemy import delete, func, select
from sqlalchemy.orm import defer

from life_app.apps.notes import documents
from life_app.apps.notes import models as m
from life_app.apps.notes import schemas as s
from life_app.apps.notes.messages import tr
from life_app.core.database import utcnow

FIELDS = tuple(s.PageFields.model_fields)


def error(code, status=422):
    raise HTTPException(status, tr(code))


def workspace_version(db, user):
    workspace = db.get(m.Workspace, user.id)
    return workspace.version if workspace else 0


def bump_workspace(db, user):
    workspace = db.get(m.Workspace, user.id)
    if workspace is None:
        workspace = m.Workspace(owner_id=user.id, version=1)
        db.add(workspace)
    else:
        workspace.version += 1
    db.flush()
    return workspace.version


def all_pages(db, user):
    return list(
        db.scalars(
            select(m.Page)
            .options(defer(m.Page.content))
            .where(m.Page.owner_id == user.id)
            .order_by(m.Page.position, m.Page.created_at, m.Page.id)
        )
    )


def owned(db, user, id):
    page = db.scalar(select(m.Page).where(m.Page.owner_id == user.id, m.Page.id == id))
    if page is None:
        error("not_found", 404)
    return page


def archived(page, pages):
    current = page
    seen = set()
    while current is not None:
        if current.archived_at is not None:
            return True
        if current.id in seen:
            error("parent", 409)
        seen.add(current.id)
        current = pages.get(current.parent_id)
    return False


def summary(page, pages):
    return s.PageSummary(
        **{
            key: getattr(page, key)
            for key in s.PageSummary.model_fields
            if key not in {"effective_archived", "excerpt", "word_count"}
        },
        effective_archived=archived(page, pages),
        excerpt=page.plain_text[:240],
        word_count=len(page.plain_text.split()),
    )


def snapshot(page):
    return {key: deepcopy(getattr(page, key)) for key in FIELDS}


def output(db, user, page):
    pages = {p.id: p for p in all_pages(db, user)}
    incoming = set(
        db.scalars(
            select(m.Link.source_id).where(m.Link.owner_id == user.id, m.Link.target_id == page.id)
        )
    )
    return s.PageOutput(
        **snapshot(page),
        id=page.id,
        parent_id=page.parent_id,
        position=page.position,
        version=page.version,
        workspace_version=workspace_version(db, user),
        archived_at=page.archived_at,
        effective_archived=archived(page, pages),
        created_at=page.created_at,
        updated_at=page.updated_at,
        backlinks=[
            summary(p, pages) for p in pages.values() if p.id in incoming and not archived(p, pages)
        ],
    )


def image_bytes(db, user):
    return db.scalar(
        select(func.coalesce(func.sum(m.Image.size), 0)).where(m.Image.owner_id == user.id)
    )


def state(db, user):
    workspace = db.get(m.Workspace, user.id)
    pages = {p.id: p for p in all_pages(db, user)}
    return s.State(
        version=workspace.version if workspace else 0,
        pages=[summary(p, pages) for p in pages.values()],
        preferences=s.Preferences.model_validate(workspace.preferences if workspace else {}),
        image_bytes=image_bytes(db, user),
    )


def get_page(db, user, id):
    return output(db, user, owned(db, user, id))


def check_version(page, expected):
    if page.version != expected:
        error("conflict", 409)


def check_active(db, user, page):
    if archived(page, {p.id: p for p in all_pages(db, user)}):
        error("archived", 409)


def validate_references(db, user, content, own_id=None):
    pages, images = documents.references(content)
    if own_id:
        pages.discard(own_id)
    if pages and len(
        list(db.scalars(select(m.Page.id).where(m.Page.owner_id == user.id, m.Page.id.in_(pages))))
    ) != len(pages):
        error("not_found", 404)
    if images and len(
        list(
            db.scalars(
                select(m.Image.id).where(m.Image.owner_id == user.id, m.Image.id.in_(images))
            )
        )
    ) != len(images):
        error("image_missing", 404)


def set_links(db, user, page):
    db.execute(delete(m.Link).where(m.Link.owner_id == user.id, m.Link.source_id == page.id))
    targets, _ = documents.references(page.content)
    db.add_all([m.Link(owner_id=user.id, source_id=page.id, target_id=id) for id in targets])


def record(db, user, page, reason, *, initial=False):
    if not initial:
        page.version += 1
        page.updated_at = utcnow()
    page.plain_text = documents.plain_text(page.content)
    db.flush()
    set_links(db, user, page)
    db.add(
        m.Revision(
            owner_id=user.id,
            page_id=page.id,
            version=page.version,
            snapshot=snapshot(page),
            reason=reason,
        )
    )
    bump_workspace(db, user)
    db.flush()
    return output(db, user, page)


def validate_parent(db, user, parent_id, moving=None):
    pages = {p.id: p for p in all_pages(db, user)}
    if parent_id is not None and parent_id not in pages:
        error("not_found", 404)
    current = pages.get(parent_id)
    depth = 1
    while current:
        if current.id == moving or current.archived_at:
            error("parent", 409)
        depth += 1
        if depth > 12:
            error("parent", 409)
        current = pages.get(current.parent_id)
    if moving:

        def height(id):
            children = [p for p in pages.values() if p.parent_id == id]
            return 1 + max((height(p.id) for p in children), default=0)

        if depth + height(moving) - 1 > 12:
            error("parent", 409)


def request_hash(payload):
    return hashlib.sha256(
        json.dumps(payload.model_dump(mode="json"), sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()


def create_page(db, user, payload):
    existing = db.get(m.Page, payload.id)
    hashed = request_hash(payload)
    if existing is not None:
        if existing.owner_id != user.id or existing.request_hash != hashed:
            error("idempotency", 409)
        return output(db, user, existing)
    if (
        db.scalar(select(func.count()).select_from(m.Page).where(m.Page.owner_id == user.id))
        >= 2000
    ):
        error("page_limit", 409)
    validate_parent(db, user, payload.parent_id)
    validate_references(db, user, payload.content, payload.id)
    position = (
        db.scalar(
            select(func.coalesce(func.max(m.Page.position), -1)).where(
                m.Page.owner_id == user.id, m.Page.parent_id == payload.parent_id
            )
        )
        + 1
    )
    values = payload.model_dump()
    workspace = db.get(m.Workspace, user.id)
    preferences = s.Preferences.model_validate(workspace.preferences if workspace else {})
    for key in ("font", "full_width"):
        if key not in payload.model_fields_set:
            values[key] = getattr(preferences, key)
    page = m.Page(**values, owner_id=user.id, request_hash=hashed, position=position)
    db.add(page)
    db.flush()
    return record(db, user, page, "created", initial=True)


def save_page(db, user, id, payload):
    page = owned(db, user, id)
    check_version(page, payload.expected_version)
    check_active(db, user, page)
    values = payload.model_dump(exclude={"expected_version"})
    if (
        page.locked
        and payload.locked
        and any(
            values[k] != getattr(page, k) for k in ("content", "title", "icon", "cover", "tags")
        )
    ):
        error("locked", 409)
    if values == snapshot(page):
        return output(db, user, page)
    validate_references(db, user, payload.content, id)
    for key, value in values.items():
        setattr(page, key, value)
    return record(db, user, page, "edited")


def archive_page(db, user, id, payload):
    page = owned(db, user, id)
    check_version(page, payload.expected_version)
    if payload.archived == (page.archived_at is not None):
        return output(db, user, page)
    if not payload.archived and page.parent_id:
        parent = owned(db, user, page.parent_id)
        if archived(parent, {p.id: p for p in all_pages(db, user)}):
            error("archived", 409)
    page.archived_at = utcnow() if payload.archived else None
    return record(db, user, page, "archived" if payload.archived else "unarchived")


def move_page(db, user, id, payload):
    page = owned(db, user, id)
    check_version(page, payload.expected_version)
    check_active(db, user, page)
    validate_parent(db, user, payload.parent_id, id)
    siblings = [p for p in all_pages(db, user) if p.parent_id == payload.parent_id and p.id != id]
    if payload.before_id is not None:
        before = next((p for p in siblings if p.id == payload.before_id), None)
        if before is None:
            error("parent", 409)
        index = siblings.index(before)
    else:
        index = len(siblings)
    siblings.insert(index, page)
    page.parent_id = payload.parent_id
    for position, row in enumerate(siblings):
        row.position = position
    return record(db, user, page, "moved")


def duplicate_page(db, user, id, payload):
    root = owned(db, user, id)
    check_version(root, payload.expected_version)
    if workspace_version(db, user) != payload.expected_workspace_version:
        error("workspace_conflict", 409)
    pages = all_pages(db, user)
    selected = [root]
    if payload.include_children:
        for page in selected:
            selected.extend(p for p in pages if p.parent_id == page.id and p.archived_at is None)
    if len(pages) + len(selected) > 2000:
        error("page_limit", 409)
    mapping = {page.id: payload.id if page is root else uuid4() for page in selected}
    root_parent = root.parent_id
    if root_parent and archived(owned(db, user, root_parent), {p.id: p for p in pages}):
        root_parent = None
    created = []
    # All targets must exist before internal links in a copied tree are rewritten.
    for source in selected:
        parent = root_parent if source is root else mapping[source.parent_id]
        fields = snapshot(source)
        fields["locked"] = False
        fields["favorite"] = False
        fields["is_template"] = False
        if source is root:
            fields["title"] = tr("copy", title=source.title or tr("untitled"))[:200]
        original = fields["content"]
        fields["content"] = deepcopy(documents.EMPTY)
        result = create_page(
            db, user, s.CreatePage(**fields, id=mapping[source.id], parent_id=parent)
        )
        created.append((result.id, original))
    for copied_id, content in created:
        for node in documents.nodes(content):
            for mark in node.get("marks", []):
                if mark["type"] == "link" and (
                    match := documents.PAGE_PATH.fullmatch(mark["attrs"]["href"])
                ):
                    from uuid import UUID

                    if (target := UUID(match[1])) in mapping:
                        mark["attrs"]["href"] = f"/notes?page={mapping[target]}"
        page = owned(db, user, copied_id)
        page.content = content
        record(db, user, page, "duplicated")
    return get_page(db, user, payload.id)


def search(db, user, q="", offset=0, limit=50, include_archived=False):
    pages = {p.id: p for p in all_pages(db, user)}
    needle = q.strip().casefold()
    results = [
        p
        for p in pages.values()
        if (include_archived or not archived(p, pages))
        and (
            not needle
            or needle in (p.title + "\n" + p.plain_text + "\n" + " ".join(p.tags)).casefold()
        )
    ]
    results.sort(
        key=lambda p: (needle not in p.title.casefold(), -p.updated_at.timestamp(), str(p.id))
    )
    return s.SearchResult(
        total=len(results), pages=[summary(p, pages) for p in results[offset : offset + limit]]
    )


def revisions(db, user, id, offset=0, limit=50):
    owned(db, user, id)
    rows = db.scalars(
        select(m.Revision)
        .where(m.Revision.owner_id == user.id, m.Revision.page_id == id)
        .order_by(m.Revision.version.desc())
        .offset(offset)
        .limit(limit)
    )
    return [
        s.RevisionSummary(
            id=r.id,
            version=r.version,
            title=r.snapshot["title"],
            reason=r.reason,
            created_at=r.created_at,
        )
        for r in rows
    ]


def get_revision(db, user, id, revision_id):
    owned(db, user, id)
    row = db.scalar(
        select(m.Revision).where(
            m.Revision.owner_id == user.id, m.Revision.page_id == id, m.Revision.id == revision_id
        )
    )
    if row is None:
        error("revision_missing", 404)
    return s.RevisionOutput(
        id=row.id,
        version=row.version,
        title=row.snapshot["title"],
        reason=row.reason,
        created_at=row.created_at,
        snapshot=row.snapshot,
    )


def restore_revision(db, user, id, revision_id, payload):
    page = owned(db, user, id)
    check_version(page, payload.expected_version)
    check_active(db, user, page)
    if page.locked:
        error("locked", 409)
    revision = get_revision(db, user, id, revision_id)
    values = revision.snapshot.model_dump()
    validate_references(db, user, values["content"], id)
    for key, value in values.items():
        setattr(page, key, value)
    return record(db, user, page, "restored")


def save_preferences(db, user, payload):
    if workspace_version(db, user) != payload.expected_version:
        error("workspace_conflict", 409)
    bump_workspace(db, user)
    db.get(m.Workspace, user.id).preferences = payload.model_dump(exclude={"expected_version"})
    db.flush()
    return state(db, user)


def upload_image(db, user, payload):
    existing = db.get(m.Image, payload.id)
    if existing:
        if existing.owner_id != user.id:
            error("not_found", 404)
    try:
        raw = base64.b64decode(payload.data, validate=True)
        if len(raw) > 5 * 1024 * 1024:
            error("image")
        with PillowImage.open(io.BytesIO(raw)) as image:
            if (
                image.format not in {"PNG", "JPEG", "WEBP"}
                or image.width * image.height > 16_000_000
            ):
                error("image")
            image.load()
            normalized = ImageOps.exif_transpose(image)
            normalized.thumbnail((2400, 2400))
            normalized = normalized.convert("RGBA" if "A" in normalized.getbands() else "RGB")
            buffer = io.BytesIO()
            normalized.save(buffer, format="WEBP", quality=88, method=4)
            data = buffer.getvalue()
    except (
        ValueError,
        binascii.Error,
        OSError,
        UnidentifiedImageError,
        PillowImage.DecompressionBombError,
    ):
        error("image")
    if existing:
        if data != existing.data:
            error("idempotency", 409)
        return s.ImageOutput(
            id=existing.id, src=f"/api/v1/notes/images/{existing.id}", size=existing.size
        )
    if len(data) > 5 * 1024 * 1024:
        error("image")
    if image_bytes(db, user) + len(data) > 100 * 1024 * 1024:
        error("image_limit", 409)
    row = m.Image(id=payload.id, owner_id=user.id, data=data, mime="image/webp", size=len(data))
    db.add(row)
    db.flush()
    return s.ImageOutput(id=row.id, src=f"/api/v1/notes/images/{row.id}", size=row.size)


def get_image(db, user, id):
    row = db.scalar(select(m.Image).where(m.Image.owner_id == user.id, m.Image.id == id))
    if row is None:
        error("not_found", 404)
    return row
