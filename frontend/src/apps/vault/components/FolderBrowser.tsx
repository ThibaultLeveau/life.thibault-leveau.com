import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../../../shared/ui/Icon";
import { ancestors, canPlaceFolder } from "../folders";
import { tr } from "../i18n";
import type { Folder } from "../types";
import { folderPath } from "./common";

export function FolderBrowser({
  folders,
  value,
  onChange,
  moving,
  creating = false,
  disabled = false,
}: {
  folders: Folder[];
  value: string | null;
  onChange: (id: string | null) => void;
  moving?: Folder | Folder[];
  creating?: boolean;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState("");
  const navigation = useRef<HTMLElement>(null);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current !== value)
      navigation.current
        ?.querySelector<HTMLElement>('[aria-current="location"]')
        ?.focus();
    previous.current = value;
  }, [value]);
  const movingFolders = moving
    ? Array.isArray(moving)
      ? moving
      : [moving]
    : [];
  const children = folders
    .filter(
      (folder) =>
        folder.parent_id === value &&
        !movingFolders.some((row) => row.id === folder.id),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  function go(id: string | null) {
    onChange(id);
    setSearch("");
  }
  return (
    <div className="vault-folder-browser">
      <nav
        ref={navigation}
        className="vault-breadcrumbs"
        aria-label={tr("folder_location")}
      >
        {[{ id: null, name: tr("files") }, ...ancestors(folders, value)].map(
          (folder) => (
            <button
              type="button"
              key={folder.id ?? "root"}
              disabled={disabled}
              aria-current={folder.id === value ? "location" : undefined}
              onClick={() => go(folder.id)}
            >
              <Icon name={folder.id ? "chevron" : "folder"} size={16} />
              <span>{folder.name}</span>
            </button>
          ),
        )}
      </nav>
      <label className="vault-browser-search">
        <Icon name="search" />
        <input
          type="search"
          value={search}
          disabled={disabled}
          aria-label={tr("find_folder")}
          placeholder={tr("find_folder")}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <div className="vault-browser-list" aria-label={tr("folders")}>
        {children
          .filter((folder) =>
            folder.name
              .toLocaleLowerCase()
              .includes(search.toLocaleLowerCase()),
          )
          .map((folder) => {
            const allowed =
              !(movingFolders.length || creating) ||
              (movingFolders.length
                ? movingFolders.every((row) =>
                    canPlaceFolder(folders, row, folder.id),
                  )
                : canPlaceFolder(folders, undefined, folder.id));
            return (
              <button
                type="button"
                key={folder.id}
                disabled={disabled || !allowed}
                title={!allowed ? tr("invalid_destination") : folder.name}
                onClick={() => go(folder.id)}
              >
                <Icon name="folder" />
                <span>{folder.name}</span>
                <Icon name="chevron" size={16} />
              </button>
            );
          })}
        {!children.some((folder) =>
          folder.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
        ) && (
          <p className="muted">
            {tr(search ? "no_matching_folders" : "no_subfolders")}
          </p>
        )}
      </div>
      <p className="vault-destination">
        <Icon name="check" size={16} />
        <span>
          {tr("chosen_location")} <strong>{folderPath(folders, value)}</strong>
        </span>
      </p>
    </div>
  );
}

export function FolderField({
  label,
  folders,
  value,
  onChange,
  moving,
  creating,
  disabled = false,
}: {
  label: string;
  folders: Folder[];
  value: string | null;
  onChange: (id: string | null) => void;
  moving?: Folder | Folder[];
  creating?: boolean;
  disabled?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="vault-folder-field">
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={trigger}
        className="vault-location-button"
        type="button"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={expanded}
        aria-controls={id}
        disabled={disabled}
        onClick={() => setExpanded(!expanded)}
      >
        <Icon name="folder" />
        <span id={`${id}-value`}>{folderPath(folders, value)}</span>
        <Icon name={expanded ? "up" : "chevron"} />
      </button>
      {expanded && (
        <div id={id}>
          <FolderBrowser
            folders={folders}
            value={value}
            onChange={onChange}
            moving={moving}
            creating={creating}
            disabled={disabled}
          />
          <button
            type="button"
            className="secondary-button vault-location-done"
            disabled={disabled}
            onClick={() => {
              setExpanded(false);
              trigger.current?.focus();
            }}
          >
            {tr("choose_location")}
          </button>
        </div>
      )}
    </div>
  );
}
