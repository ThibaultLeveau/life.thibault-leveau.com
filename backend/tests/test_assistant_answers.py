"""Text and widgets are one validated, replayable answer, never a latest-read guess."""

import json
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from test_assistant import ScriptedSession, admitted, events
from test_assistant import client as client
from test_assistant_delegations import call
from test_assistant_migration import migrate

from life_app.apps.life_ai import answers, execution, runtime
from life_app.apps.life_ai import models as m
from life_app.platform.assistant.providers import Response


def reads(app, client):
    client.put("/api/v1/applications/sport", json={"enabled": True})
    space = client.post("/api/v1/workspaces", json={"name": "Synthetic"}).json()
    client.post(
        "/api/v1/tasks",
        json={
            "workspace_id": space["id"],
            "title": "Lire dix pages",
            "due_date": "2090-01-01",
        },
    )
    run_id, conversation = admitted(app, client, "Mes tâches du jour")
    receipts = [
        execution.execute(
            app,
            run_id,
            1,
            "tasks",
            "list_tasks",
            {
                "due": "today",
                "today": "2090-01-01",
                "completed": False,
            },
        ),
        execution.execute(
            app,
            run_id,
            2,
            "tasks",
            "list_tasks",
            {
                "due": "overdue",
                "today": "2090-01-01",
                "completed": False,
            },
        ),
        execution.execute(app, run_id, 3, "sport", "get_settings", {}),
    ]
    return run_id, conversation, [receipt["snippet"] for receipt in receipts]


def block(card, text="Voici les tâches pour cette date."):
    return {"text": text, "application_id": card["application_id"], "snippet_ids": [card["id"]]}


def snapshot(client, conversation):
    return client.get(f"/api/v1/assistant/conversations/{conversation}").json()["messages"][-1]


def test_exact_task_and_empty_check_links_survive_later_sport_read_and_replay(app, client):
    run_id, conversation, cards = reads(app, client)
    blocks = [block(cards[0]), block(cards[1], "Aucune tâche en retard à cette date.")]

    class Bound(ScriptedSession):
        def respond(self, tools):
            yield "UNVALIDATED DRAFT MUST NEVER BE PUBLISHED"
            return Response(calls=[call("present_answer", {"blocks": blocks})])

    app.state.assistant_provider_factory = Bound
    output = [json.loads(line[5:]) for line in runtime.stream(app, run_id)]
    assert output[-2]["message"]["status"] == "complete"
    message = snapshot(client, conversation)
    assert message["answer_blocks"] == blocks
    assert message["content"] == "\n\n".join(item["text"] for item in blocks)
    assert len(message["snippets"]) == 3
    assert not any("UNVALIDATED" in json.dumps(event) for event in output)
    replay = events(client.get(f"/api/v1/assistant/runs/{run_id}/events"))
    assert replay[-2]["message"] == message
    with app.state.sessions() as db:
        row = db.get(m.Message, db.get(m.Run, run_id).message_id)
        assert row.answer_blocks == blocks


@pytest.mark.parametrize(
    "invalid", ["wrong_application", "unknown", "duplicate", "missing_application"]
)
def test_invalid_reference_does_not_publish_prose_or_choose_a_substitute(app, client, invalid):
    run_id, conversation, cards = reads(app, client)
    bad = block(cards[0], "Incorrect claim")
    if invalid == "wrong_application":
        bad["snippet_ids"] = [cards[2]["id"]]
    elif invalid == "unknown":
        bad["snippet_ids"] = [str(uuid4())]
    elif invalid == "duplicate":
        bad["snippet_ids"] *= 2
    else:
        bad["application_id"] = None

    class Invalid(ScriptedSession):
        def respond(self, tools):
            yield "Incorrect claim"
            return Response(calls=[call("present_answer", {"blocks": [bad]})])

    app.state.assistant_provider_factory = Invalid
    output = list(runtime.stream(app, run_id))
    message = snapshot(client, conversation)
    assert message["status"] == "failed"
    assert message["content"] == "" and message["answer_blocks"] is None
    assert len(message["snippets"]) == 3
    assert "assistant.answer_unlinked" in "".join(output)
    assert "Incorrect claim" not in "".join(output)


