"""Real PostgreSQL and HTTP coverage for writing, ownership, history and lifecycle."""

import base64
import io
from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from life_app.apps.notes import models as m
from life_app.apps.notes import schemas as s
from life_app.apps.notes.documents import validate_document
from life_app.apps.registry import APPLICATIONS
from life_app.platform.assistant.definition import ActionContext
from life_app.platform.auth.models import User


@pytest.fixture
def client(authenticated_client):
    response = authenticated_client.put("/api/v1/applications/notes", json={"enabled": True})
    assert response.status_code == 200
    return authenticated_client


def request(client, method, path, body=None, status=200):
    response = client.request(method, "/api/v1/notes" + path, json=body)
    assert response.status_code == status, response.text
    return response.json()


def doc(text):
    return {
        "type": "doc",
        "content": [{"type": "paragraph", "content": [{"type": "text", "text": text}]}],
    }


def create(client, title="A thought", **fields):
    return request(client, "POST", "/pages", {"id": str(uuid4()), "title": title, **fields}, 201)


def save(client, page, **patch):
    payload = {key: page[key] for key in s.PageFields.model_fields}
    payload.update(patch, expected_version=page["version"])
    return request(client, "PUT", f"/pages/{page['id']}", payload)


def kanban_document():
    return {
        "type": "doc",
        "content": [
            {
                "type": "kanban",
                "attrs": {
                    "columns": [
                        {
                            "id": "todo",
                            "title": "To do",
                            "cards": [
                                {"id": "first", "text": "First idea\nOne text only"},
                                {"id": "second", "text": "Second idea"},
                            ],
                        },
                        {"id": "done", "title": "Done", "cards": []},
                    ]
                },
            }
        ],
    }


def test_kanban_api_moves_history_export_search_ownership_and_reactivation(client, app):
    original = kanban_document()
    page = create(client, "Board", content=original)
    assert request(client, "GET", "/search?q=first%20idea")["total"] == 1
    changed = deepcopy(original)
    columns = changed["content"][0]["attrs"]["columns"]
    columns[1]["cards"].append(columns[0]["cards"].pop(0))
    columns[0]["title"] = "Later"
    moved = save(client, page, content=changed)
    assert request(client, "GET", f"/pages/{page['id']}")["content"] == changed
    exported = request(client, "GET", f"/pages/{page['id']}/export")
    assert exported["document"]["content"] == changed
    assert "### Later\n\n- Second idea" in exported["markdown"]
    assert "### Done\n\n- First idea\n  One text only" in exported["markdown"]
    copied = create(
        client,
        "JSON import",
        **{key: value for key, value in exported["document"].items() if key != "title"},
    )
    assert copied["content"] == changed
    stale = {key: page[key] for key in s.PageFields.model_fields}
    request(client, "PUT", f"/pages/{page['id']}", {**stale, "expected_version": 1}, 409)
    with TestClient(app) as other:
        session = other.post(
            "/api/v1/auth/session", json={"username": "bob", "password": "synthetic-test-password"}
        ).json()
        other.headers["X-CSRF-Token"] = session["csrf_token"]
        other.put("/api/v1/applications/notes", json={"enabled": True})
        request(other, "GET", f"/pages/{page['id']}", status=404)
        request(other, "PUT", f"/pages/{page['id']}", {**stale, "expected_version": 2}, 404)
    archived = request(
        client, "PUT", f"/pages/{page['id']}/archive", {"expected_version": 2, "archived": True}
    )
    client.put("/api/v1/applications/notes", json={"enabled": False})
    request(client, "GET", f"/pages/{page['id']}", status=403)
    client.put("/api/v1/applications/notes", json={"enabled": True})
    restored = request(
        client,
        "PUT",
        f"/pages/{page['id']}/archive",
        {"expected_version": archived["version"], "archived": False},
    )
    assert restored["content"] == moved["content"]
    history = request(client, "GET", f"/pages/{page['id']}/revisions")
    restored = request(
        client,
        "POST",
        f"/pages/{page['id']}/revisions/{history[-1]['id']}/restore",
        {"expected_version": restored["version"]},
    )
    assert restored["content"] == original


