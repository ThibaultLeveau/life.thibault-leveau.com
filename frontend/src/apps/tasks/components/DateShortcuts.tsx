import { tr } from "../i18n";
import { relativeDate } from "../dates";
import { dateShortcuts } from "../scheduling";
import { formatLocale } from "../../../shared/i18n";

export function DateShortcuts({
  today,
  onChoose,
  disabled = false,
}: {
  today: string;
  onChoose: (date: string) => void;
  disabled?: boolean;
}) {
  return dateShortcuts(today).map(({ label, date }) => (
    <button
      key={label}
      type="button"
      className="secondary-button"
      aria-label={tr(label)}
      title={relativeDate(date, today).full}
      disabled={disabled}
      onClick={() => onChoose(date)}
    >
      {tr(label)}
      <small>
        <time dateTime={date}>
          {new Date(`${date}T12:00:00`).toLocaleDateString(formatLocale(), {
            day: "numeric",
            month: "short",
          })}
        </time>
      </small>
    </button>
  ));
}
