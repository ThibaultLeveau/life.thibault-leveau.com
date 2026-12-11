from datetime import date
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import delete, func, select

from life_app.apps.agenda import calendar
from life_app.apps.agenda import models as m
from life_app.apps.agenda import schemas as s
from life_app.apps.agenda.messages import tr
from life_app.core.database import utcnow
from life_app.platform.integrations import resource_service


def entry(db, user, id):
    row = db.scalar(select(m.Entry).where(m.Entry.id == id, m.Entry.owner_id == user.id))
    if row is None:
        raise HTTPException(404, tr("not_found"))
    return row


def version(row, expected):
    if row.version != expected:
        raise HTTPException(409, tr("conflict"))


def touch(db, row):
    row.version += 1
    row.updated_at = utcnow()
    db.flush()


def entry_output(row):
    return s.Entry.model_validate(row)


def fields(row, key, saved=None):
    values = s.Fields.model_validate(row).model_dump()
    values["date"] = key
    if saved and saved.overrides:
        values.update(saved.overrides)
    return s.Fields.model_validate(values)


def valid_time(value):
    if calendar.instants(value) is None:
        raise HTTPException(422, tr("gap"))


def saved_occurrence(db, user, row, key, *, create=False):
    saved = db.scalar(
        select(m.Occurrence).where(
            m.Occurrence.owner_id == user.id,
            m.Occurrence.entry_id == row.id,
            m.Occurrence.key == key,
        )
    )
    if (saved and saved.cancelled) or (
        saved is None and not calendar.matches(entry_output(row), key)
    ):
        raise HTTPException(404, tr("not_found"))
    valid_time(fields(row, key, saved))
    if saved is None and create:
        if (
            db.scalar(
                select(func.count())
                .select_from(m.Occurrence)
                .where(m.Occurrence.owner_id == user.id)
            )
            >= 10000
        ):
            raise HTTPException(422, tr("limit"))
        saved = m.Occurrence(owner_id=user.id, entry_id=row.id, key=key)
        db.add(saved)
        db.flush()
    return saved


def resource_map(db, user, definitions, ids):
    if not ids:
        return {}, "available"
    try:
        source = resource_service.provider(db, user, definitions, "tasks")
    except HTTPException as error:
        if error.status_code != 409:
            raise
        return {}, "unavailable"
    values = {}
    ids = list(set(ids))
    for offset in range(0, len(ids), 200):
        values.update({r.id: r for r in source.resolve(db, user, ids[offset : offset + 200])})
    return values, "available"


def outputs(db, user, definitions, candidates):
    saved_ids = [saved.id for _, _, saved in candidates if saved]
    links = {}
    if saved_ids:
        for link in db.scalars(
            select(m.Assignment).where(
                m.Assignment.owner_id == user.id, m.Assignment.occurrence_id.in_(saved_ids)
            )
        ):
            links.setdefault(link.occurrence_id, []).append(link.task_id)
    resources, state = resource_map(
        db, user, definitions, [id for ids in links.values() for id in ids]
    )
    result = []
    for row, key, saved in candidates:
        value = fields(row, key, saved)
        instants = calendar.instants(value)
        if instants is None:
            continue  # Nonexistent local times in a recurrence are skipped, never shifted.
        result.append(
            s.Occurrence(
                **value.model_dump(),
                series=entry_output(row),
                key=key,
                starts_at=instants[0],
                ends_at=instants[1],
                exception=bool(saved and saved.overrides),
                assignments=[
                    s.Assignment(
                        task_id=id,
                        resource=resources.get(id),
                        state=state
                        if state == "unavailable"
                        else "available"
                        if id in resources
                        else "missing",
                    )
                    for id in sorted(links.get(saved.id, []) if saved else [], key=str)
                ],
            )
        )
    return sorted(result, key=lambda o: (o.date, o.start_time, str(o.series.id), o.key))


