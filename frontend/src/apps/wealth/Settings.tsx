import { useState } from "react";
import type { SettingsPanelProps } from "../../platform/applications/definition";
import { useApiResource } from "../../platform/useApiResource";
import { wealthApi } from "./api";
import { LoadState } from "./components/common";
import { TypeEditor } from "./components/TypeEditor";
import { tr } from "./i18n";
import "./styles.css";
export function Settings(guard: SettingsPanelProps) {
  const resource = useApiResource(wealthApi.state, []),
    [saved, setSaved] = useState(false);
  return (
    <div className="wealth-settings">
      <LoadState {...resource} />
      {saved && <p role="status">{tr("types_saved")}</p>}
      {resource.data && (
        <TypeEditor
          key={resource.data.version}
          state={resource.data}
          {...guard}
          onSaved={() => {
            setSaved(true);
            resource.reload();
          }}
        />
      )}
    </div>
  );
}
