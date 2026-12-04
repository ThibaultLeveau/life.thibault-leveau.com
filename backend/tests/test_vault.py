"""Document vault HTTP contracts, real parsing and lifecycle boundaries."""

import io
from uuid import UUID, uuid4

import pytest
from conftest import PASSWORD
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select

from life_app.apps.vault import files
from life_app.apps.vault import models as m
from life_app.apps.vault import service as svc


@pytest.fixture
def vault(authenticated_client):
    client = authenticated_client
    assert client.put("/api/v1/applications/vault", json={"enabled": True}).status_code == 200
    return client


def upload(client, text=b"Private invoice for the aurora project", name="invoice.txt", **query):
    return client.post(
        "/api/v1/vault/files",
        params={"filename": name, **query},
        content=text,
        headers={"Content-Type": "application/octet-stream"},
    )


def create(client, **query):
    result = upload(client, **query)
    assert result.status_code == 201, result.text
    return result.json()


def batch(client, doc, action, **extra):
    return client.post(
        "/api/v1/vault/documents/batch",
        json={
            "documents": [{"id": doc["id"], "expected_version": doc["version"]}],
            "action": action,
            **extra,
        },
    )


def edit_payload(doc, **updates):
    keys = ("title", "notes", "tags", "folder_id", "favorite", "document_date", "expires_on")
    return {"expected_version": doc["version"], **{k: doc[k] for k in keys}, **updates}


def test_original_search_metadata_revision_and_download(vault):
    first = create(vault)
    assert first["text"] == "Private invoice for the aurora project"
    assert first["current"]["text_status"] == "indexed"
    result = vault.get("/api/v1/vault/documents", params={"q": "AURORA"}).json()
    assert [r["id"] for r in result["items"]] == [first["id"]]
    assert vault.get("/api/v1/vault/documents", params={"q": "%"}).json()["total"] == 0
    updated = vault.put(
        f"/api/v1/vault/documents/{first['id']}",
        json=edit_payload(
            first,
            title="Home insurance",
            tags=["Home", "home"],
            favorite=True,
            expires_on="2020-01-01",
        ),
    ).json()
    assert updated["tags"] == ["home"]
    assert vault.get("/api/v1/vault/documents", params={"view": "expiring"}).json()["total"] == 1
    assert vault.get("/api/v1/vault/documents", params={"tag": "home"}).json()["total"] == 1
    second = create(
        vault,
        text=b"Revised invoice for Borealis",
        document_id=first["id"],
        expected_version=updated["version"],
    )
    assert second["version"] == 3 and len(second["revisions"]) == 2
    assert second["title"] == "Home insurance"
    assert vault.get("/api/v1/vault/documents", params={"q": "aurora"}).json()["total"] == 0
    response = vault.get(f"/api/v1/vault/documents/{first['id']}/content", params={"revision": 1})
    assert response.content == b"Private invoice for the aurora project"
    assert "attachment" in response.headers["content-disposition"]
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert upload(vault).status_code == 409
    assert vault.get("/api/v1/vault/overview").json()["used_bytes"] == len(response.content) + len(
        b"Revised invoice for Borealis"
    )


def test_folders_move_prevent_cycles_and_nonempty_delete(vault):
    a = vault.post("/api/v1/vault/folders", json={"name": "Administration"}).json()
    b = vault.post("/api/v1/vault/folders", json={"name": "Bills", "parent_id": a["id"]}).json()
    assert vault.post("/api/v1/vault/folders", json={"name": "administration"}).status_code == 409
    assert (
        vault.put(
            f"/api/v1/vault/folders/{a['id']}",
            json={"expected_version": 1, "name": "Administration", "parent_id": b["id"]},
        ).status_code
        == 422
    )
    doc = create(vault, folder_id=b["id"])
    assert batch(vault, doc, "move", folder_id=a["id"]).status_code == 200
    assert vault.get("/api/v1/vault/documents", params={"folder_id": a["id"]}).json()["total"] == 1
    assert (
        vault.delete(f"/api/v1/vault/folders/{a['id']}", params={"expected_version": 1}).status_code
        == 409
    )
    assert (
        vault.delete(f"/api/v1/vault/folders/{b['id']}", params={"expected_version": 1}).status_code
        == 204
    )