def occurrence(db, user, definitions, id, key):
    row = entry(db, user, id)
    saved = saved_occurrence(db, user, row, key)
    return outputs(db, user, definitions, [(row, key, saved)])[0]


def listing(db, user, definitions, since, until):
    if not date(1900, 1, 1) <= since <= until <= date(9998, 12, 31) or (until - since).days > 61:
        raise HTTPException(422, tr("window"))
    rows = db.scalars(select(m.Entry).where(m.Entry.owner_id == user.id)).all()
    saved = {}
    for item in db.scalars(select(m.Occurrence).where(m.Occurrence.owner_id == user.id)):
        saved.setdefault(item.entry_id, {})[item.key] = item
    candidates = []
    for row in rows:
        exceptions = saved.get(row.id, {})
        keys = set(calendar.dates(entry_output(row), since, until)) | exceptions.keys()
        for key in keys:
            instance = exceptions.get(key)
            if instance and instance.cancelled:
                continue
            value = fields(row, key, instance)
            if since <= value.date <= until:
                candidates.append((row, key, instance))
                if len(candidates) > 2000:
                    raise HTTPException(422, tr("limit"))
    return s.Calendar(since=since, until=until, items=outputs(db, user, definitions, candidates))


def create(db, user, definitions, payload):
    existing = db.get(m.Entry, payload.id)
    if existing:
        if existing.owner_id != user.id or s.EntryFields.model_validate(existing) != s.EntryFields(
            **payload.model_dump(exclude={"id", "task_ids"})
        ):
            raise HTTPException(409, tr("conflict"))
        current = occurrence(db, user, definitions, existing.id, existing.date)
        if set(payload.task_ids) != {a.task_id for a in current.assignments}:
            raise HTTPException(409, tr("conflict"))
        return entry_output(existing)
    valid_time(payload)
    if (
        db.scalar(select(func.count()).select_from(m.Entry).where(m.Entry.owner_id == user.id))
        >= 1000
    ):
        raise HTTPException(422, tr("limit"))
    values = payload.model_dump(exclude={"recurrence", "task_ids"})
    values["recurrence"] = (
        payload.recurrence.model_dump(mode="json") if payload.recurrence else None
    )
    row = m.Entry(owner_id=user.id, **values)
    db.add(row)
    db.flush()
    if payload.task_ids:
        assign(
            db,
            user,
            definitions,
            row.id,
            row.date,
            s.AssignmentInput(expected_version=row.version, task_ids=payload.task_ids),
        )
    return entry_output(row)


def update(db, user, id, payload):
    row = entry(db, user, id)
    version(row, payload.expected_version)
    valid_time(payload)
    if payload.kind != "work" and db.scalar(
        select(m.Assignment.task_id)
        .join(m.Occurrence, m.Occurrence.id == m.Assignment.occurrence_id)
        .where(m.Occurrence.entry_id == id, m.Assignment.owner_id == user.id)
        .limit(1)
    ):
        raise HTTPException(409, tr("work_only"))
    previous = s.EntryFields.model_validate(row)
    delta = payload.date - previous.date
    new = s.EntryFields(**payload.model_dump(exclude={"expected_version"}))
    changed = {
        key: value
        for key, value in new.model_dump(mode="json", exclude={"date", "recurrence"}).items()
        if value != previous.model_dump(mode="json")[key]
    }
    # Materialized identities retain links. Cadence edits retain excluded saved dates as exceptions.
    for saved in db.scalars(
        select(m.Occurrence).where(m.Occurrence.entry_id == id, m.Occurrence.owner_id == user.id)
    ):
        try:
            key = saved.key + delta
            values = fields(row, saved.key, saved).model_dump()
            values["date"] += delta
            values.update(changed)
            value = s.Fields.model_validate(values)
        except (ValueError, OverflowError) as error:
            raise HTTPException(422, tr("rule")) from error
        valid_time(value)
        saved.key = key
        if saved.overrides or not calendar.matches(new, key):
            saved.overrides = value.model_dump(mode="json")
    for key, value in new.model_dump(exclude={"recurrence"}).items():
        setattr(row, key, value)
    row.recurrence = new.recurrence.model_dump(mode="json") if new.recurrence else None
    touch(db, row)
    return entry_output(row)


