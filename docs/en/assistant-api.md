# Life AI API

[Référence française](../assistant-api.md) · [User guide](assistant.md) · [OpenAPI](https://life.thibault-leveau.com/api/docs)

All routes use `/api/v1/assistant`. The shared session identifies the owner; mutations require the allowed origin and `X-CSRF-Token`. Inputs reject unknown fields and client-selected ownership. Business capabilities also require an enabled application.

All conversation, memory, capability, source and dictation routes now require **Life AI enabled** (`life_ai`), otherwise 403 with `X-Life-Application-Disabled: life_ai`. The central guard also covers subrouters; long operations recheck activation after I/O. Only shared `/provider-settings` routes remain independent.

## Routes and contracts

| Method and relative path | Behavior |
| --- | --- |
| `GET /provider-settings` | Shared `provider`, `model`, `configured`, `token_hint` |
| `PUT /provider-settings` | Partial `provider`, `model`, `api_token`, without memory |
| `POST /provider-settings/test` | Shared provider test, independent of Life AI |
| `GET /settings` | `provider`, `model`, `configured`, `token_hint`, `memory_enabled`; no readable token |
| `PUT /settings` | Partial update: `provider` (`openai/anthropic/gemini`), `model`, `api_token`, `memory_enabled` |
| `POST /settings/test` | Calls the configured provider; returns `{ "ok": true }` on success |
| `GET /capabilities` | Enabled capabilities, `label` in the account language, JSON contracts, corresponding HTTP routes, mutation and confirmation flags |
| `GET /conversations` | Search `q` (160 characters), `archived=false`, `offset=0`, `limit=30` (1–100); `{ items, total }` |
| `POST /conversations` | Optional `{ "title": "" }`, maximum 160 characters; returns a conversation (201) |
| `GET /conversations/{id}` | Conversation and messages; `offset=0`, `limit=100` (1–200), `has_more` |
| `PATCH /conversations/{id}` | Nonempty `title` and/or boolean `archived` |
| `DELETE /conversations/{id}` | Delete (204); `forget_memories=false` preserves sourced memories |
| `POST /conversations/{id}/messages` | `{ "content": "…", "request_id": "UUID" }`; text and sources; see below; SSE stream |
| `GET /runs/{id}/events` | Replay persisted events after `after=0`; starts no action |
| `POST /runs/{id}/cancel` | Stop subsequent steps; `{ "ok": true }` |
| `POST /operations/{id}/confirm` | Confirm the saved operation; returns status, result and snippet |
| `GET /memories` | `offset=0`, `limit=100` (1–500); `{ items, total }` |
| `POST /memories` | `{ "content": "…", "category": "personal" }`; create a memory (201) |
| `PATCH /memories/{id}` | Replace `content` and optionally `category` |
| `DELETE /memories/{id}` | Forget one memory (204) |
| `DELETE /memories` | Forget all memories (204) |

Omitting `api_token` preserves it; `null` deletes it; a string must contain 10–4,096 characters. Changing provider clears the previous token and model. `model` accepts letters, digits, dot, dash, underscore and colon, up to 120 characters. Memories accept 1–1,000 characters and a 1–40-character category; an account can retain 500 memories. Known secret patterns are rejected, but this is not exhaustive secret detection.

Memory sources, dates and identifiers are assigned by the server. Messages contain `role`, `content`, `status`, `snippets`, `answer_blocks`, `run_id` and creation time. Reply states are `running`, `complete`, `interrupted`, `failed`. Deleting a conversation cascades to its messages, runs, events and operations; the forgetting option separately controls memories.

Version 1 snippets retain complete results in `data.entity`, `data.read_only` and validated preview arguments. Answer cards are those referenced in `answer_blocks`; other reads stay under Consultations. Confirmation replaces the same snippet identifier. The shared snippet contract and confirmation routes are unchanged; business pagination limits and decimal precision still apply.

## Streaming and idempotency

The POST returns `text/event-stream`. Each event is a JSON object in a `data:` line followed by a blank line, with `type`, `run_id` and `sequence`. Types are `status` (progress text), `delta` (partial text), `message` (message and snippets to reconcile), `error` (code), and `done` (completion). Reconcile messages and cards by identifier instead of appending duplicates.

Keep `request_id` for the same send intention. Repeating the same UUID, conversation and text replays events without executing tools again. Reusing the UUID with different content or a different conversation returns 409. A new request uses a new UUID. Replay is a snapshot of persisted events, not a model restart.

Operations have persistent `(run_id, step)` receipts and a fingerprint of normalized arguments. Business writes, history, progression and the receipt are atomic. Repeating a successful confirmation returns the existing receipt. Previews expire after 24 hours; changed business versions prevent confirmation. Stopping does not undo already committed changes.

Errors before streaming use normal HTTP responses. After streaming begins, inspect `error` events and the final message state; HTTP 200 does not mean every action succeeded. Examples: 401 session, 403 disabled application, 404 missing/inaccessible reference, 409 conflict/version/missing configuration/active run, 422 validation, 502 provider, and 503 unavailable encryption. Codes are stable; raw provider details are not exposed.

## Browser-independent example

Use a synthetic account with provider, model and token already configured. `httpx` is available in the development environment. This creates a real conversation and makes a billable provider request; the prompt asks for a read only.

```python
import getpass
import json
from uuid import uuid4

import httpx

with httpx.Client(base_url="http://127.0.0.1:8100/api/v1", timeout=240) as client:
    login = client.post("/auth/session", json={
        "username": input("Synthetic account: "), "password": getpass.getpass(),
    })
    login.raise_for_status()
    client.headers["X-CSRF-Token"] = login.json()["csrf_token"]
    activation = client.put("/applications/life_ai", json={"enabled": True})
    activation.raise_for_status()
    created = client.post("/assistant/conversations", json={"title": "Acceptance read"})
    created.raise_for_status()
    conversation_id = created.json()["id"]
    request_id = str(uuid4())  # Keep this UUID to replay this same send.
    with client.stream("POST", f"/assistant/conversations/{conversation_id}/messages", json={
        "content": "List my enabled applications without changing anything.",
        "request_id": request_id,
    }) as response:
        response.raise_for_status()
        for line in response.iter_lines():
            if line.startswith("data: "):
                event = json.loads(line[6:])
                if event["type"] == "delta":
                    print(event["text"], end="", flush=True)
                elif event["type"] == "error":
                    print("\nError:", event["code"])
    result = client.get(f"/assistant/conversations/{conversation_id}")
    result.raise_for_status()
    print("\nStatus:", result.json()["messages"][-1]["status"])
```

Use HTTPS in production. Original business routes remain the reference API for objects, independently of AI generation. See [application contracts](evolution.md), [data](donnees.md) and [restoration](sauvegardes.md#migration-0015-assistant).

## Sources and transcription

| Route | Contract |
| --- | --- |
| `GET /sources/limits` | Supported formats, file/image/page/text limits, message budget, configured storage quota and draft lifetime |
| `POST /sources/files?filename=report.pdf` | Raw binary body, URL-encoded filename query; source metadata (201). No multipart/base64 |
| `POST /sources/web` | JSON `{ "url": "https://example.org/article" }`; text snapshot or native PDF depending on the content, and metadata (201) |
| `GET /sources/{id}` | Owner-only metadata |
| `GET /sources/{id}/content` | Authenticated attachment download with `no-store` and `nosniff`; never render active HTML on the LifeOS origin. Removed sources return 410 |
| `DELETE /sources/{id}` | Erases content, retaining attached receipts; 204. Returns 409 during a conversation run |
| `GET /transcription/settings` | Effective `provider`, `model`, `configured`, `token_hint`, `use_chat_provider`; `custom_provider`, `custom_model`, `custom_configured`, `custom_token_hint` preserve the independent profile while chat settings are reused; never the token |
| `PUT /transcription/settings` | Partial input: OpenAI/Gemini `provider`, `model`, `api_token` or null, `use_chat_provider` |
| `POST /transcription?filename=voice.webm` | Raw WAV/WebM/OGG/MP3/MP4/M4A audio, up to 10 MiB; `{ "text": "…" }` up to 12,000 characters, creates no message |

`SendMessage` accepts `source_ids: UUID[]` (default `[]`, maximum four) and `content` of 0–12,000 characters. At least nonempty text or a source is required. Sources must be ready, unexpired, owner-scoped and unbound to another message. Binding and run admission are atomic. The request fingerprint includes the ordered source IDs; identical replay returns saved receipts even after source removal. Reusing an UUID with different text, conversation or sources returns 409.

Messages include `sources` metadata: `id`, `kind` (`file/web`), `name`, `media_type`, `size_bytes`, `sha256`, `url`, `page_count`, `created_at`, `removed_at`. History never includes binaries or extracted text. Bytes are only available through the content route. Replaying events never makes a removed source readable again.

Pre-processing errors: 401/403 session/CSRF, 404 ownership/reference, 408 upload exceeding 30 seconds, 409 busy/bound/expired source or storage/count quota, 410 removed content, 413 size, 422 format/content/forbidden URL, 429 simultaneous imports/rate, 502 provider/remote reading, 503 encryption. HTTP errors contain localized details; chat SSE errors retain their codes. Raw provider details, internal addresses and secrets are not exposed.

Insert inside the authenticated client’s `with` block in the previous example:

```python
from pathlib import Path
from uuid import uuid4

source = client.post("/assistant/sources/files", params={"filename": "report.pdf"},
                     content=Path("report.pdf").read_bytes(),
                     headers={"Content-Type": "application/pdf"})
source.raise_for_status()
page = client.post("/assistant/sources/web", json={"url": "https://example.org/"})
page.raise_for_status()
response = client.post(f"/assistant/conversations/{conversation_id}/messages", json={
    "content": "Summarize these sources without changing my data.",
    "source_ids": [source.json()["id"], page.json()["id"]], "request_id": str(uuid4()),
})
response.raise_for_status()  # Also inspect SSE events and final state.
transcript = client.post("/assistant/transcription", params={"filename": "voice.wav"},
                         content=Path("voice.wav").read_bytes())
transcript.raise_for_status()
print(transcript.json()["text"])  # Review before sending to chat.
```

`custom_provider`, `custom_model`, `custom_configured` and `custom_token_hint` separately describe the saved independent configuration, including while `use_chat_provider=true`. Clients can switch back without replacing its model or credential. No secret is returned.

## Tasks imports and delegation

The `tasks.import_tasks` capability maps to `POST /tasks/import`, with arguments `{ "payload": { "tasks": [<TaskCreate>, …] } }`. It always requires a preview and confirmation, even with `propose=false`. The preview contains every task and destination and persists no creations. Confirmation rechecks ownership, activation and a fingerprint of destination metadata (workspaces, sections, statuses, labels), then atomically runs the same services as the API. Changed destination metadata returns 409. The receipt prevents duplicate creation on repeated or concurrent confirmation.

Every `delegate_<application>` call creates a fresh specialist, including repeated calls for the same application. Dependencies use only identifiers from confirmed results; simulated preview identifiers are not passed as created objects. Configurable global budgets are shared; local limits are 24 exchanges per specialist and 16 for the coordinator. See [Configuration](configuration.md).

## Interactive Tasks cards

`tasks.get_context` maps to `GET /tasks/context`. `tasks.list_tasks` also exposes `ids`, `include_archived`, `due_start`, `due_end` and `include_overdue`; its output retains `query` for refresh and pagination. `list_agenda` reproduces saved Upcoming preferences; an independent period request uses `list_tasks`. See [contracts and examples](api.md#tasks-structure-and-searches-for-life-ai).

Snippets remain version 1; the domain renderer fetches objects through the Tasks API. Human clicks call those routes with session/CSRF and versions, without a model request or a new AI operation. The Tasks service records business events and progression; the original conversation receipt remains unchanged. Old cards without `query` refresh only their references. Previews have no business actions: they still use `POST /operations/{id}/confirm`. Click-based archives and batches have their own confirmation dialog.

## Text-to-card bindings

`MessageOutput.answer_blocks` is nullable for older messages and text without receipts. A linked answer contains 1–16 `{text, application_id, snippet_ids}` blocks: nonempty text up to 12,000 characters per block, 24,000 overall, and at most 12 references per block. `content` is exactly the texts joined with two newlines. A general passage uses `application_id: null` and `snippet_ids: []`. A linked passage declares one application and references only its receipts in the same message, each at most once. Business entity IDs are not snippet IDs.

The internal `present_answer` tool performs no business operation and is not a recursive HTTP capability. The server validates references and saves content/blocks in one authorized transaction. A call mixed with a delegation is rejected before any execution. Unbound prose receives at most two repair attempts without business tools; repeated invalid bindings end the run with `assistant.answer_unlinked`. Already completed mutations and previews remain available. Semantic accuracy remains a model limitation.

SSE `message` events carry text and `answer_blocks` together; do not infer a card from snippet order or a `delta`. Coordinator drafts are held until validation. Progress events and receipts continue during processing. History GETs, replay and confirmation preserve bindings. Without a valid binding, show reads only under Consultations, never select a replacement card.

```json
{
  "content": "Here is the requested list.",
  "answer_blocks": [{
    "text": "Here is the requested list.",
    "application_id": "tasks",
    "snippet_ids": ["11111111-1111-4111-8111-111111111111"]
  }]
}
```

## Wealth capabilities

The `wealth` provider exposes `get_state`, `save_types`, `project_debts`, `get_schedule`, `save_report`, `get_report` and `get_revisions`. Each maps to its [Wealth API contract](wealth-api.md). Both writes always require confirmation. Preview rolls back report and progression together; confirmed actions and retries award eligible activity at most once. The shared LifeOS tools also expose Wealth metrics, quests and progression settings.