def test_trash_restore_delete_and_activation_preserve_bytes(vault):
    doc = create(vault)
    assert batch(vault, doc, "delete").status_code == 409
    assert batch(vault, doc, "trash").status_code == 200
    assert vault.get("/api/v1/vault/documents").json()["total"] == 0
    trash = vault.get("/api/v1/vault/documents", params={"view": "trash"}).json()["items"][0]
    assert vault.put("/api/v1/applications/vault", json={"enabled": False}).status_code == 200
    assert vault.get(f"/api/v1/vault/documents/{doc['id']}/content").status_code == 403
    vault.put("/api/v1/applications/vault", json={"enabled": True})
    assert vault.get("/api/v1/vault/overview").json()["trash"] == 1
    assert batch(vault, trash, "restore").status_code == 200
    restored = vault.get(f"/api/v1/vault/documents/{doc['id']}").json()
    assert restored["created_at"] == doc["created_at"] and restored["current"] == doc["current"]
    assert batch(vault, restored, "trash").status_code == 200
    trash = vault.get(f"/api/v1/vault/documents/{doc['id']}").json()
    assert batch(vault, trash, "delete").status_code == 200
    assert vault.get("/api/v1/vault/overview").json()["used_bytes"] == 0
    assert vault.get(f"/api/v1/vault/documents/{doc['id']}/content").status_code == 404


def test_isolation_and_csrf(vault, app):
    doc = create(vault)
    folder = vault.post("/api/v1/vault/folders", json={"name": "Private"}).json()
    with TestClient(app) as bob:
        session = bob.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).json()
        bob.headers["X-CSRF-Token"] = session["csrf_token"]
        bob.put("/api/v1/applications/vault", json={"enabled": True})
        assert bob.get("/api/v1/vault/documents").json()["total"] == 0
        for suffix in ("", "/content"):
            assert bob.get(f"/api/v1/vault/documents/{doc['id']}{suffix}").status_code == 404
        assert batch(bob, doc, "trash").status_code == 404
        assert upload(bob, folder_id=folder["id"]).status_code == 404
        assert upload(bob, document_id=doc["id"], expected_version=1).status_code == 404
    token = vault.headers.pop("X-CSRF-Token")
    assert upload(vault).status_code == 403
    assert vault.post("/api/v1/vault/folders", json={"name": "x"}).status_code == 403
    vault.headers["X-CSRF-Token"] = token


def test_atomic_batch_conflict_and_invalid_contract(vault):
    first = create(vault)
    second = create(vault, text=b"Another document")
    assert (
        vault.post(
            "/api/v1/vault/documents/batch",
            json={
                "documents": [
                    {"id": first["id"], "expected_version": 1},
                    {"id": second["id"], "expected_version": 8},
                ],
                "action": "trash",
            },
        ).status_code
        == 409
    )
    assert vault.get("/api/v1/vault/documents").json()["total"] == 2
    assert (
        vault.put(
            f"/api/v1/vault/documents/{first['id']}",
            json=edit_payload(first, owner_id=str(uuid4())),
        ).status_code
        == 422
    )
    assert upload(vault, document_id=first["id"]).status_code == 422
    assert vault.get("/api/v1/vault/documents", params={"limit": 101}).status_code == 422


@pytest.mark.parametrize(
    "name,body",
    [
        ("evil.svg", b"<svg/>"),
        ("fake.pdf", b"not pdf"),
        ("bad.png", b"not png"),
        ("empty.txt", b""),
        ("binary.txt", b"abc\x00def"),
        ("bad.docx", b"not zip"),
    ],
)
def test_invalid_files_release_admission(vault, app, name, body):
    assert upload(vault, text=body, name=name).status_code in (413, 422)
    with app.state.sessions() as db:
        assert list(db.scalars(select(m.Upload))) == []
    assert vault.get("/api/v1/vault/overview").json()["used_bytes"] == 0


def test_real_image_preview_and_encoded_filename(vault):
    stream = io.BytesIO()
    Image.new("RGB", (16, 16), "blue").save(stream, format="PNG")
    doc = create(vault, text=stream.getvalue(), name="..\\évasion.png")
    assert doc["current"]["filename"] == "évasion.png"
    response = vault.get(f"/api/v1/vault/documents/{doc['id']}/content", params={"preview": True})
    assert response.content == stream.getvalue()
    assert response.headers["content-type"] == "image/png"
    assert response.headers["content-disposition"].startswith("inline;")
    assert "sandbox" in response.headers["content-security-policy"]


