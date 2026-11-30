"""Portfolio calculations, atomic reports, isolation, calendars and lossless lifecycle."""

from copy import deepcopy
from datetime import date
from uuid import uuid4

import pytest
from alembic import command
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError

from life_app.apps.wealth import schemas as s
from life_app.apps.wealth.service import installments
from life_app.cli import migration_config


@pytest.fixture
def client(authenticated_client):
    c = authenticated_client
    assert c.put("/api/v1/applications/wealth", json={"enabled": True}).status_code == 200
    return c


def state(c):
    r = c.get("/api/v1/wealth/state")
    assert r.status_code == 200, r.text
    return r.json()


def entry(c, key="savings", balance=100000, **extra):
    kind = next(t for t in state(c)["types"] if t["builtin_key"] == key)
    return {
        "id": str(uuid4()),
        "name": "Personal " + key,
        "type_id": kind["id"],
        "balance_cents": balance,
        "schedule": None,
        **extra,
    }


def payload(c, entries, as_of="2024-01-31", **extra):
    return {
        "expected_version": state(c)["version"],
        "request_id": str(uuid4()),
        "as_of": as_of,
        "entries": entries,
        **extra,
    }


def save(c, entries, as_of="2024-01-31", **extra):
    r = c.post("/api/v1/wealth/reports", json=payload(c, entries, as_of, **extra))
    assert r.status_code == 201, r.text
    return r.json()


def type_payload(value):
    return {
        **value,
        "types": [{k: v for k, v in t.items() if k != "builtin_key"} for t in value["types"]],
    }


def test_defaults_read_only_money_totals_and_immutable_corrections(client, engine):
    initial = state(client)
    assert initial["version"] == 0 and len(initial["types"]) == 11 and not initial["history"]
    assert state(client) == initial
    with engine.connect() as db:
        assert db.scalar(text("SELECT count(*) FROM wealth_portfolios")) == 0
    account, overdrawn, debt = (
        entry(client),
        entry(client, "current", -1000),
        entry(client, "one_off", 20000),
    )
    first = save(client, [account, overdrawn, debt])
    assert (
        first["assets_cents"],
        first["debts_cents"],
        first["net_cents"],
        first["savings_cents"],
    ) == (100000, 21000, 79000, 100000)
    account["balance_cents"] = 123456
    corrected = save(client, [account, overdrawn, debt], note="Correction")
    assert len(state(client)["history"]) == 1
    assert client.get("/api/v1/wealth/reports/" + first["id"]).json() == first
    assert state(client)["history"][0]["net_cents"] == 102456
    revisions = client.get("/api/v1/wealth/revisions?as_of=2024-01-31").json()
    assert [r["id"] for r in revisions] == [corrected["id"], first["id"]]
    with pytest.raises(DBAPIError), engine.begin() as db:
        db.execute(text("UPDATE wealth_reports SET note='rewritten'"))


def test_atomicity_validation_idempotency_and_conflict(client):
    account = entry(client)
    body = payload(client, [account])
    r = client.post("/api/v1/wealth/reports", json=body)
    assert r.status_code == 201, r.text
    assert client.post("/api/v1/wealth/reports", json=body).json() == r.json()
    assert state(client)["version"] == 1
    changed = deepcopy(body)
    changed["entries"][0]["balance_cents"] += 1
    assert client.post("/api/v1/wealth/reports", json=changed).status_code == 409
    stale = {**body, "request_id": str(uuid4())}
    assert client.post("/api/v1/wealth/reports", json=stale).status_code == 409
    for entries, extras in (
        ([], {}),
        ([account, account], {}),
        ([account], {"removed_ids": [account["id"]]}),
        ([account, entry(client, "one_off", -1)], {}),
        ([account, {**entry(client), "type_id": str(uuid4())}], {}),
    ):
        before = state(client)
        assert client.post(
            "/api/v1/wealth/reports", json=payload(client, entries, **extras)
        ).status_code in (404, 422)
        assert state(client) == before
    for value in (True, "1", 1.5, 10**14):
        assert (
            client.post(
                "/api/v1/wealth/reports",
                json=payload(client, [{**account, "balance_cents": value}]),
            ).status_code
            == 422
        )
    for day in ("2024-01-30", "2199-01-01"):
        assert (
            client.post(
                "/api/v1/wealth/reports", json=payload(client, [account], as_of=day)
            ).status_code
            == 422
        )


