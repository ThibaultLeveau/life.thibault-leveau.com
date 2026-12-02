export interface Folder {
  id: string;
  name: string;
  parent_id: string | null;
  version: number;
  count: number;
}
export interface Revision {
  id: string;
  number: number;
  filename: string;
  media_type: string;
  size: number;
  sha256: string;
  text_status: "indexed" | "partial" | "empty" | "encrypted" | "unavailable";
  previewable: boolean;
  created_at: string;
}
export interface Document {
  id: string;
  title: string;
  notes: string;
  tags: string[];
  folder_id: string | null;
  favorite: boolean;
  document_date: string | null;
  expires_on: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  current: Revision;
}
export interface Detail extends Document {
  text: string;
  revisions: Revision[];
  events: { id: string; kind: string; version: number; created_at: string }[];
}
export interface DocumentEdit {
  expected_version: number;
  title: string;
  notes: string;
  tags: string[];
  folder_id: string | null;
  favorite: boolean;
  document_date: string | null;
  expires_on: string | null;
}
export interface Overview {
  folders: Folder[];
  tags: string[];
  documents: number;
  favorites: number;
  unfiled: number;
  expiring: number;
  trash: number;
  used_bytes: number;
  quota_bytes: number;
  max_file_bytes: number;
  max_revisions: number;
  formats: string[];
  preferences: { view: "list" | "grid" };
}
export type View =
  | "all"
  | "recent"
  | "favorites"
  | "unfiled"
  | "expiring"
  | "trash";
export type Kind = "all" | "pdf" | "image" | "office" | "text";
export type Sort = "updated" | "created" | "name" | "size" | "expiry";
export type BatchAction =
  | "move"
  | "favorite"
  | "unfavorite"
  | "trash"
  | "restore"
  | "delete";
export interface Results {
  items: Document[];
  total: number;
  offset: number;
  limit: number;
}
