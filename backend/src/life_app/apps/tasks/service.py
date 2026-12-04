"""Ownership, ordering and atomic task transitions. Routes own the final commit."""

from datetime import date, timedelta
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import delete, func, or_, select

from life_app.apps.tasks import models as m
from life_app.apps.tasks import schemas as s
from life_app.apps.tasks.messages import tr
from life_app.apps.tasks.recurrence import Recurrence, dates, describe, next_due, next_reschedule
from life_app.apps.tasks.scheduling import parse_schedule
from life_app.apps.tasks.search import contains_text
from life_app.core.database import utcnow


def parse_scheduling(payload):
    try:
        Recurrence.valid_timezone(payload.timezone)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    return parse_schedule(payload.text, payload.today, payload.timezone)


def preview_scheduling(payload):
    rule = payload.recurrence
    after = payload.after or rule.start_date
    if payload.next_occurrence:
        day = next_reschedule(rule, after, utcnow(), payload.completed)
        if day is None:
            raise HTTPException(422, tr("no_next_occurrence"))
        upcoming = [day]
    else:
        upcoming = dates(
            rule,
            after,
            inclusive=True,
            limit=payload.limit,
            completed=payload.completed,
            anchor=after if rule.mode == "completion" else None,
        )
    if not upcoming:
        raise HTTPException(
            422, tr("these_settings_produce_no_occurrences_check_the_days_and_end_date")
        )
    return s.SchedulePreviewOutput(
        label=describe(rule),
        dates=upcoming,
        explanation=(
            tr("preview_next_occurrence")
            if payload.next_occurrence
            else tr("preview_completion")
            if rule.mode == "completion"
            else tr("preview_fixed")
        ),
    )


def list_workspaces(db, user, archived=False):
    return db.scalars(
        select(m.Workspace)
        .where(
            m.Workspace.owner_id == user.id,
            m.Workspace.archived_at.is_not(None) if archived else m.Workspace.archived_at.is_(None),
        )
        .order_by(m.Workspace.position, m.Workspace.id)
    ).all()


def task_context(db, user, workspace_id=None, archived=False, offset=0, limit=20):
    """Read paginated workspace metadata, never another owner's data."""
    if workspace_id:
        item = workspace(db, user, workspace_id)
        total = 1
        spaces = [item] if offset == 0 else []
    else:
        query = select(m.Workspace).where(
            m.Workspace.owner_id == user.id,
            m.Workspace.archived_at.is_not(None) if archived else m.Workspace.archived_at.is_(None),
        )
        total = db.scalar(select(func.count()).select_from(query.subquery()))
        spaces = list(
            db.scalars(
                query.order_by(m.Workspace.position, m.Workspace.id).offset(offset).limit(limit)
            )
        )
    ids = [item.id for item in spaces]
    return s.TaskContext(
        workspace_id=workspace_id,
        archived=archived,
        workspaces=spaces,
        sections=list(
            db.scalars(
                select(m.Section)
                .where(m.Section.workspace_id.in_(ids))
                .order_by(m.Section.position, m.Section.id)
            )
        ),
        statuses=list(
            db.scalars(
                select(m.Status)
                .where(m.Status.workspace_id.in_(ids))
                .order_by(m.Status.position, m.Status.id)
            )
        ),
        labels=list(
            db.scalars(
                select(m.Label)
                .where(m.Label.workspace_id.in_(ids))
                .order_by(m.Label.name, m.Label.id)
            )
        ),
        total=total,
        offset=offset,
        limit=limit,
    )


def reorder_workspaces(db, user, payload):
    reorder(
        db,
        db.scalars(select(m.Workspace).where(m.Workspace.owner_id == user.id)).all(),
        payload.ids,
    )


def list_sections(db, user, workspace_id, archived=False):
    workspace(db, user, workspace_id)
    return db.scalars(
        select(m.Section)
        .where(
            m.Section.workspace_id == workspace_id,
            m.Section.archived_at.is_not(None) if archived else m.Section.archived_at.is_(None),
        )
        .order_by(m.Section.position, m.Section.id)
    ).all()


def create_section(db, user, workspace_id, payload):
    workspace(db, user, workspace_id, active=True)
    item = m.Section(
        workspace_id=workspace_id,
        **payload.model_dump(),
        position=next_position(db, m.Section, m.Section.workspace_id == workspace_id),
    )
    db.add(item)
    return item


def reorder_sections(db, user, workspace_id, payload):
    workspace(db, user, workspace_id, active=True)
    reorder(
        db,
        db.scalars(select(m.Section).where(m.Section.workspace_id == workspace_id)).all(),
        payload.ids,
    )