def test_monthly_projection_is_not_a_confirmed_payment(client):
    debt = entry(
        client,
        "monthly",
        100000,
        schedule={
            "payment_cents": 30000,
            "annual_rate_bps": 1200,
            "first_payment_on": "2024-01-31",
        },
    )
    first = save(client, [debt])
    projected = client.get("/api/v1/wealth/projection?as_of=2024-03-31").json()
    assert projected["items"][0] == {
        "id": debt["id"],
        "balance_cents": 41710,
        "payments": 2,
        "estimated": True,
    }
    assert state(client)["items"][0]["balance_cents"] == 100000
    assert client.get("/api/v1/wealth/reports/" + first["id"]).json()["net_cents"] == -100000
    plan = client.get("/api/v1/wealth/items/" + debt["id"] + "/schedule").json()
    assert [i["on"] for i in plan["installments"]] == [
        "2024-02-29",
        "2024-03-31",
        "2024-04-30",
        "2024-05-31",
    ]
    assert plan["installments"][-1]["payment_cents"] == 12248
    debt["balance_cents"] = 40000  # A real manual correction becomes the next anchor.
    save(client, [debt], "2024-03-31")
    assert (
        client.get("/api/v1/wealth/projection?as_of=2024-04-30").json()["items"][0]["balance_cents"]
        == 10400
    )
    debt["schedule"]["payment_cents"] = 1
    assert (
        client.post(
            "/api/v1/wealth/reports", json=payload(client, [debt], "2024-04-30")
        ).status_code
        == 422
    )


@pytest.mark.parametrize("year, feb", [(2023, 28), (2024, 29)])
def test_calendar_end_of_month_zero_interest_and_final_partial(year, feb):
    schedule = s.Schedule(payment_cents=100, annual_rate_bps=0, first_payment_on=date(year, 1, 31))
    plan = installments(250, date(year, 1, 30), schedule)
    assert [i.on for i in plan] == [date(year, 1, 31), date(year, 2, feb), date(year, 3, 31)]
    assert [i.payment_cents for i in plan] == [100, 100, 50]
    assert plan[-1].remaining_cents == 0


def test_removal_restoration_types_locales_and_activation(client):
    account = entry(client)
    first = save(client, [account])
    current = state(client)
    body = type_payload(
        {
            "expected_version": current["version"],
            "types": [t for t in current["types"] if t["id"] != account["type_id"]],
        }
    )
    assert client.put("/api/v1/wealth/types", json=body).status_code == 409
    save(client, [], "2024-02-29", removed_ids=[account["id"]])
    assert state(client)["items"][0]["archived"]
    current = state(client)
    custom = {"id": str(uuid4()), "name": "Mon coffre", "kind": "account", "category": "other"}
    body = type_payload(
        {
            "expected_version": current["version"],
            "types": [t for t in current["types"] if t["id"] != account["type_id"]] + [custom],
        }
    )
    assert client.put("/api/v1/wealth/types", json=body).status_code == 200
    account["type_id"] = custom["id"]
    save(client, [account], "2024-03-31")
    assert not state(client)["items"][0]["archived"]
    assert client.get("/api/v1/wealth/reports/" + first["id"]).json() == first
    client.put("/api/v1/preferences", json={"locale": "en"})
    english = state(client)
    assert next(t["name"] for t in english["types"] if t["id"] == custom["id"]) == "Mon coffre"
    assert (
        next(t["name"] for t in english["types"] if t["builtin_key"] == "current")
        == "Current account"
    )
    client.put("/api/v1/applications/wealth", json={"enabled": False})
    assert client.get("/api/v1/wealth/state").status_code == 403
    client.put("/api/v1/applications/wealth", json={"enabled": True})
    assert state(client) == english