def test_real_pdf_text_and_encrypted_original(vault):
    from pypdf import PdfWriter

    stream = io.BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.write(stream)
    doc = create(vault, text=stream.getvalue(), name="blank.pdf")
    assert doc["current"]["text_status"] == "empty"
    assert doc["current"]["previewable"] is True
    encrypted = io.BytesIO()
    writer.encrypt("private")
    writer.write(encrypted)
    secured = create(vault, text=encrypted.getvalue(), name="locked.pdf")
    assert secured["current"]["text_status"] == "encrypted"
    assert (
        vault.get(
            f"/api/v1/vault/documents/{secured['id']}/content", params={"preview": True}
        ).status_code
        == 415
    )


def test_quota_and_size_admission_before_parsing(vault, monkeypatch):
    monkeypatch.setattr(svc, "QUOTA", 8)
    assert upload(vault).status_code == 413
    assert vault.get("/api/v1/vault/overview").json()["documents"] == 0
    monkeypatch.setattr(svc, "QUOTA", 512 * 1024 * 1024)
    assert (
        vault.post(
            "/api/v1/vault/files?filename=x.txt",
            content=b"a",
            headers={"Content-Length": str(files.MAX_FILE_BYTES + 1)},
        ).status_code
        == 413
    )


def test_preferences_and_pagination(vault):
    assert vault.put("/api/v1/vault/preferences", json={"view": "grid"}).status_code == 200
    assert vault.get("/api/v1/vault/overview").json()["preferences"]["view"] == "grid"
    create(vault, text=b"one", name="b.txt")
    create(vault, text=b"two", name="a.txt")
    assert (
        vault.get(
            "/api/v1/vault/documents", params={"sort": "name", "offset": 1, "limit": 1}
        ).json()["items"][0]["title"]
        == "b"
    )


def test_active_pdf_and_office_archive_are_rejected(vault):
    import zipfile

    from pypdf import PdfWriter

    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.add_js("app.alert('untrusted')")
    stream = io.BytesIO()
    writer.write(stream)
    assert upload(vault, text=stream.getvalue(), name="active.pdf").status_code == 422
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr(
            "word/document.xml",
            '<w:document xmlns:w="urn:test"><w:p><w:t>Invoice comet</w:t></w:p></w:document>',
        )
    good = create(vault, text=stream.getvalue(), name="invoice.docx")
    assert good["text"] == "Invoice comet"
    with zipfile.ZipFile(stream, "a") as archive:
        archive.writestr("word/vbaProject.bin", b"macro")
    assert upload(vault, text=stream.getvalue(), name="active.docx").status_code == 422


def test_session_activation_and_version_are_revalidated_after_parsing(vault, app, monkeypatch):
    from life_app.platform.applications.models import ApplicationPreference
    from life_app.platform.auth.models import User

    real_parse = files.parse

    def disable(data, name):
        parsed = real_parse(data, name)
        with app.state.sessions() as db, db.begin():
            user = db.scalar(select(User).where(User.username == "alice"))
            db.get(ApplicationPreference, (user.id, "vault")).enabled = False
        return parsed

    monkeypatch.setattr(files, "parse", disable)
    assert upload(vault).status_code == 403
    with app.state.sessions() as db:
        assert list(db.scalars(select(m.Document))) == []
        assert list(db.scalars(select(m.Upload))) == []


def test_database_constraints_and_downgrade_loss_guard(vault, engine):
    from alembic import command
    from sqlalchemy import text
    from sqlalchemy.exc import IntegrityError

    from life_app.cli import migration_config

    doc = create(vault)
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(text("UPDATE vault_revisions SET size = size + 1"))
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(
            text("UPDATE vault_documents SET owner_id=(SELECT id FROM users WHERE username='bob')")
        )
    with pytest.raises(RuntimeError, match="Vault data exists"), engine.begin() as conn:
        config = migration_config()
        config.attributes["connection"] = conn
        command.downgrade(config, "0024_notes")
    assert (
        vault.get(f"/api/v1/vault/documents/{doc['id']}/content").content
        == b"Private invoice for the aurora project"
    )
    assert batch(vault, doc, "trash").status_code == 200
    trashed = vault.get(f"/api/v1/vault/documents/{doc['id']}").json()
    assert batch(vault, trashed, "delete").status_code == 200
    with engine.begin() as conn:
        config = migration_config()
        config.attributes["connection"] = conn
        command.downgrade(config, "0024_notes")
        command.upgrade(config, "head")
    assert vault.get("/api/v1/vault/overview").json()["documents"] == 0


