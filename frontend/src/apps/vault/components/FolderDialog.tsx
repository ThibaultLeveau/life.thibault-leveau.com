import { useEffect, useState } from "react";
import { useApiAction } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { vaultApi } from "../api";
import { tr } from "../i18n";
import type { Folder } from "../types";
import { FolderOptions } from "./common";
export function FolderDialog({
  folder,
  folders,
  parentId,
  onClose,
  onSaved,
  onDirty,
  onBusy,
}: {
  folder?: Folder;
  folders: Folder[];
  parentId: string | null;
  onClose: () => void;
  onSaved: () => void;
  onDirty: (value: boolean) => void;
  onBusy: (value: boolean) => void;
}) {
  const [name, setName] = useState(folder?.name ?? ""),
    [parent, setParent] = useState((folder ? folder.parent_id : parentId) ?? "");
  const action = useApiAction();
  const dirty =
    name !== (folder?.name ?? "") ||
    parent !== ((folder ? folder.parent_id : parentId) ?? "");
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    onBusy(action.busy);
    return () => onBusy(false);
  }, [action.busy, onBusy]);
  const close = () => {
    if (!action.busy && (!dirty || window.confirm(tr("unsaved")))) onClose();
  };
  return (
    <Dialog title={tr(folder ? "edit_folder" : "new_folder")} onClose={close}>
      <form
        className="vault-form"
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(
            () => vaultApi.folder(name, parent || null, folder),
            onSaved,
          );
        }}
      >
        <label>
          {tr("folder_name")}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
          />
        </label>
        <label>
          {tr("folder_parent")}
          <select value={parent} onChange={(e) => setParent(e.target.value)}>
            <FolderOptions folders={folders} exclude={folder?.id} />
          </select>
        </label>
        <ErrorMessage message={action.error} />
        <footer className="vault-form-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={action.busy}
            onClick={close}
          >
            {tr("cancel")}
          </button>
          <button
            className="primary-button"
            disabled={action.busy || !name.trim()}
          >
            {tr(action.busy ? "saving" : "save")}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
