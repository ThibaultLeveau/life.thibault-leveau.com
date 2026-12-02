"""Notes capabilities reuse the same services; every mutation requires a preview."""

from typing import Annotated
from uuid import UUID

from pydantic import Field

from life_app.apps.notes import markdown, templates
from life_app.apps.notes import schemas as s
from life_app.apps.notes import service as svc
from life_app.platform.assistant.definition import ActionDefinition, ActionProvider, arguments

Offset = Annotated[int, Field(ge=0, le=100_000)]
Limit = Annotated[int, Field(ge=1, le=100)]
Query = Annotated[str, Field(max_length=200)]


def action(name, description, fields, handler, method, path, output, labels, precondition=None):
    return ActionDefinition(
        name=name,
        description=description,
        input_model=arguments("Notes_" + name, **fields),
        handler=handler,
        method=method,
        path="/notes" + path,
        output_model=output,
        mutating=method != "GET",
        confirmation=method != "GET",
        labels=labels,
        precondition=precondition,
    )


provider = ActionProvider(
    actions=(
        action(
            "list_templates",
            "Read localized starter templates for writing, journals and project notes.",
            {},
            lambda c, a: templates.catalogue(),
            "GET",
            "/templates",
            list[s.Template],
            ("Consulter les modèles", "View templates"),
        ),
        action(
            "get_state",
            (
                "List private Notes pages, hierarchy, tags and preferences. Conten"
                "t is an excerpt; use get_page to read the full document."
            ),
            {},
            lambda c, a: svc.state(c.db, c.user),
            "GET",
            "/state",
            s.State,
            ("Consulter les notes", "View notes"),
        ),
        action(
            "search",
            (
                "Search titles, text and tags of owned notes. Archived pages are e"
                "xcluded unless explicitly requested."
            ),
            {
                "q": (Query, ""),
                "offset": (Offset, 0),
                "limit": (Limit, 50),
                "include_archived": (bool, False),
            },
            lambda c, a: svc.search(c.db, c.user, a.q, a.offset, a.limit, a.include_archived),
            "GET",
            "/search",
            s.SearchResult,
            ("Rechercher des notes", "Search notes"),
        ),
        action(
            "get_page",
            (
                "Read a private page with its full validated document, backlinks a"
                "nd optimistic version."
            ),
            {"id": (UUID, ...)},
            lambda c, a: svc.get_page(c.db, c.user, a.id),
            "GET",
            "/pages/{id}",
            s.PageOutput,
            ("Lire une page", "Read a page"),
        ),
        action(
            "create_page",
            (
                "Create a private page with a unique creation ID. Use the supporte"
                "d document schema, never HTML. Requires preview."
            ),
            {"payload": (s.CreatePage, ...)},
            lambda c, a: svc.create_page(c.db, c.user, a.payload),
            "POST",
            "/pages",
            s.PageOutput,
            ("Créer une page", "Create a page"),
            lambda c, a: str(svc.workspace_version(c.db, c.user)),
        ),
        action(
            "save_page",
            (
                "Save all page fields at the expected version. Read current conten"
                "ts first; do not overwrite or invent user writing. Requires previ"
                "ew."
            ),
            {"id": (UUID, ...), "payload": (s.SavePage, ...)},
            lambda c, a: svc.save_page(c.db, c.user, a.id, a.payload),
            "PUT",
            "/pages/{id}",
            s.PageOutput,
            ("Modifier une page", "Edit a page"),
        ),
        action(
            "archive_page",
            (
                "Archive or restore a page at its expected version. Archiving hide"
                "s its entire subtree without deleting descendants or history. Res"
                "tore parents first."
            ),
            {"id": (UUID, ...), "payload": (s.ArchiveInput, ...)},
            lambda c, a: svc.archive_page(c.db, c.user, a.id, a.payload),
            "PUT",
            "/pages/{id}/archive",
            s.PageOutput,
            ("Archiver ou restaurer", "Archive or restore"),
        ),
        action(
            "move_page",
            (
                "Move or reorder a page with its descendants, preserving data. Par"
                "ent must be active and not a descendant. before_id specifies a si"
                "bling; null appends."
            ),
            {"id": (UUID, ...), "payload": (s.MoveInput, ...)},
            lambda c, a: svc.move_page(c.db, c.user, a.id, a.payload),
            "PUT",
            "/pages/{id}/location",
            s.PageOutput,
            ("Déplacer une page", "Move a page"),
        ),
        action(
            "duplicate_page",
            (
                "Duplicate a page and optionally its subtree at the expected page "
                "and workspace versions. Copies are unlocked and are not templates"
                " or favorites."
            ),
            {"id": (UUID, ...), "payload": (s.DuplicateInput, ...)},
            lambda c, a: svc.duplicate_page(c.db, c.user, a.id, a.payload),
            "POST",
            "/pages/{id}/duplicate",
            s.PageOutput,
            ("Dupliquer une page", "Duplicate a page"),
        ),
        action(
            "list_revisions",
            "Read paginated preserved revisions of a page, newest first.",
            {"id": (UUID, ...), "offset": (Offset, 0), "limit": (Limit, 50)},
            lambda c, a: svc.revisions(c.db, c.user, a.id, a.offset, a.limit),
            "GET",
            "/pages/{id}/revisions",
            list[s.RevisionSummary],
            ("Consulter l'historique", "View history"),
        ),
        action(
            "get_revision",
            "Read an immutable historical page snapshot.",
            {"id": (UUID, ...), "revision_id": (UUID, ...)},
            lambda c, a: svc.get_revision(c.db, c.user, a.id, a.revision_id),
            "GET",
            "/pages/{id}/revisions/{revision_id}",
            s.RevisionOutput,
            ("Lire une version", "Read a revision"),
        ),
        action(
            "restore_revision",
            (
                "Restore historical writing as a new revision, preserving previous"
                " history. Does not move the page or change its archive state."
            ),
            {"id": (UUID, ...), "revision_id": (UUID, ...), "payload": (s.VersionInput, ...)},
            lambda c, a: svc.restore_revision(c.db, c.user, a.id, a.revision_id, a.payload),
            "POST",
            "/pages/{id}/revisions/{revision_id}/restore",
            s.PageOutput,
            ("Restaurer une version", "Restore a revision"),
        ),
        action(
            "save_preferences",
            (
                "Save Notes default typography, width and navigation sorting at th"
                "e expected workspace version."
            ),
            {"payload": (s.SavePreferences, ...)},
            lambda c, a: svc.save_preferences(c.db, c.user, a.payload),
            "PUT",
            "/preferences",
            s.State,
            ("Régler Notes", "Configure Notes"),
        ),
        action(
            "import_markdown",
            (
                "Import Markdown as a new private note. No HTML execution or remot"
                "e image downloads. Original external images become links."
            ),
            {"payload": (s.ImportInput, ...)},
            lambda c, a: markdown.import_page(c.db, c.user, a.payload),
            "POST",
            "/import",
            s.PageOutput,
            ("Importer du Markdown", "Import Markdown"),
            lambda c, a: str(svc.workspace_version(c.db, c.user)),
        ),
        action(
            "export_page",
            (
                "Read a page as Markdown and a full JSON document. Markdown simpli"
                "fies styles, toggles and merged tables; private image links requi"
                "re an authenticated account."
            ),
            {"id": (UUID, ...)},
            lambda c, a: markdown.export_page(c.db, c.user, a.id),
            "GET",
            "/pages/{id}/export",
            s.ExportOutput,
            ("Exporter une page", "Export a page"),
        ),
    )
)