def update_section(db, user, workspace_id, section_id, payload):
    workspace(db, user, workspace_id, active=True)
    item = member(db, m.Section, section_id, workspace_id)
    patch_entity(item, payload)
    return item


def list_statuses(db, user, workspace_id):
    workspace(db, user, workspace_id)
    return db.scalars(
        select(m.Status)
        .where(m.Status.workspace_id == workspace_id)
        .order_by(m.Status.position, m.Status.id)
    ).all()


def create_status(db, user, workspace_id, payload):
    workspace(db, user, workspace_id, active=True)
    item = m.Status(
        workspace_id=workspace_id,
        **payload.model_dump(),
        position=next_position(db, m.Status, m.Status.workspace_id == workspace_id),
    )
    db.add(item)
    return item


def reorder_statuses(db, user, workspace_id, payload):
    workspace(db, user, workspace_id, active=True)
    reorder(
        db,
        db.scalars(select(m.Status).where(m.Status.workspace_id == workspace_id)).all(),
        payload.ids,
    )


def update_status(db, user, workspace_id, status_id, payload):
    workspace(db, user, workspace_id, active=True)
    item = member(db, m.Status, status_id, workspace_id)
    patch_status(db, item, payload)
    return item


def delete_status(db, user, workspace_id, status_id, replacement_id=None):
    workspace(db, user, workspace_id, active=True)
    remove_status(db, member(db, m.Status, status_id, workspace_id), replacement_id)


def list_labels(db, user, workspace_id):
    workspace(db, user, workspace_id)
    return db.scalars(
        select(m.Label)
        .where(m.Label.workspace_id == workspace_id)
        .order_by(m.Label.name, m.Label.id)
    ).all()


def create_label(db, user, workspace_id, payload):
    workspace(db, user, workspace_id, active=True)
    item = m.Label(workspace_id=workspace_id, **payload.model_dump())
    db.add(item)
    return item


def update_label(db, user, workspace_id, label_id, payload):
    workspace(db, user, workspace_id, active=True)
    item = member(db, m.Label, label_id, workspace_id)
    patch_entity(item, payload)
    return item


def delete_label(db, user, workspace_id, label_id):
    workspace(db, user, workspace_id, active=True)
    item = member(db, m.Label, label_id, workspace_id)
    db.execute(delete(m.TaskLabel).where(m.TaskLabel.label_id == item.id))
    view = db.get(m.ViewPreference, workspace_id)
    if view and view.settings.get("label_id") == str(item.id):
        view.settings = {**view.settings, "label_id": None}
    db.delete(item)


def view_settings(db, user, workspace_id):
    workspace(db, user, workspace_id)
    item = db.get(m.ViewPreference, workspace_id)
    return s.ViewSettings.model_validate(item.settings if item else {})


def save_view_settings(db, user, workspace_id, payload):
    workspace(db, user, workspace_id)
    if payload.status_id:
        member(db, m.Status, payload.status_id, workspace_id)
    if payload.label_id:
        member(db, m.Label, payload.label_id, workspace_id)
    item = db.get(m.ViewPreference, workspace_id)
    if item is None:
        item = m.ViewPreference(workspace_id=workspace_id)
        db.add(item)
    item.settings = payload.model_dump(mode="json")
    return payload


