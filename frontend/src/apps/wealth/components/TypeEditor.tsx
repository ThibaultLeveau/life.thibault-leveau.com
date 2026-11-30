import { useEffect, useState } from "react";
import type { SettingsPanelProps } from "../../../platform/applications/definition";
import { useApiAction } from "../../../platform/useApiResource";
import { ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { wealthApi } from "../api";
import { tr } from "../i18n";
import {
  accountCategories,
  type AssetType,
  type Category,
  type Kind,
  type WealthState,
} from "../types";
export function TypeEditor({
  state,
  onSaved,
  onDirty,
  onBusy,
  draftTypes = [],
}: SettingsPanelProps & {
  state: WealthState;
  onSaved: (value: WealthState) => void;
  draftTypes?: string[];
}) {
  const [types, setTypes] = useState(state.types),
    [dirty, setDirty] = useState(false);
  const action = useApiAction();
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    onBusy(action.busy);
    return () => onBusy(false);
  }, [action.busy, onBusy]);
  const used = new Set([
    ...state.items.filter((i) => !i.archived).map((i) => i.type_id),
    ...draftTypes,
  ]);
  function change(id: string, patch: Partial<AssetType>) {
    setDirty(true);
    setTypes((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }
  function add(kind: Kind) {
    setDirty(true);
    setTypes((ts) => [
      ...ts,
      {
        id: crypto.randomUUID(),
        name: "",
        kind,
        category: kind === "account" ? "cash" : "one_off",
        builtin_key: null,
      },
    ]);
  }
  return (
    <form
      className="wealth-types"
      onSubmit={(e) => {
        e.preventDefault();
        void action.run(
          () => wealthApi.saveTypes(state.version, types),
          (value) => {
            setDirty(false);
            onDirty(false);
            onSaved(value);
          },
        );
      }}
    >
      <p className="muted">{tr("types_hint")}</p>
      <ErrorMessage message={action.error} />
      <fieldset disabled={action.busy}>
        {(["account", "debt"] as const).map((kind) => (
          <section key={kind}>
            <h3>{tr(kind === "account" ? "accounts" : "debts")}</h3>
            {types
              .filter((t) => t.kind === kind)
              .map((t) => (
                <div className="wealth-type-row" key={t.id}>
                  <label>
                    {tr("name")}
                    <input
                      aria-label={`${tr("name")} · ${t.name || tr("default_name")}`}
                      required
                      maxLength={80}
                      value={t.name}
                      onChange={(e) => change(t.id, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    {tr("category")}
                    <select
                      aria-label={`${tr("category")} · ${t.name || tr("default_name")}`}
                      value={t.category}
                      disabled={kind === "debt" && used.has(t.id)}
                      onChange={(e) =>
                        change(t.id, { category: e.target.value as Category })
                      }
                    >
                      {(kind === "account"
                        ? accountCategories
                        : (["one_off", "monthly"] as const)
                      ).map((c) => (
                        <option key={c} value={c}>
                          {tr(c)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    title={used.has(t.id) ? tr("type_in_use") : undefined}
                    disabled={used.has(t.id)}
                    aria-label={tr("delete_type", { name: t.name })}
                    onClick={() => {
                      setDirty(true);
                      setTypes((ts) => ts.filter((x) => x.id !== t.id));
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              ))}
            <button
              type="button"
              className="text-button"
              onClick={() => add(kind)}
              disabled={types.length >= 100}
            >
              <Icon name="plus" />
              {tr("new_type")} · {tr(kind)}
            </button>
          </section>
        ))}
      </fieldset>
      <div className="wealth-form-actions">
        <button className="primary-button" disabled={action.busy || !dirty}>
          {tr(action.busy ? "saving" : "save_types")}
        </button>
      </div>
    </form>
  );
}