@pytest.mark.parametrize(
    "invalid",
    [
        [],
        None,
        "columns",
        [{}],
        [{"id": "column", "title": "", "cards": []}],
        [{"id": "column", "title": "X" * 101, "cards": []}],
        [{"id": "column", "title": "Title", "cards": None}],
        [{"id": "bad id", "title": "Title", "cards": []}],
        [{"id": "column", "title": "Title", "cards": [], "color": "red"}],
        [{"id": "column", "title": "Title", "cards": [{"id": "card", "text": " "}]}],
        [{"id": "column", "title": "Title", "cards": [{"id": "card", "text": "X" * 2001}]}],
        [{"id": "column", "title": "Title", "cards": [{"id": "card", "text": "\x00"}]}],
        [
            {
                "id": "column",
                "title": "Title",
                "cards": [{"id": "card", "text": {"title": "Nested"}}],
            }
        ],
        [
            {
                "id": "column",
                "title": "Title",
                "cards": [{"id": "card", "text": "One", "description": "Two"}],
            }
        ],
        [{"id": "column", "title": "Title", "cards": [{"id": "column", "text": "Duplicate id"}]}],
        [{"id": str(index), "title": "Title", "cards": []} for index in range(21)],
        [
            {
                "id": "column",
                "title": "Title",
                "cards": [{"id": str(index), "text": "Card"} for index in range(501)],
            }
        ],
        [
            {"id": str(index), "title": "Title", "cards": [{"id": "repeated", "text": "Card"}]}
            for index in range(2)
        ],
        [{"id": "repeated", "title": "Title", "cards": []} for index in range(2)],
        [
            {
                "id": "column",
                "title": "Title",
                "cards": [{"id": str(index), "text": "X" * 2000} for index in range(101)],
            }
        ],
    ],
)
def test_kanban_closed_contract_and_limits(invalid):
    with pytest.raises(ValueError):
        validate_document(
            {"type": "doc", "content": [{"type": "kanban", "attrs": {"columns": invalid}}]}
        )


def test_kanban_invalid_save_is_atomic(client):
    page = create(client, content=kanban_document())
    content = kanban_document()
    content["content"][0]["attrs"]["columns"][0]["cards"][0]["description"] = "Extra text"
    fields = {key: page[key] for key in s.PageFields.model_fields}
    request(
        client,
        "PUT",
        f"/pages/{page['id']}",
        {**fields, "content": content, "expected_version": 1},
        422,
    )
    assert request(client, "GET", f"/pages/{page['id']}") == page
    assert len(request(client, "GET", f"/pages/{page['id']}/revisions")) == 1


def test_writing_history_conflict_recovery_and_noop(client):
    first = create(client, "Research", content=doc("Original writing"), tags=["Ideas"])
    assert first["version"] == 1
    saved = save(client, first, title="Research notebook", content=doc("Revised writing"))
    assert saved["version"] == 2
    assert save(client, saved)["version"] == 2
    stale = {key: first[key] for key in s.PageFields.model_fields}
    request(client, "PUT", f"/pages/{first['id']}", {**stale, "expected_version": 1}, 409)
    history = request(client, "GET", f"/pages/{first['id']}/revisions")
    assert [r["version"] for r in history] == [2, 1]
    old = request(client, "GET", f"/pages/{first['id']}/revisions/{history[-1]['id']}")
    assert old["snapshot"]["content"] == doc("Original writing")
    restored = request(
        client,
        "POST",
        f"/pages/{first['id']}/revisions/{history[-1]['id']}/restore",
        {"expected_version": 2},
    )
    assert restored["version"] == 3 and restored["content"] == first["content"]
    assert len(request(client, "GET", f"/pages/{first['id']}/revisions")) == 3
    assert request(client, "GET", "/search?q=original")["total"] == 1
    assert request(client, "GET", "/search?q=ideas")["total"] == 1
    assert request(client, "GET", "/search?q=revised")["total"] == 0


