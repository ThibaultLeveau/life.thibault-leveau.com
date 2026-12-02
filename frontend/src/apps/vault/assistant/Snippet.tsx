import { SnippetDetails } from "../../../platform/assistant/components/SnippetDetails";
import { record, snippetValue } from "../../../platform/assistant/snippets";
import type { AssistantSnippetProps } from "../../../platform/assistant/types";
import { SnippetSummary } from "../../../shared/ui/SnippetSummary";
import { tr, bytes } from "../i18n";
export function Snippet({ snippet }: AssistantSnippetProps) {
  const value = snippetValue(snippet),
    item = record(value);
  return (
    <>
      <SnippetSummary icon="vault">
        <strong>
          {typeof item.title === "string" ? item.title : tr("app")}
        </strong>
        {typeof item.total === "number" && (
          <p>{tr("result_count", { count: item.total })}</p>
        )}
      </SnippetSummary>
      <SnippetDetails
        value={value}
        labels={{
          title: tr("title"),
          notes: tr("notes"),
          tags: tr("tags"),
          folder_id: tr("folder"),
          favorite: tr("favorites"),
          filename: tr("filename"),
          size: tr("size"),
          expires_on: tr("expiry"),
          document_date: tr("document_date"),
          documents: tr("all"),
          used_bytes: tr("storage"),
          quota_bytes: tr("capacity"),
        }}
        formatValue={(key, v) =>
          ["size", "used_bytes", "quota_bytes", "max_file_bytes"].includes(
            key,
          ) && typeof v === "number"
            ? bytes(v)
            : undefined
        }
      />
    </>
  );
}
