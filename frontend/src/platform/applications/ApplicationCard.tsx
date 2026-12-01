import { tr } from "../../shared/i18n";
import { Icon } from "../../shared/ui/Icon";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import type { Application } from "./types";
export function ApplicationCard({
  application,
  library = false,
  busy = false,
  onToggle,
}: {
  application: Application;
  library?: boolean;
  busy?: boolean;
  onToggle?: () => void;
}) {
  return (
    <article
      className={`application-card ${library ? "store-card" : ""}`}
      aria-label={application.name}
      data-mark={application.icon}
    >
      <div className="application-card-top">
        {library && (
          <span className="store-card-watermark" aria-hidden="true">
            <ApplicationMark icon={application.icon} size={180} />
          </span>
        )}
        <ApplicationMark icon={application.icon} size={library ? 72 : 56} />
        {library && (
          <span
            className={`application-state ${application.enabled ? "is-enabled" : ""}`}
          >
            {application.enabled ? (
              <>
                <Icon name="check" size={14} />
                {tr("enabled")}
              </>
            ) : (
              "LifeOS"
            )}
          </span>
        )}
      </div>
      <div className="application-card-body">
        <h2>{application.name}</h2>
        <p>{application.description}</p>
        <div className="application-card-actions">
          {application.enabled && (
            <a
              className="application-open"
              href={application.path}
              aria-label={tr("open_application", { name: application.name })}
            >
              {tr("open")}
            </a>
          )}
          {library && (
            <button
              className="application-toggle"
              role="switch"
              aria-checked={application.enabled}
              aria-label={tr("enable_application", { name: application.name })}
              disabled={busy}
              onClick={onToggle}
            >
              <Icon name={application.enabled ? "check" : "plus"} size={16} />
              <span>{application.enabled ? tr("disable") : tr("enable")}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