def test_hierarchy_cycle_order_archive_and_reactivation(client):
    root = create(client, "Root")
    child = create(client, "Child", parent_id=root["id"], content=doc("Keep me"))
    other = create(client, "Other")
    request(
        client,
        "PUT",
        f"/pages/{root['id']}/location",
        {"expected_version": 1, "parent_id": child["id"]},
        409,
    )
    moved = request(
        client,
        "PUT",
        f"/pages/{other['id']}/location",
        {"expected_version": 1, "parent_id": root["id"], "before_id": child["id"]},
    )
    assert moved["position"] == 0
    archived = request(
        client, "PUT", f"/pages/{root['id']}/archive", {"expected_version": 1, "archived": True}
    )
    data = request(client, "GET", "/state")
    assert all(p["effective_archived"] for p in data["pages"])
    assert request(client, "GET", "/search?q=keep")["total"] == 0
    assert request(client, "GET", "/search?q=keep&include_archived=true")["total"] == 1
    request(client, "POST", "/pages", {"id": str(uuid4()), "parent_id": child["id"]}, 409)
    assert client.put("/api/v1/applications/notes", json={"enabled": False}).status_code == 200
    assert client.get("/api/v1/notes/state").status_code == 403
    client.put("/api/v1/applications/notes", json={"enabled": True})
    assert request(client, "GET", "/state") == data
    request(
        client,
        "PUT",
        f"/pages/{root['id']}/archive",
        {"expected_version": archived["version"], "archived": False},
    )
    assert request(client, "GET", f"/pages/{child['id']}")["content"] == doc("Keep me")
    assert not any(p["effective_archived"] for p in request(client, "GET", "/state")["pages"])


def test_idempotent_creation_duplicate_backlinks_and_lock(client):
    first = create(client, "Parent", is_template=True)
    content = {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [
                    {
                        "type": "text",
                        "text": "Parent reference",
                        "marks": [
                            {"type": "link", "attrs": {"href": f"/notes?page={first['id']}"}}
                        ],
                    }
                ],
            }
        ],
    }
    child = create(client, "Child", parent_id=first["id"], content=content)
    assert request(client, "GET", f"/pages/{first['id']}")["backlinks"][0]["id"] == child["id"]
    copied = request(
        client,
        "POST",
        f"/pages/{first['id']}/duplicate",
        {
            "id": str(uuid4()),
            "expected_version": 1,
            "expected_workspace_version": child["workspace_version"],
        },
        201,
    )
    assert not copied["is_template"]
    copied_child = next(
        p for p in request(client, "GET", "/state")["pages"] if p["parent_id"] == copied["id"]
    )
    assert (
        request(client, "GET", f"/pages/{copied['id']}")["backlinks"][0]["id"] == copied_child["id"]
    )
    locked = save(client, first, locked=True)
    payload = {key: locked[key] for key in s.PageFields.model_fields}
    request(
        client,
        "PUT",
        f"/pages/{first['id']}",
        {**payload, "content": doc("Lost"), "expected_version": locked["version"]},
        409,
    )
    starred = save(client, locked, favorite=True)
    assert starred["favorite"]
    unlocked = save(client, starred, locked=False, content=doc("Writing immediately after unlock"))
    assert not unlocked["locked"] and unlocked["content"] == doc("Writing immediately after unlock")
    body = {"id": str(uuid4()), "title": "Retry"}
    one = request(client, "POST", "/pages", body, 201)
    assert request(client, "POST", "/pages", body, 201) == one
    request(client, "POST", "/pages", {**body, "title": "Different"}, 409)


def test_private_images_links_pages_and_history(client, app):
    image = Image.new("RGB", (40, 30), "red")
    stream = io.BytesIO()
    image.save(stream, format="PNG")
    uploaded = request(
        client,
        "POST",
        "/images",
        {"id": str(uuid4()), "data": base64.b64encode(stream.getvalue()).decode()},
        201,
    )
    original_image = {"id": uploaded["id"], "data": base64.b64encode(stream.getvalue()).decode()}
    assert request(client, "POST", "/images", original_image, 201) == uploaded
    different = io.BytesIO()
    Image.new("RGB", (40, 30), "blue").save(different, format="PNG")
    request(
        client,
        "POST",
        "/images",
        {"id": uploaded["id"], "data": base64.b64encode(different.getvalue()).decode()},
        409,
    )
    image_response = client.get(uploaded["src"])
    assert (
        image_response.status_code == 200 and image_response.headers["content-type"] == "image/webp"
    )
    assert image_response.headers["cache-control"] == "no-store"
    page = create(
        client,
        content={
            "type": "doc",
            "content": [{"type": "image", "attrs": {"src": uploaded["src"], "alt": "Red"}}],
        },
    )
    revision = request(client, "GET", f"/pages/{page['id']}/revisions")[0]
    with TestClient(app) as bob:
        session = bob.post(
            "/api/v1/auth/session", json={"username": "bob", "password": "synthetic-test-password"}
        ).json()
        bob.headers["X-CSRF-Token"] = session["csrf_token"]
        bob.put("/api/v1/applications/notes", json={"enabled": True})
        for path in (
            f"/pages/{page['id']}",
            f"/pages/{page['id']}/export",
            f"/pages/{page['id']}/revisions",
            f"/pages/{page['id']}/revisions/{revision['id']}",
            f"/images/{uploaded['id']}",
        ):
            request(bob, "GET", path, status=404)
        assert request(bob, "GET", "/state")["pages"] == []
        request(bob, "POST", "/pages", {"id": str(uuid4()), "content": page["content"]}, 404)
        request(bob, "POST", "/pages", {"id": str(uuid4()), "parent_id": page["id"]}, 404)
    client.put("/api/v1/applications/notes", json={"enabled": False})
    assert client.get(uploaded["src"]).status_code == 403