def remove(db, user, id, payload):
    row = entry(db, user, id)
    version(row, payload.expected_version)
    db.delete(row)
    db.flush()
    return s.Removed()


def update_occurrence(db, user, definitions, id, key, payload):
    row = entry(db, user, id)
    version(row, payload.expected_version)
    if row.recurrence is None:
        existing = saved_occurrence(db, user, row, key)
        if existing is None or not existing.overrides:
            raise HTTPException(422, tr("one_off"))
    valid_time(payload)
    saved = saved_occurrence(db, user, row, key, create=True)
    if payload.kind != "work" and db.scalar(
        select(m.Assignment.task_id).where(m.Assignment.occurrence_id == saved.id).limit(1)
    ):
        raise HTTPException(409, tr("work_only"))
    saved.overrides = payload.model_dump(mode="json", exclude={"expected_version"})
    touch(db, row)
    return occurrence(db, user, definitions, id, key)


def remove_occurrence(db, user, id, key, payload):
    row = entry(db, user, id)
    version(row, payload.expected_version)
    if row.recurrence is None:
        existing = saved_occurrence(db, user, row, key)
        if existing is None or not existing.overrides:
            raise HTTPException(422, tr("one_off"))
    saved = saved_occurrence(db, user, row, key, create=True)
    saved.cancelled = True
    db.execute(delete(m.Assignment).where(m.Assignment.occurrence_id == saved.id))
    touch(db, row)
    return s.Removed()


def assign(db, user, definitions, id, key, payload):
    row = entry(db, user, id)
    version(row, payload.expected_version)
    saved = saved_occurrence(db, user, row, key, create=True)
    if fields(row, key, saved).kind != "work":
        raise HTTPException(422, tr("work_only"))
    existing = set(
        db.scalars(
            select(m.Assignment.task_id).where(
                m.Assignment.occurrence_id == saved.id, m.Assignment.owner_id == user.id
            )
        )
    )
    wanted = set(payload.task_ids)
    added = wanted - existing
    if added:
        source = resource_service.provider(db, user, definitions, "tasks")
        resources = source.resolve(db, user, list(added))
        if {r.id for r in resources if not r.archived} != added:
            raise HTTPException(404, tr("resource"))
    if wanted != existing:
        db.execute(
            delete(m.Assignment).where(
                m.Assignment.occurrence_id == saved.id, m.Assignment.task_id.not_in(wanted)
            )
        )
        db.add_all(
            [
                m.Assignment(occurrence_id=saved.id, task_id=task_id, owner_id=user.id)
                for task_id in added
            ]
        )
        touch(db, row)
    return occurrence(db, user, definitions, id, key)


def complete(db, user, definitions, id, key, task_id: UUID, payload):
    row = entry(db, user, id)
    version(row, payload.expected_version)
    saved = saved_occurrence(db, user, row, key)
    if saved is None or db.get(m.Assignment, (saved.id, task_id)) is None:
        raise HTTPException(404, tr("resource"))
    source = resource_service.provider(db, user, definitions, "tasks")
    source.complete(db, user, task_id, payload.task_version)
    touch(db, row)
    return occurrence(db, user, definitions, id, key)


def search_tasks(db, user, definitions, q, offset=0, limit=30):
    return resource_service.provider(db, user, definitions, "tasks").search(
        db, user, q, offset, limit
    )


def get_task(db, user, definitions, task_id):
    result = resource_service.provider(db, user, definitions, "tasks").resolve(db, user, [task_id])
    if not result:
        raise HTTPException(404, tr("resource"))
    return result[0]
