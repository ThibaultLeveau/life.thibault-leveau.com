"""Metadata operations share the API service; binary transfers stay direct-user only."""

from uuid import UUID

from life_app.apps.vault import schemas as s
from life_app.apps.vault import service as svc
from life_app.platform.assistant.definition import ActionDefinition, ActionProvider, arguments


def metadata(context, args):
    # File contents are untrusted external input; do not inject them into the model.
    return s.DocumentOutput.model_validate(
        svc.detail(context.db, context.user, args.id).model_dump(
            exclude={"text", "revisions", "events"}
        )
    )


provider = ActionProvider(
    actions=(
        ActionDefinition(
            name="overview",
            description="Read document vault folders, tags, storage and counts. No file contents.",
            input_model=arguments("VaultOverview"),
            handler=lambda c, a: svc.overview(c.db, c.user),
            method="GET",
            path="/vault/overview",
            output_model=s.Overview,
            labels=("Consulter le coffre", "View document vault"),
        ),
        ActionDefinition(
            name="search",
            description=(
                "Search the private document vault; results contain metadata, not "
                "extracted file contents."
            ),
            input_model=arguments("VaultSearch", query=(s.Search, ...)),
            handler=lambda c, a: svc.search(c.db, c.user, a.query),
            method="GET",
            path="/vault/documents",
            output_model=s.Results,
            labels=("Rechercher des documents", "Search documents"),
        ),
        ActionDefinition(
            name="document",
            description="Read document metadata without original bytes or extracted text.",
            input_model=arguments("VaultDocument", id=(UUID, ...)),
            handler=metadata,
            method="GET",
            path="/vault/documents/{id}",
            output_model=s.DocumentOutput,
            labels=("Consulter un document", "View a document"),
        ),
        ActionDefinition(
            name="update",
            description="Update document metadata at its expected version. Preview required.",
            input_model=arguments("VaultUpdate", id=(UUID, ...), payload=(s.DocumentEdit, ...)),
            handler=lambda c, a: s.DocumentOutput.model_validate(
                svc.update(c.db, c.user, a.id, a.payload).model_dump(
                    exclude={"text", "revisions", "events"}
                )
            ),
            method="PUT",
            path="/vault/documents/{id}",
            output_model=s.DocumentOutput,
            mutating=True,
            confirmation=True,
            labels=("Organiser un document", "Organize a document"),
        ),
        ActionDefinition(
            name="batch",
            description=(
                "Move, favorite, trash, restore or permanently delete versioned "
                "documents. Permanent deletion requires documents already in trash. "
                "Preview required."
            ),
            input_model=arguments("VaultBatch", payload=(s.Batch, ...)),
            handler=lambda c, a: svc.batch(c.db, c.user, a.payload),
            method="POST",
            path="/vault/documents/batch",
            output_model=s.BatchResult,
            mutating=True,
            confirmation=True,
            labels=("Organiser des documents", "Organize documents"),
        ),
        ActionDefinition(
            name="create_folder",
            precondition=lambda c, a: str(
                [(str(f.id), f.version) for f in svc.folders(c.db, c.user)]
            ),
            description="Create a document folder with a unique sibling name. Preview required.",
            input_model=arguments("VaultCreateFolder", payload=(s.FolderInput, ...)),
            handler=lambda c, a: svc.save_folder(c.db, c.user, a.payload),
            method="POST",
            path="/vault/folders",
            output_model=s.FolderOutput,
            mutating=True,
            confirmation=True,
            labels=("Créer un dossier", "Create a folder"),
        ),
        ActionDefinition(
            name="update_folder",
            description=(
                "Rename or move a document folder at its expected version. Preview required."
            ),
            input_model=arguments("VaultUpdateFolder", id=(UUID, ...), payload=(s.FolderEdit, ...)),
            handler=lambda c, a: svc.save_folder(c.db, c.user, a.payload, a.id),
            method="PUT",
            path="/vault/folders/{id}",
            output_model=s.FolderOutput,
            mutating=True,
            confirmation=True,
            labels=("Modifier un dossier", "Update a folder"),
        ),
        ActionDefinition(
            name="delete_folder",
            description=(
                "Delete an empty folder at its expected version. Documents in trash "
                "also prevent deletion. Preview required."
            ),
            input_model=arguments(
                "VaultDeleteFolder", id=(UUID, ...), expected_version=(s.Version, ...)
            ),
            handler=lambda c, a: svc.delete_folder(c.db, c.user, a.id, a.expected_version),
            method="DELETE",
            path="/vault/folders/{id}",
            output_model=None,
            mutating=True,
            confirmation=True,
            labels=("Supprimer un dossier", "Delete a folder"),
        ),
        ActionDefinition(
            name="preferences",
            precondition=lambda c, a: svc.overview(c.db, c.user).preferences.view,
            description="Set the document vault display preference. Preview required.",
            input_model=arguments("VaultPreferences", payload=(s.Preferences, ...)),
            handler=lambda c, a: svc.preferences(c.db, c.user, a.payload),
            method="PUT",
            path="/vault/preferences",
            output_model=s.Preferences,
            mutating=True,
            confirmation=True,
            labels=("Régler l’affichage du coffre", "Set vault display"),
        ),
    )
)
