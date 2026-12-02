"""Versioned document vocabulary. Never store HTML or fetch a document URL."""

import json
import re
from urllib.parse import urlsplit
from uuid import UUID

from life_app.apps.notes.messages import tr

EMPTY = {"type": "doc", "content": [{"type": "paragraph"}]}
BLOCKS = {
    "paragraph",
    "heading",
    "bulletList",
    "orderedList",
    "taskList",
    "blockquote",
    "codeBlock",
    "horizontalRule",
    "table",
    "details",
    "callout",
    "image",
    "kanban",
}
INLINE = {"text", "hardBreak"}
MARKS = {"bold", "italic", "strike", "underline", "code", "highlight", "link"}
IMAGE_PATH = re.compile(r"/api/v1/notes/images/([0-9a-f-]{36})$")
PAGE_PATH = re.compile(r"/notes\?page=([0-9a-f-]{36})$")


def safe_url(value):
    if not isinstance(value, str) or len(value) > 2048 or any(ord(c) < 32 for c in value):
        raise ValueError(tr("url"))
    if match := PAGE_PATH.fullmatch(value):
        UUID(match[1])
        return value
    parsed = urlsplit(value)
    if parsed.scheme in {"http", "https"} and parsed.hostname and not parsed.username:
        return value
    if parsed.scheme == "mailto" and parsed.path and "@" in parsed.path:
        return value
    raise ValueError(tr("url"))


