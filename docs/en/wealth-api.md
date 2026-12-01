# Wealth API

Prefix `/api/v1/wealth`. An authenticated session, enabled `wealth` application and server-enforced ownership are required. Writes check origin and `X-CSRF-Token`. Unknown input fields are rejected. [Interactive OpenAPI](https://life.thibault-leveau.com/api/docs).

| Method and path | Contract |
| --- | --- |
| `GET /state` | Global version, EUR currency, Europe/Paris date, types, active/removed items and the latest revision summary for each date. No side effects. |
| `PUT /types` | `{expected_version, types:[{id,name,kind,category}]}` replaces active types; omitted types are removed only if no active item uses them. |
| `GET /projection?as_of=YYYY-MM-DD` | Estimates balances without writing. Returns version, date, cent amounts, payment count and `estimated`. |
| `GET /items/{id}/schedule` | Up to 600 future installments with payment, interest, principal and remaining balance; `truncated` indicates more. |
| `POST /reports` | Atomically saves a complete report, new/updated/restored items and explicit removals; returns its immutable snapshot (201). |
| `GET /reports/{id}` | All frozen entries of an owned historical revision. |
| `GET /revisions?as_of=YYYY-MM-DD` | All revision summaries for the date, newest first. |

Types belong to one owner. `kind` is `account` or `debt`. Account categories: `cash`, `savings`, `investment`, `property`, `other`. Debt categories: `one_off`, `monthly`. Default types have a translated `builtin_key`; renaming makes them personal. Omit `builtin_key` from `PUT /types`. Clients generate UUIDs for new types and items. An existing identifier cannot change account/debt family.

## Complete reports and idempotency

Money uses **integer cents**, never floating-point amounts. Version starts at 0 and increments on every write. A report includes every active item exactly once, except those explicitly listed in `removed_ids`. Putting an archived identifier back in `entries` restores it. The same operation edits account/debt details; there is no separate item endpoint or browser database.

```json
{
  "expected_version": 0,
  "request_id": "c35721e9-2935-421c-bebe-ecdbd0bb2e77",
  "as_of": "2026-11-30",
  "entries": [{
    "id": "6e3de50a-e569-42c5-b73a-634c2b7ee35a",
    "name": "My savings",
    "type_id": "type UUID from GET /state",
    "balance_cents": 150025,
    "schedule": null
  }],
  "removed_ids": [],
  "note": "Month-end report"
}
```

For monthly debts, `schedule` includes positive `payment_cents`, `annual_rate_bps` (0–5000; 100 = 1%) and `first_payment_on`. It is required for `monthly` and prohibited otherwise. See [schedule assumptions](wealth.md#monthly-debts). Projections allow dates through 2199; confirmed reports cannot be future-dated or older than the latest report. Reusing a date appends an immutable correction.

Retrying the **exact same body and `request_id`** after an uncertain network response returns the original receipt without another write, even if the portfolio version has changed. Different content requires a new `request_id`; reusing one with different content returns 409. Owner writes are serialized; an invalid batch rolls back completely.

Example independent of the UI, using an authenticated cookie session:

```python
import uuid
import requests

base = "https://life.thibault-leveau.com/api/v1"
client = requests.Session()
# session = client.post(base + "/auth/session", json=credentials).json()
# client.headers["X-CSRF-Token"] = session["csrf_token"]
client.put(base + "/applications/wealth", json={"enabled": True}).raise_for_status()
state = client.get(base + "/wealth/state").json()
savings = next(t for t in state["types"] if t["category"] == "savings")
entries = [{k: item[k] for k in ("id", "name", "type_id", "balance_cents", "schedule")}
           for item in state["items"] if not item["archived"]]
entries.append({"id": str(uuid.uuid4()), "name": "Personal savings",
                "type_id": savings["id"], "balance_cents": 150025, "schedule": None})
payload = {"expected_version": state["version"], "request_id": str(uuid.uuid4()),
           "as_of": state["today"], "entries": entries, "removed_ids": [], "note": ""}
response = client.post(base + "/wealth/reports", json=payload)
response.raise_for_status()
print(response.json()["net_cents"])
```

## Errors, history and operations

401: missing/expired session. 403: CSRF/origin or disabled application (`X-Life-Application-Disabled: wealth`). 404: unknown or foreign owner identifier. 409: stale version, unavailable UUID, referenced type or idempotency conflict. 422: invalid date, category, amount, schedule, limits or incomplete report.

Totals `assets_cents`, `debts_cents`, `net_cents`, `savings_cents` follow the guide. Snapshots preserve type, category, name and schedule independently of later edits. Translated defaults retain their keys; personal names remain unchanged. `GET /state` returns all summaries within the 5,000 total revision limit; the UI progressively displays the list. There is no permanent deletion or purge API.

[Data model](donnees.md#wealth) · [Backup/restore](sauvegardes.md#wealth). The seven Life AI capabilities reuse these models/services; `save_types` and `save_report` require preview and confirmation with version preconditions.

## Shared integrations

`GET /api/v1/integrations` discovers the eight Wealth metrics. `POST /api/v1/integrations/evaluate` accepts `application_id: "wealth"`, a metric, aggregation and inclusive dates. See the [catalogue](integrations.md#wealth). Activity counters use actual confirmation timestamps in the query timezone; balances use report dates (Europe/Paris calendar). Corrections replace balance samples but never add activity. Empty balance windows return `missing`; empty counters return zero.

`GET /api/v1/progression/wealth`, `/wealth/quests` and `/wealth/history` under `/progression` expose summary, quests and journal. `GET/PUT /api/v1/progression/settings` manages timezone, vacations and `usage_days.wealth` (version required). Reads never award XP. Disabled Wealth returns 409 for metric evaluations and 403 for progression reads; settings and saved Habit Tracker snapshots are preserved. Every report write, including Life AI confirmation, records its eligible activity in the same transaction. No schema migration is required.

```json
{"application_id":"wealth","metric_id":"net","aggregation":"latest","filters":{},"since":"2026-11-01","until":"2026-11-30","timezone":"Europe/Paris"}
```
