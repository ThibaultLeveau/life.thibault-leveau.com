import type { Folder } from "./types";

export function ancestors(folders: Folder[], id: string | null): Folder[] {
  const path: Folder[] = [];
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const folder = folders.find((item) => item.id === id);
    if (!folder) break;
    path.unshift(folder);
    id = folder.parent_id;
  }
  return path;
}

export function canPlaceFolder(
  folders: Folder[],
  moving: Folder | undefined,
  target: string | null,
) {
  const path = ancestors(folders, target);
  if (moving && path.some((folder) => folder.id === moving.id)) return false;
  const height = (id: string): number =>
    1 +
    Math.max(
      0,
      ...folders
        .filter((folder) => folder.parent_id === id)
        .map((folder) => height(folder.id)),
    );
  return path.length + (moving ? height(moving.id) : 1) <= 8;
}