@pytest.mark.parametrize(
    "content",
    [
        {"type": "doc", "content": []},
        {"type": "doc", "content": [{"type": "script", "text": "alert(1)"}]},
        {"type": "doc", "content": [{"type": "paragraph", "attrs": {"onclick": "alert(1)"}}]},
        {
            "type": "doc",
            "content": [{"type": "image", "attrs": {"src": "https://example.com/tracker.png"}}],
        },
        {"type": "doc", "content": [{"type": "heading", "attrs": {"level": 99}}]},
        {
            "type": "doc",
            "content": [{"type": "table", "content": [{"type": "tableRow", "content": []}]}],
        },
        doc("x" * 200_001),
        {"type": "doc", "content": [{"type": []}]},
        {"type": "doc", "content": [{"type": "paragraph", "attrs": []}]},
        {
            "type": "doc",
            "content": [{"type": "table", "content": [{"type": "tableRow", "content": ["bad"]}]}],
        },
        {
            "type": "doc",
            "content": [{"type": "image", "attrs": {"src": "/api/v1/notes/images/" + "-" * 36}}],
        },
    ],
)
def test_document_validation(client, content):
    request(client, "POST", "/pages", {"id": str(uuid4()), "content": content}, 422)


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "data:text/html,test",
        "//evil.example",
        "https://user:password@example.com",
        "file:///etc/passwd",
    ],
)
def test_unsafe_links_rejected(client, url):
    content = doc("Click")
    content["content"][0]["content"][0]["marks"] = [{"type": "link", "attrs": {"href": url}}]
    request(client, "POST", "/pages", {"id": str(uuid4()), "content": content}, 422)


def test_markdown_and_templates_are_api_features(client):
    imported = request(
        client,
        "POST",
        "/import",
        {
            "id": str(uuid4()),
            "markdown": (
                "# A notebook\n\n## Ideas\n\n**Keep** this.\n\n- [ ] Read\n- [x] Write\n\n|"
                " Topic | Note |\n| --- | --- |\n| Test | Safe |\n\n<script>alert(1)</"
                "script>"
            ),
        },
        201,
    )
    assert imported["title"] == "A notebook"
    assert {node["type"] for node in imported["content"]["content"]} >= {
        "heading",
        "paragraph",
        "taskList",
        "table",
    }
    exported = request(client, "GET", f"/pages/{imported['id']}/export")
    assert "**Keep**" in exported["markdown"] and "- [x] Write" in exported["markdown"]
    assert exported["document"]["content"] == imported["content"]
    templates = request(client, "GET", "/templates")
    assert len(templates) == 6
    for template in templates:
        create(client, template["title"], content=template["content"])
    request(client, "POST", "/images", {"id": str(uuid4()), "data": "invalid"}, 422)


def test_database_constraints_and_immutable_history(client, app):
    page = create(client)
    with app.state.sessions() as db:
        with pytest.raises(IntegrityError):
            db.execute(text("UPDATE notes_pages SET parent_id=id WHERE id=:id"), {"id": page["id"]})
            db.commit()
        db.rollback()
        with pytest.raises(Exception, match="immutable"):
            db.execute(
                text("UPDATE notes_revisions SET reason='edited' WHERE page_id=:id"),
                {"id": page["id"]},
            )
        db.rollback()


