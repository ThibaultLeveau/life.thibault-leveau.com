"""Real HTTP/SQL coverage of Wealth's shared providers and their lifecycle."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from uuid import UUID

from fastapi.testclient import TestClient
from pydantic import TypeAdapter
from sqlalchemy import event, select
from test_integrations import evaluate
from test_tracking import call, day, tracker
from test_tracking import save as save_tracking
from test_wealth import client as client
from test_wealth import entry, payload, save, state

from life_app.apps.registry import APPLICATIONS
from life_app.apps.wealth import service as wealth
from life_app.apps.wealth.models import Report
from life_app.platform.assistant.definition import ActionContext
from life_app.platform.auth.models import User
from life_app.platform.progression import service as progression


def summary(c):
    response = c.get("/api/v1/progression/wealth")
    assert response.status_code == 200, response.text
    return response.json()


def activity_rewards(c):
    return [
        r
        for r in c.get("/api/v1/progression/wealth/history").json()["items"]
        if r["kind"] == "activity"
    ]


def test_all_seven_assistant_handlers_match_typed_http_contracts(client, app):
    definition = next(d for d in APPLICATIONS if d.id == "wealth")
    called = set()

    def invoke(name, args=None):
        action = next(a for a in definition.actions.actions if a.name == name)
        with app.state.sessions() as db:
            user = db.scalar(select(User).where(User.username == "alice").with_for_update())
            result = action.handler(
                ActionContext(db, user, APPLICATIONS), action.input_model.model_validate(args or {})
            )
            adapter = TypeAdapter(action.output_model)
            value = adapter.dump_python(adapter.validate_python(result), mode="json")
            db.commit()
        called.add(name)
        return value

    current = invoke("get_state")
    assert current == state(client)
    types = [{k: v for k, v in t.items() if k != "builtin_key"} for t in current["types"]]
    assert invoke("save_types", {"payload": {"expected_version": 0, "types": types}}) == state(
        client
    )
    debt = entry(
        client,
        "monthly",
        100000,
        schedule={
            "payment_cents": 10000,
            "annual_rate_bps": 0,
            "first_payment_on": "2024-02-29",
        },
    )
    saved = invoke("save_report", {"payload": payload(client, [debt])})
    assert (
        invoke("get_report", {"id": saved["id"]})
        == client.get("/api/v1/wealth/reports/" + saved["id"]).json()
    )
    assert (
        invoke("get_revisions", {"as_of": "2024-01-31"})
        == client.get("/api/v1/wealth/revisions?as_of=2024-01-31").json()
    )
    assert (
        invoke("get_schedule", {"id": debt["id"]})
        == client.get("/api/v1/wealth/items/" + debt["id"] + "/schedule").json()
    )
    assert (
        invoke("project_debts", {"as_of": "2024-03-31"})
        == client.get("/api/v1/wealth/projection?as_of=2024-03-31").json()
    )
    assert called == {a.name for a in definition.actions.actions}
    assert len(activity_rewards(client)) == 1


def test_first_confirmation_rewards_are_atomic_and_amount_independent(client, app):
    assert summary(client)["xp"] == 0
    account, debt = entry(client, balance=0), entry(client, "one_off", 0)
    body = payload(client, [account, debt])

    def concurrent_save():
        with TestClient(app) as other:
            other.cookies.update(client.cookies)
            return other.post(
                "/api/v1/wealth/reports",
                json=body,
                headers={
                    "X-CSRF-Token": client.headers["X-CSRF-Token"],
                },
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: concurrent_save(), range(2)))
    assert [r.status_code for r in responses] == [201, 201]
    assert responses[0].json() == responses[1].json()
    first = summary(client)
    assert first["quests_total"] == 60 and first["quests_earned"] == 5
    assert first["active_days"] == 1 and len(first["titles"]) == 10
    assert [r["xp"] for r in activity_rewards(client)] == [25]
    account["balance_cents"] = 10**12
    save(client, [account, debt])  # Correcting any amount never changes activity.
    client.get("/api/v1/wealth/projection?as_of=2024-12-31")
    assert summary(client) == first
    bad = payload(client, [account, entry(client, "one_off", -1)], "2024-02-29")
    assert client.post("/api/v1/wealth/reports", json=bad).status_code == 422
    assert summary(client) == first and len(state(client)["history"]) == 1
    save(client, [account, debt], "2024-02-29")
    assert [r["xp"] for r in activity_rewards(client)] == [25, 25]
    assert summary(client)["active_days"] == 1  # Report dates are not activity dates.


def test_empty_first_revision_corrections_and_removal_never_fabricate_activity(client):
    save(client, [])
    account = entry(client)
    save(client, [account])
    assert summary(client)["xp"] == 0
    assert evaluate(client, "reports", "wealth")["value"] == 0
    save(client, [account], "2024-02-29")
    first = summary(client)
    save(client, [], "2024-02-29", removed_ids=[account["id"]])
    save(client, [account], "2024-02-29")
    assert summary(client) == first
    assert evaluate(client, "reports", "wealth")["value"] == 1
    assert evaluate(client, "account_reports", "wealth")["value"] == 1
    assert evaluate(client, "debt_reports", "wealth")["value"] == 0
    assert evaluate(client, "review_days", "wealth")["value"] == 1


def test_balance_metrics_use_latest_corrections_and_distinguish_missing_zero(client):
    def metric(id, aggregation="latest", **kw):
        return evaluate(
            client,
            id,
            "wealth",
            aggregation=aggregation,
            since="2024-01-01",
            until="2024-12-31",
            **kw,
        )

    assert metric("net")["state"] == "missing"
    account, overdraft, debt = (
        entry(client, balance=12345),
        entry(client, "current", -100),
        entry(client, "one_off", 1000),
    )
    save(client, [account, overdraft, debt])
    assert metric("net")["value"] == 112.45 and metric("net")["unit"] == "EUR"
    assert metric("net", "change")["state"] == "missing"
    account["balance_cents"] = 22345
    save(client, [account, overdraft, debt])
    assert metric("assets")["value"] == 223.45 and metric("assets")["sample_count"] == 1
    assert metric("debts")["value"] == 11
    assert metric("savings")["value"] == 223.45
    save(client, [], "2024-02-29", removed_ids=[account["id"], overdraft["id"], debt["id"]])
    assert metric("net")["value"] == 0 and metric("net")["state"] == "ok"
    assert metric("net", "change")["value"] == -212.45
    assert metric("net", "average")["value"] == 106.225
    assert metric("net", "min")["value"] == 0
    assert metric("net", "max")["value"] == 212.45
    query = {
        "application_id": "wealth",
        "metric_id": "net",
        "aggregation": "latest",
        "since": "2024-01-01",
        "until": "2024-12-31",
    }
    for patch in (
        {"aggregation": "sum"},
        {"filters": {"owner_id": "other"}},
        {"metric_id": "unknown"},
    ):
        assert (
            client.post("/api/v1/integrations/evaluate", json={**query, **patch}).status_code == 422
        )
    assert client.get("/api/v1/integrations/wealth/options/unknown").status_code == 404


def test_confirmation_windows_use_timezone_and_original_revision(client, request):
    stamp = [datetime(2024, 3, 31, 22, 30, tzinfo=UTC)]

    def timestamp(mapper, connection, target):
        target.created_at = stamp[0]

    event.listen(Report, "before_insert", timestamp)
    request.addfinalizer(lambda: event.remove(Report, "before_insert", timestamp))
    account = entry(client)
    save(client, [account])
    for timezone, date, expected in (
        ("Europe/Paris", "2024-04-01", 1),
        ("UTC", "2024-03-31", 1),
        ("Europe/Paris", "2024-03-31", 0),
        ("UTC", "2024-04-01", 0),
    ):
        assert (
            evaluate(client, "reports", "wealth", since=date, until=date, timezone=timezone)[
                "value"
            ]
            == expected
        )
    stamp[0] = datetime(2024, 4, 2, 12, tzinfo=UTC)
    save(client, [account])
    assert (
        evaluate(client, "reports", "wealth", since="2024-04-02", until="2024-04-02")["value"] == 0
    )


def test_tracking_snapshot_preferences_ownership_and_activation(client, app):
    client.put("/api/v1/applications/tracking", json={"enabled": True})
    save(client, [entry(client)], day().isoformat())
    t = tracker(
        client,
        fields=[
            {
                "id": "review",
                "label": "Relevés",
                "source": {
                    "application_id": "wealth",
                    "metric_id": "reports",
                },
                "goal": {"target": 1, "tolerance": 1},
            }
        ],
    )
    saved = save_tracking(client, t, {})
    assert saved["values"]["review"] == 1
    prefs = client.get("/api/v1/progression/settings").json()
    assert (
        client.put(
            "/api/v1/progression/settings",
            json={
                "expected_version": prefs.pop("version"),
                **prefs,
                "usage_days": {"wealth": [6]},
            },
        ).status_code
        == 200
    )
    before = summary(client)
    assert before["usage_days"] == [6]
    catalogue = client.get("/api/v1/integrations").json()
    assert len(next(s for s in catalogue if s["id"] == "wealth")["metrics"]) == 8
    client.put("/api/v1/preferences", json={"locale": "en"})
    english = next(s for s in client.get("/api/v1/integrations").json() if s["id"] == "wealth")
    assert english["metrics"][0]["label"] == "Confirmed reports"
    assert "25 XP per report" in summary(client)["rules"]
    with TestClient(app) as bob:
        login = bob.post(
            "/api/v1/auth/session", json={"username": "bob", "password": "synthetic-test-password"}
        )
        bob.headers["X-CSRF-Token"] = login.json()["csrf_token"]
        bob.put("/api/v1/applications/wealth", json={"enabled": True})
        assert summary(bob)["xp"] == 0
        assert evaluate(bob, "reports", "wealth")["value"] == 0
        assert evaluate(bob, "net", "wealth", aggregation="latest")["state"] == "missing"
    client.put("/api/v1/applications/wealth", json={"enabled": False})
    for suffix in ("", "/quests", "/history"):
        assert client.get("/api/v1/progression/wealth" + suffix).status_code == 403
    query = {
        "application_id": "wealth",
        "metric_id": "reports",
        "since": str(day()),
        "until": str(day()),
    }
    assert client.post("/api/v1/integrations/evaluate", json=query).status_code == 409
    assert (
        call(client, "GET", f"/trackers/{t['id']}/entries/{day()}")["entry"]["values"]["review"]
        == 1
    )
    preview = call(client, "POST", f"/trackers/{t['id']}/entries/{day()}/preview")
    assert preview["sources"]["review"]["result"]["state"] == "unavailable"
    client.put("/api/v1/applications/wealth", json={"enabled": True})
    client.put("/api/v1/applications/tracking", json={"enabled": False})
    assert summary(client)["xp"] == before["xp"]
    assert summary(client)["usage_days"] == [6]
    assert evaluate(client, "reports", "wealth")["value"] == 1


def test_explicit_backfill_reads_first_versions_once_without_implicit_awards(
    client, app, monkeypatch
):
    with monkeypatch.context() as patch:
        patch.setattr(wealth, "record", lambda *args, **kw: False)
        account = entry(client)
        save(client, [account])
        save(client, [account])
        save(client, [], "2024-02-29", removed_ids=[account["id"]])
        save(client, [account], "2024-02-29")
    assert summary(client)["xp"] == 0
    assert evaluate(client, "reports", "wealth")["value"] == 1
    assert summary(client)["xp"] == 0
    owner = UUID(client.get("/api/v1/auth/session").json()["user_id"])
    definitions = [d for d in APPLICATIONS if d.id == "wealth"]
    with app.state.sessions() as db:
        assert progression.preview_backfill(db, db.get(User, owner), definitions) == [
            {"application": "wealth", "activities": 1, "activity_xp": 25},
        ]
    for _ in range(2):
        with app.state.sessions() as db, db.begin():
            user = db.scalar(select(User).where(User.id == owner).with_for_update())
            progression.backfill(db, user, definitions)
    assert len(activity_rewards(client)) == 1
    assert activity_rewards(client)[0]["imported"] is True
