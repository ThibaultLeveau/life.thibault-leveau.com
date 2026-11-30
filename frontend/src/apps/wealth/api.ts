import { api } from "../../platform/api";
import type {
  AssetType,
  Projection,
  Report,
  ReportInput,
  ReportSummary,
  ScheduleOutput,
  WealthState,
} from "./types";
export const wealthApi = {
  state: (signal?: AbortSignal) =>
    api<WealthState>("/wealth/state", "GET", undefined, signal),
  saveTypes: (version: number, types: AssetType[]) =>
    api<WealthState>("/wealth/types", "PUT", {
      expected_version: version,
      types: types.map(({ builtin_key: _, ...t }) => t),
    }),
  saveReport: (input: ReportInput) =>
    api<Report>("/wealth/reports", "POST", input),
  report: (id: string, signal?: AbortSignal) =>
    api<Report>(`/wealth/reports/${id}`, "GET", undefined, signal),
  revisions: (date: string, signal?: AbortSignal) =>
    api<ReportSummary[]>(
      `/wealth/revisions?as_of=${encodeURIComponent(date)}`,
      "GET",
      undefined,
      signal,
    ),
  projection: (date: string, signal?: AbortSignal) =>
    api<Projection>(
      `/wealth/projection?as_of=${encodeURIComponent(date)}`,
      "GET",
      undefined,
      signal,
    ),
  schedule: (id: string, signal?: AbortSignal) =>
    api<ScheduleOutput>(
      `/wealth/items/${id}/schedule`,
      "GET",
      undefined,
      signal,
    ),
};
