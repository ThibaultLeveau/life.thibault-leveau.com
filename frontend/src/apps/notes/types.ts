import type { JSONContent } from "@tiptap/react";
export type Document = JSONContent;
export interface KanbanCard {
  id: string;
  text: string;
}
export interface KanbanColumn {
  id: string;
  title: string;
  cards: KanbanCard[];
}
export type Font = "sans" | "serif" | "mono";
export type Cover = "none" | "sage" | "ocean" | "clay" | "lavender" | "ink";
export interface PageFields {
  title: string;
  icon: string;
  cover: Cover;
  content: Document;
  tags: string[];
  favorite: boolean;
  is_template: boolean;
  locked: boolean;
  font: Font;
  full_width: boolean;
}
export interface PageSummary {
  id: string;
  parent_id: string | null;
  title: string;
  icon: string;
  cover: Cover;
  tags: string[];
  favorite: boolean;
  is_template: boolean;
  locked: boolean;
  position: number;
  version: number;
  archived_at: string | null;
  effective_archived: boolean;
  created_at: string;
  updated_at: string;
  excerpt: string;
  word_count: number;
}
export interface NotePage extends PageFields {
  id: string;
  parent_id: string | null;
  position: number;
  version: number;
  workspace_version: number;
  archived_at: string | null;
  effective_archived: boolean;
  created_at: string;
  updated_at: string;
  backlinks: PageSummary[];
}
export interface Preferences {
  font: Font;
  full_width: boolean;
  sort: "manual" | "updated" | "title";
}
export interface NotesState {
  version: number;
  pages: PageSummary[];
  preferences: Preferences;
  image_bytes: number;
}
export interface Revision {
  id: string;
  version: number;
  title: string;
  reason: string;
  created_at: string;
}
export interface Template {
  id: string;
  title: string;
  description: string;
  icon: string;
  content: Document;
}
export const emptyDocument: Document = {
  type: "doc",
  content: [{ type: "paragraph" }],
};
export const defaultFields = (): PageFields => ({
  title: "",
  icon: "",
  cover: "none",
  content: structuredClone(emptyDocument),
  tags: [],
  favorite: false,
  is_template: false,
  locked: false,
  font: "sans",
  full_width: false,
});
export const fieldsOf = (page: PageFields): PageFields => ({
  title: page.title,
  icon: page.icon,
  cover: page.cover,
  content: page.content,
  tags: page.tags,
  favorite: page.favorite,
  is_template: page.is_template,
  locked: page.locked,
  font: page.font,
  full_width: page.full_width,
});
export function documentText(node: Document): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "kanban")
    return ((node.attrs?.columns as KanbanColumn[] | undefined) ?? [])
      .flatMap((column) => [
        column.title,
        ...column.cards.map((card) => card.text),
      ])
      .join("\n");
  return (node.content ?? [])
    .map(documentText)
    .join(
      ["paragraph", "heading", "detailsSummary"].includes(node.type ?? "")
        ? ""
        : "\n",
    );
}
export function asSummary(page: NotePage): PageSummary {
  const text = documentText(page.content).trim();
  return {
    ...page,
    excerpt: text.slice(0, 240),
    word_count: text ? text.split(/\s+/).length : 0,
  };
}
