import { useEffect, useState } from "react";
import { tr } from "../i18n";
import { Icon } from "../../../shared/ui/Icon";
import type { ApplicationModule } from "../../../platform/applications/definition";
import type { AnswerBlock, Snippet } from "../types";
import { record } from "../../../platform/assistant/snippets";
import { SnippetHost } from "./SnippetHost";
import { MessageText } from "./MessageText";
export function MessageSnippets({
  snippets,
  blocks = [],
  modules,
  busy,
  onChanged,
  beforeChange,
  onBusy,
}: {
  snippets: Snippet[];
  blocks?: AnswerBlock[];
  modules: ApplicationModule[];
  busy: boolean;
  onChanged: () => void;
  beforeChange: () => boolean;
  onBusy: (id: string, busy: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [consultationsExpanded, setConsultationsExpanded] = useState(false);
  const linked = new Set(blocks.flatMap((block) => block.snippet_ids));
  const unlinked = snippets.filter((item) => !linked.has(item.id));
  // Reads are never promoted by position, non-emptiness or guessed subject.
  // Historic messages without explicit bindings keep every read in consultations.
  const consultations = unlinked.filter(
    (item) =>
      item.phase === "result" &&
      item.schema_version === 1 &&
      record(item.data).read_only === true,
  );
  const changes = unlinked.filter((item) => !consultations.includes(item));
  const extraPreview = changes.some(
    (item, index) => index >= 3 && item.phase === "preview",
  );
  useEffect(() => {
    // Keep a visible proposal in place when its confirmation turns it into a result.
    if (extraPreview) setExpanded(true);
  }, [extraPreview]);
  const visible = changes.filter(
    (item, index) => expanded || index < 3 || item.phase === "preview",
  );
  const remaining = changes.length - visible.length;
  return (
    <>
      {blocks.map((block, index) => (
        <section className="assistant-answer-block" key={index}>
          <MessageText content={block.text} />
          {block.snippet_ids.map((id) => (
            <SnippetHost
              key={id}
              snippet={snippets.find((item) => item.id === id)!}
              modules={modules}
              disabled={busy}
              onChanged={onChanged}
              beforeChange={beforeChange}
              onBusy={onBusy}
            />
          ))}
        </section>
      ))}
      {visible.map((snippet) => (
        <SnippetHost
          key={snippet.id}
          snippet={snippet}
          modules={modules}
          disabled={busy}
          onChanged={onChanged}
          beforeChange={beforeChange}
          onBusy={onBusy}
        />
      ))}
      {remaining > 0 && (
        <button
          className="secondary-button assistant-snippets-more"
          onClick={() => setExpanded(true)}
        >
          <Icon name="down" size={15} />
          {tr("assistant_more_snippets", { count: remaining })}
        </button>
      )}
      {!!consultations.length && (
        <details
          className="assistant-consultations"
          onToggle={(event) =>
            setConsultationsExpanded(event.currentTarget.open)
          }
        >
          <summary>
            <Icon name="book" size={15} />
            {tr("assistant_consultations", { count: consultations.length })}
            <Icon name="down" size={14} />
          </summary>
          {consultationsExpanded &&
            consultations.map((snippet) => (
              <SnippetHost
                key={snippet.id}
                snippet={snippet}
                modules={modules}
                disabled={busy}
                onChanged={onChanged}
                beforeChange={beforeChange}
                onBusy={onBusy}
              />
            ))}
        </details>
      )}
    </>
  );
}
