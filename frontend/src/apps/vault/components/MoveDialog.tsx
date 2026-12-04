import { useEffect, useState } from "react";
import { useApiAction } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { vaultApi } from "../api";
import { canPlaceFolder } from "../folders";
import { tr } from "../i18n";
import type { Document, Folder } from "../types";
import { FolderBrowser } from "./FolderBrowser";
export type MoveItems =
  | { documents: Document[]; folders?: Folder[]; folder?: never }
  | { folder: Folder; documents?: never; folders?: never };
export function MoveDialog({
  items,
  folders,
  onClose,
  onSaved,
  onFolderCreated,
  onDirty,
  onBusy,
}: {
  items: MoveItems;
  folders: Folder[];
  onClose: () => void;
  onSaved: () => void;
  onFolderCreated: () => void;
  onDirty: (value: boolean) => void;
  onBusy: (value: boolean) => void;
}) {
  const movingFolders = items.folder ? [items.folder] : (items.folders ?? []);
  const [destination, setDestination] = useState<string | null>(
    movingFolders[0]?.parent_id ?? items.documents?.[0]?.folder_id ?? null,
  );
  const [created, setCreated] = useState<Folder[]>([]);
  const [creating, setCreating] = useState(false),
    [name, setName] = useState("");
  const action = useApiAction();
  const available = [
    ...folders,
    ...created.filter((folder) => !folders.some((row) => row.id === folder.id)),
  ];
  const allowed = movingFolders.every((folder) =>
    canPlaceFolder(available, folder, destination),
  );
  const valid =
    allowed &&
    (movingFolders.some((folder) => folder.parent_id !== destination) ||
      items.documents?.some((doc) => doc.folder_id !== destination));
  useEffect(() => {
    onBusy(action.busy);
    return () => onBusy(false);
  }, [action.busy, onBusy]);
  useEffect(() => {
    onDirty(!!name.trim());
    return () => onDirty(false);
  }, [name, onDirty]);
  function close() {
    if (!action.busy && (!name.trim() || window.confirm(tr("unsaved"))))
      onClose();
  }
  return (
    <Dialog
      title={tr(
        items.folder
          ? "move_folder"
          : items.folders?.length
            ? "move_items"
            : "move_title",
      )}
      onClose={close}
      initialFocus="close"
    >
      <div className="vault-form">
        <p className="vault-move-description">
          {items.folder
            ? items.folder.name
            : items.documents.length === 1 && !movingFolders.length
              ? items.documents[0].title
              : tr("selected_count", {
                  count: items.documents.length + movingFolders.length,
                })}
        </p>
        <FolderBrowser
          folders={available}
          value={destination}
          onChange={(id) => {
            setDestination(id);
            setCreating(false);
            setName("");
          }}
          moving={movingFolders}
          disabled={action.busy || !!name.trim()}
        />
        {creating ? (
          <form
            className="vault-inline-create"
            onSubmit={(event) => {
              event.preventDefault();
              void action.run(
                () => vaultApi.folder(name, destination),
                (folder) => {
                  setCreated((rows) => [...rows, folder]);
                  setDestination(folder.id);
                  setName("");
                  setCreating(false);
                  onFolderCreated();
                },
              );
            }}
          >
            <label>
              {tr("folder_name")}
              <input
                autoFocus
                value={name}
                maxLength={80}
                required
                disabled={action.busy}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <div>
              <button
                type="button"
                className="secondary-button"
                disabled={action.busy}
                onClick={() => {
                  setCreating(false);
                  setName("");
                }}
              >
                {tr("cancel")}
              </button>
              <button
                className="primary-button"
                disabled={action.busy || !name.trim()}
              >
                {tr("create_folder")}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="secondary-button vault-new-destination"
            disabled={
              action.busy || !canPlaceFolder(available, undefined, destination)
            }
            onClick={() => setCreating(true)}
          >
            <Icon name="plus" />
            {tr("new_folder_here")}
          </button>
        )}
        <ErrorMessage
          message={action.error || (!allowed ? tr("invalid_destination") : "")}
        />
        <footer className="vault-form-actions">
          <button
            className="secondary-button"
            disabled={action.busy}
            onClick={close}
          >
            {tr("cancel")}
          </button>
          <button
            className="primary-button"
            disabled={action.busy || !valid || creating}
            onClick={() =>
              void action.run(async () => {
                if (items.folder)
                  await vaultApi.folder(
                    items.folder.name,
                    destination,
                    items.folder,
                  );
                else
                  await vaultApi.batch(
                    items.documents.filter(
                      (doc) => doc.folder_id !== destination,
                    ),
                    "move",
                    destination,
                    movingFolders,
                  );
              }, onSaved)
            }
          >
            <Icon name="folder" />
            {tr(action.busy ? "saving" : "move_confirm")}
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
