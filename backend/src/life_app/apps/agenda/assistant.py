"""Explicit, confirmed operations, never an automatic scheduling agent."""

from datetime import date
from typing import Annotated
from uuid import UUID

from pydantic import Field

from life_app.apps.agenda import schemas as s
from life_app.apps.agenda import service as svc
from life_app.platform.assistant.definition import ActionDefinition, ActionProvider, arguments
from life_app.platform.integrations.resources import Resource, ResourcePage


def action(name, fields, handler, method, path, output, labels, description, precondition=None):
    return ActionDefinition(
        name=name,
        description=description,
        input_model=arguments("Agenda_" + name, **fields),
        handler=handler,
        method=method,
        path="/agenda" + path,
        output_model=output,
        mutating=method != "GET",
        confirmation=method != "GET",
        labels=labels,
        precondition=precondition,
    )


ID = {"id": (UUID, ...)}
KEY = {**ID, "key": (s.CalendarDate, ...)}
provider = ActionProvider(
    actions=(
        action(
            "list_occurrences",
            {"since": (date, ...), "until": (date, ...)},
            lambda c, a: svc.listing(c.db, c.user, c.definitions, a.since, a.until),
            "GET",
            "/occurrences",
            s.Calendar,
            ("Consulter l’agenda", "View calendar"),
            "Read 1–62 local days of appointments and work blocks with current task states.",
        ),
        action(
            "create_entry",
            {"payload": (s.CreateEntry, ...)},
            lambda c, a: svc.create(c.db, c.user, c.definitions, a.payload),
            "POST",
            "/entries",
            s.Entry,
            ("Créer une entrée", "Create entry"),
            "Create a requested entry. Requires preview. Never plan automatically.",
            lambda c, a: str(a.payload.id),
        ),
        action(
            "get_entry",
            ID,
            lambda c, a: svc.entry_output(svc.entry(c.db, c.user, a.id)),
            "GET",
            "/entries/{id}",
            s.Entry,
            ("Lire la série", "Read series"),
            "Read the current series fields and optimistic version before editing.",
        ),
        action(
            "update_entry",
            {**ID, "payload": (s.UpdateEntry, ...)},
            lambda c, a: svc.update(c.db, c.user, a.id, a.payload),
            "PUT",
            "/entries/{id}",
            s.Entry,
            ("Modifier la série", "Edit series"),
            "Edit the entire series. Preserve links. Requires explicit scope and preview.",
        ),
        action(
            "delete_entry",
            {**ID, "payload": (s.VersionInput, ...)},
            lambda c, a: svc.remove(c.db, c.user, a.id, a.payload),
            "DELETE",
            "/entries/{id}",
            s.Removed,
            ("Supprimer la série", "Delete series"),
            "Delete the entire series and its links, never tasks. Requires preview.",
        ),
        action(
            "get_occurrence",
            KEY,
            lambda c, a: svc.occurrence(c.db, c.user, c.definitions, a.id, a.key),
            "GET",
            "/entries/{id}/occurrences/{key}",
            s.Occurrence,
            ("Lire une occurrence", "Read occurrence"),
            "Read a specific occurrence and its current assignments.",
        ),
        action(
            "update_occurrence",
            {**KEY, "payload": (s.UpdateOccurrence, ...)},
            lambda c, a: svc.update_occurrence(c.db, c.user, c.definitions, a.id, a.key, a.payload),
            "PUT",
            "/entries/{id}/occurrences/{key}",
            s.Occurrence,
            ("Modifier cette occurrence", "Edit this occurrence"),
            "Edit one occurrence, keeping its key and assignments. Requires preview.",
        ),
        action(
            "delete_occurrence",
            {**KEY, "payload": (s.VersionInput, ...)},
            lambda c, a: svc.remove_occurrence(c.db, c.user, a.id, a.key, a.payload),
            "DELETE",
            "/entries/{id}/occurrences/{key}",
            s.Removed,
            ("Supprimer cette occurrence", "Delete this occurrence"),
            "Cancel only this occurrence; never delete assigned tasks. Requires preview.",
        ),
        action(
            "assign_tasks",
            {**KEY, "payload": (s.AssignmentInput, ...)},
            lambda c, a: svc.assign(c.db, c.user, c.definitions, a.id, a.key, a.payload),
            "PUT",
            "/entries/{id}/occurrences/{key}/assignments",
            s.Occurrence,
            ("Assigner des tâches", "Assign tasks"),
            "Replace links for one work-block occurrence only. Requires preview.",
        ),
        action(
            "complete_task",
            {**KEY, "task_id": (UUID, ...), "payload": (s.CompleteInput, ...)},
            lambda c, a: svc.complete(
                c.db, c.user, c.definitions, a.id, a.key, a.task_id, a.payload
            ),
            "POST",
            "/entries/{id}/occurrences/{key}/assignments/{task_id}/complete",
            s.Occurrence,
            ("Terminer une tâche assignée", "Complete assigned task"),
            "Complete a linked task via its lifecycle. Recurrences advance. Requires preview.",
        ),
        action(
            "search_tasks",
            {
                "q": (Annotated[str, Field(max_length=200)], ""),
                "offset": (Annotated[int, Field(ge=0, le=100000)], 0),
                "limit": (Annotated[int, Field(ge=1, le=100)], 30),
            },
            lambda c, a: svc.search_tasks(c.db, c.user, c.definitions, a.q, a.offset, a.limit),
            "GET",
            "/task-options",
            ResourcePage,
            ("Rechercher des tâches", "Search tasks"),
            "Search existing unarchived tasks owned by the user. Requires Tasks enabled.",
        ),
        action(
            "get_task",
            {"task_id": (UUID, ...)},
            lambda c, a: svc.get_task(c.db, c.user, c.definitions, a.task_id),
            "GET",
            "/task-options/{task_id}",
            Resource,
            ("Lire une tâche", "Read task"),
            "Read a current task reference owned by the user. Requires Tasks enabled.",
        ),
    )
)
