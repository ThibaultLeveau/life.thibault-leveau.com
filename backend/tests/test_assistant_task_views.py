"""Interactive Tasks views use the same owner-scoped reads as the assistant."""

from test_assistant_tasks_sport import invoke


def test_context_is_paginated_owner_scoped_and_keeps_archived_sections(app, authenticated_client):
    client = authenticated_client
    spaces = [
        invoke(app, "tasks", "create_workspace", {"payload": {"name": name}})
        for name in ("Personnel", "Travail")
    ]
    section = invoke(
        app,
        "tasks",
        "create_section",
        {
            "workspace_id": spaces[0]["id"],
            "payload": {"name": "Ancien"},
        },
    )
    invoke(
        app,
        "tasks",
        "archive_section",
        {
            "workspace_id": spaces[0]["id"],
            "section_id": section["id"],
            "payload": {"archived": True},
        },
    )
    label = invoke(
        app,
        "tasks",
        "create_label",
        {
            "workspace_id": spaces[0]["id"],
            "payload": {"name": "Focus"},
        },
    )
    foreign = invoke(
        app, "tasks", "create_workspace", {"payload": {"name": "Privé"}}, username="bob"
    )
    query = {"offset": 0, "limit": 1}
    result = invoke(app, "tasks", "get_context", query)
    assert client.get("/api/v1/tasks/context", params=query).json() == result
    assert result["total"] == 2
    assert [s["id"] for s in result["workspaces"]] == [spaces[0]["id"]]
    assert result["sections"][0]["archived_at"]
    assert result["labels"][0]["id"] == label["id"]
    assert len(result["statuses"]) == 3
    assert {row["workspace_id"] for row in result["statuses"]} == {spaces[0]["id"]}
    assert (
        client.get("/api/v1/tasks/context", params={"workspace_id": foreign["id"]}).status_code
        == 404
    )
    assert client.get("/api/v1/tasks/context", params={"limit": 51}).status_code == 422
    second = client.get("/api/v1/tasks/context?offset=1&limit=1").json()
    assert second["workspaces"][0]["id"] == spaces[1]["id"]
    assert not second["sections"] and not second["labels"]
    client.put("/api/v1/applications/tasks", json={"enabled": False}).raise_for_status()
    assert client.get("/api/v1/tasks/context").status_code == 403
    client.delete("/api/v1/auth/session").raise_for_status()
    assert client.get("/api/v1/tasks/context").status_code == 401


def test_explicit_period_and_pagination_do_not_change_saved_agenda(app, authenticated_client):
    client = authenticated_client
    space = invoke(app, "tasks", "create_workspace", {"payload": {"name": "Calendrier"}})
    for day in ("2090-01-01", "2090-01-02", "2090-01-03", "2090-01-04", None):
        invoke(
            app,
            "tasks",
            "create_task",
            {
                "payload": {
                    "workspace_id": space["id"],
                    "title": day or "Sans date",
                    "due_date": day,
                }
            },
        )
    settings = client.get("/api/v1/agenda/view").json()
    query = {
        "today": "2090-01-02",
        "due_start": "2090-01-02",
        "due_end": "2090-01-03",
        "completed": False,
        "sort": "due_date",
        "limit": 1,
    }
    first = invoke(app, "tasks", "list_tasks", query)
    assert first == client.get("/api/v1/tasks", params=query).json()
    assert first["total"] == 2 and first["items"][0]["due_date"] == "2090-01-02"
    saved_query = {key: value for key, value in first["query"].items() if value is not None}
    second = client.get("/api/v1/tasks", params={**saved_query, "offset": 1, "limit": 1}).json()
    assert second["items"][0]["due_date"] == "2090-01-03"
    with_overdue = invoke(
        app, "tasks", "list_tasks", {**query, "include_overdue": True, "limit": 20}
    )
    assert [item["due_date"] for item in with_overdue["items"]] == [
        "2090-01-01",
        "2090-01-02",
        "2090-01-03",
    ]
    assert client.get("/api/v1/agenda/view").json() == settings
    for bad in (
        {"due_start": "2090-01-01"},
        {"due_end": "2090-01-01"},
        {"due_start": "2090-01-03", "due_end": "2090-01-02"},
    ):
        assert client.get("/api/v1/tasks", params=bad).status_code == 422


def test_refresh_by_ids_retains_archives_and_parent_metadata_without_leaks(
    app, authenticated_client
):
    client = authenticated_client
    space = invoke(app, "tasks", "create_workspace", {"payload": {"name": "Maison"}})
    section = invoke(
        app,
        "tasks",
        "create_section",
        {"workspace_id": space["id"], "payload": {"name": "Cuisine"}},
    )
    task = invoke(
        app,
        "tasks",
        "create_task",
        {
            "payload": {
                "workspace_id": space["id"],
                "section_id": section["id"],
                "title": "Ranger",
            }
        },
    )
    foreign_space = invoke(
        app, "tasks", "create_workspace", {"payload": {"name": "Secret"}}, username="bob"
    )
    foreign_task = invoke(
        app,
        "tasks",
        "create_task",
        {
            "payload": {
                "workspace_id": foreign_space["id"],
                "title": "Secret",
            }
        },
        username="bob",
    )
    assert task["workspace_name"] == "Maison" and task["section_name"] == "Cuisine"
    assert task["status_name"] and not task["parent_archived"]
    invoke(
        app,
        "tasks",
        "archive_section",
        {"workspace_id": space["id"], "section_id": section["id"], "payload": {"archived": True}},
    )
    query = {"ids": [task["id"], foreign_task["id"]], "include_archived": True}
    result = invoke(app, "tasks", "list_tasks", query)
    assert result == client.get("/api/v1/tasks", params=query).json()
    assert result["total"] == 1 and result["items"][0]["parent_archived"]
    assert client.get("/api/v1/tasks", params={"ids": task["id"]}).json()["total"] == 0
    assert client.get("/api/v1/tasks", params={"ids": [task["id"]] * 201}).status_code == 422
    assert client.get(f"/api/v1/tasks/{task['id']}").json() == result["items"][0]
