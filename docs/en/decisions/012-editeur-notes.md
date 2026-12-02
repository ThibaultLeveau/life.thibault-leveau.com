# ADR 012 — Notes editor

**Status:** accepted by Thibault on 2 December 2026, [issue #144](https://github.com/ThibaultLeveau/life.thibault-leveau.com/issues/144).

**Approval:** “if it doesn't fit with commercial use in the future, please re-code it, else ok use it”. The condition was checked before implementation: the selected open-source Tiptap packages use the MIT license, permitting commercial distribution with the required notices. No Cloud service or proprietary extension is required.

## Decision

Add the locked Tiptap/ProseMirror editor inside `apps/notes`. Keep React, the shell and LifeOS navigation. The personal `notes` application at `/notes` is disabled by default and follows ADR 003. Writing and organization take priority; databases, collaboration and public publishing are outside this release.

Documents use a bounded, typed JSON tree validated by the server. Pages, parent relationships, revisions and private images live in PostgreSQL, with no business persistence in the browser. Images are decoded and re-encoded with the existing Pillow dependency. Markdown uses markdown-it-py without raw HTML or network downloads. Notes services own validation, ownership, versions and lifecycle; HTTP and Life AI capabilities share these services.

The editor uses LifeOS tokens and shared components. MIT dependencies and their notices are included in the distributed image. Stored revision history is separate from local editor undo. Concurrent saves refuse overwrites and preserve the draft in memory.

## Alternatives and consequences

A custom contenteditable editor would require maintaining selection, paste, IME, history and tables. A hosted editor would add a service, cost and transfer of private notes. Tiptap provides a mature local engine with a custom interface.

Maintain the document schema, extensions and locked versions, editing/conflict tests, import/export and license notices. Add an additive migration and tested backups. Authentication, shared boundaries and deployment remain unchanged. Notes does not award points for writing more text.
