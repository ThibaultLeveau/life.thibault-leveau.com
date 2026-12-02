import { tr, type MessageKey } from "../i18n";
import { ApplicationMark } from "../../../shared/ui/ApplicationMark";
import { Icon } from "../../../shared/ui/Icon";
import type { Application } from "../../../platform/applications/types";

const suggestions: {
  key: MessageKey;
  label: MessageKey;
  application: string;
}[] = [
  {
    key: "assistant_prompt_day",
    label: "assistant_idea_day",
    application: "tasks",
  },
  {
    key: "assistant_prompt_goals",
    label: "assistant_idea_goals",
    application: "okr",
  },
  {
    key: "assistant_prompt_meals",
    label: "assistant_idea_meals",
    application: "recipes",
  },
  {
    key: "assistant_prompt_memory",
    label: "assistant_idea_memory",
    application: "",
  },
];
export function Welcome({
  applications,
  onPrompt,
}: {
  applications: Application[];
  onPrompt: (value: string) => void;
}) {
  return (
    <section className="assistant-welcome">
      <div className="assistant-welcome-brand">
        <ApplicationMark icon="sparkles" size={56} />
        <div>
          <p className="assistant-wordmark">Life AI</p>
          <p className="assistant-eyebrow">{tr("assistant_eyebrow")}</p>
        </div>
      </div>
      <h1>{tr("assistant_welcome")}</h1>
      <p className="assistant-intro">{tr("assistant_intro")}</p>
      <div className="assistant-suggestions">
        {suggestions
          .filter(
            (item) =>
              !item.application ||
              applications.some((app) => app.id === item.application),
          )
          .slice(0, 3)
          .map((suggestion) => (
            <button
              key={suggestion.key}
              onClick={() => onPrompt(tr(suggestion.key))}
            >
              {suggestion.application ? (
                <ApplicationMark
                  icon={
                    applications.find(
                      (app) => app.id === suggestion.application,
                    )!.icon
                  }
                  size={28}
                />
              ) : (
                <Icon name="memory" size={22} />
              )}
              <span>{tr(suggestion.label)}</span>
            </button>
          ))}
      </div>
      {!applications.length && (
        <p className="muted">
          {tr("assistant_no_apps")}{" "}
          <a href="/applications">{tr("open_the_library")}</a>
        </p>
      )}
    </section>
  );
}
