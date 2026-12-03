import { useEffect, useState } from "react";
import { useApiAction } from "../../../platform/useApiResource";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { vaultApi } from "../api";
import { tr } from "../i18n";
import { canPlaceFolder } from "../folders";
import type { Folder } from "../types";
import { FolderField } from "./FolderBrowser";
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
    [parent, setParent] = useState(
      (folder ? folder.parent_id : parentId) ?? "",
    );
  const action = useApiAction();
  const validParent = canPlaceFolder(folders, folder, parent || null);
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
            disabled={action.busy}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
          />
        </label>
        <FolderField
          label={tr("folder_parent")}
          folders={folders}
          value={parent || null}
          onChange={(id) => setParent(id ?? "")}
          moving={folder}
          creating={!folder}
          disabled={action.busy}
        />
        <ErrorMessage
          message={
            action.error || (!validParent ? tr("invalid_destination") : "")
          }
        />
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
            disabled={action.busy || !name.trim() || !validParent}
          >
            {tr(action.busy ? "saving" : "save")}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
