# ADR 013 — Calendar and schedulable resources

**Status:** accepted by Thibault on 11 December 2026.

**Approval:** “Ok”, responding to the explicit request to approve the resource provider connecting Calendar to Tasks, [recorded in issue #164](https://github.com/ThibaultLeveau/life.thibault-leveau.com/issues/164#issuecomment-7630264937) before implementation.

## Decision

Add `agenda`, the tenth application, at `/agenda`, disabled by default. Reuse FastAPI, React, PostgreSQL, sessions, CSRF, transactions, registries and shared components. Calendar owns entries, recurrence rules, exceptions and assignments. Tasks’ Upcoming view, legacy `/agenda/view` and `/agenda/tasks` endpoints and preference table stay unchanged.

Extend the backend manifest with an optional `resources` provider. Neutral contracts and activation checks belong to `platform/integrations`. The Tasks provider belongs to `apps/tasks`: searching, resolving references and completing tasks reuse its services, owner checks, versions, events and progress. Calendar receives the injected registry without importing another business or accessing its tables. Operations use the existing request transaction and owner lock.

Assignments store source references for a specific occurrence only. State is read from the source. Disabling a source preserves links while preventing new source reads/actions. Removing a link or deleting a block never deletes tasks. Block recurrence never copies assignments.

Local dates and times carry an IANA zone; a 09:00 series keeps that local time across daylight saving changes. Occurrences are expanded over a bounded window. Customized or assigned occurrences are materialized with identities stable across moves. Endless series are not pre-created in the database.

The Schedule action opens Calendar with a task identifier only; no title or draft in the URL. Tasks handles the reverse link. Both apps retain navigation guards and their own API clients. No persistent private browser storage, new service, scheduler or external synchronization. Reserving time gives no points; task completion keeps existing rules.

## Alternatives and consequences

Direct imports would violate boundaries. Browser-only composition could not validate references atomically on the server. Using assistant tools for the business link would couple a manual flow to AI execution and confirmation contracts. Putting the calendar inside Tasks would not satisfy the requested standalone application.

This decision extends the shared contract, tests and documentation. An additive global migration includes Calendar tables in existing PostgreSQL backups; no moved tables or rewritten published migration. Test owners, both activations, concurrency, recurrence, moves and live state. Manual assistant capabilities use the same services and require confirmation for writes; no automatic AI planning.