def test_invalid_binding_can_be_repaired_without_reexecuting_business_actions(app, client):
    run_id, conversation, cards = reads(app, client)

    class Corrected(ScriptedSession):
        def respond(self, tools):
            self.turn += 1
            chosen = block(cards[0])
            if self.turn == 1:
                chosen["snippet_ids"] = [cards[2]["id"]]
            else:
                assert self.results[-1].get("error")
            return Response(calls=[call("present_answer", {"blocks": [chosen]})])
            yield

    app.state.assistant_provider_factory = Corrected
    list(runtime.stream(app, run_id))
    assert snapshot(client, conversation)["answer_blocks"] == [block(cards[0])]
    assert client.get("/api/v1/tasks").json()["total"] == 1


@pytest.mark.parametrize("repair", [False, True])
def test_unbound_prose_is_buffered_then_repaired_or_failed_closed(app, client, repair):
    run_id, conversation, cards = reads(app, client)

    class Unbound(ScriptedSession):
        def respond(self, tools):
            if repair and {tool["name"] for tool in tools} == {"present_answer"}:
                return Response(calls=[call("present_answer", {"blocks": [block(cards[0])]})])
            yield "Unbound answer"
            return Response(text="Unbound answer")

    app.state.assistant_provider_factory = Unbound
    output = list(runtime.stream(app, run_id))
    assert "Unbound answer" not in "".join(output)
    message = snapshot(client, conversation)
    assert message["status"] == ("complete" if repair else "failed")
    assert message["answer_blocks"] == ([block(cards[0])] if repair else None)


def test_references_from_another_turn_are_rejected_and_cancelled_run_cannot_publish(app, client):
    first, _, cards = reads(app, client)
    client.post(f"/api/v1/assistant/runs/{first}/cancel")
    other, conversation = admitted(app, client)
    instance = runtime.Runtime(app, other)
    with pytest.raises(ValueError):
        instance.publish_answer({"blocks": [block(cards[0])]})
    assert snapshot(client, conversation)["content"] == ""
    client.post(f"/api/v1/assistant/runs/{first}/cancel")
    with pytest.raises(HTTPException):
        runtime.Runtime(app, first)


def test_presentation_mixed_with_mutation_executes_neither(app, client):
    run_id, conversation, cards = reads(app, client)

    class Mixed(ScriptedSession):
        def respond(self, tools):
            return Response(
                calls=[
                    call("present_answer", {"blocks": [block(cards[0])]}),
                    call("delegate_tasks", {"task": "Create another workspace"}),
                ]
            )
            yield

    app.state.assistant_provider_factory = Mixed
    list(runtime.stream(app, run_id))
    assert snapshot(client, conversation)["status"] == "failed"
    assert len(client.get("/api/v1/workspaces").json()) == 1


def test_receipt_context_is_bounded_and_omissions_are_explicit():
    cards = [
        {
            "id": str(uuid4()),
            "application_id": "tasks",
            "kind": "list_tasks",
            "phase": "result",
            "data": {
                "title": "Tasks",
                "entity": {
                    "query": {"due": "today"},
                    "items": [{"title": "x" * 100000}],
                },
            },
        }
    ]
    value = answers.catalogue(cards)
    assert value[0]["result_omitted"] is True
    assert value[0]["query"] == {"due": "today"}
    assert len(json.dumps(value)) < 1000


def test_additive_migration_preserves_legacy_messages_and_protects_saved_bindings(
    app, client, engine
):
    run_id, conversation, cards = reads(app, client)
    before = snapshot(client, conversation)
    try:
        migrate(engine, "downgrade", "0021_wealth")
    finally:
        migrate(engine, "upgrade", "head")
    assert snapshot(client, conversation) == before
    runtime.Runtime(app, run_id).publish_answer({"blocks": [block(cards[0])]})
    with pytest.raises(RuntimeError, match="Cannot discard"):
        migrate(engine, "downgrade", "0021_wealth")
    assert snapshot(client, conversation)["answer_blocks"] == [block(cards[0])]


@pytest.mark.parametrize(
    "value,role", [([], "assistant"), ({}, "assistant"), ([{}] * 17, "assistant"), ([{}], "user")]
)
def test_persistent_binding_shape_is_checked(app, client, engine, value, role):
    _, conversation = admitted(app, client)
    with (
        pytest.raises(IntegrityError, match="assistant_answer_blocks_shape"),
        engine.begin() as connection,
    ):
        connection.execute(
            text(
                "UPDATE assistant_messages SET answer_blocks=CAST(:value AS jsonb) "
                "WHERE conversation_id=:conversation AND role=:role"
            ),
            {"value": json.dumps(value), "conversation": conversation, "role": role},
        )
