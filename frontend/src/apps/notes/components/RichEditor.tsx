import { useEffect, useRef, useState } from "react";
import {
  EditorContent,
  useEditor,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Details,
  DetailsSummary,
  DetailsContent,
} from "@tiptap/extension-details";
import Image from "@tiptap/extension-image";
import { DragHandle } from "@tiptap/extension-drag-handle-react";
import { TextSelection } from "@tiptap/pm/state";
import { Dialog, ErrorMessage } from "../../../shared/ui/Dialog";
import { Icon } from "../../../shared/ui/Icon";
import { notesApi } from "../api";
import { tr, type MessageKey } from "../i18n";
import type { PageSummary } from "../types";
import { Kanban, initialColumns } from "./Kanban";

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  parseHTML: () => [{ tag: 'aside[data-type="callout"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    "aside",
    mergeAttributes(HTMLAttributes, {
      "data-type": "callout",
      class: "notes-callout",
    }),
    0,
  ],
});
const blocks = [
  "paragraph",
  "heading1",
  "heading2",
  "heading3",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "callout",
  "details",
  "codeBlock",
  "table",
  "kanban",
  "horizontalRule",
  "image",
] as const;
type Block = (typeof blocks)[number];
const symbols: Record<Block, string> = {
  paragraph: "T",
  heading1: "H₁",
  heading2: "H₂",
  heading3: "H₃",
  bulletList: "•",
  orderedList: "1.",
  taskList: "☑",
  blockquote: "“",
  callout: "!",
  details: "▸",
  codeBlock: "</>",
  table: "▦",
  kanban: "▥",
  horizontalRule: "—",
  image: "▧",
};
function safeLink(value: string) {
  if (/^\/notes\?page=[0-9a-f-]{36}$/.test(value)) return true;
  try {
    const url = new URL(value);
    return (
      ["http:", "https:", "mailto:"].includes(url.protocol) && !url.username
    );
  } catch {
    return false;
  }
}
export function RichEditor({
  content,
  onChange,
  readOnly = false,
  pages = [],
  onReady,
  onBusy,
  onOpenPage,
}: {
  content: JSONContent;
  onChange?: (content: JSONContent) => void;
  readOnly?: boolean;
  pages?: PageSummary[];
  onReady?: (editor: Editor) => void;
  onBusy?: (busy: boolean) => void;
  onOpenPage?: (id: string) => void;
}) {
  const callbacks = useRef({ onChange, onReady, onBusy, onOpenPage });
  callbacks.current = { onChange, onReady, onBusy, onOpenPage };
  const [slash, setSlash] = useState<{
    from: number;
    to: number;
    query: string;
    top: number;
    left: number;
  } | null>(null);
  const [choice, setChoice] = useState(0),
    [insertMenu, setInsertMenu] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false),
    [imageOpen, setImageOpen] = useState(false);
  const [outline, setOutline] = useState(false),
    [revision, setRevision] = useState(0);
  const slashState = useRef({
    items: [] as Block[],
    choose: (_: Block) => {},
    choice: 0,
    visible: false,
  });
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          protocols: ["mailto"],
          isAllowedUri: (url) => safeLink(url),
          HTMLAttributes: {
            target: "_blank",
            rel: "noopener noreferrer nofollow",
          },
        },
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
        a11y: {
          checkboxLabel: (node) =>
            tr("checkbox_label", { text: node.textContent || tr("untitled") }),
        },
      }),
      TableKit.configure({ table: { resizable: true } }),
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder: tr("placeholder") }),
      Details.configure({
        persist: true,
        renderToggleButton: ({ element, isOpen }) => {
          element.setAttribute("aria-label", tr("toggle_label"));
          element.setAttribute("aria-expanded", String(isOpen));
        },
      }),
      DetailsSummary,
      DetailsContent,
      Callout,
      Kanban.configure({ onBusy: (busy) => callbacks.current.onBusy?.(busy) }),
      Image.configure({
        allowBase64: false,
        HTMLAttributes: { loading: "lazy", decoding: "async" },
      }),
    ],
    content,
    editable: !readOnly,
    editorProps: {
      attributes: {
        class: "notes-prose",
        role: "textbox",
        "aria-label": tr("body"),
        "aria-multiline": "true",
        spellcheck: "true",
      },
      handleKeyDown: (_view, event) => {
        const state = slashState.current;
        if (!state.visible) return false;
        if (event.key === "Escape") {
          setSlash(null);
          return true;
        }
        if (["ArrowDown", "ArrowUp"].includes(event.key)) {
          setChoice(
            (n) =>
              (n +
                (event.key === "ArrowDown" ? 1 : -1) +
                Math.max(1, state.items.length)) %
              Math.max(1, state.items.length),
          );
          return true;
        }
        if (event.key === "Enter" && state.items.length) {
          state.choose(state.items[state.choice % state.items.length]);
          return true;
        }
        return false;
      },
      handleClick: (_view, _pos, event) => {
        const anchor = (event.target as HTMLElement).closest("a");
        if (anchor && (readOnly || event.ctrlKey || event.metaKey)) {
          const href = anchor.getAttribute("href") ?? "";
          const match = /^\/notes\?page=([0-9a-f-]{36})$/.exec(href);
          if (match) callbacks.current.onOpenPage?.(match[1]);
          else if (safeLink(href))
            window.open(href, "_blank", "noopener,noreferrer");
          return true;
        }
        return false;
      },
      // Files and remote images must go through the private image upload flow.
      handlePaste: (_view, event) => {
        if (event.clipboardData?.files.length) {
          setImageOpen(true);
          return true;
        }
        return false;
      },
      transformPastedHTML: (html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc.querySelectorAll("img").forEach((image) => {
          if (
            !/^\/api\/v1\/notes\/images\/[0-9a-f-]{36}$/.test(
              image.getAttribute("src") ?? "",
            )
          )
            image.replaceWith(doc.createTextNode(image.alt));
        });
        return doc.body.innerHTML;
      },
    },
    onUpdate: ({ editor }) => {
      callbacks.current.onChange?.(editor.getJSON());
      updateSlash(editor);
      setRevision((n) => n + 1);
    },
    onSelectionUpdate: ({ editor }) => {
      updateSlash(editor);
      setRevision((n) => n + 1);
    },
    onCreate: ({ editor }) => callbacks.current.onReady?.(editor),
  });
  function updateSlash(instance: Editor) {
    if (readOnly || !instance.state.selection.empty) {
      setSlash(null);
      return;
    }
    const { $from, from } = instance.state.selection;
    const text = $from.parent.textBetween(
      0,
      $from.parentOffset,
      "\n",
      "\ufffc",
    );
    const match = /^\/([^\n/]{0,40})$/.exec(text);
    if (match && $from.parent.type.name === "paragraph") {
      const coords = instance.view.coordsAtPos(from);
      setSlash({
        from: from - text.length,
        to: from,
        query: match[1],
        top: coords.bottom + 6,
        left: coords.left,
      });
      setChoice(0);
    } else setSlash(null);
  }
  useEffect(() => {
    if (editor && !editor.schema.nodeFromJSON(content).eq(editor.state.doc))
      editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);
  useEffect(() => {
    editor?.setEditable(!readOnly, false);
    editor?.commands.setMeta("notesReadOnly", readOnly);
  }, [editor, readOnly]);
  useEffect(() => {
    const close = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".notes-slash")
      )
        return;
      setSlash(null);
    };
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, []);
  useEffect(() => {
    if (slash)
      document
        .getElementById(`notes-command-${choice}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [choice]);
  if (!editor) return <p role="status">{tr("loading")}</p>;
  function runBlock(block: Block) {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (slash) chain.deleteRange({ from: slash.from, to: slash.to });
    setSlash(null);
    setInsertMenu(false);
    if (block === "image") {
      chain.run();
      setImageOpen(true);
      return;
    }
    if (block === "paragraph") chain.setParagraph().run();
    else if (block.startsWith("heading"))
      chain
        .toggleHeading({ level: Number(block.slice(-1)) as 1 | 2 | 3 })
        .run();
    else if (block === "bulletList") chain.toggleBulletList().run();
    else if (block === "orderedList") chain.toggleOrderedList().run();
    else if (block === "taskList") chain.toggleTaskList().run();
    else if (block === "blockquote") chain.toggleBlockquote().run();
    else if (block === "codeBlock") chain.toggleCodeBlock().run();
    else if (block === "horizontalRule") chain.setHorizontalRule().run();
    else if (block === "details") chain.setDetails().run();
    else if (block === "callout") chain.toggleWrap("callout").run();
    else if (block === "table")
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    else if (block === "kanban")
      chain
        .insertContent({ type: "kanban", attrs: { columns: initialColumns() } })
        .run();
  }
  const matching = blocks.filter(
    (block) =>
      tr(block)
        .toLocaleLowerCase()
        .includes(slash?.query.toLocaleLowerCase() ?? "") ||
      block.toLowerCase().includes(slash?.query.toLowerCase() ?? ""),
  );
  slashState.current = {
    items: matching,
    choose: runBlock,
    choice,
    visible: !!slash,
  };
  const activeBlock =
    blocks.find((block) =>
      block.startsWith("heading")
        ? editor.isActive("heading", { level: Number(block.slice(-1)) })
        : block !== "paragraph" && editor.isActive(block),
    ) ?? "paragraph";
  const controls: {
    key: MessageKey;
    mark?: string;
    text: string;
    run: () => void;
  }[] = [
    {
      key: "bold",
      mark: "bold",
      text: "B",
      run: () => {
        editor.chain().focus().toggleBold().run();
      },
    },
    {
      key: "italic",
      mark: "italic",
      text: "I",
      run: () => {
        editor.chain().focus().toggleItalic().run();
      },
    },
    {
      key: "underline",
      mark: "underline",
      text: "U",
      run: () => {
        editor.chain().focus().toggleUnderline().run();
      },
    },
    {
      key: "strike",
      mark: "strike",
      text: "S",
      run: () => {
        editor.chain().focus().toggleStrike().run();
      },
    },
    {
      key: "code",
      mark: "code",
      text: "</>",
      run: () => {
        editor.chain().focus().toggleCode().run();
      },
    },
    {
      key: "highlight",
      mark: "highlight",
      text: "H",
      run: () => {
        editor.chain().focus().toggleHighlight().run();
      },
    },
  ];
  const headings: { pos: number; text: string; level: number }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading")
      headings.push({ pos, text: node.textContent, level: node.attrs.level });
  });
  function blockAction(action: "up" | "down" | "copy" | "delete") {
    const { $from } = editor!.state.selection;
    const index = $from.index(0),
      doc = editor!.state.doc;
    if (index >= doc.childCount) return;
    const blocks = Array.from({ length: doc.childCount }, (_, i) =>
      doc.child(i).toJSON(),
    );
    if (action === "up" && index > 0)
      [blocks[index - 1], blocks[index]] = [blocks[index], blocks[index - 1]];
    else if (action === "down" && index < blocks.length - 1)
      [blocks[index + 1], blocks[index]] = [blocks[index], blocks[index + 1]];
    else if (action === "copy")
      blocks.splice(index + 1, 0, structuredClone(blocks[index]));
    else if (action === "delete") blocks.splice(index, 1);
    else return;
    if (!blocks.length) blocks.push({ type: "paragraph" });
    const next = editor!.schema.nodeFromJSON({ type: "doc", content: blocks });
    const transaction = editor!.state.tr.replaceWith(
      0,
      doc.content.size,
      next.content,
    );
    transaction.setSelection(
      TextSelection.near(
        transaction.doc.resolve(
          Math.min($from.pos, transaction.doc.content.size),
        ),
      ),
    );
    editor!.view.dispatch(transaction);
    editor!.commands.focus();
  }
  return (
    <div className="notes-editor" data-revision={revision}>
      {!readOnly && (
        <div
          className="notes-editor-toolbar"
          role="toolbar"
          aria-label={tr("formatting")}
        >
          <select
            aria-label={tr("block_type")}
            value={activeBlock}
            onChange={(event) => runBlock(event.target.value as Block)}
          >
            {blocks
              .filter((b) => !["table", "image", "horizontalRule"].includes(b))
              .map((block) => (
                <option key={block} value={block}>
                  {tr(block)}
                </option>
              ))}
          </select>
          <span className="notes-toolbar-separator" />
          {controls.map(({ key, mark, text, run }) => (
            <button
              key={key}
              type="button"
              className={`notes-format notes-format-${key}`}
              title={tr(key)}
              aria-label={tr(key)}
              aria-pressed={mark ? editor.isActive(mark) : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={run}
            >
              {text}
            </button>
          ))}
          <button
            type="button"
            className="notes-format"
            title={tr("link")}
            aria-label={tr("link")}
            aria-pressed={editor.isActive("link")}
            onClick={() => setLinkOpen(true)}
          >
            <Icon name="link" />
          </button>
          <span className="notes-toolbar-separator" />
          <button
            type="button"
            className="notes-format"
            aria-label={tr("undo")}
            title={tr("undo")}
            disabled={!editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Icon name="restore" />
          </button>
          <button
            type="button"
            className="notes-format notes-redo"
            aria-label={tr("redo")}
            title={tr("redo")}
            disabled={!editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Icon name="restore" />
          </button>
          <button
            type="button"
            className="notes-format"
            aria-label={tr("insert")}
            title={tr("insert")}
            onClick={() => setInsertMenu(true)}
          >
            <Icon name="plus" />
          </button>
          <button
            type="button"
            className="notes-format"
            aria-label={tr("outline")}
            title={tr("outline")}
            aria-pressed={outline}
            onClick={() => setOutline(!outline)}
          >
            <Icon name="list" />
          </button>
        </div>
      )}
      {!readOnly && editor.isActive("table") && (
        <div
          className="notes-table-tools"
          role="toolbar"
          aria-label={tr("table")}
        >
          {(
            [
              ["add_row", () => editor.chain().focus().addRowAfter().run()],
              ["remove_row", () => editor.chain().focus().deleteRow().run()],
              [
                "add_column",
                () => editor.chain().focus().addColumnAfter().run(),
              ],
              [
                "remove_column",
                () => editor.chain().focus().deleteColumn().run(),
              ],
              ["merge_cells", () => editor.chain().focus().mergeCells().run()],
              ["split_cell", () => editor.chain().focus().splitCell().run()],
              [
                "header_row",
                () => editor.chain().focus().toggleHeaderRow().run(),
              ],
              [
                "delete_table",
                () => editor.chain().focus().deleteTable().run(),
              ],
            ] as [MessageKey, () => unknown][]
          ).map(([key, run]) => (
            <button key={key} type="button" onClick={run}>
              {tr(key)}
            </button>
          ))}
        </div>
      )}
      {outline && (
        <nav className="notes-outline" aria-label={tr("outline")}>
          <strong>{tr("outline")}</strong>
          {headings.length ? (
            headings.map((h) => (
              <button
                key={h.pos}
                type="button"
                style={{ paddingInlineStart: (h.level - 1) * 14 + 12 }}
                onClick={() =>
                  editor
                    .chain()
                    .focus(h.pos + 1)
                    .scrollIntoView()
                    .run()
                }
              >
                {h.text || tr("untitled")}
              </button>
            ))
          ) : (
            <p>{tr("no_outline")}</p>
          )}
        </nav>
      )}
      {!readOnly && (
        <DragHandle editor={editor}>
          <button
            type="button"
            className="notes-block-grip"
            aria-label={tr("drag_block")}
            title={tr("drag_block")}
          >
            <Icon name="grip" />
          </button>
        </DragHandle>
      )}
      <EditorContent editor={editor} />
      {!readOnly && (
        <div className="notes-block-actions" aria-label={tr("drag_block")}>
          {(
            [
              ["up", "block_up", "up"],
              ["down", "block_down", "down"],
              ["copy", "block_duplicate", "copy"],
              ["delete", "block_delete", "trash"],
            ] as const
          ).map(([action, key, icon]) => (
            <button
              type="button"
              key={action}
              aria-label={tr(key)}
              title={tr(key)}
              onClick={() => blockAction(action)}
            >
              <Icon name={icon} />
            </button>
          ))}
          <span>{tr("shortcut_markdown")}</span>
        </div>
      )}
      {slash && (
        <div
          className="notes-slash"
          role="listbox"
          aria-label={tr("insert")}
          style={{
            top: Math.min(slash.top, window.innerHeight - 310),
            left: Math.max(12, Math.min(slash.left, window.innerWidth - 292)),
          }}
        >
          <p>{tr("insert")}</p>
          {matching.length ? (
            matching.map((block, i) => (
              <button
                id={`notes-command-${i}`}
                type="button"
                key={block}
                role="option"
                aria-selected={i === choice}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runBlock(block)}
              >
                <span aria-hidden="true">{symbols[block]}</span>
                {tr(block)}
              </button>
            ))
          ) : (
            <p>{tr("slash_empty")}</p>
          )}
        </div>
      )}
      {insertMenu && (
        <Dialog title={tr("insert")} onClose={() => setInsertMenu(false)}>
          <div className="notes-command-grid">
            {blocks.map((block) => (
              <button type="button" key={block} onClick={() => runBlock(block)}>
                <span aria-hidden="true">{symbols[block]}</span>
                {tr(block)}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {linkOpen && (
        <LinkDialog
          editor={editor}
          pages={pages}
          onClose={() => setLinkOpen(false)}
        />
      )}
      {imageOpen && (
        <ImageDialog
          editor={editor}
          onBusy={(value) => callbacks.current.onBusy?.(value)}
          onClose={() => setImageOpen(false)}
        />
      )}
    </div>
  );
}
function LinkDialog({
  editor,
  pages,
  onClose,
}: {
  editor: Editor;
  pages: PageSummary[];
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string>(
      editor.getAttributes("link").href ?? "",
    ),
    [error, setError] = useState("");
  function apply(value: string) {
    if (!safeLink(value)) {
      setError(tr("invalid_link"));
      return;
    }
    if (editor.state.selection.empty && !editor.isActive("link")) {
      const page = pages.find((p) => value === `/notes?page=${p.id}`);
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: page?.title || value,
          marks: [{ type: "link", attrs: { href: value } }],
        })
        .run();
    } else
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: value })
        .run();
    onClose();
  }
  return (
    <Dialog title={tr("link_title")} onClose={onClose}>
      <form
        className="notes-dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          apply(url.trim());
        }}
      >
        <label>
          {tr("link_url")}
          <input
            type="text"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://"
          />
        </label>
        <label>
          {tr("link_page")}
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) apply(`/notes?page=${e.target.value}`);
            }}
          >
            <option value="">{tr("pages")}</option>
            {pages
              .filter((p) => !p.effective_archived)
              .map((page) => (
                <option key={page.id} value={page.id}>
                  {page.icon} {page.title || tr("untitled")}
                </option>
              ))}
          </select>
        </label>
        <ErrorMessage message={error} />
        <div className="notes-dialog-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              onClose();
            }}
          >
            {tr("remove_link")}
          </button>
          <button className="primary-button" type="submit">
            {tr("apply")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
function ImageDialog({
  editor,
  onClose,
  onBusy,
}: {
  editor: Editor;
  onClose: () => void;
  onBusy: (value: boolean) => void;
}) {
  const [file, setFile] = useState<File | null>(null),
    [alt, setAlt] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const alive = useRef(true),
    pending = useRef(false);
  useEffect(
    () => () => {
      alive.current = false;
      onBusy(false);
    },
    [],
  );
  async function upload() {
    if (pending.current) return;
    if (
      !file ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError(tr("image_invalid"));
      return;
    }
    pending.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const image = await notesApi.image(btoa(binary));
      if (!alive.current || editor.isDestroyed) return;
      editor
        .chain()
        .focus()
        .setImage({ src: image.src, alt: alt.trim() })
        .run();
      onClose();
    } catch (e) {
      if (alive.current && (e as Error).name !== "AbortError")
        setError((e as Error).message);
    } finally {
      pending.current = false;
      if (alive.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  return (
    <Dialog
      title={tr("image")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="notes-dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          void upload();
        }}
      >
        <p className="muted">{tr("image_help")}</p>
        <label>
          {tr("file")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label>
          {tr("image_alt")}
          <input
            maxLength={500}
            value={alt}
            disabled={busy}
            onChange={(e) => setAlt(e.target.value)}
          />
        </label>
        <ErrorMessage message={error} />
        <div className="notes-dialog-actions">
          <button
            type="submit"
            className="primary-button"
            disabled={busy || !file}
          >
            {tr(busy ? "uploading" : "image_upload")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