def test_owner_csrf_and_unknown_fields(client, app):
    account = entry(client)
    first = save(client, [account])
    with TestClient(app) as bob:
        login = bob.post(
            "/api/v1/auth/session", json={"username": "bob", "password": "synthetic-test-password"}
        )
        bob.headers["X-CSRF-Token"] = login.json()["csrf_token"]
        bob.put("/api/v1/applications/wealth", json={"enabled": True})
        assert not state(bob)["items"]
        assert bob.get("/api/v1/wealth/reports/" + first["id"]).status_code == 404
        assert bob.get("/api/v1/wealth/items/" + account["id"] + "/schedule").status_code == 404
        assert bob.post("/api/v1/wealth/reports", json=payload(bob, [account])).status_code == 404
        own = entry(bob)
        own["id"] = account["id"]
        assert bob.post("/api/v1/wealth/reports", json=payload(bob, [own])).status_code == 409
        assert state(bob)["version"] == 0
    with TestClient(app) as guest:
        assert guest.get("/api/v1/wealth/state").status_code == 401
        guest.cookies.update(client.cookies)
        assert (
            guest.post("/api/v1/wealth/reports", json=payload(client, [account])).status_code == 403
        )
    assert (
        client.post(
            "/api/v1/wealth/reports", json=payload(client, [account], owner_id=str(uuid4()))
        ).status_code
        == 422
    )


def test_migration_roundtrip_constraints_and_loss_guard(client, engine):
    with engine.begin() as db:
        config = migration_config()
        config.attributes["connection"] = db
        command.downgrade(config, "0020_life_ai")
        command.upgrade(config, "head")
    account = entry(client)
    save(client, [account])
    with pytest.raises(RuntimeError, match="Wealth data exists"), engine.begin() as db:
        config.attributes["connection"] = db
        command.downgrade(config, "0020_life_ai")
    for assignment in (
        "balance_cents=10000000000001",
        "name=''",
        "type_id='00000000-0000-0000-0000-000000000000'",
    ):
        with pytest.raises(IntegrityError), engine.begin() as db:
            db.execute(text("UPDATE wealth_items SET " + assignment))
    assert state(client)["items"][0]["balance_cents"] == 100000


def test_assistant_preview_confirmation_and_stale_report(client, app, life_ai_enabled):
    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from test_assistant import admitted

    from life_app.apps.life_ai import execution

    app.state.settings.assistant_encryption_keys = SecretStr(Fernet.generate_key().decode())
    assert (
        client.put(
            "/api/v1/assistant/provider-settings",
            json={"provider": "openai", "model": "synthetic-model", "api_token": "synthetic-token"},
        ).status_code
        == 200
    )
    run_id, _ = admitted(app, client, "Consulter et enregistrer mon relevé fictif")
    account = entry(client)
    body = payload(client, [account])
    preview = execution.execute(
        app, run_id, 1, "wealth", "save_report", {"payload": body}, propose=True
    )
    assert state(client)["version"] == 0
    assert not state(client)["history"]
    assert client.get("/api/v1/progression/wealth").json()["xp"] == 0
    response = client.post(f"/api/v1/assistant/operations/{preview['operation_id']}/confirm")
    assert response.status_code == 200, response.text
    result = response.json()["result"]
    assert client.get("/api/v1/wealth/reports/" + result["id"]).json() == result
    earned = client.get("/api/v1/progression/wealth").json()["xp"]
    assert earned > 0
    assert (
        client.post(f"/api/v1/assistant/operations/{preview['operation_id']}/confirm").status_code
        == 200
    )
    assert client.get("/api/v1/progression/wealth").json()["xp"] == earned
    stale = execution.execute(
        app,
        run_id,
        2,
        "wealth",
        "save_report",
        {"payload": payload(client, [account])},
        propose=True,
    )
    save(client, [account])
    response = client.post(f"/api/v1/assistant/operations/{stale['operation_id']}/confirm")
    assert response.status_code == 409, response.text
    assert client.get("/api/v1/progression/wealth").json()["xp"] == earned
