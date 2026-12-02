import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Node } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditorState,
  type NodeViewProps,
} from "@tiptap/react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Dialog } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { tr } from "../i18n";
import type { KanbanCard, KanbanColumn } from "../types";

export const initialColumns = (): KanbanColumn[] =>
  (["kanban_todo", "kanban_doing", "kanban_done"] as const).map((key) => ({
    id: crypto.randomUUID(),
    title: tr(key),
    cards: [],
  }));

export const Kanban = Node.create<{ onBusy: (busy: boolean) => void }>({
  name: "kanban",
  group: "block",
  atom: true,
  isolating: true,
  addOptions: () => ({ onBusy: () => {} }),
  addAttributes: () => ({ columns: { default: [], rendered: false } }),
  renderHTML: ({ node }) => [
    "section",
    { "data-type": "kanban" },
    ...(node.attrs.columns as KanbanColumn[]).map((column) => [
      "div",
      {},
      ["h3", {}, column.title],
      ...column.cards.map((card) => ["p", {}, card.text]),
    ]),
  ],
  addNodeView: () => ReactNodeViewRenderer(KanbanView),
});

const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const cards = hits.filter((hit) => String(hit.id).startsWith("card:"));
  return cards.length ? cards : hits.length ? hits : rectIntersection(args);
};

