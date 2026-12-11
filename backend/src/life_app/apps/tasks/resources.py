"""Tasks remain the sole authority for the linked resource's lifecycle."""

from life_app.apps.tasks import schemas as s
from life_app.apps.tasks import service as svc
from life_app.platform.integrations.resources import Resource, ResourcePage


def resource(item):
    return Resource(
        id=item.id,
        title=item.title,
        context=item.workspace_name,
        completed=item.completed_at is not None,
        archived=item.archived_at is not None or item.parent_archived,
        version=item.version,
        href=f"/tasks?space={item.workspace_id}&task={item.id}",
        completion_advances=item.recurrence is not None,
    )


class TasksResources:
    def search(self, db, user, q, offset, limit):
        page = svc.list_tasks(db, user, search=q, offset=offset, limit=limit)
        return ResourcePage(
            items=[resource(item) for item in page.items],
            total=page.total,
            offset=offset,
            limit=limit,
        )

    def resolve(self, db, user, ids):
        if not ids:
            return []
        return [
            resource(item)
            for item in svc.list_tasks(
                db, user, ids=ids, include_archived=True, limit=len(ids)
            ).items
        ]

    def complete(self, db, user, id, expected_version):
        item = svc.complete_task(
            db,
            user,
            svc.task(db, user, id),
            s.VersionInput(expected_version=expected_version),
            True,
        )
        db.flush()
        return resource(svc.output(db, item))