def test_assistant_reads_share_outputs_and_preview_rollback(client, app):
    page = create(client, content=doc("Private note"))
    definition = next(app for app in APPLICATIONS if app.id == "notes")
    actions = {a.name: a for a in definition.actions.actions}
    with app.state.sessions() as db:
        user = db.scalar(select(User).where(User.username == "alice"))
        context = ActionContext(db, user, APPLICATIONS)
        get = actions["get_page"]
        assert get.handler(context, get.input_model(id=page["id"])).model_dump(mode="json") == page
        create_action = actions["create_page"]
        assert create_action.confirmation and create_action.precondition is not None
        with db.begin_nested() as tx:
            result = create_action.handler(
                context, create_action.input_model(payload={"id": uuid4(), "title": "Preview only"})
            )
            preview_id = result.id
            tx.rollback()
        assert db.get(m.Page, preview_id) is None
    assert len(request(client, "GET", "/state")["pages"]) == 1


def test_concurrent_saves_have_one_winner(client, app):
    from concurrent.futures import ThreadPoolExecutor

    page = create(client, "Concurrency")
    cookie = dict(client.cookies)
    token = client.headers["X-CSRF-Token"]

    def write(title):
        with TestClient(app) as parallel:
            parallel.cookies.update(cookie)
            parallel.headers["X-CSRF-Token"] = token
            body = {key: page[key] for key in s.PageFields.model_fields}
            return parallel.put(
                f"/api/v1/notes/pages/{page['id']}",
                json={**body, "expected_version": 1, "title": title},
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(write, ["First", "Second"]))
    assert sorted(statuses) == [200, 409]
    assert len(request(client, "GET", f"/pages/{page['id']}/revisions")) == 2


def test_depth_limit_and_restore_preserve_individually_archived_children(client):
    parent = create(client, "Root")
    root = parent
    for level in range(11):
        parent = create(client, f"Depth {level + 2}", parent_id=parent["id"])
    request(client, "POST", "/pages", {"id": str(uuid4()), "parent_id": parent["id"]}, 409)
    request(
        client, "PUT", f"/pages/{parent['id']}/archive", {"expected_version": 1, "archived": True}
    )
    root = request(
        client, "PUT", f"/pages/{root['id']}/archive", {"expected_version": 1, "archived": True}
    )
    request(
        client,
        "PUT",
        f"/pages/{root['id']}/archive",
        {"expected_version": root["version"], "archived": False},
    )
    leaf = request(client, "GET", f"/pages/{parent['id']}")
    assert leaf["archived_at"] and leaf["effective_archived"]


def test_notes_migration_roundtrip_and_loss_guard(engine, app):
    from alembic import command

    from life_app.cli import migration_config

    def migrate(action, revision):
        with engine.begin() as conn:
            config = migration_config()
            config.attributes["connection"] = conn
            getattr(command, action)(config, revision)

    with engine.begin() as conn:
        conn.execute(text("TRUNCATE notes_workspaces, notes_pages, notes_images CASCADE"))
    migrate("downgrade", "0023_shopping_archives")
    migrate("upgrade", "head")
    with engine.begin() as conn:
        owner = conn.scalar(text("SELECT id FROM users LIMIT 1"))
        conn.execute(
            text("INSERT INTO notes_workspaces(owner_id,version,preferences) VALUES (:id,1,'{}')"),
            {"id": owner},
        )
    try:
        with pytest.raises(RuntimeError, match="Notes data exists"):
            migrate("downgrade", "0023_shopping_archives")
    finally:
        with engine.begin() as conn:
            conn.execute(text("TRUNCATE notes_workspaces, notes_pages, notes_images CASCADE"))
        migrate("upgrade", "head")


def test_new_page_defaults_and_import_follow_workspace_preferences(client):
    request(
        client,
        "PUT",
        "/preferences",
        {"expected_version": 0, "font": "serif", "full_width": True, "sort": "title"},
    )
    page = create(client)
    assert page["font"] == "serif" and page["full_width"]
    explicit = create(client, font="mono", full_width=False)
    assert explicit["font"] == "mono" and not explicit["full_width"]
    imported = request(
        client, "POST", "/import", {"id": str(uuid4()), "markdown": "A thought"}, 201
    )
    assert imported["font"] == "serif" and imported["full_width"]
