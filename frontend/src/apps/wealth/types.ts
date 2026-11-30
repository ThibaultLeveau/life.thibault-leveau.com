export type Kind = "account" | "debt";
export const accountCategories = [
  "cash",
  "savings",
  "investment",
  "property",
  "other",
] as const;
export type Category =
  | (typeof accountCategories)[number]
  | "one_off"
  | "monthly";
export interface AssetType {
  id: string;
  name: string;
  kind: Kind;
  category: Category;
  builtin_key: string | null;
}
export interface Schedule {
  payment_cents: number;
  annual_rate_bps: number;
  first_payment_on: string;
}
export interface Entry {
  id: string;
  name: string;
  type_id: string;
  balance_cents: number;
  schedule: Schedule | null;
}
export interface Item extends Entry {
  kind: Kind;
  balance_date: string;
  archived: boolean;
}
export interface SnapshotEntry extends Entry {
  kind: Kind;
  type_name: string;
  category: Category;
  builtin_key: string | null;
}
export interface Totals {
  assets_cents: number;
  debts_cents: number;
  net_cents: number;
  savings_cents: number;
}
export interface ReportSummary extends Totals {
  id: string;
  as_of: string;
  revision: number;
  created_at: string;
  note: string;
}
export interface Report extends ReportSummary {
  entries: SnapshotEntry[];
}
export interface WealthState {
  version: number;
  today: string;
  currency: "EUR";
  types: AssetType[];
  items: Item[];
  history: ReportSummary[];
}
export interface ReportInput {
  expected_version: number;
  request_id: string;
  as_of: string;
  entries: Entry[];
  removed_ids: string[];
  note: string;
}
export interface Projection {
  version: number;
  as_of: string;
  items: {
    id: string;
    balance_cents: number;
    payments: number;
    estimated: boolean;
  }[];
}
export interface ScheduleOutput {
  item_id: string;
  balance_date: string;
  installments: {
    on: string;
    payment_cents: number;
    interest_cents: number;
    principal_cents: number;
    remaining_cents: number;
  }[];
  truncated: boolean;
}
