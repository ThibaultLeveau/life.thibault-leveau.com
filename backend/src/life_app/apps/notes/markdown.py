"""Bounded Markdown interchange; raw HTML and remote image loading are disabled."""

import re

from markdown_it import MarkdownIt

from life_app.apps.notes import documents, service
from life_app.apps.notes import schemas as s


def inline(tokens):
    result, marks = [], []
    names = {"strong": "bold", "em": "italic", "s": "strike", "link": "link"}
    for token in tokens or []:
        name = token.type.removesuffix("_open").removesuffix("_close")
        if token.type.endswith("_open") and name in names:
            mark = {"type": names[name]}
            if name == "link":
                try:
                    mark["attrs"] = {"href": documents.safe_url(token.attrGet("href"))}
                except ValueError:
                    mark = None
            marks.append(mark)
        elif token.type.endswith("_close") and name in names:
            if marks:
                marks.pop()
        elif token.type == "hardbreak":
            result.append({"type": "hardBreak"})
        else:
            text = "\n" if token.type == "softbreak" else token.content
            if token.type == "image":
                # Imported remote images remain visible links, never network requests.
                text = token.content or token.attrGet("src") or "image"
                try:
                    link = {
                        "type": "link",
                        "attrs": {"href": documents.safe_url(token.attrGet("src"))},
                    }
                except ValueError:
                    link = None
                active = [link] if link else []
            else:
                active = [m.copy() for m in marks if m]
                if token.type == "code_inline":
                    active = [{"type": "code"}]
            if text:
                result.append(
                    {"type": "text", "text": text, **({"marks": active} if active else {})}
                )
    return result


def parse(markdown):
    parser = MarkdownIt("commonmark", {"html": False, "maxNesting": 16}).enable(
        ["table", "strikethrough"]
    )
    root = {"type": "doc", "content": []}
    stack = [root]
    names = {
        "paragraph": "paragraph",
        "heading": "heading",
        "bullet_list": "bulletList",
        "ordered_list": "orderedList",
        "list_item": "listItem",
        "blockquote": "blockquote",
        "table": "table",
        "tr": "tableRow",
        "th": "tableHeader",
        "td": "tableCell",
    }
    for token in parser.parse(markdown):
        name = token.type.removesuffix("_open").removesuffix("_close")
        if name in {"thead", "tbody"}:
            continue
        if token.type.endswith("_open") and name in names:
            node = {"type": names[name], "content": []}
            if name == "heading":
                node["attrs"] = {"level": min(3, int(token.tag[1]))}
            if name == "ordered_list":
                node["attrs"] = {"start": int(token.attrGet("start") or 1)}
            stack[-1]["content"].append(node)
            stack.append(node)
            if name in {"td", "th"}:
                paragraph = {"type": "paragraph", "content": []}
                node["content"].append(paragraph)
                stack.append(paragraph)
        elif token.type.endswith("_close") and name in names:
            if name in {"td", "th"}:
                stack.pop()
            stack.pop()
        elif token.type == "inline":
            stack[-1]["content"].extend(inline(token.children))
        elif token.type in {"fence", "code_block"}:
            content = token.content.rstrip("\n")
            stack[-1]["content"].append(
                {
                    "type": "codeBlock",
                    "attrs": {
                        "language": token.info.strip().split()[0][:40]
                        if token.info.strip()
                        else None
                    },
                    "content": [{"type": "text", "text": content}] if content else [],
                }
            )
        elif token.type == "hr":
            stack[-1]["content"].append({"type": "horizontalRule"})
    for node in documents.nodes(root):
        if node["type"] != "bulletList":
            continue
        children = node["content"]
        is_tasks = all(
            c.get("content")
            and c["content"][0].get("content")
            and re.match(r"^\[[ xX]\] ", c["content"][0]["content"][0].get("text", ""))
            for c in children
        )
        if is_tasks:
            node["type"] = "taskList"
            for child in children:
                child["type"] = "taskItem"
                first = child["content"][0]["content"][0]
                child["attrs"] = {"checked": first["text"][1].lower() == "x"}
                first["text"] = first["text"][4:]
                if not first["text"]:
                    child["content"][0]["content"].pop(0)
    if not root["content"]:
        root["content"] = [{"type": "paragraph"}]
    return documents.validate_document(root)


