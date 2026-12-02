import { useCallback, useEffect, useRef, useState } from "react";
import { useApiAction } from "../../../platform/useApiResource";
import { ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { recipesApi } from "../api";
import { dateLabel, number, quantityInput, tr, unitLabel } from "../i18n";
import {
  itemInput,
  type ShoppingItem,
  type Kind,
  type ShoppingList,
} from "../types";
import { ListActions } from "./ListActions";
import { IngredientPicker } from "./IngredientPicker";
import { ImportDialog } from "./ImportDialog";
import { History, NameDialog, useDraft, type DraftProps } from "./common";

const categories = [
  "produce",
  "fresh",
  "protein",
  "pantry",
  "seasoning",
  "drinks",
  "frozen",
  "household",
  "other",
] as const;

export function ListDetail({
  list,
  shop,
  onShop,
  onChanged,
  onCopy,
  ...draft
}: DraftProps & {
  list: ShoppingList;
  shop: boolean;
  onShop: (shop: boolean) => void;
  onChanged: (list: ShoppingList) => void;
  onCopy: (list: ShoppingList) => void;
}) {
  const [onlyRemaining, setOnlyRemaining] = useState(false),
    [modal, setModal] = useState<"import" | "rename" | Kind | null>(null);
  const [pickerDirty, setPickerDirty] = useState(false),
    [pickerBusy, setPickerBusy] = useState(false),
    [modalDirty, setModalDirty] = useState(false),
    [modalBusy, setModalBusy] = useState(false),
    [editing, setEditing] = useState<string | null>(null),
    [amount, setAmount] = useState("");
  const focusNext = useRef<string | null>(null);
  const [addOpen, setAddOpen] = useState(
    !shop && (window.innerWidth > 1100 || list.items.length === 0),
  );
  const action = useApiAction();
  const busy = action.busy || pickerBusy || modalBusy;
  useDraft(pickerDirty || modalDirty || editing !== null, busy, draft);
  const onPickerDirty = useCallback((v: boolean) => setPickerDirty(v), []),
    onPickerBusy = useCallback((v: boolean) => setPickerBusy(v), []),
    onModalDirty = useCallback((v: boolean) => setModalDirty(v), []),
    onModalBusy = useCallback((v: boolean) => setModalBusy(v), []);
  const modalDraft = { onDirty: onModalDirty, onBusy: onModalBusy };
  const editable = !list.archived_at && !list.completed_at;
  const checked = list.items.filter((line) => line.checked).length;
  useEffect(() => {
    if (!busy && focusNext.current) {
      document
        .getElementById(focusNext.current)
        ?.focus({ preventScroll: true });
      focusNext.current = null;
    }
  }, [busy, list.version, editing]);
  function changeLifecycle(operation: () => Promise<ShoppingList>) {
    if ((pickerDirty || editing !== null) && !window.confirm(tr("unsaved")))
      return;
    mutate(operation);
  }
  function mutate(operation: () => Promise<ShoppingList>) {
    void action.run(operation, onChanged);
  }
  function openModal(value: typeof modal) {
    if (
      !busy &&
      (!(
        editing ||
        (pickerDirty && (value === "list" || value === "template"))
      ) ||
        window.confirm(tr("unsaved")))
    ) {
      setEditing(null);
      setModal(value);
    }
  }
  function row(item: ShoppingItem) {
    const Row = list.kind === "template" ? "div" : "label";
    const remaining =
      Math.round(
        (Number(item.quantity) - Number(item.purchased_quantity)) * 1e6,
      ) / 1e6;
    const displayedQuantity = number(
      shop && !item.checked ? remaining : item.quantity,
    );
    return (
      <li
        key={item.id}
        className={`recipes-shopping-item ${item.checked ? "is-checked" : ""}`}
      >
        <Row
          className={`recipes-check-line ${displayedQuantity.length > 9 ? "has-long-quantity" : ""}`}
        >
          {list.kind === "list" && (
            <>
              <input
                id={`recipes-item-${item.id}`}
                type="checkbox"
                checked={item.checked}
                disabled={!editable || busy}
                onChange={() => {
                  void action.run(
                    () => recipesApi.check(list, item.id, !item.checked),
                    (value) => {
                      onChanged(value);
                      if (shop && !item.checked) {
                        const next = categories
                          .flatMap((category) =>
                            value.items.filter(
                              (line) => line.category === category,
                            ),
                          )
                          .find((line) => !line.checked);
                        focusNext.current = next
                          ? `recipes-item-${next.id}`
                          : "recipes-finish";
                      }
                    },
                  );
                }}
              />
              <span className="recipes-check-mark" aria-hidden="true">
                <Icon name="check" />
              </span>
            </>
          )}
          <span className="recipes-item-name">
            {item.name}
            {Number(item.purchased_quantity) > 0 && !item.checked && (
              <small>
                {tr("partial", {
                  quantity: number(item.purchased_quantity),
                  unit: unitLabel(item.unit),
                  total: number(item.quantity),
                })}
              </small>
            )}
          </span>
          <strong>
            {displayedQuantity} <small>{unitLabel(item.unit)}</small>
          </strong>
        </Row>
        {!shop && editable && (
          <div className="recipes-item-actions">
            <button
              className="icon-button"
              disabled={busy}
              id={`recipes-edit-${item.id}`}
              aria-label={`${tr("edit")} · ${item.name}`}
              onClick={() => {
                if (
                  editing &&
                  editing !== item.id &&
                  !window.confirm(tr("unsaved"))
                )
                  return;
                setEditing(item.id);
                setAmount(quantityInput(item.quantity));
              }}
            >
              <Icon name="edit" />
            </button>
          </div>
        )}
        {editing === item.id && (
          <form
            className="recipes-item-edit"
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(
                () => recipesApi.editItem(list, item.id, amount),
                (value) => {
                  onChanged(value);
                  setEditing(null);
                  focusNext.current = `recipes-edit-${item.id}`;
                },
              );
            }}
          >
            <label>
              {tr("quantity")}
              <input
                autoFocus
                type="number"
                inputMode="decimal"
                min="0.000001"
                max="1000000000"
                step="0.000001"
                required
                value={amount}
                disabled={busy}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <button className="primary-button" disabled={busy}>
              {tr("save")}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => {
                setEditing(null);
                focusNext.current = `recipes-edit-${item.id}`;
              }}
            >
              {tr("cancel")}
            </button>
            <button
              type="button"
              className="recipes-remove-item"
              disabled={busy}
              onClick={() =>
                void action.run(
                  () => recipesApi.removeItem(list, item.id),
                  (value) => {
                    setEditing(null);
                    focusNext.current = value.items.length
                      ? `recipes-edit-${value.items[0].id}`
                      : "recipes-add-toggle";
                    onChanged(value);
                  },
                )
              }
            >
              <Icon name="trash" />
              {tr("remove", { name: item.name })}
            </button>
          </form>
        )}
      </li>
    );
  }
  const remainingItems = list.items.filter((i) => !i.checked),
    purchasedItems = list.items.filter((i) => i.checked);
  return (
    <div className={shop ? "recipes-shop" : "recipes-preparation"}>
      <div className="recipes-shopping-toolbar">
        {list.kind === "list" && editable ? (
          <div
            className="recipes-mode-switch"
            aria-label={tr("list_mode")}
            role="group"
          >
            <button
              aria-label={tr("prepare")}
              aria-pressed={!shop}
              disabled={busy}
              onClick={() => shop && onShop(false)}
            >
              <Icon name="edit" />
              <span className="recipes-action-wide">{tr("prepare")}</span>
              <span className="recipes-action-short" aria-hidden="true">
                {tr("prepare_short")}
              </span>
            </button>
            <button
              aria-label={tr("shop")}
              aria-pressed={shop}
              disabled={busy}
              onClick={() => !shop && onShop(true)}
            >
              <Icon name="cart" />
              <span className="recipes-action-wide">{tr("shop")}</span>
              <span className="recipes-action-short" aria-hidden="true">
                {tr("shop_short")}
              </span>
            </button>
          </div>
        ) : (
          <button
            className="primary-button"
            disabled={busy}
            onClick={() => openModal("list")}
          >
            <Icon name="copy" />
            {tr(list.kind === "template" ? "use_template" : "copy_list")}
          </button>
        )}
        {(list.kind === "list" || editable) && (
          <ListActions>
            {list.kind === "list" && editable && (
              <button disabled={busy} onClick={() => openModal("list")}>
                <Icon name="copy" />
                {tr("copy_list")}
              </button>
            )}
            {list.kind === "list" && (
              <button disabled={busy} onClick={() => openModal("template")}>
                <Icon name="copy" />
                {tr("save_template")}
              </button>
            )}
            {editable && (
              <button disabled={busy} onClick={() => openModal("rename")}>
                <Icon name="edit" />
                {tr("rename")}
              </button>
            )}
            {!list.archived_at && (
              <button
                disabled={busy}
                onClick={() =>
                  changeLifecycle(() => recipesApi.archiveList(list, true))
                }
              >
                <Icon name="archive" />
                {tr("archive")}
              </button>
            )}
          </ListActions>
        )}
      </div>
      {list.archived_at && (
        <div className="recipes-archive-banner">
          <Icon name={list.completed_at ? "check" : "archive"} size={24} />
          <div>
            <strong>
              {tr(list.completed_at ? "completed" : "archived_list")}
            </strong>
            <p>
              {list.completed_at
                ? tr("finished_on", { date: dateLabel(list.completed_at) })
                : tr("archive_kept")}
            </p>
          </div>
          <button
            className="secondary-button"
            disabled={busy}
            onClick={() =>
              mutate(() =>
                list.completed_at
                  ? recipesApi.complete(list, false)
                  : recipesApi.archiveList(list, false),
              )
            }
          >
            <Icon name="restore" />
            {tr(list.completed_at ? "reopen" : "restore")}
          </button>
        </div>
      )}
      {list.kind === "list" && (
        <div className="recipes-basket-status">
          <div>
            <strong role="status">
              {tr("progress", { done: checked, total: list.items.length })}
            </strong>
            <span className="recipes-remaining-count">
              {tr(
                list.completed_at
                  ? "archived_list"
                  : checked === list.items.length && checked > 0
                    ? "ready_to_finish"
                    : "remaining_count",
                { count: list.items.length - checked },
              )}
            </span>
          </div>
          <progress
            max={Math.max(1, list.items.length)}
            value={checked}
            aria-label={tr("progress", {
              done: checked,
              total: list.items.length,
            })}
          />
        </div>
      )}
      <ErrorMessage message={action.error} />
      <div className={`recipes-list-grid ${editable ? "" : "is-readonly"}`}>
        {editable && (
          <details
            className="recipes-add-panel"
            open={addOpen}
            onToggle={(event) => setAddOpen(event.currentTarget.open)}
          >
            <summary id="recipes-add-toggle">
              <Icon name="plus" />
              <span>{tr("add_shopping_item")}</span>
              <Icon name="down" />
            </summary>
            <div className="recipes-add-content">
              <IngredientPicker
                disabled={action.busy || modalBusy}
                onDirty={onPickerDirty}
                onBusy={onPickerBusy}
                onAddFree={async (item) => {
                  const value = await recipesApi.addItem(list, item);
                  onChanged(value);
                  return true;
                }}
                onAdd={async (item) => {
                  const value = await recipesApi.addItem(list, itemInput(item));
                  onChanged(value);
                  return true;
                }}
              />
              <button
                className="secondary-button recipes-import-button"
                disabled={busy}
                onClick={() => openModal("import")}
              >
                <Icon name="book" />
                {tr("import_recipe")}
              </button>
              <details className="recipes-stack-help">
                <summary>{tr("stack_help")}</summary>
                <p>{tr("stack_hint")}</p>
              </details>
            </div>
          </details>
        )}
        <section className="recipes-list-body">
          {shop && (
            <label className="recipes-filter">
              <input
                type="checkbox"
                checked={onlyRemaining}
                onChange={(e) => setOnlyRemaining(e.target.checked)}
              />
              {tr("only_remaining")}
            </label>
          )}
          {!list.items.length && (
            <p className="recipes-empty-inline">{tr("no_shopping_items")}</p>
          )}
          {shop && list.items.length > 0 && remainingItems.length === 0 && (
            <p className="recipes-complete-message">
              <Icon name="check" size={26} />
              {tr("all_purchased")}
            </p>
          )}
          {categories.map((category) => {
            const items = (shop ? remainingItems : list.items).filter(
              (i) => i.category === category,
            );
            return items.length ? (
              <section className="recipes-aisle" key={category}>
                <h2>
                  {tr(category)}
                  <span>{items.length}</span>
                </h2>
                <ul>{items.map(row)}</ul>
              </section>
            ) : null;
          })}
          {shop && !onlyRemaining && purchasedItems.length > 0 && (
            <section className="recipes-aisle recipes-purchased">
              <h2>
                {tr("purchased")}
                <span>{purchasedItems.length}</span>
              </h2>
              <ul>{purchasedItems.map(row)}</ul>
            </section>
          )}
          {list.kind === "list" && editable && list.items.length > 0 && (
            <div className="recipes-finish">
              <button
                id="recipes-finish"
                className="primary-button"
                disabled={busy || checked !== list.items.length}
                onClick={() =>
                  changeLifecycle(() => recipesApi.complete(list, true))
                }
              >
                <Icon name="check" />
                {tr("complete")}
              </button>
              <p className="muted recipes-small">
                {tr(
                  checked === list.items.length
                    ? "finish_archive_hint"
                    : "finish_remaining_hint",
                )}
              </p>
            </div>
          )}
        </section>
      </div>
      <History id={list.id} type="lists" version={list.version} />
      {modal === "import" && (
        <ImportDialog
          list={list}
          onSaved={onChanged}
          onClose={() => setModal(null)}
          {...modalDraft}
        />
      )}
      {modal && modal !== "import" && (
        <NameDialog
          title={tr(
            modal === "rename"
              ? "rename"
              : modal === "template"
                ? "save_template"
                : list.kind === "template"
                  ? "use_template"
                  : "copy_list",
          )}
          initial={
            modal === "rename"
              ? list.title
              : tr("copy_title", { name: list.title })
          }
          hint={modal === "rename" ? undefined : tr("copy_hint")}
          onSave={async (name) => {
            const result =
              modal === "rename"
                ? await recipesApi.renameList(list, name)
                : await recipesApi.copyList(list, name, modal);
            if (modal === "rename") onChanged(result);
            else onCopy(result);
          }}
          onClose={() => setModal(null)}
          {...modalDraft}
        />
      )}
    </div>
  );
}
