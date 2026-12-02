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
      <SnippetSummary icon="book">
        <strong>
          {typeof item.title === "string" && item.title
            ? item.title
            : tr("app")}
        </strong>
        {typeof item.excerpt === "string" && <p>{item.excerpt}</p>}
      </SnippetSummary>
      <SnippetDetails
        value={value}
        labels={{
          pages: tr("pages"),
          title: tr("page_title"),
          content: tr("body"),
          tags: tr("tags"),
          favorite: tr("favorites"),
          backlinks: tr("backlinks"),
          snapshot: tr("history"),
          preferences: tr("settings"),
          font: tr("font"),
          full_width: tr("full_width"),
          icon: tr("icon"),
          cover: tr("cover"),
          excerpt: tr("body"),
          description: tr("body"),
          markdown: "Markdown",
        }}
      />
    </>
  );
}
