"""Real PostgreSQL/HTTP calendar lifecycle, resource ownership and local recurrence."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date
from uuid import uuid4

import pytest
from alembic import command
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from test_tasks import create_space, create_task, history, mutate

from life_app.apps.agenda import calendar
from life_app.apps.agenda import schemas as s
from life_app.apps.agenda.models import Assignment
from life_app.cli import migration_config


@pytest.fixture
def client(authenticated_client):
    result = authenticated_client.put("/api/v1/applications/agenda", json={"enabled": True})
    assert result.status_code == 200
    return authenticated_client


def fields(**changes):
    return dict(
        title="Travail de fond",
        kind="work",
        date="2026-03-23",
        start_time="09:00",
        end_time="11:00",
        timezone="Europe/Paris",
        recurrence={"frequency": "weekly", "weekdays": [0]},
        **changes,
    )


def create(client, **changes):
    payload = {**fields(), **changes, "id": str(uuid4())}
    response = client.post("/api/v1/agenda/entries", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def root(item, key="2026-03-23"):
    return f"/api/v1/agenda/entries/{item['id']}/occurrences/{key}"


def get(client, item, key="2026-03-23"):
    response = client.get(root(item, key))
    assert response.status_code == 200, response.text
    return response.json()


def assign(client, item, ids, key="2026-03-23"):
    current = get(client, item, key)
    response = client.put(
        root(item, key) + "/assignments",
        json={
            "expected_version": current["series"]["version"],
            "task_ids": ids,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_requested_work_block_scenario_status_history_and_reload(client, app):
    space, _ = create_space(client)
    first, second = [create_task(client, space, title=name) for name in ("Lire", "Écrire")]
    item = create(client)
    chosen = assign(client, item, [first["id"], second["id"]])
    response = client.post(
        root(item) + f"/assignments/{first['id']}/complete",
        json={
            "expected_version": chosen["series"]["version"],
            "task_version": first["version"],
        },
    )
    assert response.status_code == 200, response.text
    assert client.get(f"/api/v1/tasks/{first['id']}").json()["completed_at"]
    assert not client.get(f"/api/v1/tasks/{second['id']}").json()["completed_at"]
    assert [event["kind"] for event in history(client, first)] == ["created", "completed"]
    reread = get(client, item)
    assert {a["task_id"] for a in reread["assignments"]} == {first["id"], second["id"]}
    assert next(a for a in reread["assignments"] if a["task_id"] == first["id"])["resource"][
        "completed"
    ]
    assert get(client, item, "2026-03-30")["assignments"] == []
    assert reread["starts_at"].startswith("2026-03-23T08:00")
    assert get(client, item, "2026-03-30")["starts_at"].startswith("2026-03-30T07:00")
    mutate(client, client.get(f"/api/v1/tasks/{first['id']}").json(), "reopen")
    assert not next(a for a in get(client, item)["assignments"] if a["task_id"] == first["id"])[
        "resource"
    ]["completed"]


def test_occurrence_and_whole_series_moves_keep_stable_assignment_identity(client, app):
    space, _ = create_space(client)
    task = create_task(client, space)
    item = create(client)
    assign(client, item, [task["id"]])
    assign(client, item, [task["id"]], "2026-03-30")
    with app.state.sessions() as db:
        identities = set(db.scalars(select(Assignment.occurrence_id)))
    current = get(client, item)
    moved = client.put(
        root(item),
        json={
            **{k: current[k] for k in s.Fields.model_fields},
            "date": "2026-03-24",
            "start_time": "14:00",
            "end_time": "16:00",
            "expected_version": current["series"]["version"],
        },
    )
    assert moved.status_code == 200, moved.text
    assert moved.json()["key"] == "2026-03-23"
    assert moved.json()["assignments"][0]["task_id"] == task["id"]
    assert get(client, item, "2026-03-30")["start_time"] == "09:00:00"
    assert (
        client.get("/api/v1/agenda/occurrences?since=2026-03-23&until=2026-03-23").json()["items"]
        == []
    )
    assert (
        len(
            client.get("/api/v1/agenda/occurrences?since=2026-03-24&until=2026-03-24").json()[
                "items"
            ]
        )
        == 1
    )
    series = moved.json()["series"]
    response = client.put(
        f"/api/v1/agenda/entries/{item['id']}",
        json={
            **{k: series[k] for k in s.EntryFields.model_fields},
            "date": "2026-03-30",
            "expected_version": series["version"],
        },
    )
    assert response.status_code == 200, response.text
    assert get(client, item, "2026-03-30")["date"] == "2026-03-31"
    assert get(client, item, "2026-04-06")["assignments"][0]["task_id"] == task["id"]
    with app.state.sessions() as db:
        assert set(db.scalars(select(Assignment.occurrence_id))) == identities


def test_daily_weekly_monthly_end_dates_and_dst_gaps(client):
    daily = create(
        client, date="2026-10-24", recurrence={"frequency": "daily", "until": "2026-10-26"}
    )
    assert get(client, daily, "2026-10-24")["starts_at"].startswith("2026-10-24T07:00")
    assert get(client, daily, "2026-10-26")["starts_at"].startswith("2026-10-26T08:00")
    assert client.get(root(daily, "2026-10-27")).status_code == 404
    monthly = create(client, date="2026-01-31", recurrence={"frequency": "monthly"})
    assert client.get(root(monthly, "2026-02-28")).status_code == 404
    assert get(client, monthly, "2026-03-31")["date"] == "2026-03-31"
    weekly = create(
        client, recurrence={"frequency": "weekly", "weekdays": [0, 2, 4], "until": "2026-03-27"}
    )
    assert get(client, weekly, "2026-03-27")["date"] == "2026-03-27"
    assert client.get(root(weekly, "2026-03-24")).status_code == 404
    assert client.get(root(weekly, "2026-03-30")).status_code == 404
    gap = create(
        client,
        date="2026-03-28",
        start_time="02:30",
        end_time="03:30",
        recurrence={"frequency": "daily"},
    )
    response = client.get("/api/v1/agenda/occurrences?since=2026-03-29&until=2026-03-29")
    assert response.status_code == 200
    assert gap["id"] not in {o["series"]["id"] for o in response.json()["items"]}
    assert (
        client.post(
            "/api/v1/agenda/entries",
            json={
                **fields(),
                "id": str(uuid4()),
                "date": "2026-03-29",
                "start_time": "02:30",
                "end_time": "03:30",
                "recurrence": None,
            },
        ).status_code
        == 422
    )


def test_removing_links_occurrences_and_series_never_deletes_tasks(client):
    space, _ = create_space(client)
    task = create_task(client, space)
    item = create(client)
    assign(client, item, [task["id"]])
    assert assign(client, item, [])["assignments"] == []
    assign(client, item, [task["id"]])
    assign(client, item, [task["id"]], "2026-03-30")
    current = get(client, item)
    response = client.request(
        "DELETE", root(item), json={"expected_version": current["series"]["version"]}
    )
    assert response.status_code == 200
    assert client.get(root(item)).status_code == 404
    following = get(client, item, "2026-03-30")
    assert following["assignments"]
    response = client.request(
        "DELETE",
        f"/api/v1/agenda/entries/{item['id']}",
        json={"expected_version": following["series"]["version"]},
    )
    assert response.status_code == 200
    assert client.get(f"/api/v1/tasks/{task['id']}").json()["title"] == task["title"]


def test_owner_csrf_source_deactivation_preservation_and_conflicts(client, app):
    space, _ = create_space(client)
    task = create_task(client, space)
    item = create(client)
    assigned = assign(client, item, [task["id"]])
    with TestClient(app) as bob:
        login = bob.post(
            "/api/v1/auth/session", json={"username": "bob", "password": "synthetic-test-password"}
        ).json()
        bob.headers["X-CSRF-Token"] = login["csrf_token"]
        bob.put("/api/v1/applications/agenda", json={"enabled": True})
        assert bob.get(root(item)).status_code == 404
        assert (
            bob.get("/api/v1/agenda/occurrences?since=2026-03-23&until=2026-03-30").json()["items"]
            == []
        )
        other = create(bob)
        assert (
            bob.put(
                root(other) + "/assignments", json={"expected_version": 1, "task_ids": [task["id"]]}
            ).status_code
            == 404
        )
        assert get(bob, other)["assignments"] == []
    assert (
        client.put(
            root(item) + "/assignments", json={"expected_version": 1, "task_ids": []}
        ).status_code
        == 409
    )
    assert (
        client.put(
            root(item) + "/assignments",
            json={"expected_version": assigned["series"]["version"], "task_ids": []},
            headers={"X-CSRF-Token": "wrong"},
        ).status_code
        == 403
    )
    client.put("/api/v1/applications/tasks", json={"enabled": False})
    assert get(client, item)["assignments"][0] == {
        "task_id": task["id"],
        "state": "unavailable",
        "resource": None,
    }
    assert client.get("/api/v1/agenda/task-options?q=Préparer").status_code == 409
    client.put("/api/v1/applications/agenda", json={"enabled": False})
    assert client.get(root(item)).status_code == 403
    client.put("/api/v1/applications/tasks", json={"enabled": True})
    client.put("/api/v1/applications/agenda", json={"enabled": True})
    assert get(client, item)["assignments"][0]["resource"]["title"] == task["title"]
    assert (
        client.get("/api/v1/agenda/task-options?q=Préparer").json()["items"][0]["id"] == task["id"]
    )


def test_one_off_appointment_idempotence_and_validation(client):
    payload = {**fields(), "id": str(uuid4()), "kind": "appointment", "recurrence": None}
    created = client.post("/api/v1/agenda/entries", json=payload)
    assert created.status_code == 201
    assert client.post("/api/v1/agenda/entries", json=payload).json() == created.json()
    assert (
        client.post("/api/v1/agenda/entries", json={**payload, "title": "Autre"}).status_code == 409
    )
    assert (
        client.put(
            root(created.json()) + "/assignments", json={"expected_version": 1, "task_ids": []}
        ).status_code
        == 422
    )
    for patch in (
        {"end_time": "09:00"},
        {"timezone": "Missing/Zone"},
        {"start_time": "09:00:30"},
        {"recurrence": {"frequency": "weekly", "weekdays": []}},
        {"recurrence": {"frequency": "daily", "until": "2026-03-01"}},
    ):
        assert (
            client.post(
                "/api/v1/agenda/entries", json={**payload, "id": str(uuid4()), **patch}
            ).status_code
            == 422
        )
    assert (
        client.get("/api/v1/agenda/occurrences?since=2026-01-01&until=2027-01-01").status_code
        == 422
    )


def test_migration_preserves_data_and_refuses_destructive_downgrade(client, engine):
    item = create(client)
    with pytest.raises(RuntimeError, match="Agenda data exists"), engine.begin() as connection:
        config = migration_config()
        config.attributes["connection"] = connection
        command.downgrade(config, "0025_vault")
    assert get(client, item)["title"] == item["title"]
    client.request("DELETE", f"/api/v1/agenda/entries/{item['id']}", json={"expected_version": 1})
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.downgrade(config, "0025_vault")
        command.upgrade(config, "head")
    assert (
        client.get("/api/v1/agenda/occurrences?since=2026-03-23&until=2026-03-23").json()["items"]
        == []
    )


def test_calendar_window_is_independent_of_series_age():
    value = s.EntryFields(
        **{**fields(), "date": "1900-01-01", "recurrence": {"frequency": "daily"}}
    )
    assert list(calendar.dates(value, date(9998, 12, 30), date(9998, 12, 31))) == [
        date(9998, 12, 30),
        date(9998, 12, 31),
    ]


def test_atomic_creation_with_task_and_retry_or_foreign_task_rollback(client):
    space, _ = create_space(client)
    task = create_task(client, space)
    payload = {**fields(), "id": str(uuid4()), "task_ids": [task["id"]]}
    created = client.post("/api/v1/agenda/entries", json=payload)
    assert created.status_code == 201, created.text
    assert client.post("/api/v1/agenda/entries", json=payload).json() == created.json()
    assert len(get(client, created.json())["assignments"]) == 1
    assert get(client, created.json(), "2026-03-30")["assignments"] == []
    invalid_id = str(uuid4())
    result = client.post(
        "/api/v1/agenda/entries",
        json={**payload, "id": invalid_id, "task_ids": [task["id"], str(uuid4())]},
    )
    assert result.status_code == 404
    assert client.get(f"/api/v1/agenda/entries/{invalid_id}").status_code == 404
    assert len(history(client, task)) == 1


def test_stopping_recurrence_keeps_customized_occurrence_editable_and_removable(client):
    space, _ = create_space(client)
    task = create_task(client, space)
    item = create(client)
    chosen = assign(client, item, [task["id"]], "2026-03-30")
    response = client.put(
        f"/api/v1/agenda/entries/{item['id']}",
        json={**fields(), "recurrence": None, "expected_version": chosen["series"]["version"]},
    )
    assert response.status_code == 200, response.text
    retained = get(client, item, "2026-03-30")
    assert retained["exception"] and retained["assignments"]
    response = client.put(
        root(item, "2026-03-30"),
        json={
            **{k: retained[k] for k in s.Fields.model_fields},
            "title": "Exception conservée",
            "date": "2026-03-31",
            "expected_version": retained["series"]["version"],
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["assignments"][0]["task_id"] == task["id"]
    response = client.request(
        "DELETE",
        root(item, "2026-03-30"),
        json={"expected_version": response.json()["series"]["version"]},
    )
    assert response.status_code == 200
    assert client.get(root(item, "2026-03-30")).status_code == 404
    assert get(client, item)["date"] == "2026-03-23"
    assert client.get(f"/api/v1/tasks/{task['id']}").status_code == 200


def test_task_recurring_completion_and_stale_task_version(client):
    space, _ = create_space(client)
    task = create_task(
        client,
        space,
        recurrence={"rrule": "FREQ=DAILY", "start_date": "2090-01-01"},
    )
    item = create(client, task_ids=[task["id"]])
    first = get(client, item)
    assert first["assignments"][0]["resource"]["completion_advances"]
    latest = client.patch(
        f"/api/v1/tasks/{task['id']}",
        json={"expected_version": task["version"], "title": "Titre modifié ailleurs"},
    ).json()
    path = root(item) + f"/assignments/{task['id']}/complete"
    assert (
        client.post(
            path,
            json={
                "expected_version": first["series"]["version"],
                "task_version": task["version"],
            },
        ).status_code
        == 409
    )
    assert get(client, item)["series"]["version"] == first["series"]["version"]
    result = client.post(
        path,
        json={
            "expected_version": first["series"]["version"],
            "task_version": latest["version"],
        },
    )
    assert result.status_code == 200, result.text
    linked = result.json()["assignments"][0]["resource"]
    current = client.get(f"/api/v1/tasks/{task['id']}").json()
    assert linked["title"] == current["title"] == "Titre modifié ailleurs"
    assert linked["completed"] is False and current["due_date"] == "2090-01-02"
    assert "completed" in [event["kind"] for event in history(client, task)]
    assert get(client, item, "2026-03-30")["assignments"] == []


def test_calendar_bad_dates_and_ambiguous_time_are_explicit(client):
    item = create(
        client,
        date="2026-10-25",
        start_time="02:15",
        end_time="02:45",
        recurrence={"frequency": "daily"},
    )
    occurrence = get(client, item, "2026-10-25")
    assert occurrence["starts_at"].startswith("2026-10-25T00:15")
    assert occurrence["ends_at"].startswith("2026-10-25T00:45")
    assert client.get(root(item, "9999-12-31")).status_code == 422
    assert client.get(root(item, "0001-01-01")).status_code == 422


def test_concurrent_assignments_cannot_overwrite_a_newer_series(client, app):
    space, _ = create_space(client)
    tasks = [create_task(client, space, title=title) for title in ("One", "Two")]
    item = create(client)
    cookies, csrf = dict(client.cookies), client.headers["X-CSRF-Token"]

    def write(task):
        with TestClient(app) as other:
            other.cookies.update(cookies)
            return other.put(
                root(item) + "/assignments",
                headers={"X-CSRF-Token": csrf},
                json={"expected_version": 1, "task_ids": [task["id"]]},
            ).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(write, tasks)) == [200, 409]
    assert len(get(client, item)["assignments"]) == 1
    assert all(len(history(client, task)) == 1 for task in tasks)


def test_persistent_constraints_reject_invalid_times_and_cross_owner_links(client, engine):
    space, _ = create_space(client)
    task = create_task(client, space)
    item = create(client, task_ids=[task["id"]])
    statements = [
        "UPDATE agenda_entries SET version=0 WHERE id=:id",
        "UPDATE agenda_entries SET end_time=start_time WHERE id=:id",
        "UPDATE agenda_entries SET recurrence='[]'::jsonb WHERE id=:id",
        "UPDATE agenda_occurrences SET owner_id=(SELECT id FROM users WHERE username='bob') "
        "WHERE entry_id=:id",
        "UPDATE agenda_assignments SET owner_id=(SELECT id FROM users WHERE username='bob')",
    ]
    for statement in statements:
        with pytest.raises(IntegrityError), engine.begin() as connection:
            connection.execute(text(statement), {"id": item["id"]})
    assert get(client, item)["assignments"][0]["task_id"] == task["id"]