def test_assistant_metadata_shares_rules_and_never_returns_file_text(vault, app):
    from life_app.apps.registry import APPLICATIONS
    from life_app.apps.vault.assistant import provider
    from life_app.platform.assistant.definition import ActionContext
    from life_app.platform.auth.models import User

    doc = create(vault)
    action = next(a for a in provider.actions if a.name == "document")
    with app.state.sessions() as db:
        user = db.scalar(select(User).where(User.username == "alice"))
        result = action.handler(
            ActionContext(db, user, APPLICATIONS), action.input_model(id=doc["id"])
        )
        assert result.id == UUID(doc["id"])
        assert "text" not in result.model_dump() and "data" not in result.model_dump()


@pytest.mark.parametrize(
    "updates",
    [
        {"title": "bad\x00title"},
        {"tags": ["bad\x00tag"]},
        {"tags": ["ß" * 40]},
        {"tags": ["same"] * 13},
    ],
)
def test_text_validation_happens_before_database_writes(vault, updates):
    doc = create(vault)
    response = vault.put(f"/api/v1/vault/documents/{doc['id']}", json=edit_payload(doc, **updates))
    assert response.status_code == 422
    assert vault.get(f"/api/v1/vault/documents/{doc['id']}").json()["version"] == 1


def test_folder_depth_limit_applies_to_creation_and_subtree_moves(vault):
    chain = []
    for number in range(8):
        response = vault.post(
            "/api/v1/vault/folders",
            json={"name": f"Level {number + 1}", "parent_id": chain[-1]["id"] if chain else None},
        )
        assert response.status_code == 201
        chain.append(response.json())
    assert (
        vault.post(
            "/api/v1/vault/folders", json={"name": "Too deep", "parent_id": chain[-1]["id"]}
        ).status_code
        == 422
    )
    root = vault.post("/api/v1/vault/folders", json={"name": "Other root"}).json()
    child = vault.post(
        "/api/v1/vault/folders", json={"name": "Child", "parent_id": root["id"]}
    ).json()
    assert (
        vault.put(
            f"/api/v1/vault/folders/{root['id']}",
            json={"name": root["name"], "parent_id": chain[6]["id"], "expected_version": 1},
        ).status_code
        == 422
    )
    assert (
        vault.put(
            f"/api/v1/vault/folders/{root['id']}",
            json={"name": root["name"], "parent_id": chain[5]["id"], "expected_version": 1},
        ).status_code
        == 200
    )
    folders = vault.get("/api/v1/vault/overview").json()["folders"]
    assert next(f for f in folders if f["id"] == child["id"])["parent_id"] == root["id"]


def test_explorer_root_and_subtree_moves_preserve_documents(vault):
    root_doc = create(vault, text=b"Document at the root of the file explorer")
    parent = vault.post("/api/v1/vault/folders", json={"name": "Parent"}).json()
    child = vault.post(
        "/api/v1/vault/folders", json={"name": "Child", "parent_id": parent["id"]}
    ).json()
    destination = vault.post("/api/v1/vault/folders", json={"name": "Destination"}).json()
    nested = create(vault, text=b"Original nested document", folder_id=child["id"])
    root = vault.get("/api/v1/vault/documents", params={"view": "unfiled"}).json()
    assert [doc["id"] for doc in root["items"]] == [root_doc["id"]]
    assert vault.get("/api/v1/vault/documents").json()["total"] == 2
    assert (
        vault.get("/api/v1/vault/documents", params={"folder_id": parent["id"]}).json()["total"]
        == 0
    )
    moved = vault.put(
        f"/api/v1/vault/folders/{parent['id']}",
        json={"name": parent["name"], "parent_id": destination["id"], "expected_version": 1},
    )
    assert moved.status_code == 200
    assert moved.json()["version"] == 2
    assert vault.get(f"/api/v1/vault/documents/{nested['id']}").json() == nested
    assert (
        vault.get(f"/api/v1/vault/documents/{nested['id']}/content").content
        == b"Original nested document"
    )
    stale = vault.put(
        f"/api/v1/vault/folders/{parent['id']}",
        json={"name": parent["name"], "parent_id": None, "expected_version": 1},
    )
    assert stale.status_code == 409
    assert batch(vault, nested, "move", folder_id=None).status_code == 200
    unfiled = vault.get("/api/v1/vault/documents", params={"view": "unfiled"}).json()
    assert {doc["id"] for doc in unfiled["items"]} == {root_doc["id"], nested["id"]}


