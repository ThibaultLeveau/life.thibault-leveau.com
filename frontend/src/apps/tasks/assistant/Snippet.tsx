import { useState } from "react";
import { tr } from "../i18n";
import { SnippetDetails } from "../../../platform/assistant/components/SnippetDetails";
import { snippetValue } from "../../../platform/assistant/snippets";
import { detailLabels, detailValue } from "./detailLabels";
import type { AssistantSnippetProps } from "../../../platform/assistant/types";
import {
  date,
  entities,
  record,
  text,
} from "../../../platform/assistant/snippets";
import { SnippetLine, SnippetSummary } from "../../../shared/ui/SnippetSummary";
import { TaskResults } from "./TaskResults";
import { StructureResults } from "./StructureResults";
import type { Task, TaskQuery } from "../types";
import "../styles.css";
import "./styles.css";

function isTask(item: Record<string, unknown>): boolean {
  return (
    typeof item.id === "string" &&
    typeof item.workspace_id === "string" &&
    typeof item.version === "number" &&
    typeof item.title === "string"
  );
}
function EmptyStructure({ sections }: { sections: boolean }) {
  const [browse, setBrowse] = useState(false);
  return browse ? (
    <StructureResults />
  ) : (
    <div>
      <p className="muted">
        {tr(sections ? "assistant_no_sections" : "assistant_no_spaces")}
      </p>
      <button className="text-button" onClick={() => setBrowse(true)}>
        {tr("assistant_manage_spaces")}
      </button>
    </div>
  );
}
export function Snippet({ snippet }: AssistantSnippetProps) {
  const data = record(snippet.data);
  const value = record(data.entity);
  const items = entities(snippet);
  const kind = snippet.kind.split("__").at(-1)!;
  const structureKinds = [
    "get_context",
    "list_workspaces",
    "get_workspace",
    "create_workspace",
    "edit_workspace",
    "archive_workspace",
    "list_sections",
    "create_section",
    "edit_section",
    "archive_section",
  ];
  if (snippet.phase === "result" && structureKinds.includes(kind)) {
    if (!items.length && ["list_workspaces", "list_sections"].includes(kind))
      return <EmptyStructure sections={kind === "list_sections"} />;
    const first = items[0] ?? {};
    const workspaceId =
      kind === "get_context"
        ? text(value.workspace_id) || undefined
        : kind === "list_workspaces"
          ? undefined
          : text(first.workspace_id ?? first.id) || undefined;
    return (
      <StructureResults
        workspaceId={workspaceId}
        initiallyArchived={
          kind === "get_context" ? value.archived === true : !!first.archived_at
        }
        initialOffset={typeof value.offset === "number" ? value.offset : 0}
      />
    );
  }
  if (
    snippet.phase === "result" &&
    (items.some(isTask) || ["list_tasks", "list_agenda"].includes(kind))
  ) {
    return (
      <TaskResults
        initial={items.filter(isTask) as unknown as Task[]}
        initialTotal={typeof value.total === "number" ? value.total : undefined}
        query={value.query as TaskQuery | undefined}
        offset={
          value.query && typeof value.offset === "number" ? value.offset : 0
        }
      />
    );
  }
  return (
    <>
      <SnippetSummary icon="check">
        {entities(snippet)
          .slice(0, 3)
          .map((task, i) => (
            <SnippetLine
              key={text(task.id) || i}
              title={
                snippet.kind === "import_tasks" && Array.isArray(data.targets)
                  ? text(data.targets[i]) || text(task.title)
                  : text(task.title ?? task.name)
              }
              detail={[
                date(task.due_date),
                text(task.status_name),
                text(task.description),
              ]
                .filter(Boolean)
                .join(" · ")}
              done={!!task.completed_at}
            />
          ))}
      </SnippetSummary>
      <SnippetDetails
        value={snippetValue(snippet)}
        labels={detailLabels()}
        formatValue={detailValue}
      />
    </>
  );
}
