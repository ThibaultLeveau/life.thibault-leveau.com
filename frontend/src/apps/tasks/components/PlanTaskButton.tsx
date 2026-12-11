import { useApplications } from "../../../platform/applications/ApplicationProvider";
import { navigateLocation } from "../../../platform/navigation";
import { Icon } from "../../../shared/ui/Icon";
import { tr } from "../i18n";
import { useTaskSync } from "../useTaskSync";

export function PlanTaskButton({
  taskId,
  menu = false,
  disabled = false,
}: {
  taskId: string;
  menu?: boolean;
  disabled?: boolean;
}) {
  const { items } = useApplications();
  const sync = useTaskSync();
  const agenda = items?.find((a) => a.id === "agenda" && a.enabled);
  if (!agenda) return null;
  return (
    <button
      type="button"
      role={menu ? "menuitem" : undefined}
      className={menu ? undefined : "secondary-button"}
      disabled={disabled || sync.pending > 0}
      onClick={() =>
        navigateLocation(
          `${agenda.path}?task=${encodeURIComponent(sync.canonicalId(taskId))}`,
        )
      }
    >
      <Icon name="calendar" />
      {tr("plan_in_agenda")}
    </button>
  );
}
