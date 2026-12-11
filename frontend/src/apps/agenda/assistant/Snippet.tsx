import { SnippetDetails } from "../../../platform/assistant/components/SnippetDetails";
import { record, snippetValue } from "../../../platform/assistant/snippets";
import type { AssistantSnippetProps } from "../../../platform/assistant/types";
import { SnippetSummary } from "../../../shared/ui/SnippetSummary";
import { tr } from "../i18n";
export function Snippet({ snippet }: AssistantSnippetProps) {
  const value = snippetValue(snippet),
    item = record(value);
  return (
    <>
      <SnippetSummary icon="calendar">
        <strong>{tr("app")}</strong>
        {typeof item.title === "string" && <p>{item.title}</p>}
      </SnippetSummary>
      <SnippetDetails
        value={value}
        labels={{
          title: tr("title"),
          kind: tr("type"),
          date: tr("date"),
          start_time: tr("start"),
          end_time: tr("end"),
          timezone: tr("timezone"),
          series: tr("series"),
          recurrence: tr("recurrence"),
          assignments: tr("assigned"),
          key: tr("original_date"),
          version: tr("version"),
          starts_at: tr("starts_at"),
          ends_at: tr("ends_at"),
          items: tr("items"),
          exception: tr("exception"),
        }}
        formatValue={(key, value) =>
          ["kind", "frequency"].includes(key) &&
          ["work", "appointment", "daily", "weekly", "monthly"].includes(
            String(value),
          )
            ? tr(
                value as
                  | "work"
                  | "appointment"
                  | "daily"
                  | "weekly"
                  | "monthly",
              )
            : undefined
        }
      />
    </>
  );
}
