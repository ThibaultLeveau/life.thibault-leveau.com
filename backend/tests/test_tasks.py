"""Exercise the real PostgreSQL schema, sessions and task API over HTTP."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from uuid import UUID, uuid4

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import event, select, text
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from life_app.apps.tasks.models import Task
from life_app.cli import migration_config
from life_app.core.config import Settings
from life_app.core.database import Base, utcnow
from life_app.platform.auth.models import LoginSession, User
from life_app.platform.auth.service import hasher

PASSWORD = "synthetic-test-password"
PASSWORD_HASH = hasher.hash(PASSWORD)


@pytest.fixture
def client(authenticated_client):
    return authenticated_client


def create_space(client, name="Personnel"):
    response = client.post("/api/v1/workspaces", json={"name": name})
    assert response.status_code == 201, response.text
    space = response.json()
    statuses = client.get(f"/api/v1/workspaces/{space['id']}/statuses").json()
    return space, statuses


def create_section(client, space, name="Maison", **kwargs):
    response = client.post(
        f"/api/v1/workspaces/{space['id']}/sections", json={"name": name, **kwargs}
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_task(client, space, title="Préparer le dossier", **kwargs):
    response = client.post(
        "/api/v1/tasks", json={"workspace_id": space["id"], "title": title, **kwargs}
    )
    assert response.status_code == 201, response.text
    return response.json()


def mutate(client, item, action):
    response = client.post(
        f"/api/v1/tasks/{item['id']}/{action}", json={"expected_version": item["version"]}
    )
    assert response.status_code == 200, response.text
    return response.json()


def history(client, item):
    response = client.get(f"/api/v1/tasks/{item['id']}/events")
    assert response.status_code == 200
    return response.json()["items"]


def test_recurring_task_complete_undo_end_and_history(client, monkeypatch):
    from datetime import UTC, datetime

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 11, 14, 12, tzinfo=UTC))
    space, _ = create_space(client)
    item = create_task(
        client,
        space,
        recurrence={"rrule": "FREQ=DAILY", "start_date": "2026-11-14", "max_occurrences": 2},
    )
    assert item["due_date"] == "2026-11-14"
    advanced = mutate(client, item, "complete")
    assert advanced["due_date"] == "2026-11-15"
    assert advanced["completed_at"] is None
    assert advanced["recurrence_completed"] == 1
    assert advanced["version"] == item["version"] + 1
    assert (
        client.post(
            f"/api/v1/tasks/{item['id']}/complete", json={"expected_version": item["version"]}
        ).status_code
        == 409
    )
    events = history(client, item)
    assert [event["kind"] for event in events] == ["created", "completed", "rescheduled"]
    assert events[1]["context"]["before"]["due_date"] == "2026-11-14"
    assert events[1]["context"]["after"]["completed_at"] is not None
    assert events[2]["context"]["completion_event_id"] == events[1]["id"]
    undone = mutate(client, advanced, "undo-complete")
    assert undone["due_date"] == "2026-11-14"
    assert undone["recurrence_completed"] == 0
    assert history(client, item)[-1]["kind"] == "completion_undone"
    assert (
        client.post(
            f"/api/v1/tasks/{item['id']}/undo-complete",
            json={"expected_version": undone["version"]},
        ).status_code
        == 409
    )
    advanced = mutate(client, undone, "complete")
    final = mutate(client, advanced, "complete")
    assert final["completed_at"] is not None
    assert final["recurrence_completed"] == 2
    assert mutate(client, final, "complete")["version"] == final["version"]
    archived = client.patch(
        f"/api/v1/tasks/{item['id']}", json={"expected_version": final["version"], "archived": True}
    ).json()
    restored = client.patch(
        f"/api/v1/tasks/{item['id']}",
        json={"expected_version": archived["version"], "archived": False},
    ).json()
    assert restored["recurrence"] == item["recurrence"]
    assert restored["recurrence_completed"] == 2
    assert restored["completed_at"] == final["completed_at"]


@pytest.mark.parametrize("route", ["patch", "move"])
def test_recurring_status_changes_use_same_transition(client, route):
    space, statuses = create_space(client)
    item = create_task(
        client, space, recurrence={"rrule": "FREQ=WEEKLY;BYDAY=MO,TH", "start_date": "2090-01-01"}
    )
    destination = {
        "status_id": next(s["id"] for s in statuses if s["is_completed"]),
        "expected_version": item["version"],
    }
    if route == "patch":
        response = client.patch(f"/api/v1/tasks/{item['id']}", json=destination)
    else:
        response = client.post(
            f"/api/v1/tasks/{item['id']}/move", json={**destination, "workspace_id": space["id"]}
        )
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["completed_at"] is None
    assert result["due_date"] > item["due_date"]
    assert result["recurrence_completed"] == 1


def test_schedule_api_parity_validation_and_literal_titles(client, app):
    payload = {"text": "Sport tous les lundis", "today": "2026-11-14", "timezone": "Europe/Paris"}
    parsed = client.post("/api/v1/scheduling/parse", json=payload)
    assert parsed.status_code == 200
    parsed = parsed.json()
    literal = "  Aucun horaire  "
    assert (
        client.post("/api/v1/scheduling/parse", json={**payload, "text": literal}).json()["title"]
        == literal
    )
    preview = client.post("/api/v1/scheduling/preview", json={"recurrence": parsed["recurrence"]})
    assert preview.status_code == 200
    assert preview.json()["dates"] == parsed["dates"]
    space, _ = create_space(client)
    item = create_task(
        client,
        space,
        title=parsed["title"],
        due_date=parsed["due_date"],
        recurrence=parsed["recurrence"],
    )
    assert item["recurrence"] == parsed["recurrence"]
    assert create_task(client, space, title="Lire demain")["due_date"] is None
    undated = create_task(client, space, title="Commencer une série")
    enabled = client.patch(
        f"/api/v1/tasks/{undated['id']}",
        json={
            "expected_version": undated["version"],
            "recurrence": parsed["recurrence"],
            "due_date": parsed["due_date"],
            "label_ids": [],
        },
    )
    assert enabled.status_code == 200, enabled.text
    for invalid in [
        {"due_date": None},
        {"recurrence": {**parsed["recurrence"], "rrule": "FREQ=HOURLY"}},
        {"recurrence": {**parsed["recurrence"], "timezone": "Mars/Olympus"}},
        {"recurrence": {**parsed["recurrence"], "end_date": "2020-01-01"}},
    ]:
        response = client.patch(
            f"/api/v1/tasks/{item['id']}", json={**invalid, "expected_version": item["version"]}
        )
        assert response.status_code == 422, response.text
    assert client.get(f"/api/v1/tasks/{item['id']}").json()["version"] == item["version"]
    cleared = client.patch(
        f"/api/v1/tasks/{item['id']}",
        json={"recurrence": None, "due_date": None, "expected_version": item["version"]},
    )
    assert cleared.status_code == 200
    assert cleared.json()["recurrence"] is None
    with TestClient(app) as other:
        assert other.post("/api/v1/scheduling/parse", json=payload).status_code == 401
        login = other.post("/api/v1/auth/session", json={"username": "bob", "password": PASSWORD})
        other.headers["X-CSRF-Token"] = login.json()["csrf_token"]
        assert (
            other.post(
                f"/api/v1/tasks/{item['id']}/complete", json={"expected_version": 1}
            ).status_code
            == 404
        )


def test_composed_french_api_preview_persistence_and_diagnostics(client, app, monkeypatch):
    from datetime import UTC, datetime

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 11, 14, 12, tzinfo=UTC))
    payload = {
        "text": "Préparer les 21 dossiers tous les mercredis "
        "toutes les trois semaines pour cinq fois",
        "today": "2026-11-14",
        "timezone": "Europe/Paris",
    }
    response = client.post("/api/v1/scheduling/parse", json=payload)
    assert response.status_code == 200
    parsed = response.json()
    assert parsed["status"] == "recognized" and parsed["diagnostic"] is None
    assert parsed["title"] == "Préparer les 21 dossiers"
    assert parsed["dates"] == ["2026-11-18", "2026-12-09", "2026-12-30", "2027-01-20", "2027-02-10"]
    preview = client.post("/api/v1/scheduling/preview", json={"recurrence": parsed["recurrence"]})
    assert preview.json()["dates"] == parsed["dates"]
    space, _ = create_space(client)
    item = create_task(client, space, title=parsed["title"], recurrence=parsed["recurrence"])
    assert item["due_date"] == parsed["due_date"]
    advanced = mutate(client, item, "complete")
    assert advanced["due_date"] == parsed["dates"][1]
    undone = mutate(client, advanced, "undo-complete")
    assert undone["due_date"] == parsed["dates"][0]
    assert undone["recurrence"] == parsed["recurrence"]
    for expression, status in [
        ("Lire tous les mercredis toutes les trois", "incomplete"),
        ("Lire tous les jours toutes les deux semaines", "invalid"),
        ("Lire « tous les deux jours »", "none"),
    ]:
        result = client.post("/api/v1/scheduling/parse", json=payload | {"text": expression}).json()
        assert result["status"] == status
        assert result["title"] == expression and result["recurrence"] is None
        assert bool(result["diagnostic"]) == (status != "none")
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == undone
    assert (
        client.post("/api/v1/scheduling/parse", json=payload | {"text": "a" * 1001}).status_code
        == 422
    )
    with TestClient(app) as without_csrf:
        without_csrf.cookies.update(dict(client.cookies))
        assert without_csrf.post("/api/v1/scheduling/parse", json=payload).status_code == 403


def test_plural_article_weekly_schedule_api(client, monkeypatch):
    from datetime import UTC, datetime

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 11, 14, 12, tzinfo=UTC))
    response = client.post(
        "/api/v1/scheduling/parse",
        json={
            "text": "S’occuper des plantes tous les vendredis",
            "today": "2026-11-14",
            "timezone": "Europe/Paris",
        },
    )
    assert response.status_code == 200
    parsed = response.json()
    assert parsed["status"] == "recognized"
    assert parsed["title"] == "S’occuper des plantes"
    assert parsed["recurrence"]["rrule"] == "FREQ=WEEKLY;BYDAY=FR"
    space, _ = create_space(client)
    task = create_task(client, space, title=parsed["title"], recurrence=parsed["recurrence"])
    assert task["due_date"] == "2026-11-20"
    assert mutate(client, task, "complete")["due_date"] == "2026-11-27"


def test_schema_matches_models_and_migration_roundtrip(engine, app):
    with engine.begin() as conn:
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        config = migration_config()
        config.attributes["connection"] = conn
        command.downgrade(config, "base")
        command.upgrade(config, "head")
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []


@pytest.mark.usefixtures("legacy_progression")
def test_recurrence_migration_preserves_data_and_refuses_loss(client, engine):
    space, _ = create_space(client)
    item = mutate(client, create_task(client, space, due_date="2026-12-31"), "complete")
    original_events = history(client, item)
    with engine.begin() as connection:
        config = migration_config()
        config.attributes["connection"] = connection
        command.downgrade(config, "0003_agenda")
        assert (
            connection.scalar(
                text("SELECT due_date::text FROM tasks WHERE id=:id"), {"id": item["id"]}
            )
            == "2026-12-31"
        )
        command.upgrade(config, "head")
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
    assert history(client, item) == original_events
    recurring = create_task(
        client, space, recurrence={"rrule": "FREQ=DAILY", "start_date": "2026-12-31"}
    )
    with pytest.raises(RuntimeError, match="Récurrences présentes"), engine.begin() as connection:
        config = migration_config()
        config.attributes["connection"] = connection
        # Isolate the older recurrence loss guard from activations added by 0020.
        # The transaction rolls back this test-only deletion with the refusal.
        connection.execute(
            text("DELETE FROM application_preferences WHERE application_id='life_ai'")
        )
        command.downgrade(config, "0003_agenda")
    assert client.get(f"/api/v1/tasks/{recurring['id']}").json() == recurring
    with engine.begin() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []


def test_recurrence_constraints_and_concurrent_completion(client, app, engine):
    space, _ = create_space(client)
    item = create_task(
        client, space, recurrence={"rrule": "FREQ=DAILY", "start_date": "2090-01-01"}
    )
    for statement in [
        "UPDATE tasks SET due_date=NULL WHERE id=:id",
        "UPDATE tasks SET recurrence_completed=-1 WHERE id=:id",
        "UPDATE tasks SET recurrence='[]'::jsonb WHERE id=:id",
    ]:
        with pytest.raises(IntegrityError), engine.begin() as connection:
            connection.execute(text(statement), {"id": item["id"]})
    cookie = dict(client.cookies)
    csrf = client.headers["X-CSRF-Token"]

    def complete():
        with TestClient(app) as other:
            other.cookies.update(cookie)
            return other.post(
                f"/api/v1/tasks/{item['id']}/complete",
                headers={"X-CSRF-Token": csrf},
                json={"expected_version": item["version"]},
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: complete(), range(2)))
    assert sorted(results) == [200, 409]
    result = client.get(f"/api/v1/tasks/{item['id']}").json()
    assert result["due_date"] == "2090-01-02"
    assert result["recurrence_completed"] == 1
    assert [event["kind"] for event in history(client, item)] == [
        "created",
        "completed",
        "rescheduled",
    ]


def test_completion_based_series_finished_early_remains_editable(client, monkeypatch):
    from datetime import UTC, datetime

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 11, 14, 12, tzinfo=UTC))
    space, _ = create_space(client)
    item = create_task(
        client,
        space,
        recurrence={
            "rrule": "FREQ=DAILY;INTERVAL=3",
            "start_date": "2027-01-01",
            "mode": "completion",
        },
    )
    item = mutate(client, item, "complete")
    assert item["due_date"] == "2026-11-17"
    preview = client.post(
        "/api/v1/scheduling/preview",
        json={"recurrence": item["recurrence"], "after": item["due_date"], "limit": 2},
    )
    assert preview.json()["dates"] == ["2026-11-17", "2026-11-20"]
    response = client.patch(
        f"/api/v1/tasks/{item['id']}",
        json={"expected_version": item["version"], "description": "Toujours éditable"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["recurrence_completed"] == 1


def test_complete_reopen_history_and_idempotency(client):
    space, _ = create_space(client)
    item = create_task(client, space)
    completed = mutate(client, item, "complete")
    same = mutate(client, completed, "complete")
    assert same["version"] == completed["version"]
    assert same["completed_at"] == completed["completed_at"]
    reopened = mutate(client, same, "reopen")
    assert reopened["completed_at"] is None
    final = mutate(client, reopened, "complete")
    events = history(client, final)
    assert [e["kind"] for e in events] == ["created", "completed", "reopened", "completed"]
    assert events[2]["was_completed"] and not events[2]["is_completed"]
    assert all(e["occurred_at"].endswith("Z") for e in events)


def test_cross_space_move_copies_labels_and_preserves_snapshot(client):
    first, _ = create_space(client, "Ancien nom")
    second, statuses = create_space(client, "Destination")
    section = create_section(client, second)
    label = client.post(f"/api/v1/workspaces/{first['id']}/labels", json={"name": "travail"}).json()
    item = create_task(client, first, label_ids=[label["id"]])
    client.patch(f"/api/v1/workspaces/{first['id']}", json={"name": "Nouveau nom"})
    response = client.post(
        f"/api/v1/tasks/{item['id']}/move",
        json={
            "expected_version": item["version"],
            "workspace_id": second["id"],
            "section_id": section["id"],
            "status_id": statuses[-1]["id"],
        },
    )
    assert response.status_code == 200, response.text
    moved = response.json()
    assert moved["workspace_id"] == second["id"] and moved["completed_at"]
    assert moved["label_ids"] != [label["id"]] and len(moved["label_ids"]) == 1
    events = history(client, moved)
    assert events[0]["context"]["after"]["workspace_name"] == "Ancien nom"
    assert [e["kind"] for e in events] == ["created", "completed", "moved"]
    assert events[-1]["context"]["before"]["workspace_id"] == first["id"]


def test_foreign_references_and_transaction_rollback(client, engine):
    a, statuses = create_space(client)
    b, _ = create_space(client, "Autre")
    section = create_section(client, b)
    invalid = client.post(
        "/api/v1/tasks",
        json={
            "title": "Interdit",
            "workspace_id": a["id"],
            "section_id": section["id"],
        },
    )
    assert invalid.status_code == 404
    assert client.get("/api/v1/tasks").json()["total"] == 0
    with Session(engine) as db:
        db.add(
            Task(
                workspace_id=UUID(a["id"]),
                section_id=UUID(section["id"]),
                status_id=UUID(statuses[0]["id"]),
                title="Direct SQL",
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()
    assert client.get("/api/v1/tasks").json()["total"] == 0


def test_archive_parent_preserves_individual_archives_and_resolution(client):
    space, _ = create_space(client)
    section = create_section(client, space)
    a = create_task(client, space, section_id=section["id"])
    b = create_task(client, space, title="Archive personnelle", section_id=section["id"])
    assert (
        client.patch(
            f"/api/v1/tasks/{b['id']}",
            json={
                "expected_version": b["version"],
                "archived": True,
            },
        ).status_code
        == 200
    )
    path = f"/api/v1/workspaces/{space['id']}/sections/{section['id']}"
    assert client.patch(path, json={"archived": True}).status_code == 200
    assert client.get("/api/v1/tasks").json()["total"] == 0
    assert client.get("/api/v1/tasks?archived=true").json()["total"] == 2
    assert client.patch(path, json={"archived": False}).status_code == 200
    assert [t["id"] for t in client.get("/api/v1/tasks").json()["items"]] == [a["id"]]
    assert [e["kind"] for e in history(client, a)] == ["created"]
    assert [e["kind"] for e in history(client, b)] == ["created", "archived"]


def test_status_reconfiguration_does_not_rewrite_resolution(client):
    space, statuses = create_space(client)
    item = create_task(client, space)
    base = f"/api/v1/workspaces/{space['id']}/statuses"
    assert (
        client.patch(f"{base}/{statuses[0]['id']}", json={"is_completed": True}).status_code == 409
    )
    assert client.delete(f"{base}/{statuses[-1]['id']}").status_code == 409
    assert client.delete(f"{base}/{statuses[0]['id']}").status_code == 409
    assert (
        client.delete(f"{base}/{statuses[0]['id']}?replacement_id={statuses[1]['id']}").status_code
        == 204
    )
    updated = client.get(f"/api/v1/tasks/{item['id']}").json()
    assert updated["status_id"] == statuses[1]["id"] and updated["completed_at"] is None
    assert [e["kind"] for e in history(client, item)] == ["created", "moved"]


def test_ordering_and_stale_edit_conflict(client):
    space, statuses = create_space(client)
    a = create_task(client, space, "Première")
    b = create_task(client, space, "Seconde")
    response = client.post(
        f"/api/v1/tasks/{b['id']}/move",
        json={
            "expected_version": b["version"],
            "workspace_id": space["id"],
            "status_id": statuses[0]["id"],
            "before_id": a["id"],
        },
    )
    assert response.status_code == 200, response.text
    assert [t["id"] for t in client.get("/api/v1/tasks").json()["items"]] == [b["id"], a["id"]]
    assert (
        client.patch(
            f"/api/v1/tasks/{b['id']}",
            json={
                "expected_version": b["version"],
                "title": "Édition périmée",
            },
        ).status_code
        == 409
    )


def test_two_simultaneous_completions_have_one_resolution(client, app):
    space, _ = create_space(client)
    item = create_task(client, space)

    def complete(_):
        request_client = TestClient(app, cookies=client.cookies, headers=dict(client.headers))
        return request_client.post(
            f"/api/v1/tasks/{item['id']}/complete", json={"expected_version": item["version"]}
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(complete, range(2))) == [200, 409]
    assert [e["kind"] for e in history(client, item)] == ["created", "completed"]


@pytest.mark.parametrize("field", ["title", "description"])
def test_search_accents_case_unicode_literals_and_owner(client, app, field):
    space, _ = create_space(client)
    originals = ["Préparer le CV Dots", "PREPARER LE CV DOTS", "Pre\u0301parer le CV Dots"]
    items = [create_task(client, space, **{field: value}) for value in originals]
    for query in ["Préparer le CV Dots", "preparer le cv dots", "PRE\u0301PARER LE CV DOTS"]:
        response = client.get("/api/v1/tasks", params={"search": query, "limit": 2})
        assert response.status_code == 200, response.text
        page = response.json()
        assert page["total"] == 3
        assert [item[field] for item in page["items"]] == originals[:2]
        last = client.get("/api/v1/tasks", params={"search": query, "limit": 2, "offset": 2}).json()
        assert [item["id"] for item in last["items"]] == [items[2]["id"]]
    for title, query in [
        ("À Noël, façade très mûre", "a noel, facade tres mure"),
        ("Été 100%", "%"),
        ("Été_a", "_"),
        ("Été/a", "/"),
    ]:
        item = create_task(client, space, **{field: title})
        page = client.get("/api/v1/tasks", params={"search": query}).json()
        assert [result["id"] for result in page["items"]] == [item["id"]]
        assert page["items"][0][field] == title
    client.patch(f"/api/v1/workspaces/{space['id']}", json={"archived": True}).raise_for_status()
    assert (
        client.get("/api/v1/tasks", params={"search": "preparer le cv dots"}).json()["total"] == 0
    )
    assert (
        client.get(
            "/api/v1/tasks", params={"search": "preparer le cv dots", "archived": True}
        ).json()["total"]
        == 3
    )
    with TestClient(app) as other:
        other.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).raise_for_status()
        for archived in [False, True]:
            assert (
                other.get(
                    "/api/v1/tasks", params={"search": "preparer le cv dots", "archived": archived}
                ).json()["total"]
                == 0
            )


@pytest.mark.parametrize("timezone", ["UTC", "Europe/Paris", "America/Sao_Paulo"])
def test_task_output_instants_are_utc_in_every_database_timezone(client, engine, timezone):
    def set_timezone(connection, *_):
        with connection.cursor() as cursor:
            cursor.execute("SELECT set_config('TimeZone', %s, false)", (timezone,))
        connection.commit()

    event.listen(engine, "checkout", set_timezone)
    try:
        with engine.connect() as connection:
            assert connection.scalar(text("SHOW TimeZone")) == timezone
        space, _ = create_space(client)
        section = create_section(client, space)
        task = create_task(client, space, due_date="2030-07-14", section_id=section["id"])
        completed = mutate(client, task, "complete")
        reloaded = client.get(f"/api/v1/tasks/{task['id']}").json()
        assert reloaded == completed
        for key in ["created_at", "updated_at", "completed_at"]:
            assert reloaded[key].endswith("Z")
            assert datetime.fromisoformat(reloaded[key]) == datetime.fromisoformat(completed[key])
        assert reloaded["due_date"] == "2030-07-14"
        assert reloaded["archived_at"] is None
        archived = client.patch(
            f"/api/v1/tasks/{task['id']}",
            json={
                "expected_version": completed["version"],
                "archived": True,
            },
        ).json()
        assert archived["archived_at"].endswith("Z")
        assert client.get("/api/v1/tasks?archived=true").json()["items"][0] == archived
        assert all(item["occurred_at"].endswith("Z") for item in history(client, task))
        client.patch(
            f"/api/v1/workspaces/{space['id']}/sections/{section['id']}", json={"archived": True}
        ).raise_for_status()
        section = client.get(f"/api/v1/workspaces/{space['id']}/sections?archived=true").json()[0]
        assert section["archived_at"].endswith("Z")
        space = client.patch(f"/api/v1/workspaces/{space['id']}", json={"archived": True}).json()
        assert space["created_at"].endswith("Z") and space["archived_at"].endswith("Z")
        assert client.get(f"/api/v1/workspaces/{space['id']}").json() == space
    finally:
        event.remove(engine, "checkout", set_timezone)
        engine.dispose()


def test_filters_pagination_and_persisted_view(client):
    space, statuses = create_space(client)
    section = create_section(client, space, visibility="board")
    label = client.post(f"/api/v1/workspaces/{space['id']}/labels", json={"name": "urgent"}).json()
    create_task(
        client,
        space,
        title="Budget 100%",
        priority=1,
        due_date="2026-11-12",
        label_ids=[label["id"]],
        section_id=section["id"],
    )
    create_task(client, space, title="Autre", due_date="2026-11-13")
    assert client.get("/api/v1/tasks", params={"search": "%"}).json()["total"] == 1
    assert (
        client.get("/api/v1/tasks", params={"due": "overdue", "today": "2026-11-13"}).json()[
            "total"
        ]
        == 1
    )
    page = client.get("/api/v1/tasks", params={"limit": 1, "offset": 1}).json()
    assert page["total"] == 2 and len(page["items"]) == 1
    settings = {
        "layout": "board",
        "density": "compact",
        "show_completed": False,
        "search": "Budget",
        "sort": "priority",
        "priority": 1,
        "label_id": label["id"],
        "status_id": statuses[0]["id"],
        "due": "overdue",
    }
    path = f"/api/v1/workspaces/{space['id']}/view"
    assert client.get(path).json()["show_completed"] is False
    assert client.put(path, json={**settings, "show_completed": True}).status_code == 200
    assert client.get(path).json() == {**settings, "show_completed": True}
    assert client.put(path, json=settings).status_code == 200
    assert client.get(path).json() == settings
    assert client.put("/api/v1/preferences", json={"theme": "dark"}).status_code == 200
    assert client.get("/api/v1/auth/session").json()["theme"] == "dark"


def test_history_is_immutable_in_database(client, engine):
    space, _ = create_space(client)
    item = create_task(client, space)
    with engine.begin() as conn:
        with pytest.raises(DBAPIError):
            conn.execute(text("UPDATE task_events SET kind = 'updated'"))
    assert [e["kind"] for e in history(client, item)] == ["created"]


def test_missing_session_csrf_origin_and_owner_isolation(client, app):
    space, statuses = create_space(client)
    item = create_task(client, space)
    anonymous = TestClient(app)
    assert anonymous.get("/api/v1/tasks").status_code == 401
    assert anonymous.post("/api/v1/workspaces", json={"name": "X"}).status_code == 401
    assert (
        client.post(
            "/api/v1/tasks",
            headers={"X-CSRF-Token": "invalid"},
            json={
                "workspace_id": space["id"],
                "title": "X",
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/tasks",
            headers={"Origin": "https://evil.example"},
            json={
                "workspace_id": space["id"],
                "title": "X",
            },
        ).status_code
        == 403
    )
    response = anonymous.post(
        "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
    )
    anonymous.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    assert anonymous.get("/api/v1/tasks").json()["total"] == 0
    for path in (
        f"/workspaces/{space['id']}",
        f"/tasks/{item['id']}",
        f"/tasks/{item['id']}/events",
    ):
        assert anonymous.get("/api/v1" + path).status_code == 404
    assert (
        anonymous.post(
            f"/api/v1/tasks/{item['id']}/complete", json={"expected_version": item["version"]}
        ).status_code
        == 404
    )
    other, _ = create_space(anonymous)
    assert (
        anonymous.post(
            "/api/v1/tasks",
            json={"workspace_id": other["id"], "title": "X", "status_id": statuses[0]["id"]},
        ).status_code
        == 404
    )


def test_login_rate_limit_expiry_logout_and_private_cache(client, app, engine):
    anonymous = TestClient(app)
    for _ in range(5):
        assert (
            anonymous.post(
                "/api/v1/auth/session", json={"username": "unknown", "password": "bad"}
            ).status_code
            == 401
        )
    assert (
        anonymous.post(
            "/api/v1/auth/session", json={"username": "unknown", "password": "bad"}
        ).status_code
        == 429
    )
    assert client.get("/api/v1/tasks").headers["cache-control"] == "no-store"
    assert client.delete("/api/v1/auth/session").status_code == 204
    assert client.get("/api/v1/tasks").status_code == 401
    login = client.post("/api/v1/auth/session", json={"username": "alice", "password": PASSWORD})
    assert (
        "HttpOnly" in login.headers["set-cookie"] and "SameSite=lax" in login.headers["set-cookie"]
    )
    with Session(engine) as db, db.begin():
        for session in db.scalars(select(LoginSession)):
            session.expires_at = utcnow() - timedelta(seconds=1)
    assert client.get("/api/v1/tasks").status_code == 401


@pytest.mark.parametrize(
    "payload",
    [{"name": " "}, {"name": "X", "color": "red"}, {"name": "X", "owner_id": str(uuid4())}],
)
def test_validation_rejects_invalid_or_untrusted_fields(client, payload):
    assert client.post("/api/v1/workspaces", json=payload).status_code == 422


def test_editor_updates_destination_and_metadata_atomically(client):
    space, statuses = create_space(client)
    section = create_section(client, space)
    item = create_task(client, space)
    path = f"/api/v1/tasks/{item['id']}"
    payload = {
        "expected_version": item["version"],
        "title": "Nouvelle version",
        "section_id": section["id"],
        "status_id": statuses[-1]["id"],
        "label_ids": [str(uuid4())],
    }
    assert client.patch(path, json=payload).status_code == 404
    assert client.get(path).json() == item
    assert [e["kind"] for e in history(client, item)] == ["created"]
    payload["label_ids"] = []
    saved = client.patch(path, json=payload)
    assert saved.status_code == 200, saved.text
    assert saved.json()["completed_at"]
    assert saved.json()["section_id"] == section["id"]
    assert saved.json()["version"] == item["version"] + 1
    assert [e["kind"] for e in history(client, item)] == ["created", "completed", "moved"]
    restored = client.patch(
        path,
        json={
            "expected_version": saved.json()["version"],
            "section_id": None,
            "due_date": None,
        },
    )
    assert restored.status_code == 200
    assert restored.json()["section_id"] is None
    assert restored.json()["completed_at"] == saved.json()["completed_at"]


def test_configuration_orders_archives_and_reference_cleanup(client):
    space, statuses = create_space(client)
    other, _ = create_space(client, "Autre")
    section = create_section(client, space, visibility="list")
    base = f"/api/v1/workspaces/{space['id']}"
    assert client.put("/api/v1/workspaces/order", json={"ids": [space["id"]]}).status_code == 409
    assert (
        client.put("/api/v1/workspaces/order", json={"ids": [other["id"], space["id"]]}).status_code
        == 204
    )
    assert client.get("/api/v1/workspaces").json()[0]["id"] == other["id"]
    assert (
        client.put(
            f"{base}/sections/order", json={"ids": [section["id"], section["id"]]}
        ).status_code
        == 409
    )
    label = client.post(f"{base}/labels", json={"name": "unique"}).json()
    assert client.post(f"{base}/labels", json={"name": "unique"}).status_code == 409
    task = create_task(client, space, label_ids=[label["id"]])
    assert (
        client.put(
            f"{base}/view", json={"label_id": label["id"], "status_id": statuses[1]["id"]}
        ).status_code
        == 200
    )
    assert client.delete(f"{base}/labels/{label['id']}").status_code == 204
    assert client.get(f"/api/v1/tasks/{task['id']}").json()["label_ids"] == []
    assert client.get(f"{base}/view").json()["label_id"] is None
    assert client.delete(f"{base}/statuses/{statuses[1]['id']}").status_code == 204
    assert client.get(f"{base}/view").json()["status_id"] is None
    assert client.patch(base, json={"archived": True}).status_code == 200
    assert client.get("/api/v1/tasks").json()["total"] == 0
    assert client.get("/api/v1/tasks?archived=true").json()["total"] == 1
    assert client.post(f"{base}/sections", json={"name": "Refusé"}).status_code == 409
    assert client.patch(base, json={"archived": False}).status_code == 200
    assert client.get("/api/v1/tasks").json()["total"] == 1
    assert [e["kind"] for e in history(client, task)] == ["created"]


def test_readiness_and_secure_session_cookie(client, app):
    assert client.get("/api/v1/health/ready").status_code == 200
    app.state.settings.environment = "production"
    app.state.settings.public_base_url = "https://testserver"
    secure_client = TestClient(app, base_url="https://testserver")
    login = secure_client.post(
        "/api/v1/auth/session",
        json={"username": "alice", "password": PASSWORD},
        headers={"Origin": "https://testserver"},
    )
    assert login.status_code == 200
    cookie = login.headers["set-cookie"].lower()
    assert "httponly" in cookie and "secure" in cookie and "samesite=lax" in cookie
    assert secure_client.get("/api/v1/tasks").status_code == 200
    invalid = secure_client.post(
        "/api/v1/auth/session", json={"username": "alice", "password": PASSWORD, "unknown": "value"}
    )
    assert invalid.status_code == 422
    assert PASSWORD not in invalid.text


def test_reset_password_revokes_existing_sessions(client, engine, monkeypatch):
    import io

    from life_app import cli

    with engine.connect() as connection:
        schema = connection.scalar(text("SELECT current_schema()"))
    url = engine.url.update_query_dict({"options": f"-csearch_path={schema}"})
    settings = Settings(_env_file=None, database_url=url.render_as_string(hide_password=False))
    monkeypatch.setattr(cli, "get_settings", lambda: settings)
    monkeypatch.setattr("sys.argv", ["life", "reset-password", "ALICE", "--password-stdin"])
    monkeypatch.setattr("sys.stdin", io.StringIO("new-synthetic-password\n"))
    cli.main()
    assert client.get("/api/v1/tasks").status_code == 401
    assert (
        client.post(
            "/api/v1/auth/session", json={"username": "alice", "password": PASSWORD}
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/v1/auth/session", json={"username": "alice", "password": "new-synthetic-password"}
        ).status_code
        == 200
    )


def child_space(client, parent, name="Sous-espace"):
    response = client.post("/api/v1/workspaces", json={"name": name, "parent_id": parent["id"]})
    assert response.status_code == 201, response.text
    return response.json()


def test_workspace_tree_reparenting_preserves_tasks_and_history(client):
    root, _ = create_space(client)
    child = child_space(client, root)
    leaf = child_space(client, child, "Troisième niveau")
    destination, _ = create_space(client, "Autre racine")
    item = mutate(client, create_task(client, leaf), "complete")
    events = history(client, item)
    assert root["parent_id"] is None
    assert leaf["parent_id"] == child["id"]
    path = f"/api/v1/workspaces/{child['id']}"
    assert client.patch(path, json={"parent_id": destination["id"]}).status_code == 200
    assert client.get(path).json()["parent_id"] == destination["id"]
    assert client.get(f"/api/v1/workspaces/{leaf['id']}").json()["parent_id"] == child["id"]
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
    assert history(client, item) == events
    assert client.get("/api/v1/tasks", params={"workspace_id": child["id"]}).json()["total"] == 0
    assert client.patch(path, json={"parent_id": None}).json()["parent_id"] is None
    assert client.patch(path, json={"name": "Renommé"}).json()["parent_id"] is None
    ids = [leaf["id"], child["id"], root["id"], destination["id"]]
    assert client.put("/api/v1/workspaces/order", json={"ids": ids}).status_code == 204
    assert [space["id"] for space in client.get("/api/v1/workspaces").json()] == ids
    assert client.get(f"/api/v1/workspaces/{leaf['id']}").json()["parent_id"] == child["id"]


def test_workspace_parent_validation_and_owner_isolation(client, app):
    root, _ = create_space(client)
    child = child_space(client, root)
    leaf = child_space(client, child)
    path = f"/api/v1/workspaces/{root['id']}"
    for parent_id in [root["id"], child["id"], leaf["id"]]:
        assert (
            client.patch(path, json={"parent_id": parent_id, "name": "Invalid"}).status_code == 409
        )
        assert client.get(path).json() == root
    bob = TestClient(app)
    login = bob.post("/api/v1/auth/session", json={"username": "bob", "password": PASSWORD})
    bob.headers["X-CSRF-Token"] = login.json()["csrf_token"]
    foreign, _ = create_space(bob)
    for parent_id in [str(uuid4()), foreign["id"]]:
        assert client.patch(path, json={"parent_id": parent_id}).status_code == 404
        assert (
            client.post(
                "/api/v1/workspaces", json={"name": "X", "parent_id": parent_id}
            ).status_code
            == 404
        )
    for value in ["invalid", "", 12]:
        assert client.patch(path, json={"parent_id": value}).status_code == 422
    assert len(client.get("/api/v1/workspaces").json()) == 3
    section = create_section(client, root)
    assert (
        client.patch(f"{path}/sections/{section['id']}", json={"parent_id": root["id"]}).status_code
        == 422
    )
    schemas = client.get("/api/openapi.json").json()["components"]["schemas"]
    assert "parent_id" in schemas["WorkspaceOutput"]["properties"]
    assert "parent_id" not in schemas["SectionPatch"]["properties"]


def test_workspace_tree_archive_restore_and_atomic_reparent(client):
    root, _ = create_space(client)
    child = child_space(client, root)
    leaf = child_space(client, child)
    item = mutate(client, create_task(client, leaf), "complete")
    events = history(client, item)
    paths = [f"/api/v1/workspaces/{space['id']}" for space in [root, child, leaf]]
    for path in paths[:2]:
        assert client.patch(path, json={"archived": True}).status_code == 409
    for path in reversed(paths):
        assert client.patch(path, json={"archived": True}).status_code == 200
    assert client.get("/api/v1/workspaces").json() == []
    assert len(client.get("/api/v1/workspaces?archived=true").json()) == 3
    assert client.get("/api/v1/tasks").json()["total"] == 0
    for path in paths[1:]:
        assert client.patch(path, json={"archived": False}).status_code == 409
    assert (
        client.post("/api/v1/workspaces", json={"name": "X", "parent_id": root["id"]}).status_code
        == 409
    )
    other, _ = create_space(client, "Racine active")
    assert (
        client.patch(
            f"/api/v1/workspaces/{other['id']}", json={"parent_id": root["id"]}
        ).status_code
        == 409
    )
    for path in paths:
        assert client.patch(path, json={"archived": False}).status_code == 200
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
    assert history(client, item) == events
    for path in reversed(paths):
        assert client.patch(path, json={"archived": True}).status_code == 200
    # Restore and detach in one request, without first restoring the old parent.
    restored = client.patch(paths[1], json={"archived": False, "parent_id": None})
    assert restored.status_code == 200 and restored.json()["parent_id"] is None
    assert client.patch(paths[2], json={"archived": False}).status_code == 200


def test_concurrent_workspace_parent_changes_cannot_create_cycle(client, app):
    a, _ = create_space(client)
    b, _ = create_space(client)

    def reparent(pair):
        item, parent = pair
        with TestClient(app, cookies=client.cookies, headers=dict(client.headers)) as request:
            return request.patch(
                f"/api/v1/workspaces/{item['id']}", json={"parent_id": parent["id"]}
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(reparent, [(a, b), (b, a)])) == [200, 409]


def test_concurrent_archive_and_child_creation_preserve_tree(client, app):
    root, _ = create_space(client)

    def change(archive):
        with TestClient(app, cookies=client.cookies, headers=dict(client.headers)) as request:
            if archive:
                return request.patch(
                    f"/api/v1/workspaces/{root['id']}", json={"archived": True}
                ).status_code
            return request.post(
                "/api/v1/workspaces", json={"name": "Child", "parent_id": root["id"]}
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(change, [True, False]))
    assert results in ([200, 409], [409, 201])


def test_workspace_parent_database_constraints(client, app, engine):
    root, _ = create_space(client)
    with Session(engine) as db:
        bob_id = db.scalar(select(User.id).where(User.username == "bob"))
    for assignment, params in [
        ("parent_id = id", {}),
        ("parent_id = :missing", {"missing": uuid4()}),
    ]:
        with engine.begin() as conn, pytest.raises(IntegrityError):
            conn.execute(
                text(f"UPDATE workspaces SET {assignment} WHERE id = :id"),
                {"id": UUID(root["id"]), **params},
            )
    child = child_space(client, root)
    with engine.begin() as conn, pytest.raises(IntegrityError):
        conn.execute(
            text("UPDATE workspaces SET owner_id = :owner WHERE id = :id"),
            {"owner": bob_id, "id": UUID(child["id"])},
        )


@pytest.mark.usefixtures("legacy_progression")
def test_workspace_parent_migration_preserves_existing_data(client, engine):
    root, _ = create_space(client)
    child = child_space(client, root)
    item = mutate(client, create_task(client, child), "complete")
    events = history(client, item)
    with engine.begin() as conn:
        config = migration_config()
        config.attributes["connection"] = conn
        command.downgrade(config, "0001")
        assert conn.scalar(text("SELECT count(*) FROM workspaces")) == 2
        assert conn.scalar(text("SELECT count(*) FROM task_events")) == len(events)
        command.upgrade(config, "head")
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
    assert all(space["parent_id"] is None for space in client.get("/api/v1/workspaces").json())
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
    assert history(client, item) == events
    assert (
        client.patch(
            f"/api/v1/workspaces/{child['id']}", json={"parent_id": root["id"]}
        ).status_code
        == 200
    )


def test_agenda_periods_and_global_visibility(client, app):
    first, _ = create_space(client, "Maison")
    second = child_space(client, first, "Travail")
    hidden = create_section(client, second, visibility="board")
    dates = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-06", "2027-01-07"]
    items = [
        create_task(
            client,
            first if i % 2 == 0 else second,
            title=str(i),
            due_date=value,
            **({"section_id": hidden["id"]} if i % 2 else {}),
        )
        for i, value in enumerate(dates)
    ]
    create_task(client, first, title="Sans échéance")
    completed = mutate(client, create_task(client, first, due_date=dates[1]), "complete")
    mutate(client, create_task(client, first, due_date=dates[0]), "complete")
    archived = create_task(client, first, due_date=dates[1])
    assert (
        client.patch(
            f"/api/v1/tasks/{archived['id']}",
            json={
                "expected_version": archived["version"],
                "archived": True,
            },
        ).status_code
        == 200
    )
    archived_section = create_section(client, first, "Archivée")
    create_task(client, first, due_date=dates[1], section_id=archived_section["id"])
    assert (
        client.patch(
            f"/api/v1/workspaces/{first['id']}/sections/{archived_section['id']}",
            json={"archived": True},
        ).status_code
        == 200
    )
    archived_space, _ = create_space(client, "Archivé")
    create_task(client, archived_space, due_date=dates[1])
    assert (
        client.patch(
            f"/api/v1/workspaces/{archived_space['id']}", json={"archived": True}
        ).status_code
        == 200
    )
    with TestClient(app) as bob:
        session = bob.post("/api/v1/auth/session", json={"username": "bob", "password": PASSWORD})
        bob.headers["X-CSRF-Token"] = session.json()["csrf_token"]
        other, _ = create_space(bob)
        create_task(bob, other, due_date=dates[1])

    def read(**params):
        response = client.get("/api/v1/agenda/tasks", params={"today": dates[1], **params})
        assert response.status_code == 200, response.text
        return response.json()

    assert [task["id"] for task in read()["items"]] == [item["id"] for item in items[:2]]
    for period, count, expected_ids, start, end in [
        ("today", 14, [1], dates[1], dates[1]),
        ("tomorrow", 14, [2], dates[2], dates[2]),
        ("week", 14, [1, 2, 3, 4], dates[1], dates[4]),
        ("custom", 2, [1, 2], dates[1], dates[2]),
        ("custom", 1, [1], dates[1], dates[1]),
    ]:
        assert (
            client.put(
                "/api/v1/agenda/view",
                json={
                    "period": period,
                    "custom_days": count,
                    "include_overdue": False,
                },
            ).status_code
            == 200
        )
        result = read()
        assert [task["id"] for task in result["items"]] == [items[i]["id"] for i in expected_ids]
        assert (result["today"], result["start_date"], result["end_date"]) == (dates[1], start, end)
        assert result["total"] == len(expected_ids)

    client.put("/api/v1/agenda/view", json={"period": "week", "show_completed": True})
    full = read()
    assert full["total"] == 6
    assert completed["id"] in [item["id"] for item in full["items"]]
    paged = [read(offset=i, limit=1)["items"][0]["id"] for i in range(6)]
    assert paged == [item["id"] for item in full["items"]]
    # Merely viewing or changing preferences never changes task dates/history.
    assert client.get(f"/api/v1/tasks/{items[1]['id']}").json() == items[1]
    assert len(history(client, items[1])) == 1
    reopened = mutate(client, completed, "reopen")
    assert reopened["due_date"] == dates[1]
    assert [event["kind"] for event in history(client, reopened)] == [
        "created",
        "completed",
        "reopened",
    ]


@pytest.mark.parametrize(
    "today,end",
    [
        ("2026-03-27", "2026-04-02"),  # daylight-saving change
        ("2026-10-23", "2026-10-29"),
        ("2028-02-27", "2028-03-04"),  # leap year
    ],
)
def test_agenda_calendar_boundaries(client, today, end):
    client.put("/api/v1/agenda/view", json={"period": "week"})
    result = client.get("/api/v1/agenda/tasks", params={"today": today}).json()
    assert result["start_date"] == today
    assert result["end_date"] == end


def test_agenda_preferences_validation_and_access(client, app):
    defaults = {
        "search": "",
        "workspace_id": None,
        "priority": None,
        "label_id": None,
        "period": "today",
        "custom_days": 14,
        "include_overdue": True,
        "show_completed": False,
    }
    assert client.get("/api/v1/agenda/view").json() == defaults
    settings = {
        "search": "",
        "workspace_id": None,
        "priority": None,
        "label_id": None,
        "period": "custom",
        "custom_days": 90,
        "include_overdue": False,
        "show_completed": True,
    }
    assert client.put("/api/v1/agenda/view", json=settings).json() == settings
    assert client.get("/api/v1/agenda/view").json() == settings
    with TestClient(app) as other:
        for path in ("/agenda/view", "/agenda/tasks"):
            assert other.get("/api/v1" + path).status_code == 401
        assert other.put("/api/v1/agenda/view", json={}).status_code == 401
        login = other.post("/api/v1/auth/session", json={"username": "bob", "password": PASSWORD})
        assert other.get("/api/v1/agenda/view").json() == defaults
        assert other.put("/api/v1/agenda/view", json=settings).status_code == 403
        other.headers["X-CSRF-Token"] = login.json()["csrf_token"]
        assert (
            other.put(
                "/api/v1/agenda/view", json={}, headers={"Origin": "https://invalid.example"}
            ).status_code
            == 403
        )
        # Preference changes are scoped to the logged-in account.
        assert other.put("/api/v1/agenda/view", json={"period": "tomorrow"}).status_code == 200
    assert client.get("/api/v1/agenda/view").json() == settings
    for invalid in [
        {"period": "year"},
        {"custom_days": 0},
        {"custom_days": 91},
        {"custom_days": 1.5},
        {"period": None},
        {"owner_id": str(uuid4())},
    ]:
        assert client.put("/api/v1/agenda/view", json=invalid).status_code == 422
    for invalid in [
        {"today": "not-a-date"},
        {"limit": 201},
        {"offset": -1},
        {"today": "9999-12-31"},
    ]:
        assert client.get("/api/v1/agenda/tasks", params=invalid).status_code == 422
    assert client.put("/api/v1/agenda/view", json={}).json() == defaults
    schema = client.get("/api/openapi.json").json()
    assert "AgendaSettings" in schema["components"]["schemas"]
    assert "get" in schema["paths"]["/api/v1/agenda/tasks"]


@pytest.mark.usefixtures("legacy_progression")
def test_agenda_migration_preserves_existing_data(client, engine):
    root, _ = create_space(client)
    space = child_space(client, root)
    item = create_task(client, space, due_date="2026-12-31")
    completed = mutate(client, item, "complete")
    events = history(client, completed)
    client.put("/api/v1/agenda/view", json={"period": "week"})
    with engine.begin() as conn:
        config = migration_config()
        config.attributes["connection"] = conn
        command.downgrade(config, "0002")
        command.upgrade(config, "head")
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == completed
    assert history(client, item) == events
    assert client.get(f"/api/v1/workspaces/{space['id']}").json()["parent_id"] == root["id"]
    assert client.get("/api/v1/agenda/view").json()["period"] == "today"
    # A preference row must reference a real account, and each account has one row.
    with engine.begin() as conn, pytest.raises(IntegrityError):
        conn.execute(
            text("INSERT INTO agenda_preferences VALUES (:id, '{}'::jsonb)"), {"id": uuid4()}
        )

    client.put("/api/v1/agenda/view", json={"period": "week"})
    with engine.begin() as conn, pytest.raises(IntegrityError):
        conn.execute(
            text("INSERT INTO agenda_preferences SELECT user_id, settings FROM agenda_preferences")
        )


def bulk(client, items, action, **values):
    return client.post(
        "/api/v1/tasks/bulk",
        json={
            "action": action,
            "tasks": [{"id": item["id"], "expected_version": item["version"]} for item in items],
            **values,
        },
    )


def test_duplicate_creates_independent_open_lifecycle(client):
    space, _ = create_space(client)
    section = create_section(client, space)
    label = client.post(
        f"/api/v1/workspaces/{space['id']}/labels", json={"name": "Important"}
    ).json()
    source = create_task(
        client,
        space,
        section_id=section["id"],
        description="Détails",
        priority=1,
        due_date="2026-11-20",
        label_ids=[label["id"]],
    )
    source = mutate(client, source, "complete")
    events = history(client, source)
    response = client.post(
        f"/api/v1/tasks/{source['id']}/duplicate", json={"expected_version": source["version"]}
    )
    assert response.status_code == 201, response.text
    copied = response.json()
    for field in (
        "workspace_id",
        "section_id",
        "title",
        "description",
        "priority",
        "due_date",
        "label_ids",
    ):
        assert copied[field] == source[field]
    assert copied["id"] != source["id"]
    assert copied["created_at"] > source["created_at"]
    assert copied["completed_at"] is None and copied["archived_at"] is None
    assert copied["version"] == 1 and copied["recurrence_completed"] == 0
    assert copied["position"] > source["position"]
    assert [event["kind"] for event in history(client, copied)] == ["created"]
    assert history(client, source) == events
    assert client.get(f"/api/v1/tasks/{source['id']}").json() == source
    assert (
        client.post(
            f"/api/v1/tasks/{source['id']}/duplicate", json={"expected_version": 1}
        ).status_code
        == 409
    )


def test_duplicate_recurring_after_early_completion(client, monkeypatch):
    from datetime import UTC, datetime

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 11, 14, 12, tzinfo=UTC))
    space, _ = create_space(client)
    source = create_task(
        client,
        space,
        recurrence={
            "mode": "completion",
            "rrule": "FREQ=DAILY",
            "start_date": "2026-12-01",
            "max_occurrences": 5,
        },
    )
    source = mutate(client, source, "complete")
    assert source["due_date"] < "2026-12-01"
    response = client.post(
        f"/api/v1/tasks/{source['id']}/duplicate", json={"expected_version": source["version"]}
    )
    assert response.status_code == 201, response.text
    copy = response.json()
    assert copy["due_date"] == source["due_date"] and copy["recurrence"] == source["recurrence"]
    assert copy["recurrence_completed"] == 0
    assert history(client, copy)[0]["context"]["after"]["due_date"] == source["due_date"]
    edited = client.patch(
        f"/api/v1/tasks/{copy['id']}",
        json={"expected_version": copy["version"], "title": "Copie modifiée"},
    )
    assert edited.status_code == 200, edited.text
    copy = edited.json()
    assert mutate(client, copy, "complete")["recurrence_completed"] == 1


def test_bulk_reschedule_archive_restore_preserves_history(client):
    space, _ = create_space(client)
    items = [create_task(client, space, title=f"Tâche {i}") for i in range(3)]
    items[1] = mutate(client, items[1], "complete")
    completion = items[1]["completed_at"]
    response = bulk(client, items, "reschedule", due_date="2026-12-04")
    assert response.status_code == 200, response.text
    planned = response.json()
    assert all(item["due_date"] == "2026-12-04" for item in planned)
    assert planned[1]["completed_at"] == completion
    response = bulk(client, planned, "reschedule", due_date=None)
    assert response.status_code == 200, response.text
    planned = response.json()
    archived = bulk(client, planned, "archive").json()
    assert all(item["archived_at"] and item["due_date"] is None for item in archived)
    assert archived[1]["completed_at"] == completion
    for original, item in zip(items, archived, strict=True):
        restored = client.patch(
            f"/api/v1/tasks/{item['id']}",
            json={"expected_version": item["version"], "archived": False},
        ).json()
        assert restored["created_at"] == original["created_at"]
        assert history(client, restored)[-2]["kind"] == "archived"
        assert history(client, restored)[-1]["kind"] == "restored"


@pytest.mark.parametrize("failure", ["version", "missing", "recurrence", "archived"])
def test_bulk_rolls_back_entire_batch(client, failure):
    space, _ = create_space(client)
    one = create_task(client, space)
    two = create_task(client, space, recurrence={"rrule": "FREQ=DAILY", "start_date": "2026-11-01"})
    snapshot = [one, two]
    if failure == "version":
        two = {**two, "version": 999}
    elif failure == "missing":
        two = {**two, "id": str(uuid4())}
    elif failure == "archived":
        two = client.patch(
            f"/api/v1/tasks/{two['id']}",
            json={"expected_version": two["version"], "archived": True},
        ).json()
        snapshot[1] = two
    events = [history(client, item) for item in snapshot]
    response = bulk(
        client, [one, two], "reschedule", due_date=None if failure == "recurrence" else "2026-12-01"
    )
    assert (
        response.status_code
        == {"version": 409, "missing": 404, "recurrence": 422, "archived": 409}[failure]
    )
    for item, previous in zip(snapshot, events, strict=True):
        assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
        assert history(client, item) == previous


def test_bulk_move_preserves_status_dates_labels_order_and_rolls_back(client):
    source, statuses = create_space(client)
    target, _ = create_space(client, "Destination")
    section = create_section(client, target)
    label = client.post(f"/api/v1/workspaces/{source['id']}/labels", json={"name": "Voyage"}).json()
    items = [
        create_task(client, source, title=f"Tâche {i}", label_ids=[label["id"]]) for i in range(3)
    ]
    items[1] = mutate(client, items[1], "complete")
    # Reorder touches later versions; validating every snapshot up front avoids false conflicts.
    response = bulk(
        client, list(reversed(items)), "move", workspace_id=source["id"], section_id=None
    )
    assert response.status_code == 200, response.text
    items = response.json()
    response = bulk(client, items, "move", workspace_id=target["id"], section_id=section["id"])
    assert response.status_code == 200, response.text
    moved = response.json()
    assert [item["position"] for item in moved] == sorted(item["position"] for item in moved)
    for before, after in zip(items, moved, strict=True):
        assert after["workspace_id"] == target["id"] and after["section_id"] == section["id"]
        assert after["completed_at"] == before["completed_at"]
        assert after["created_at"] == before["created_at"]
        assert after["label_ids"] and after["label_ids"] != before["label_ids"]
        assert history(client, after)[-1]["kind"] == "moved"
        assert len(
            [event for event in history(client, after) if event["kind"] == "completed"]
        ) == int(bool(before["completed_at"]))
    response = bulk(client, moved, "move", workspace_id=source["id"], section_id=section["id"])
    assert response.status_code == 404
    assert [client.get(f"/api/v1/tasks/{item['id']}").json() for item in moved] == moved


def test_bulk_and_duplicate_access_validation_and_parent_archives(client, app):
    space, _ = create_space(client)
    task = create_task(client, space)
    assert bulk(client, [], "archive").status_code == 422
    assert bulk(client, [task, task], "archive").status_code == 422
    assert bulk(client, [task] * 501, "archive").status_code == 422
    assert bulk(client, [task], "reschedule").status_code == 422
    assert bulk(client, [task], "archive", due_date=None).status_code == 422
    with TestClient(app) as other:
        assert bulk(other, [task], "archive").status_code == 401
        login = other.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).json()
        other.headers["X-CSRF-Token"] = login["csrf_token"]
        assert bulk(other, [task], "archive").status_code == 404
        assert (
            other.post(
                f"/api/v1/tasks/{task['id']}/duplicate", json={"expected_version": task["version"]}
            ).status_code
            == 404
        )
        other_space, _ = create_space(other)
        assert bulk(client, [task], "move", workspace_id=other_space["id"]).status_code == 404
    csrf = client.headers.pop("X-CSRF-Token")
    assert bulk(client, [task], "archive").status_code == 403
    assert (
        client.post(
            f"/api/v1/tasks/{task['id']}/duplicate", json={"expected_version": task["version"]}
        ).status_code
        == 403
    )
    client.headers["X-CSRF-Token"] = csrf
    client.patch(f"/api/v1/workspaces/{space['id']}", json={"archived": True})
    assert bulk(client, [task], "archive").status_code == 409
    assert (
        client.post(
            f"/api/v1/tasks/{task['id']}/duplicate", json={"expected_version": task["version"]}
        ).status_code
        == 409
    )


def test_simultaneous_bulk_and_single_write_are_serialized(client, app):
    space, _ = create_space(client)
    items = [create_task(client, space, title=f"Concurrent {index}") for index in range(2)]

    def write(index):
        with TestClient(app, cookies=client.cookies, headers=dict(client.headers)) as other:
            if index == 0:
                return bulk(other, items, "reschedule", due_date="2026-12-01").status_code
            return other.post(
                f"/api/v1/tasks/{items[1]['id']}/complete",
                json={"expected_version": items[1]["version"]},
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(write, range(2)))
    assert sorted(results) == [200, 409]
    saved = [client.get(f"/api/v1/tasks/{item['id']}").json() for item in items]
    if results[0] == 200:
        assert all(
            item["due_date"] == "2026-12-01" and item["completed_at"] is None for item in saved
        )
    else:
        assert saved[0] == items[0]
        assert saved[1]["completed_at"] is not None and saved[1]["due_date"] is None
        assert [event["kind"] for event in history(client, saved[0])] == ["created"]


def test_extended_bulk_lifecycle_preserves_recurrences_history_and_sources(client, monkeypatch):
    from datetime import UTC, datetime

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 11, 17, 12, tzinfo=UTC))
    space, _ = create_space(client)
    plain = create_task(client, space)
    recurring = create_task(
        client,
        space,
        title="Répéter",
        recurrence={
            "rrule": "FREQ=DAILY",
            "start_date": "2026-11-17",
            "max_occurrences": 3,
        },
    )
    done = mutate(client, create_task(client, space, title="Déjà faite"), "complete")
    response = bulk(client, [plain, recurring, done], "complete")
    assert response.status_code == 200, response.text
    plain, recurring, unchanged = response.json()
    assert plain["completed_at"] and unchanged == done
    assert recurring["recurrence_completed"] == 1
    assert recurring["due_date"] == "2026-11-18" and recurring["completed_at"] is None
    assert [e["kind"] for e in history(client, recurring)] == [
        "created",
        "completed",
        "rescheduled",
    ]
    copies = bulk(client, [plain, recurring], "duplicate").json()
    assert {t["id"] for t in copies}.isdisjoint({plain["id"], recurring["id"]})
    assert all(t["completed_at"] is None and t["recurrence_completed"] == 0 for t in copies)
    assert all([e["kind"] for e in history(client, t)] == ["created"] for t in copies)
    archived = bulk(client, [plain, recurring], "archive").json()
    restored = bulk(client, archived, "restore").json()
    for before, after in zip([plain, recurring], restored, strict=True):
        assert after["archived_at"] is None
        for field in (
            "created_at",
            "completed_at",
            "due_date",
            "recurrence",
            "recurrence_completed",
        ):
            assert after[field] == before[field]
    reopened = bulk(client, restored, "reopen").json()
    assert all(t["completed_at"] is None for t in reopened)
    assert reopened[1] == restored[1]  # An open recurring task is not advanced or rewritten.


def test_extended_bulk_status_and_labels_require_explicit_workspace_mapping(client):
    spaces = [create_space(client, name) for name in ("Personnel", "Travail")]
    items = [create_task(client, space) for space, _ in spaces]
    mapping = {
        space["id"]: next(s["id"] for s in statuses if s["name"] == "En cours")
        for space, statuses in spaces
    }
    response = bulk(client, items, "status", status_ids=mapping)
    assert response.status_code == 200, response.text
    items = response.json()
    assert all(t["status_id"] == mapping[t["workspace_id"]] for t in items)
    assert all(t["completed_at"] is None for t in items)
    labels = {
        space["id"]: [
            client.post(
                f"/api/v1/workspaces/{space['id']}/labels", json={"name": "Important"}
            ).json()["id"]
        ]
        for space, _ in spaces
    }
    response = bulk(client, items, "labels", operation="add", label_ids=labels)
    assert response.status_code == 200, response.text
    items = response.json()
    assert all(t["label_ids"] == labels[t["workspace_id"]] for t in items)
    items = bulk(client, items, "priority", priority=1).json()
    assert all(t["priority"] == 1 for t in items)
    before = items
    wrong = {**labels, spaces[1][0]["id"]: labels[spaces[0][0]["id"]]}
    assert bulk(client, items, "labels", operation="remove", label_ids=wrong).status_code == 404
    assert (
        bulk(
            client, items, "status", status_ids={spaces[0][0]["id"]: mapping[spaces[0][0]["id"]]}
        ).status_code
        == 422
    )
    assert [client.get(f"/api/v1/tasks/{t['id']}").json() for t in items] == before
    items = bulk(client, items, "labels", operation="remove", label_ids=labels).json()
    assert all(t["label_ids"] == [] for t in items)


@pytest.mark.parametrize(
    "action,extra",
    [
        ("complete", {}),
        ("reopen", {}),
        ("duplicate", {}),
        ("restore", {}),
        ("priority", {"priority": 2}),
        ("status", {"status_ids": {}}),
        ("labels", {"operation": "add", "label_ids": {}}),
    ],
)
def test_extended_bulk_stale_version_owner_and_csrf_are_atomic(client, app, action, extra):
    space, statuses = create_space(client)
    items = [create_task(client, space, title=str(i)) for i in range(2)]
    if action == "restore":
        items = bulk(client, items, "archive").json()
    if action == "status":
        extra = {"status_ids": {space["id"]: statuses[0]["id"]}}
    if action == "labels":
        extra = {"operation": "add", "label_ids": {space["id"]: []}}
    stale = [{**t, "version": t["version"] + 1} if i else t for i, t in enumerate(items)]
    before = client.get("/api/v1/tasks", params={"archived": action == "restore"}).json()
    assert bulk(client, stale, action, **extra).status_code == 409
    assert client.get("/api/v1/tasks", params={"archived": action == "restore"}).json() == before
    with TestClient(app) as other:
        login = other.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).json()
        other.headers["X-CSRF-Token"] = login["csrf_token"]
        assert bulk(other, items, action, **extra).status_code == 404
    csrf = client.headers.pop("X-CSRF-Token")
    assert bulk(client, items, action, **extra).status_code == 403
    client.headers["X-CSRF-Token"] = csrf


def test_bulk_restore_parent_archive_rolls_back_all(client):
    space, _ = create_space(client)
    section = create_section(client, space)
    items = [create_task(client, space), create_task(client, space, section_id=section["id"])]
    items = bulk(client, items, "archive").json()
    client.patch(
        f"/api/v1/workspaces/{space['id']}/sections/{section['id']}", json={"archived": True}
    )
    before = [client.get(f"/api/v1/tasks/{t['id']}").json() for t in items]
    assert before[1]["parent_archived"] is True
    assert bulk(client, items, "restore").status_code == 409
    assert [client.get(f"/api/v1/tasks/{t['id']}").json() for t in items] == before


def test_agenda_filters_are_persistent_scoped_and_match_api(client, app):
    space, _ = create_space(client)
    other_space, _ = create_space(client, "Autre")
    label = client.post(f"/api/v1/workspaces/{space['id']}/labels", json={"name": "Urgent"}).json()
    expected = create_task(
        client,
        space,
        "Contrat à relire",
        priority=1,
        due_date="2026-11-17",
        label_ids=[label["id"]],
    )
    create_task(client, other_space, "Contrat", priority=1, due_date="2026-11-17")
    create_task(client, space, "Contrat", priority=2, due_date="2026-11-17")
    filters = {
        "workspace_id": space["id"],
        "priority": 1,
        "label_id": label["id"],
        "search": "contrat",
    }
    assert client.put("/api/v1/agenda/view", json=filters).status_code == 200
    settings = client.get("/api/v1/agenda/view").json()
    assert all(settings[k] == v for k, v in filters.items())
    result = client.get("/api/v1/agenda/tasks?today=2026-11-17").json()
    assert [t["id"] for t in result["items"]] == [expected["id"]]
    with TestClient(app) as other:
        login = other.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).json()
        other.headers["X-CSRF-Token"] = login["csrf_token"]
        assert other.put("/api/v1/agenda/view", json=filters).status_code == 404
    assert (
        client.put(
            "/api/v1/agenda/view", json={**filters, "workspace_id": other_space["id"]}
        ).status_code
        == 422
    )


@pytest.mark.parametrize("mode", ["scheduled", "completion"])
def test_next_occurrence_reschedule_preview_and_bulk_preserve_history(client, monkeypatch, mode):
    from datetime import UTC

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 12, 4, 12, tzinfo=UTC))
    space, _ = create_space(client)
    item = create_task(
        client,
        space,
        due_date="2026-12-04",
        recurrence={
            "rrule": "FREQ=DAILY",
            "start_date": "2026-12-01",
            "mode": mode,
            "excluded_dates": ["2026-12-05"],
            "max_occurrences": 2,
        },
    )
    item = mutate(client, item, "complete")
    assert item["recurrence_completed"] == 1
    events = history(client, item)
    progress = client.get("/api/v1/progression/tasks").json()
    preview = client.post(
        "/api/v1/scheduling/preview",
        json={
            "recurrence": item["recurrence"],
            "after": item["due_date"],
            "completed": item["recurrence_completed"],
            "next_occurrence": True,
        },
    )
    assert preview.status_code == 200, preview.text
    response = bulk(client, [item], "reschedule", next_occurrence=True)
    assert response.status_code == 200, response.text
    result = response.json()[0]
    assert result["due_date"] == preview.json()["dates"][0] == "2026-12-07"
    for key in ["recurrence", "recurrence_completed", "completed_at", "created_at", "status_id"]:
        assert result[key] == item[key]
    assert result["version"] == item["version"] + 1
    assert history(client, result)[:-1] == events
    assert history(client, result)[-1]["kind"] == "updated"
    assert client.get("/api/v1/progression/tasks").json() == progress
    assert bulk(client, [item], "reschedule", next_occurrence=True).status_code == 409
    restored = bulk(client, bulk(client, [result], "archive").json(), "restore").json()[0]
    assert restored["due_date"] == result["due_date"]
    assert restored["recurrence"] == result["recurrence"]


@pytest.mark.parametrize("failure", ["plain", "completed", "ended", "excluded", "missing", "both"])
def test_next_occurrence_invalid_batch_is_atomic(client, monkeypatch, failure):
    from datetime import UTC

    from life_app.apps.tasks import service

    monkeypatch.setattr(service, "utcnow", lambda: datetime(2026, 12, 4, 12, tzinfo=UTC))
    space, _ = create_space(client)
    rule = {"rrule": "FREQ=DAILY", "start_date": "2026-12-01"}
    one = create_task(client, space, due_date="2026-12-04", recurrence=rule)
    extra = (
        {"end_date": "2026-12-04"}
        if failure == "ended"
        else (
            {"end_date": "2026-12-05", "excluded_dates": ["2026-12-05"]}
            if failure == "excluded"
            else {}
        )
    )
    two = create_task(
        client,
        space,
        due_date="2026-12-04",
        recurrence=None
        if failure == "plain"
        else {
            **rule,
            **extra,
            **({"max_occurrences": 1} if failure == "completed" else {}),
        },
    )
    if failure == "completed":
        two = mutate(client, two, "complete")
    snapshots = [one, two]
    events = [history(client, item) for item in snapshots]
    target = {} if failure == "missing" else {"next_occurrence": True}
    if failure == "both":
        target["due_date"] = None
    response = bulk(client, snapshots, "reschedule", **target)
    assert response.status_code == 422, response.text
    for item, previous in zip(snapshots, events, strict=True):
        assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
        assert history(client, item) == previous


def test_next_occurrence_owner_csrf_and_activation(client, app):
    space, _ = create_space(client)
    item = create_task(
        client, space, recurrence={"rrule": "FREQ=DAILY", "start_date": "2026-12-01"}
    )
    with TestClient(app) as other:
        assert bulk(other, [item], "reschedule", next_occurrence=True).status_code == 401
        login = other.post(
            "/api/v1/auth/session", json={"username": "bob", "password": PASSWORD}
        ).json()
        other.headers["X-CSRF-Token"] = login["csrf_token"]
        assert bulk(other, [item], "reschedule", next_occurrence=True).status_code == 404
    token = client.headers.pop("X-CSRF-Token")
    assert bulk(client, [item], "reschedule", next_occurrence=True).status_code == 403
    client.headers["X-CSRF-Token"] = token
    assert client.put("/api/v1/applications/tasks", json={"enabled": False}).status_code == 200
    assert bulk(client, [item], "reschedule", next_occurrence=True).status_code == 403
    assert client.put("/api/v1/applications/tasks", json={"enabled": True}).status_code == 200
    assert client.get(f"/api/v1/tasks/{item['id']}").json() == item