def escape(text):
    return re.sub(r"([\\`*_\[\]<>~#|])", r"\\\1", text)


def render(node, nested=False):
    kind = node["type"]
    children = node.get("content", [])
    if kind == "text":
        text = escape(node["text"])
        for mark in node.get("marks", []):
            name = mark["type"]
            wrapper = {"bold": "**", "italic": "*", "strike": "~~"}.get(name)
            if wrapper:
                text = wrapper + text + wrapper
            if name == "code":
                delimiter = "`" * (
                    max((len(m) for m in re.findall(r"`+", node["text"])), default=0) + 1
                )
                text = delimiter + " " + node["text"] + " " + delimiter
            if name == "link":
                href = (
                    mark["attrs"]["href"]
                    .replace(" ", "%20")
                    .replace("(", "%28")
                    .replace(")", "%29")
                )
                text = f"[{text}]({href})"
        return text
    if kind == "hardBreak":
        return "  \n"
    if kind == "image":
        return f"![{escape(node['attrs'].get('alt') or '')}]({node['attrs']['src']})\n\n"
    if kind == "horizontalRule":
        return "---\n\n"
    if kind == "kanban":
        return (
            "\n\n".join(
                "### "
                + " ".join(escape(column["title"]).splitlines())
                + "\n\n"
                + "\n".join(
                    "- " + escape(card["text"]).replace("\n", "\n  ") for card in column["cards"]
                )
                for column in node["attrs"]["columns"]
            )
            + "\n\n"
        )
    if kind == "codeBlock":
        text = "".join(c.get("text", "") for c in children)
        fence = "`" * max(3, max((len(m) + 1 for m in re.findall(r"`+", text)), default=3))
        language = re.sub(r"[^a-zA-Z0-9_+-]", "", node.get("attrs", {}).get("language") or "")
        return f"{fence}{language}\n{text}\n{fence}\n\n"
    if kind in {"bulletList", "orderedList", "taskList"}:
        lines = []
        for i, child in enumerate(children, node.get("attrs", {}).get("start", 1)):
            prefix = f"{i}. " if kind == "orderedList" else "- "
            if kind == "taskList":
                prefix += "[x] " if child.get("attrs", {}).get("checked") else "[ ] "
            content = "".join(render(c, True) for c in child.get("content", [])).strip()
            lines.append(prefix + content.replace("\n", "\n" + " " * len(prefix)))
        return "\n".join(lines) + "\n\n"
    if kind == "table":
        rows = [
            [" ".join(render(c).strip().splitlines()) for c in row.get("content", [])]
            for row in children
        ]
        if not rows:
            return ""
        lines = ["| " + " | ".join(row) + " |" for row in rows]
        lines.insert(1, "| " + " | ".join("---" for _ in rows[0]) + " |")
        return "\n".join(lines) + "\n\n"
    text = "".join(render(c, nested) for c in children)
    if kind == "heading":
        return "#" * node["attrs"]["level"] + " " + text + "\n\n"
    if kind == "detailsSummary":
        return "**" + text + "**\n\n"
    if kind in {"blockquote", "callout"}:
        return "\n".join("> " + line for line in text.rstrip().splitlines()) + "\n\n"
    if kind == "paragraph":
        return text + ("\n" if nested else "\n\n")
    return text


def import_page(db, user, payload):
    try:
        content = parse(payload.markdown)
    except (ValueError, KeyError, TypeError, RecursionError):
        service.error("import")
    title = payload.title.strip()
    if not title and content["content"][0]["type"] == "heading":
        title = documents.plain_text(content["content"].pop(0))[:200]
        if not content["content"]:
            content["content"] = [{"type": "paragraph"}]
    return service.create_page(
        db,
        user,
        s.CreatePage(id=payload.id, parent_id=payload.parent_id, title=title, content=content),
    )


def export_page(db, user, id):
    page = service.owned(db, user, id)
    title = re.sub(r"[^\w .-]", "", page.title).strip(". ")[:100] or "note"
    return s.ExportOutput(
        filename=title + ".md",
        markdown=("# " + escape(page.title) + "\n\n" if page.title else "")
        + render(page.content).rstrip()
        + "\n",
        document=s.PageFields.model_validate(service.snapshot(page)),
    )
