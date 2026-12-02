import type { ReactNode } from "react";
import { ApplicationMark } from "../../../shared/ui/ApplicationMark";
import { tr } from "../i18n";

export function TaskHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="workspace-heading task-heading">
      <ApplicationMark icon="check" size={44} />
      <div className="task-heading-copy">
        <p className="task-heading-app">{tr("tasks")}</p>
        <h1>{title}</h1>
        {description && <p className="workspace-description">{description}</p>}
      </div>
      <div className="task-heading-actions">{children}</div>
    </div>
  );
}
