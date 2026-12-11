export type Kind = "appointment" | "work";
export type View = "week" | "day";
export interface Recurrence {
  frequency: "daily" | "weekly" | "monthly";
  weekdays: number[];
  until: string | null;
}
export interface Fields {
  title: string;
  kind: Kind;
  date: string;
  start_time: string;
  end_time: string;
  timezone: string;
}
export interface EntryFields extends Fields {
  recurrence: Recurrence | null;
}
export interface Entry extends EntryFields {
  id: string;
  version: number;
}
export interface Resource {
  id: string;
  title: string;
  context: string;
  completed: boolean;
  archived: boolean;
  version: number;
  href: string;
  completion_advances: boolean;
}
export interface Assignment {
  task_id: string;
  state: "available" | "unavailable" | "missing";
  resource: Resource | null;
}
export interface Occurrence extends Fields {
  series: Entry;
  key: string;
  starts_at: string;
  ends_at: string;
  exception: boolean;
  assignments: Assignment[];
}
export interface Calendar {
  since: string;
  until: string;
  items: Occurrence[];
}
export interface ResourcePage {
  items: Resource[];
  offset: number;
  limit: number;
  total: number;
}