def validate_document(doc):
    if not isinstance(doc, dict) or doc.get("type") != "doc":
        raise ValueError(tr("document"))
    if len(json.dumps(doc, ensure_ascii=False).encode()) > 1_000_000:
        raise ValueError(tr("document_limit"))
    count, characters = 0, 0

    def fail():
        raise ValueError(tr("document"))

    def walk(node, depth):
        nonlocal count, characters
        count += 1
        if count > 10_000 or depth > 16:
            raise ValueError(tr("document_limit"))
        if not isinstance(node, dict) or set(node) - {"type", "attrs", "content", "text", "marks"}:
            fail()
        kind = node.get("type")
        if not isinstance(kind, str):
            fail()
        if kind not in BLOCKS | INLINE | {
            "doc",
            "listItem",
            "taskItem",
            "tableRow",
            "tableCell",
            "tableHeader",
            "detailsSummary",
            "detailsContent",
        }:
            fail()
        attrs = node.get("attrs", {})
        if not isinstance(attrs, dict):
            fail()
        allowed = {
            "heading": {"level"},
            "orderedList": {"start", "type"},
            "taskItem": {"checked"},
            "codeBlock": {"language"},
            "details": {"open"},
            "image": {"src", "alt", "title", "width", "height"},
            "kanban": {"columns"},
            "tableCell": {"colspan", "rowspan", "colwidth", "align"},
            "tableHeader": {"colspan", "rowspan", "colwidth", "align"},
        }.get(kind, set())
        if set(attrs) - allowed:
            fail()
        if kind == "kanban":
            columns = attrs.get("columns")
            if not isinstance(columns, list) or not 1 <= len(columns) <= 20:
                fail()
            identifiers = set()
            card_count = 0

            def identifier(value):
                if not isinstance(value, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", value):
                    fail()
                if value in identifiers:
                    fail()
                identifiers.add(value)

            def label(value, limit):
                if (
                    not isinstance(value, str)
                    or not value.strip()
                    or len(value) > limit
                    or any(ord(char) < 32 and char not in "\n\t" for char in value)
                ):
                    fail()
                return len(value)

            for column in columns:
                if not isinstance(column, dict) or set(column) != {"id", "title", "cards"}:
                    fail()
                identifier(column["id"])
                characters += label(column["title"], 100)
                if not isinstance(column["cards"], list):
                    fail()
                card_count += len(column["cards"])
                if card_count > 500:
                    raise ValueError(tr("document_limit"))
                for card in column["cards"]:
                    if not isinstance(card, dict) or set(card) != {"id", "text"}:
                        fail()
                    identifier(card["id"])
                    characters += label(card["text"], 2000)
            count += len(columns) + card_count
            if count > 10_000:
                raise ValueError(tr("document_limit"))
        if kind == "heading" and (
            type(attrs.get("level")) is not int or attrs["level"] not in (1, 2, 3)
        ):
            fail()
        if kind == "orderedList":
            if (
                type(attrs.get("start", 1)) is not int
                or not 1 <= attrs.get("start", 1) <= 1_000_000
            ):
                fail()
            if attrs.get("type") not in (None, "1", "a", "A", "i", "I"):
                fail()
        if kind == "taskItem" and type(attrs.get("checked", False)) is not bool:
            fail()
        if kind == "details" and type(attrs.get("open", False)) is not bool:
            fail()
        if kind == "codeBlock" and attrs.get("language") is not None:
            if not isinstance(attrs["language"], str) or len(attrs["language"]) > 40:
                fail()
        if kind in {"tableCell", "tableHeader"}:
            for key in ("colspan", "rowspan"):
                if type(attrs.get(key, 1)) is not int or not 1 <= attrs.get(key, 1) <= 50:
                    fail()
            widths = attrs.get("colwidth")
            if widths is not None and (
                not isinstance(widths, list)
                or len(widths) > 50
                or any(type(w) is not int or not 0 <= w <= 4000 for w in widths)
            ):
                fail()
            if attrs.get("align") not in (None, "left", "right", "center"):
                fail()
        if kind == "image":
            if not isinstance(attrs.get("src"), str) or not IMAGE_PATH.fullmatch(attrs["src"]):
                fail()
            UUID(IMAGE_PATH.fullmatch(attrs["src"])[1])
            for key in ("alt", "title"):
                if attrs.get(key) is not None and (
                    not isinstance(attrs[key], str) or len(attrs[key]) > 500
                ):
                    fail()
            for key in ("width", "height"):
                if attrs.get(key) is not None and (
                    type(attrs[key]) is not int or not 1 <= attrs[key] <= 4000
                ):
                    fail()
        text = node.get("text")
        if kind == "text":
            if not isinstance(text, str) or not text or "content" in node or attrs:
                fail()
            characters += len(text)
            if "\x00" in text:
                fail()
        elif text is not None:
            fail()
        marks = node.get("marks", [])
        if not isinstance(marks, list) or len(marks) > 7 or (marks and kind != "text"):
            fail()
        seen = set()
        for mark in marks:
            if not isinstance(mark, dict) or set(mark) - {"type", "attrs"}:
                fail()
            name = mark.get("type")
            if not isinstance(name, str):
                fail()
            if name not in MARKS or name in seen:
                fail()
            seen.add(name)
            a = mark.get("attrs", {})
            if not isinstance(a, dict):
                fail()
            if name == "link":
                if set(a) - {"href", "target", "rel", "class", "title"}:
                    fail()
                safe_url(a.get("href"))
                # Canonical attributes make pasted content safe in every renderer.
                mark["attrs"] = {
                    "href": a["href"],
                    "target": "_blank",
                    "rel": "noopener noreferrer nofollow",
                    "class": None,
                }
            elif name == "highlight":
                if set(a) - {"color"} or a.get("color") not in (
                    None,
                    "#fef08a",
                    "#bbf7d0",
                    "#bfdbfe",
                    "#fbcfe8",
                ):
                    fail()
            elif a:
                fail()
        children = node.get("content", [])
        if not isinstance(children, list):
            fail()
        if any(not isinstance(c, dict) or not isinstance(c.get("type"), str) for c in children):
            fail()
        child_types = {c.get("type") for c in children}
        if len(children) != sum(isinstance(c, dict) for c in children):
            fail()
        if kind in {"paragraph", "heading", "detailsSummary"}:
            valid = child_types <= INLINE
        elif kind == "codeBlock":
            valid = child_types <= {"text"} and all(not c.get("marks") for c in children)
        elif kind in {"doc", "blockquote", "callout", "detailsContent", "tableCell", "tableHeader"}:
            valid = bool(children) and child_types <= BLOCKS
        elif kind in {"bulletList", "orderedList"}:
            valid = bool(children) and child_types <= {"listItem"}
        elif kind == "taskList":
            valid = bool(children) and child_types <= {"taskItem"}
        elif kind in {"listItem", "taskItem"}:
            valid = (
                bool(children) and children[0].get("type") == "paragraph" and child_types <= BLOCKS
            )
        elif kind == "table":
            valid = 1 <= len(children) <= 100 and child_types <= {"tableRow"}
            # Refuse ragged grids and spans extending beyond the table.
            grid = [0] * 50
            width = None
            for row in children:
                if not isinstance(row.get("content", []), list):
                    fail()
                column = 0
                for cell in row.get("content", []):
                    if not isinstance(cell, dict) or not isinstance(cell.get("attrs", {}), dict):
                        fail()
                    while column < 50 and grid[column]:
                        column += 1
                    ca = cell.get("attrs") or {}
                    span, rows = ca.get("colspan", 1), ca.get("rowspan", 1)
                    if (
                        type(span) is not int
                        or type(rows) is not int
                        or span < 1
                        or rows < 1
                        or column + span > 50
                    ):
                        fail()
                    if any(grid[column : column + span]):
                        fail()
                    grid[column : column + span] = [rows] * span
                    column += span
                occupied = max((i + 1 for i, n in enumerate(grid) if n), default=0)
                if width is None:
                    width = occupied
                if occupied != width or not all(grid[:width]):
                    fail()
                grid = [max(0, n - 1) for n in grid]
            if any(grid):
                fail()
        elif kind == "tableRow":
            valid = 1 <= len(children) <= 50 and child_types <= {"tableCell", "tableHeader"}
        elif kind == "details":
            valid = [c.get("type") for c in children] == ["detailsSummary", "detailsContent"]
        else:
            valid = not children
        if not valid:
            fail()
        for child in children:
            walk(child, depth + 1)

    walk(doc, 0)
    if characters > 200_000:
        raise ValueError(tr("document_limit"))
    return doc


def nodes(doc):
    yield doc
    for child in doc.get("content", []):
        yield from nodes(child)


def plain_text(doc):
    def extract(node):
        if node["type"] == "text":
            return node["text"]
        if node["type"] == "hardBreak":
            return "\n"
        if node["type"] == "kanban":
            return (
                "\n".join(
                    value
                    for column in node["attrs"]["columns"]
                    for value in [column["title"], *(card["text"] for card in column["cards"])]
                )
                + "\n"
            )
        value = "".join(extract(c) for c in node.get("content", []))
        return value + ("\n" if node["type"] in BLOCKS else "")

    return extract(doc).strip()


def references(doc):
    pages, images = set(), set()
    for node in nodes(doc):
        if node["type"] == "image":
            images.add(UUID(IMAGE_PATH.fullmatch(node["attrs"]["src"])[1]))
        for mark in node.get("marks", []):
            if mark["type"] == "link" and (match := PAGE_PATH.fullmatch(mark["attrs"]["href"])):
                pages.add(UUID(match[1]))
    return pages, images