def task_events(db, user, task_id, offset=0, limit=100):
    task(db, user, task_id)
    query = select(m.TaskEvent).where(m.TaskEvent.task_id == task_id)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(
        query.order_by(m.TaskEvent.occurred_at, m.TaskEvent.id).offset(offset).limit(limit)
    ).all()
    return s.EventPage(
        items=[s.EventOutput.model_validate(item) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )


def workspace(db, user, workspace_id, *, active=False):
    item = db.scalar(
        select(m.Workspace).where(m.Workspace.id == workspace_id, m.Workspace.owner_id == user.id)
    )
    if item is None:
        raise HTTPException(404, tr("workspace_not_found"))
    if active and item.archived_at:
        raise HTTPException(409, tr("restore_this_workspace_before_editing_it"))
    return item


def member(db, model, item_id, workspace_id):
    item = db.scalar(select(model).where(model.id == item_id, model.workspace_id == workspace_id))
    if item is None:
        raise HTTPException(404, tr("item_not_found_in_this_workspace"))
    return item


def task(db, user, task_id):
    item = db.scalar(
        select(m.Task)
        .join(m.Workspace)
        .where(m.Task.id == task_id, m.Workspace.owner_id == user.id)
    )
    if item is None:
        raise HTTPException(404, tr("task_not_found"))
    return item


def next_position(db, model, condition):
    return (db.scalar(select(func.max(model.position)).where(condition)) or 0) + 1


def reorder(db, items, ids):
    if len(set(ids)) != len(ids) or set(ids) != {item.id for item in items}:
        raise HTTPException(409, tr("the_order_must_contain_each_item_exactly_once"))
    by_id = {item.id: item for item in items}
    for position, item_id in enumerate(ids):
        by_id[item_id].position = position


def patch_entity(item, payload):
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "archived":
            if bool(item.archived_at) != value:
                item.archived_at = utcnow() if value else None
        else:
            setattr(item, field, value)


def create_workspace(db, user, payload):
    if payload.parent_id is not None:
        workspace(db, user, payload.parent_id, active=True)
    item = m.Workspace(
        owner_id=user.id,
        **payload.model_dump(),
        position=next_position(db, m.Workspace, m.Workspace.owner_id == user.id),
    )
    db.add(item)
    db.flush()
    for position, (name, color, complete) in enumerate(
        [
            (tr("status_todo"), "#8b929c", False),
            (tr("status_progress"), "#c79238", False),
            (tr("status_done"), "#4d9470", True),
        ]
    ):
        db.add(
            m.Status(
                workspace_id=item.id,
                name=name,
                color=color,
                position=position,
                is_completed=complete,
            )
        )
    db.add(
        m.ViewPreference(workspace_id=item.id, settings=s.ViewSettings().model_dump(mode="json"))
    )
    return item


def patch_workspace(db, user, item, payload):
    """Validate the tree under the existing owner mutation lock, then apply atomically."""
    fields = payload.model_fields_set
    parent_id = payload.parent_id if "parent_id" in fields else item.parent_id
    if parent_id is not None and ("parent_id" in fields or payload.archived is False):
        parent = workspace(db, user, parent_id, active=True)
        visited = {item.id}
        while parent is not None:
            if parent.id in visited:
                raise HTTPException(409, tr("a_workspace_cannot_be_its_own_ancestor"))
            visited.add(parent.id)
            parent = workspace(db, user, parent.parent_id) if parent.parent_id else None
    if payload.archived is True and db.scalar(
        select(m.Workspace.id)
        .where(m.Workspace.parent_id == item.id, m.Workspace.archived_at.is_(None))
        .limit(1)
    ):
        raise HTTPException(409, tr("archive_or_move_the_active_subspaces_first"))
    patch_entity(item, payload)


def ensure_status_groups(db, workspace_id, excluded_id=None, changed=None):
    statuses = db.scalars(select(m.Status).where(m.Status.workspace_id == workspace_id)).all()
    groups = {
        changed if changed is not None and item.id == excluded_id else item.is_completed
        for item in statuses
        if item.id != excluded_id or changed is not None
    }
    if groups != {True, False}:
        raise HTTPException(409, tr("keep_at_least_one_open_status_and_one_completed_status"))


def patch_status(db, item, payload):
    if payload.is_completed is not None and payload.is_completed != item.is_completed:
        if db.scalar(select(m.Task.id).where(m.Task.status_id == item.id).limit(1)):
            raise HTTPException(409, tr("this_status_is_in_use_create_a_status_and_move_the_tasks"))
        ensure_status_groups(db, item.workspace_id, item.id, payload.is_completed)
    patch_entity(item, payload)


def remove_status(db, item, replacement_id):
    ensure_status_groups(db, item.workspace_id, item.id)
    tasks = db.scalars(select(m.Task).where(m.Task.status_id == item.id)).all()
    replacement = None
    if replacement_id:
        replacement = member(db, m.Status, replacement_id, item.workspace_id)
        if replacement.id == item.id or replacement.is_completed != item.is_completed:
            raise HTTPException(409, tr("choose_another_status_of_the_same_open_or_completed_type"))
    if tasks and replacement is None:
        raise HTTPException(409, tr("a_replacement_status_is_required"))
    for current in tasks:
        previous = context(db, current)
        current.status_id = replacement.id
        touch(current)
        event(db, current, "moved", previous)
    db.flush()
    view = db.get(m.ViewPreference, item.workspace_id)
    if view and view.settings.get("status_id") == str(item.id):
        view.settings = {**view.settings, "status_id": None}
    db.delete(item)


def validate_destination(db, user, workspace_id, section_id, status_id):
    workspace(db, user, workspace_id, active=True)
    if section_id:
        section = member(db, m.Section, section_id, workspace_id)
        if section.archived_at:
            raise HTTPException(409, tr("restore_the_destination_section"))
    return member(db, m.Status, status_id, workspace_id)


def validate_labels(db, workspace_id, label_ids):
    if len(label_ids) != len(set(label_ids)):
        raise HTTPException(422, tr("a_label_cannot_be_repeated"))
    labels = db.scalars(
        select(m.Label).where(m.Label.workspace_id == workspace_id, m.Label.id.in_(label_ids))
    ).all()
    if len(labels) != len(label_ids):
        raise HTTPException(404, tr("label_not_found_in_this_workspace"))
    return labels


def replace_labels(db, item, label_ids):
    validate_labels(db, item.workspace_id, label_ids)
    db.execute(delete(m.TaskLabel).where(m.TaskLabel.task_id == item.id))
    db.add_all(
        [
            m.TaskLabel(task_id=item.id, label_id=label_id, workspace_id=item.workspace_id)
            for label_id in label_ids
        ]
    )


def outputs(db, items):
    labels = {}
    contexts = {}
    if items:
        contexts = {
            row.id: row
            for row in db.execute(
                select(
                    m.Task.id,
                    m.Workspace.name.label("workspace_name"),
                    m.Workspace.archived_at.label("workspace_archived"),
                    m.Section.name.label("section_name"),
                    m.Section.archived_at.label("section_archived"),
                    m.Status.name.label("status_name"),
                )
                .join(m.Workspace, m.Workspace.id == m.Task.workspace_id)
                .outerjoin(m.Section, m.Section.id == m.Task.section_id)
                .join(m.Status, m.Status.id == m.Task.status_id)
                .where(m.Task.id.in_([item.id for item in items]))
            )
        }
    if items:
        for task_id, label_id in db.execute(
            select(m.TaskLabel.task_id, m.TaskLabel.label_id).where(
                m.TaskLabel.task_id.in_([x.id for x in items])
            )
        ):
            labels.setdefault(task_id, []).append(label_id)
    return [
        s.TaskOutput.model_validate(item).model_copy(
            update={
                "label_ids": sorted(labels.get(item.id, []), key=str),
                "workspace_name": contexts[item.id].workspace_name,
                "section_name": contexts[item.id].section_name,
                "status_name": contexts[item.id].status_name,
                "parent_archived": bool(
                    contexts[item.id].workspace_archived or contexts[item.id].section_archived
                ),
            }
        )
        for item in items
    ]


def output(db, item):
    db.flush()
    return outputs(db, [item])[0]


def context(db, item):
    space = db.get(m.Workspace, item.workspace_id)
    section = db.get(m.Section, item.section_id) if item.section_id else None
    status = db.get(m.Status, item.status_id)
    return {
        "workspace_id": str(space.id),
        "workspace_name": space.name,
        "section_id": str(section.id) if section else None,
        "section_name": section.name if section else None,
        "status_id": str(status.id),
        "status_name": status.name,
        "is_completed": status.is_completed,
        "due_date": item.due_date.isoformat() if item.due_date else None,
        "recurrence": item.recurrence,
        "recurrence_completed": item.recurrence_completed,
        "priority": item.priority,
        "completed_at": item.completed_at.isoformat() if item.completed_at else None,
        "version": item.version,
    }


def event(db, item, kind, previous=None, **details):
    current = context(db, item)
    record = m.TaskEvent(
        id=uuid4(),
        task_id=item.id,
        workspace_id=item.workspace_id,
        section_id=item.section_id,
        status_id=item.status_id,
        previous_status_id=previous["status_id"] if previous else None,
        kind=kind,
        was_completed=previous["is_completed"] if previous else False,
        is_completed=current["is_completed"],
        context={"before": previous, "after": current, **details},
    )
    db.add(record)
    if kind == "completed":
        from life_app.apps.tasks.progression import record_completion

        record_completion(db, item, record)
    return record


def touch(item):
    item.version += 1
    item.updated_at = utcnow()


def check_version(item, expected_version):
    if item.version != expected_version:
        raise HTTPException(409, tr("this_task_has_changed_reload_it_before_trying_again"))


def check_active(db, user, item, *, restoring=False):
    workspace(db, user, item.workspace_id, active=True)
    if item.section_id and db.get(m.Section, item.section_id).archived_at:
        raise HTTPException(409, tr("restore_the_section_before_editing_this_task"))
    if item.archived_at and not restoring:
        raise HTTPException(409, tr("restore_the_task_before_editing_it"))


def transition(db, item, target, previous):
    was_completed = previous["is_completed"]
    item.status_id = target.id
    if target.is_completed != was_completed:
        item.completed_at = utcnow() if target.is_completed else None
        if target.is_completed and item.recurrence:
            item.recurrence_completed += 1
        completion = event(db, item, "completed" if target.is_completed else "reopened", previous)
        if target.is_completed and item.recurrence:
            rule = Recurrence.model_validate(item.recurrence)
            due = next_due(rule, item.due_date, item.completed_at, item.recurrence_completed)
            if due is not None:
                resolved = context(db, item)
                open_status = db.get(m.Status, UUID(previous["status_id"]))
                if open_status.workspace_id != item.workspace_id or open_status.is_completed:
                    open_status = db.scalar(
                        select(m.Status)
                        .where(
                            m.Status.workspace_id == item.workspace_id,
                            m.Status.is_completed.is_(False),
                        )
                        .order_by(m.Status.position, m.Status.id)
                        .limit(1)
                    )
                item.status_id = open_status.id
                item.due_date = due
                item.completed_at = None
                event(db, item, "rescheduled", resolved, completion_event_id=str(completion.id))


def apply_schedule(item, values, *, copying=False):
    """Validate the merged patch, keep the anchor on date-only rescheduling."""
    rule_data = values.pop("recurrence", item.recurrence)
    if rule_data is not None:
        rule = Recurrence.model_validate(rule_data)
        rule_data = rule.model_dump(mode="json")
        changed = rule_data != item.recurrence
        due = values.get("due_date", item.due_date)
        if due is None and "due_date" in values:
            raise HTTPException(
                422, tr("a_recurring_task_requires_a_due_date_remove_its_recurrence_too")
            )
        if changed:
            upcoming = dates(rule, rule.start_date, inclusive=True, limit=1)
            if not upcoming:
                raise HTTPException(
                    422, tr("this_rule_produces_no_dates_check_the_days_exclusions_and_end_date")
                )
            if "due_date" not in values:
                due = upcoming[0]
        if due is None:
            raise HTTPException(422, tr("a_recurring_task_requires_a_due_date"))
        # Completion-based intervals can move before the original starting date
        # when the first (future-dated) occurrence is finished early.
        lower_bound = (
            rule.start_date
            if rule.mode == "scheduled"
            or (
                not copying
                and (changed or (not item.recurrence_completed and due != item.due_date))
            )
            else date.min
        )
        if due < lower_bound or (rule.end_date and due > rule.end_date):
            raise HTTPException(
                422, tr("the_due_date_must_fall_between_the_recurrence_start_and_end_dates")
            )
        if due in rule.excluded_dates:
            raise HTTPException(422, tr("this_due_date_is_excluded_from_the_recurrence"))
        values["due_date"] = due
    if rule_data != item.recurrence:
        item.recurrence_completed = 0
    item.recurrence = rule_data
    # Later label queries can autoflush: never expose a recurrence without its date.
    if "due_date" in values:
        item.due_date = values["due_date"]


def create_task(db, user, payload, *, copying=False):
    workspace(db, user, payload.workspace_id, active=True)
    status_id = payload.status_id
    if status_id is None:
        status_id = db.scalar(
            select(m.Status.id)
            .where(m.Status.workspace_id == payload.workspace_id, m.Status.is_completed.is_(False))
            .order_by(m.Status.position, m.Status.id)
            .limit(1)
        )
    target = validate_destination(db, user, payload.workspace_id, payload.section_id, status_id)
    if payload.recurrence and target.is_completed:
        raise HTTPException(
            422, tr("create_the_recurring_task_with_an_open_status_before_completing_its_first")
        )
    validate_labels(db, payload.workspace_id, payload.label_ids)
    values = payload.model_dump(exclude={"label_ids", "status_id", "recurrence"})
    item = m.Task(
        **values,
        recurrence_completed=0,
        status_id=target.id,
        position=next_position(db, m.Task, m.Task.workspace_id == payload.workspace_id),
        completed_at=utcnow() if target.is_completed else None,
    )
    schedule = {
        "recurrence": payload.recurrence.model_dump(mode="json") if payload.recurrence else None
    }
    if payload.due_date is not None:
        schedule["due_date"] = payload.due_date
    apply_schedule(item, schedule, copying=copying)
    if "due_date" in schedule:
        item.due_date = schedule["due_date"]
    db.add(item)
    db.flush()
    replace_labels(db, item, payload.label_ids)
    event(db, item, "created")
    if target.is_completed:
        event(db, item, "completed")
    return item


def import_tasks(db, user, payload):
    """Create the whole batch with the same rules and events as individual tasks.

    The caller owns the transaction; previews and failures roll back every item.
    """
    return outputs(db, [create_task(db, user, item) for item in payload.tasks])


def patch_task(db, user, item, payload):
    check_version(item, payload.expected_version)
    values = payload.model_dump(exclude_unset=True, exclude={"expected_version"})
    restoring = set(values) == {"archived"} and values["archived"] is False
    check_active(db, user, item, restoring=restoring)
    previous = context(db, item)
    section_id = values.pop("section_id", item.section_id)
    status_id = values.pop("status_id", item.status_id)
    destination = validate_destination(db, user, item.workspace_id, section_id, status_id)
    apply_schedule(item, values)
    item.section_id = section_id
    kind = (
        "moved"
        if previous["section_id"] != (str(section_id) if section_id else None)
        or previous["status_id"] != str(status_id)
        else "updated"
    )
    if "label_ids" in values:
        replace_labels(db, item, values.pop("label_ids"))
    if "archived" in values:
        archived = values.pop("archived")
        if bool(item.archived_at) != archived:
            item.archived_at = utcnow() if archived else None
            kind = "archived" if archived else "restored"
    for field, value in values.items():
        setattr(item, field, value)
    touch(item)
    # Completion snapshots the due date/rule actually being resolved, after this edit.
    transition(db, item, destination, context(db, item))
    event(db, item, kind, previous)
    return item


def complete_task(db, user, item, payload, completed):
    check_version(item, payload.expected_version)
    check_active(db, user, item)
    previous = context(db, item)
    if previous["is_completed"] == completed:
        return item
    target = db.scalar(
        select(m.Status)
        .where(m.Status.workspace_id == item.workspace_id, m.Status.is_completed == completed)
        .order_by(m.Status.position, m.Status.id)
        .limit(1)
    )
    if target is None:
        raise HTTPException(409, tr("no_compatible_status"))
    touch(item)
    transition(db, item, target, previous)
    return item


def undo_complete(db, user, item, payload):
    check_version(item, payload.expected_version)
    check_active(db, user, item)
    record = db.scalar(
        select(m.TaskEvent)
        .where(
            m.TaskEvent.task_id == item.id,
            m.TaskEvent.kind == "completed",
        )
        .order_by(m.TaskEvent.occurred_at.desc(), m.TaskEvent.id.desc())
        .limit(1)
    )
    before = record.context.get("before") if record else None
    if (
        not before
        or record.context["after"].get("version") != item.version
        or before["workspace_id"] != str(item.workspace_id)
    ):
        raise HTTPException(
            409, tr("the_task_has_changed_since_completion_undo_is_no_longer_available")
        )
    previous = context(db, item)
    destination = member(db, m.Status, UUID(before["status_id"]), item.workspace_id)
    if destination.is_completed:
        raise HTTPException(409, tr("the_previous_status_no_longer_allows_this_undo_operation"))
    item.status_id = destination.id
    item.completed_at = None
    item.due_date = date.fromisoformat(before["due_date"]) if before["due_date"] else None
    item.recurrence_completed = before["recurrence_completed"]
    touch(item)
    event(db, item, "completion_undone", previous, completion_event_id=str(record.id))
    return item


def move_task(db, user, item, payload):
    check_version(item, payload.expected_version)
    check_active(db, user, item)
    target = validate_destination(
        db, user, payload.workspace_id, payload.section_id, payload.status_id
    )
    if payload.before_id == item.id:
        raise HTTPException(422, tr("a_task_cannot_be_placed_before_itself"))
    before = task(db, user, payload.before_id) if payload.before_id else None
    if before and (
        before.workspace_id != payload.workspace_id
        or before.section_id != payload.section_id
        or before.archived_at
    ):
        raise HTTPException(409, tr("the_target_position_must_belong_to_the_destination_section"))
    previous = context(db, item)
    if item.workspace_id != payload.workspace_id:
        old_labels = db.scalars(
            select(m.Label)
            .join(m.TaskLabel, m.TaskLabel.label_id == m.Label.id)
            .where(m.TaskLabel.task_id == item.id)
        ).all()
        db.execute(delete(m.TaskLabel).where(m.TaskLabel.task_id == item.id))
        destination_labels = []
        for label in old_labels:
            destination = db.scalar(
                select(m.Label).where(
                    m.Label.workspace_id == payload.workspace_id, m.Label.name == label.name
                )
            )
            if destination is None:
                destination = m.Label(
                    workspace_id=payload.workspace_id, name=label.name, color=label.color
                )
                db.add(destination)
                db.flush()
            destination_labels.append(destination.id)
    else:
        destination_labels = None
    item.workspace_id = payload.workspace_id
    item.section_id = payload.section_id
    # All three foreign keys change in one UPDATE, never via an intermediate invalid state.
    item.status_id = target.id
    db.flush()
    if destination_labels is not None:
        replace_labels(db, item, destination_labels)
    ordered = db.scalars(
        select(m.Task)
        .where(m.Task.workspace_id == item.workspace_id, m.Task.id != item.id)
        .order_by(m.Task.position, m.Task.id)
    ).all()
    index = next(
        (i for i, other in enumerate(ordered) if other.id == payload.before_id), len(ordered)
    )
    ordered.insert(index, item)
    for position, other in enumerate(ordered):
        if other.position != position:
            other.position = position
            if other.id != item.id:
                touch(other)
    touch(item)
    transition(db, item, target, previous)
    event(db, item, "moved", previous)
    return item


def duplicate_task(db, user, item, payload):
    check_version(item, payload.expected_version)
    check_active(db, user, item)
    source = output(db, item)
    # A copy starts a new lifecycle, with no resolutions inherited from its source.
    values = source.model_dump(
        include={
            "workspace_id",
            "section_id",
            "title",
            "description",
            "priority",
            "due_date",
            "recurrence",
            "label_ids",
        }
    )
    if not item.completed_at:
        values["status_id"] = item.status_id
    return create_task(db, user, s.TaskCreate(**values), copying=True)


def bulk_tasks(db, user, payload):
    # Validate the entire snapshot before any ordering operation changes other versions.
    items = [task(db, user, reference.id) for reference in payload.tasks]
    for item, reference in zip(items, payload.tasks, strict=True):
        check_version(item, reference.expected_version)
        check_active(db, user, item, restoring=payload.action == "restore")
    spaces = {item.workspace_id for item in items}
    if isinstance(payload, (s.BulkStatus, s.BulkLabels)):
        mapping = payload.status_ids if isinstance(payload, s.BulkStatus) else payload.label_ids
        if set(mapping) != spaces:
            raise HTTPException(422, tr("batch_workspace_choices"))
        for space_id, choice in mapping.items():
            if isinstance(payload, s.BulkStatus):
                member(db, m.Status, choice, space_id)
            else:
                validate_labels(db, space_id, choice)
    next_dates = {}
    if isinstance(payload, s.BulkReschedule) and payload.next_occurrence:
        now = utcnow()
        for item in items:
            if not item.recurrence or not item.due_date or item.completed_at:
                raise HTTPException(422, tr("next_occurrence_requires_open_recurring_task"))
            day = next_reschedule(
                Recurrence.model_validate(item.recurrence),
                item.due_date,
                now,
                item.recurrence_completed,
            )
            if day is None:
                raise HTTPException(422, tr("no_next_occurrence"))
            next_dates[item.id] = day
    result = []
    for item in items:
        if payload.action in {"complete", "reopen"}:
            complete_task(
                db,
                user,
                item,
                s.VersionInput(expected_version=item.version),
                payload.action == "complete",
            )
        elif payload.action == "duplicate":
            result.append(
                duplicate_task(db, user, item, s.VersionInput(expected_version=item.version))
            )
            continue
        elif isinstance(payload, s.BulkMove):
            status_id = item.status_id
            if item.workspace_id != payload.workspace_id:
                workspace(db, user, payload.workspace_id, active=True)
                status_id = db.scalar(
                    select(m.Status.id)
                    .where(
                        m.Status.workspace_id == payload.workspace_id,
                        m.Status.is_completed == bool(item.completed_at),
                    )
                    .order_by(m.Status.position, m.Status.id)
                    .limit(1)
                )
                if status_id is None:
                    raise HTTPException(
                        409, tr("no_compatible_status_in_the_destination_workspace")
                    )
            move_task(
                db,
                user,
                item,
                s.MoveInput(
                    expected_version=item.version,
                    workspace_id=payload.workspace_id,
                    section_id=payload.section_id,
                    status_id=status_id,
                ),
            )
        else:
            if isinstance(payload, s.BulkReschedule):
                changes = {"due_date": next_dates.get(item.id, payload.due_date)}
            elif isinstance(payload, s.BulkPriority):
                changes = {"priority": payload.priority}
            elif isinstance(payload, s.BulkStatus):
                changes = {"status_id": payload.status_ids[item.workspace_id]}
            elif isinstance(payload, s.BulkLabels):
                current = output(db, item).label_ids
                chosen = payload.label_ids[item.workspace_id]
                labels = (
                    list(dict.fromkeys([*current, *chosen]))
                    if payload.operation == "add"
                    else [label for label in current if label not in chosen]
                )
                if len(labels) > 100:
                    raise HTTPException(422, tr("batch_label_limit"))
                changes = {"label_ids": labels}
            else:
                changes = {"archived": payload.action == "archive"}
            patch_task(db, user, item, s.TaskPatch(expected_version=item.version, **changes))
        result.append(item)
    db.flush()
    return outputs(db, result)


def list_tasks(
    db,
    user,
    *,
    ids=(),
    include_archived=False,
    workspace_id=None,
    section_id=None,
    status_id=None,
    priority=None,
    label_id=None,
    search="",
    completed=None,
    archived=False,
    due="all",
    today=None,
    due_start=None,
    due_end=None,
    include_overdue=False,
    sort="manual",
    offset=0,
    limit=100,
):
    if (due_start is None) != (due_end is None) or (
        due_start is not None and due_end is not None and due_start > due_end
    ):
        raise HTTPException(422, tr("task_period_invalid"))
    query = (
        select(m.Task)
        .join(m.Workspace)
        .outerjoin(m.Section, m.Section.id == m.Task.section_id)
        .where(m.Workspace.owner_id == user.id)
    )
    effective_archive = or_(
        m.Task.archived_at.is_not(None),
        m.Workspace.archived_at.is_not(None),
        m.Section.archived_at.is_not(None),
    )
    if not include_archived:
        query = query.where(effective_archive if archived else ~effective_archive)
    if ids:
        query = query.where(m.Task.id.in_(ids))
    for field, value in [
        (m.Task.workspace_id, workspace_id),
        (m.Task.section_id, section_id),
        (m.Task.status_id, status_id),
        (m.Task.priority, priority),
    ]:
        if value is not None:
            query = query.where(field == value)
    if label_id:
        query = query.where(
            m.Task.id.in_(select(m.TaskLabel.task_id).where(m.TaskLabel.label_id == label_id))
        )
    if search:
        query = query.where(
            or_(
                contains_text(m.Task.title, search),
                contains_text(m.Task.description, search),
            )
        )
    if completed is not None:
        query = query.where(
            m.Task.completed_at.is_not(None) if completed else m.Task.completed_at.is_(None)
        )
    today = today or date.today()
    if due_start is not None and due_end is not None:
        period = m.Task.due_date.between(due_start, due_end)
        if include_overdue:
            period = or_(period, (m.Task.due_date < today) & m.Task.completed_at.is_(None))
        query = query.where(period)
    if due == "overdue":
        query = query.where(m.Task.due_date < today, m.Task.completed_at.is_(None))
    elif due == "today":
        query = query.where(m.Task.due_date == today)
    elif due == "upcoming":
        query = query.where(m.Task.due_date > today)
    elif due == "none":
        query = query.where(m.Task.due_date.is_(None))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    order = {
        "manual": m.Task.position,
        "priority": m.Task.priority,
        "due_date": m.Task.due_date.asc().nulls_last(),
    }[sort]
    items = db.scalars(
        query.order_by(order, m.Task.position, m.Task.id).offset(offset).limit(limit)
    ).all()
    return s.TaskPage(
        items=outputs(db, items),
        total=total,
        offset=offset,
        limit=limit,
        query=s.TaskQuery(
            ids=list(ids),
            include_archived=include_archived,
            workspace_id=workspace_id,
            section_id=section_id,
            status_id=status_id,
            priority=priority,
            label_id=label_id,
            search=search,
            completed=completed,
            archived=archived,
            due=due,
            today=today,
            due_start=due_start,
            due_end=due_end,
            include_overdue=include_overdue,
            sort=sort,
        ),
    )


def agenda_settings(db, user):
    item = db.get(m.AgendaPreference, user.id)
    return s.AgendaSettings.model_validate(item.settings if item else {})


def save_agenda_settings(db, user, payload):
    if payload.workspace_id:
        workspace(db, user, payload.workspace_id)
    if payload.label_id:
        label = db.get(m.Label, payload.label_id)
        if label is None:
            raise HTTPException(404, tr("label_not_found"))
        workspace(db, user, label.workspace_id)
        if payload.workspace_id and label.workspace_id != payload.workspace_id:
            raise HTTPException(422, tr("batch_workspace_choices"))
    item = db.get(m.AgendaPreference, user.id)
    if item is None:
        item = m.AgendaPreference(user_id=user.id)
        db.add(item)
    item.settings = payload.model_dump(mode="json")


def agenda_tasks(db, user, today, offset, limit):
    settings = agenda_settings(db, user)
    days = settings.custom_days if settings.period == "custom" else 7
    try:
        start = today + timedelta(days=1 if settings.period == "tomorrow" else 0)
        end = start + timedelta(days=days - 1 if settings.period in {"week", "custom"} else 0)
    except OverflowError as error:
        raise HTTPException(422, tr("the_period_exceeds_the_supported_calendar_dates")) from error
    page = list_tasks(
        db,
        user,
        today=today,
        due_start=start,
        due_end=end,
        include_overdue=settings.include_overdue,
        search=settings.search,
        workspace_id=settings.workspace_id,
        priority=settings.priority,
        label_id=settings.label_id,
        completed=None if settings.show_completed else False,
        sort="due_date",
        offset=offset,
        limit=limit,
    )
    return s.AgendaPage(**page.model_dump(), today=today, start_date=start, end_date=end)
