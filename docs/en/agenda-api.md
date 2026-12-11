# Calendar API

Prefix `/api/v1/agenda`. Session, ownership and enabled `agenda` are required; all writes require an allowed origin and `X-CSRF-Token`. Mutations are transactional under the owner lock. Unknown fields are rejected; private responses use `no-store`. [OpenAPI](https://life.thibault-leveau.com/api/docs) provides every schema. Legacy `/agenda/view` and `/agenda/tasks` routes still belong to Tasks.

| Method and route | Contract |
| --- | --- |
| `GET /occurrences?since=2026-03-23&until=2026-03-29` | Inclusive window, `{since,until,items}` |
| `POST /entries` | Complete entry, client UUID `id`, optional `task_ids`; 201 |
| `GET /entries/{id}` | Series, `id`, `version` |
| `PUT /entries/{id}` | Complete replacement and `expected_version` |
| `DELETE /entries/{id}` | Body `{expected_version}`; `{removed:true}` |
| `GET /entries/{id}/occurrences/{key}` | Current occurrence, series and links |
| `PUT /entries/{id}/occurrences/{key}` | Occurrence fields without `recurrence`, plus `expected_version` |
| `DELETE /entries/{id}/occurrences/{key}` | Cancel this occurrence; body `{expected_version}` |
| `PUT /entries/{id}/occurrences/{key}/assignments` | Replace references: `{expected_version,task_ids:[UUID]}` |
| `POST /entries/{id}/occurrences/{key}/assignments/{task_id}/complete` | `{expected_version,task_version}`; refreshed occurrence |
| `GET /task-options?q=…&offset=0&limit=30` | Existing unarchived tasks; `{items,total,offset,limit}` |
| `GET /task-options/{task_id}` | Current reference, including archived tasks |

## Creation without the interface

```bash
# Obtain session and CSRF through the shared sign-in API.
curl --fail-with-body --cookie cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' --data @block.json \
  'https://life.thibault-leveau.com/api/v1/agenda/entries'
```

`block.json`:

```json
{
  "id": "ebec30df-07db-4f66-ac98-c53f0131848c",
  "title": "Focused work",
  "kind": "work",
  "date": "2026-03-23",
  "start_time": "09:00",
  "end_time": "11:00",
  "timezone": "Europe/Paris",
  "recurrence": {"frequency":"weekly", "weekdays":[0], "until":null},
  "task_ids": []
}
```

`kind` is `appointment` or `work`. Title: 1–200 characters; dates: 1900–9998; local times: minute precision, end strictly after start within the same day; valid IANA zone. `recurrence` is `null` or `{frequency,weekdays,until}`: `daily|weekly|monthly`, Monday 0 through Sunday 6; nonempty `weekdays` only for `weekly`, including the start weekday. Inclusive `until` cannot precede the start.

Repeating a creation with the same UUID and content does not create duplicates; different content returns 409. `task_ids` initializes links only on the first occurrence, atomically: any invalid reference rolls back creation. Use a new UUID for a new entry.

## Occurrences, links and concurrency

An occurrence returns its time fields, `key` (original date), `series` (including version), UTC `starts_at`/`ends_at`, `exception` and `assignments`. To edit a single occurrence, keep `key` in the path and change `date` in the body. Moving a series shifts materialized keys and dates while retaining internal identities and links. See the [guide](agenda.md#repetition-and-scope) for exception preservation, end dates and daylight saving rules.

Each assignment contains `task_id`, `state=available|unavailable|missing`, and `resource` or `null`. Resources expose `id,title,context,completed,archived,version,href,completion_advances`. State is read from the source rather than copied into Calendar. Removing a link, cancelling an occurrence or deleting a series never changes Tasks’ lifecycle. Following occurrences do not inherit links. Completing a recurring task may immediately reopen it at its next due date.

Every mutation after creation supplies the **series** version; completion also supplies the task version. A stale version returns 409 without partial changes; reload and revalidate the intent. Occurrence deletion applies to series or retained exceptions; delete a simple entry through `/entries/{id}`.

## Limits, errors and backup

Window: 1–62 days; maximum 2,000 occurrences per read, 1,000 series and 10,000 materialized occurrences per account, 100 references per occurrence. Search: `q` ≤ 200, `offset` 0–100,000, `limit` 1–100. Exceeding a limit returns 422. Invalid or nonexistent explicit times return 422; recurring spring gaps are skipped and ambiguous autumn times use their first fold. Months without the requested day are skipped.

401: absent/expired session; 403: CSRF/origin or Calendar disabled; 404: unknown/unowned entry, occurrence or reference; 409: version/idempotence, Tasks disabled, or conversion to an appointment with links; 422: validation, invalid scope, appointment assignment or limit. Disabled Tasks hides resources in Calendar reads, preserves links and allows their removal; search and completion return 409 without disabling Calendar.

The twelve Life AI capabilities use these same operations, with explicit confirmation for mutations and no automatic scheduler. Migration `0026_agenda`, full PostgreSQL backup and restore: [procedure](sauvegardes.md#calendar). Downgrade refuses existing entries.
