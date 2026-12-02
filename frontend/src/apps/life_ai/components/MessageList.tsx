import { tr } from "../i18n";
import { ApplicationMark } from "../../../shared/ui/ApplicationMark";
import type { ApplicationModule } from "../../../platform/applications/definition";
import type { AnswerBlock, Message } from "../types";
import { MessageSources } from "./Sources";
import { MessageText } from "./MessageText";
import { MessageSnippets } from "./MessageSnippets";
// Fail closed even for malformed cached/API payloads; never select a replacement card.
function linkedBlocks(message: Message): AnswerBlock[] {
  const blocks = message.role === "assistant" ? message.answer_blocks : null;
  if (!Array.isArray(blocks) || !blocks.length || blocks.length > 16) return [];
  const seen = new Set<string>();
  const valid = blocks.every((block) => {
    if (
      !block ||
      typeof block.text !== "string" ||
      !block.text ||
      !Array.isArray(block.snippet_ids) ||
      block.snippet_ids.length > 12
    )
      return false;
    if (!!block.application_id !== !!block.snippet_ids.length) return false;
    return block.snippet_ids.every((id) => {
      const card = message.snippets.find((item) => item.id === id);
      if (!card || card.application_id !== block.application_id || seen.has(id))
        return false;
      seen.add(id);
      return true;
    });
  });
  return valid &&
    blocks.map((block) => block.text).join("\n\n") === message.content
    ? blocks
    : [];
}

export function MessageList({
  messages,
  modules,
  busy,
  streaming,
  onChanged,
  beforeChange,
  onBusy,
}: {
  messages: Message[];
  modules: ApplicationModule[];
  busy: boolean;
  streaming: boolean;
  onChanged: () => void;
  beforeChange: () => boolean;
  onBusy: (id: string, busy: boolean) => void;
}) {
  return (
    <div
      className="assistant-messages"
      role="log"
      aria-live="off"
      aria-label={tr("assistant_history")}
    >
      {messages.map((message) => {
        const blocks = linkedBlocks(message);
        return (
          <article
            key={message.id}
            className={`assistant-message is-${message.role}`}
          >
            {message.role === "assistant" && (
              <div className="assistant-message-author" aria-hidden="true">
                <ApplicationMark icon="sparkles" size={24} />
                <span>Life AI</span>
              </div>
            )}
            <div className="assistant-message-body">
              <span className="sr-only">
                {message.role === "assistant" ? "Life AI" : tr("assistant_you")}
              </span>
              {!blocks.length && <MessageText content={message.content} />}
              {!!message.sources?.length && (
                <MessageSources
                  sources={message.sources}
                  busy={busy}
                  onChanged={onChanged}
                  onBusy={onBusy}
                />
              )}
              <MessageSnippets
                snippets={message.snippets ?? []}
                blocks={blocks}
                modules={modules}
                busy={busy}
                onChanged={onChanged}
                beforeChange={beforeChange}
                onBusy={onBusy}
              />
              {message.status === "interrupted" && (
                <p className="assistant-message-notice">
                  {tr("assistant_interrupted")}
                </p>
              )}
              {message.status === "failed" && (
                <p className="assistant-message-notice">
                  {tr("assistant_failed")}
                </p>
              )}
              {message.status === "running" && !streaming && (
                <p className="assistant-message-notice" role="status">
                  {tr("assistant_recovering")}
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