def test_mixed_selection_move_is_atomic_and_preserves_folder_contents(vault, app):
    def folder(name, parent=None):
        response = vault.post("/api/v1/vault/folders", json={"name": name, "parent_id": parent})
        assert response.status_code == 201
        return response.json()

    def ref(row):
        return {"id": row["id"], "expected_version": row["version"]}

    source = folder("Source")
    child = folder("Child", source["id"])
    target = folder("Target")
    nested = create(vault, folder_id=child["id"])
    loose = create(vault, text=b"Loose document")
    endpoint = "/api/v1/vault/documents/batch"
    payload = {
        "documents": [ref(loose)],
        "folders": [ref(source)],
        "action": "move",
        "folder_id": target["id"],
    }
    for invalid, status in [
        ({**payload, "folders": [{**ref(source), "expected_version": 9}]}, 409),
        ({**payload, "folder_id": child["id"]}, 422),
        ({**payload, "folder_id": source["id"]}, 422),
        ({**payload, "action": "trash"}, 422),
        ({**payload, "folders": [ref(source), ref(source)]}, 422),
        ({"action": "move"}, 422),
    ]:
        assert vault.post(endpoint, json=invalid).status_code == status
        assert vault.get(f"/api/v1/vault/documents/{loose['id']}").json()["version"] == 1
    with TestClient(app) as bob:
        session = bob.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).json()
        bob.headers["X-CSRF-Token"] = session["csrf_token"]
        bob.put("/api/v1/applications/vault", json={"enabled": True})
        assert (
            bob.post(endpoint, json={"folders": [ref(source)], "action": "move"}).status_code == 404
        )
    result = vault.post(endpoint, json=payload)
    assert result.status_code == 200
    assert result.json() == {"affected": 2}
    folders = {f["id"]: f for f in vault.get("/api/v1/vault/overview").json()["folders"]}
    assert folders[source["id"]]["parent_id"] == target["id"]
    assert folders[child["id"]]["parent_id"] == source["id"]
    preserved = vault.get(f"/api/v1/vault/documents/{nested['id']}").json()
    assert preserved["version"] == nested["version"]
    assert preserved["folder_id"] == child["id"]
    assert preserved["created_at"] == nested["created_at"]
    assert vault.get(f"/api/v1/vault/documents/{loose['id']}").json()["folder_id"] == target["id"]
    # A folder-only request can return to the root, without a document reference.
    assert vault.post(
        endpoint, json={"folders": [ref(folders[source["id"]])], "action": "move"}
    ).json() == {"affected": 1}


def test_bulk_folder_move_rolls_back_earlier_moves_on_name_collision(vault):
    def folder(name, parent=None):
        return vault.post("/api/v1/vault/folders", json={"name": name, "parent_id": parent}).json()

    first, second, target = folder("First"), folder("Second"), folder("Target")
    folder("Second", target["id"])
    document = create(vault)
    response = vault.post(
        "/api/v1/vault/documents/batch",
        json={
            "folders": [{"id": f["id"], "expected_version": 1} for f in [first, second]],
            "documents": [{"id": document["id"], "expected_version": 1}],
            "action": "move",
            "folder_id": target["id"],
        },
    )
    assert response.status_code == 409
    rows = {f["id"]: f for f in vault.get("/api/v1/vault/overview").json()["folders"]}
    for f in [first, second]:
        assert rows[f["id"]]["parent_id"] is None
        assert rows[f["id"]]["version"] == 1
    assert vault.get(f"/api/v1/vault/documents/{document['id']}").json()["folder_id"] is None