function KanbanView({
  node,
  updateAttributes,
  editor,
  extension,
}: NodeViewProps) {
  const columns = node.attrs.columns as KanbanColumn[];
  const editable = useEditorState({
    editor,
    selector: ({ editor }) => editor.isEditable,
  });
  const [dialog, setDialog] = useState<
    | { kind: "card"; column: KanbanColumn; card?: KanbanCard }
    | { kind: "column"; column?: KanbanColumn }
    | null
  >(null);
  const [active, setActive] = useState<KanbanCard | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 8 },
    }),
  );
  const total = columns.reduce(
    (count, column) => count + column.cards.length,
    0,
  );
  useEffect(() => {
    if (!dialog) return;
    extension.options.onBusy(true);
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      extension.options.onBusy(false);
    };
  }, [dialog, extension]);
  const change = (next: KanbanColumn[]) => {
    if (editor.isEditable) updateAttributes({ columns: next });
  };
  function dragEnd({ active, over }: DragEndEvent) {
    setActive(null);
    if (!over || !editable || active.id === over.id) return;
    const cardId = String(active.id).slice(5);
    const card = columns
      .flatMap((column) => column.cards)
      .find((card) => card.id === cardId);
    const destination = columns.find(
      (column) =>
        over.id === `column:${column.id}` ||
        column.cards.some((card) => over.id === `card:${card.id}`),
    );
    if (!card || !destination) return;
    const remaining = destination.cards.filter((item) => item.id !== cardId);
    let index = remaining.findIndex((item) => over.id === `card:${item.id}`);
    if (index < 0) index = remaining.length;
    else if (
      active.rect.current.translated &&
      active.rect.current.translated.top +
        active.rect.current.translated.height / 2 >
        over.rect.top + over.rect.height / 2
    )
      index += 1;
    remaining.splice(index, 0, card);
    change(
      columns.map((column) => ({
        ...column,
        cards:
          column.id === destination.id
            ? remaining
            : column.cards.filter((item) => item.id !== cardId),
      })),
    );
    setAnnouncement(
      tr("kanban_moved", {
        text: card.text,
        column: destination.title,
        position: index + 1,
      }),
    );
    requestAnimationFrame(() =>
      board.current
        ?.querySelector<HTMLButtonElement>(
          `[data-card-id="${cardId}"] .notes-kanban-grip`,
        )
        ?.focus({ preventScroll: true }),
    );
  }
  return (
    <NodeViewWrapper className="notes-kanban" contentEditable={false}>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        autoScroll={{
          acceleration: 5,
          interval: 10,
          canScroll: (element) =>
            element.classList.contains("notes-kanban-scroll"),
        }}
        accessibility={{
          screenReaderInstructions: { draggable: tr("kanban_drag_help") },
          announcements: {
            onDragStart: () => tr("kanban_dragging"),
            onDragOver: () => undefined,
            onDragEnd: () => undefined,
            onDragCancel: () => tr("kanban_cancelled"),
          },
        }}
        onDragStart={({ active }) =>
          setActive(
            columns
              .flatMap((column) => column.cards)
              .find((card) => active.id === `card:${card.id}`) ?? null,
          )
        }
        onDragCancel={() => setActive(null)}
        onDragEnd={dragEnd}
      >
        <div
          ref={board}
          className="notes-kanban-scroll"
          role="region"
          aria-label={tr("kanban")}
          tabIndex={0}
        >
          {columns.map((column) => (
            <Column
              key={column.id}
              column={column}
              editable={editable}
              canAdd={total < 500}
              onEdit={() => setDialog({ kind: "column", column })}
              onCard={(card) => setDialog({ kind: "card", column, card })}
            />
          ))}
          {editable && columns.length < 20 && (
            <button
              type="button"
              className="notes-kanban-add-column"
              onClick={() => setDialog({ kind: "column" })}
            >
              <Icon name="plus" />
              {tr("kanban_add_column")}
            </button>
          )}
        </div>
        {createPortal(
          <DragOverlay dropAnimation={null}>
            {active && (
              <div className="notes-kanban-card notes-kanban-overlay">
                {active.text}
              </div>
            )}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <span className="sr-only" role="status">
        {announcement}
      </span>
      {editable &&
        dialog &&
        createPortal(
          dialog.kind === "card" ? (
            <CardDialog
              columns={columns}
              column={dialog.column}
              card={dialog.card}
              onChange={change}
              onClose={() => setDialog(null)}
            />
          ) : (
            <ColumnDialog
              columns={columns}
              column={dialog.column}
              onChange={change}
              onClose={() => setDialog(null)}
            />
          ),
          document.body,
        )}
    </NodeViewWrapper>
  );
}

function Column({
  column,
  editable,
  canAdd,
  onEdit,
  onCard,
}: {
  column: KanbanColumn;
  editable: boolean;
  canAdd: boolean;
  onEdit: () => void;
  onCard: (card?: KanbanCard) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${column.id}`,
    disabled: !editable,
  });
  return (
    <section
      ref={setNodeRef}
      className={`notes-kanban-column ${isOver ? "is-over" : ""}`}
      aria-label={column.title}
    >
      <header className="notes-kanban-heading">
        <span className="notes-kanban-dot" />
        <strong>{column.title}</strong>
        <span className="notes-kanban-count">{column.cards.length}</span>
        {editable && (
          <button
            type="button"
            className="icon-button"
            aria-label={tr("kanban_column_actions", { title: column.title })}
            onClick={onEdit}
          >
            <Icon name="more" />
          </button>
        )}
      </header>
      <div className="notes-kanban-cards">
        {column.cards.map((card) => (
          <Card
            key={card.id}
            card={card}
            editable={editable}
            onEdit={() => onCard(card)}
          />
        ))}
        {!column.cards.length && (
          <span className="notes-kanban-empty">{tr("kanban_empty")}</span>
        )}
      </div>
      {editable && (
        <button
          type="button"
          className="notes-kanban-add"
          disabled={!canAdd}
          onClick={() => onCard()}
        >
          <Icon name="plus" />
          {tr("kanban_add_card")}
        </button>
      )}
    </section>
  );
}

function Card({
  card,
  editable,
  onEdit,
}: {
  card: KanbanCard;
  editable: boolean;
  onEdit: () => void;
}) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } =
    useDraggable({ id: `card:${card.id}`, disabled: !editable });
  const drop = useDroppable({ id: `card:${card.id}`, disabled: !editable });
  return (
    <div
      ref={(element) => {
        setNodeRef(element);
        drop.setNodeRef(element);
      }}
      data-card-id={card.id}
      className={`notes-kanban-card ${isDragging ? "is-dragging" : ""} ${drop.isOver ? "is-over" : ""}`}
    >
      {editable ? (
        <>
          <button
            type="button"
            className="notes-kanban-text"
            onClick={onEdit}
            onMouseDown={(event) => listeners?.onMouseDown(event)}
          >
            {card.text}
          </button>
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="notes-kanban-grip"
            {...attributes}
            {...listeners}
            aria-label={tr("kanban_drag", { text: card.text })}
            title={tr("kanban_drag_help")}
            onClick={onEdit}
          >
            <Icon name="grip" size={16} />
          </button>
        </>
      ) : (
        <span className="notes-kanban-text">{card.text}</span>
      )}
    </div>
  );
}

function CardDialog({
  columns,
  column,
  card,
  onChange,
  onClose,
}: {
  columns: KanbanColumn[];
  column: KanbanColumn;
  card?: KanbanCard;
  onChange: (columns: KanbanColumn[]) => void;
  onClose: () => void;
}) {
  const originalBefore = card
    ? (column.cards[column.cards.findIndex((item) => item.id === card.id) + 1]
        ?.id ?? "")
    : "";
  const [text, setText] = useState(card?.text ?? "");
  const [destination, setDestination] = useState(column.id);
  const [before, setBefore] = useState(originalBefore);
  const close = () => {
    if (
      (text === (card?.text ?? "") &&
        destination === column.id &&
        before === originalBefore) ||
      window.confirm(tr("leave"))
    )
      onClose();
  };
  const remove = () => {
    if (card && window.confirm(tr("kanban_delete_card_confirm"))) {
      onChange(
        columns.map((column) => ({
          ...column,
          cards: column.cards.filter((item) => item.id !== card.id),
        })),
      );
      onClose();
    }
  };
  return (
    <Dialog
      title={tr(card ? "kanban_edit_card" : "kanban_add_card")}
      onClose={close}
    >
      <form
        className="notes-dialog-body"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const next = columns.map((column) => ({
            ...column,
            cards: column.cards.filter((item) => item.id !== card?.id),
          }));
          const target = next.find((column) => column.id === destination);
          if (!target) return;
          const index = target.cards.findIndex((item) => item.id === before);
          target.cards.splice(index < 0 ? target.cards.length : index, 0, {
            id: card?.id ?? crypto.randomUUID(),
            text: text.trim(),
          });
          onChange(next);
          onClose();
        }}
      >
        <label>
          {tr("kanban_text")}
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            required
            maxLength={2000}
            rows={4}
          />
        </label>
        {card && (
          <>
            <label>
              {tr("kanban_column")}
              <select
                value={destination}
                onChange={(event) => {
                  setDestination(event.target.value);
                  setBefore("");
                }}
              >
                {columns.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("before")}
              <select
                value={before}
                onChange={(event) => setBefore(event.target.value)}
              >
                <option value="">{tr("last")}</option>
                {columns
                  .find((column) => column.id === destination)
                  ?.cards.filter((item) => item.id !== card.id)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {tr("before_page", { title: item.text.slice(0, 80) })}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        <div className="notes-dialog-actions">
          {card && (
            <button type="button" className="danger-button" onClick={remove}>
              {tr("kanban_delete_card")}
            </button>
          )}
          <button type="button" className="secondary-button" onClick={close}>
            {tr("cancel")}
          </button>
          <button className="primary-button" disabled={!text.trim()}>
            {tr(card ? "save" : "kanban_add_card")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ColumnDialog({
  columns,
  column,
  onChange,
  onClose,
}: {
  columns: KanbanColumn[];
  column?: KanbanColumn;
  onChange: (columns: KanbanColumn[]) => void;
  onClose: () => void;
}) {
  const originalBefore = column
    ? (columns[columns.findIndex((item) => item.id === column.id) + 1]?.id ??
      "")
    : "";
  const [title, setTitle] = useState(column?.title ?? "");
  const [before, setBefore] = useState(originalBefore);
  const close = () => {
    if (
      (title === (column?.title ?? "") && before === originalBefore) ||
      window.confirm(tr("leave"))
    )
      onClose();
  };
  return (
    <Dialog
      title={tr(column ? "kanban_edit_column" : "kanban_add_column")}
      onClose={close}
    >
      <form
        className="notes-dialog-body"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return;
          const next = columns.filter((item) => item.id !== column?.id);
          const index = next.findIndex((item) => item.id === before);
          next.splice(index < 0 ? next.length : index, 0, {
            id: column?.id ?? crypto.randomUUID(),
            title: title.trim(),
            cards: column?.cards ?? [],
          });
          onChange(next);
          onClose();
        }}
      >
        <label>
          {tr("kanban_column_name")}
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            maxLength={100}
          />
        </label>
        <label>
          {tr("before")}
          <select
            value={before}
            onChange={(event) => setBefore(event.target.value)}
          >
            <option value="">{tr("last")}</option>
            {columns
              .filter((item) => item.id !== column?.id)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {tr("before_page", { title: item.title })}
                </option>
              ))}
          </select>
        </label>
        <div className="notes-dialog-actions">
          {column && (
            <button
              type="button"
              className="danger-button"
              disabled={columns.length === 1}
              onClick={() => {
                if (
                  window.confirm(
                    tr("kanban_delete_column_confirm", {
                      count: column.cards.length,
                    }),
                  )
                ) {
                  onChange(columns.filter((item) => item.id !== column.id));
                  onClose();
                }
              }}
            >
              {tr("kanban_delete_column")}
            </button>
          )}
          <button type="button" className="secondary-button" onClick={close}>
            {tr("cancel")}
          </button>
          <button className="primary-button" disabled={!title.trim()}>
            {tr("save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
