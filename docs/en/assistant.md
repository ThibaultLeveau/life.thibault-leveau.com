# Life AI

[Guide français](../assistant.md)

**Life AI** is your conversation application at `/ai`: history, memory, documents/images/web pages and dictation. Open it from Dashboard or the library. Inspect and change enabled applications: Tasks, Sport, Habit Tracker, OKR Goals and Cooking Planner.

Dashboard/Life AI separation follows [ADR 011](decisions/011-dashboard-life-ai.md). Validation evidence and the published commit are recorded in [issue #104](https://github.com/ThibaultLeveau/life.thibault-leveau.com/issues/104).

The Life AI menu contains conversations, memory and settings. To open another application, use the Dashboard menu; the library remains available in the shared menu footer.

## An interface designed for conversation

Life AI uses the same petroleum-blue emblem as the Dashboard and library. Short suggestions display the enabled applications’ logos; choosing one fills an editable draft without sending it. On desktop, the welcome screen and composer stay together. On mobile, the composer stays below the conversation; on short screens, secondary introductory copy gives way to the suggestions.

Replies are identified by the Life AI logo and name, with full reading width and 16 px text. Attached documents and long drafts scroll within a bounded area rather than pushing the rest of the screen away. Missing provider configuration appears in the scrolling content. The shared menu keeps history, memory, settings, documentation and account preferences.

![Life AI welcome on desktop.](../assets/screenshots/en/life-ai.png)
![Compact welcome at 320 × 568 px.](../assets/screenshots/en/life-ai-mobile.png)
![The same identity in dark mode.](../assets/screenshots/en/life-ai-mobile-dark.png)

Browser checks cover sizes, themes and languages, including a simulated keyboard viewport reduction. This does not replace testing every physical iOS/Android keyboard. Features, data, import limits and [API contracts](assistant-api.md) are unchanged; there is no new persistent setting or migration.

## Configure a provider

Open **Settings → Life AI → AI provider (or General)**. Choose OpenAI, Anthropic or Google Gemini, enter the identifier of a model available to your provider account and its API token, then save. **Test connection** makes a real provider request and may consume quota. The model must support the assistant's tools and streaming responses.

The server encrypts the token. The interface only retrieves its configuration status and a masked suffix. Leaving the field blank preserves the token; **Remove token** explicitly deletes it. Changing provider clears the previous token and model: enter the new provider's credentials. A missing or unreadable server key requires administrator intervention or a replacement token; other applications remain accessible.

Your messages, useful memories and data needed by tools are sent to the chosen provider. Its processing terms and billing apply. A subscription to an external chat interface does not replace this API token.

## Read and change your data

Try precise requests: “Which tasks are due this week?”, “Add Read for twenty minutes tomorrow in my Personal workspace”, “Show my last training session”, “Review my goals” or “Add this recipe's ingredients to my shopping list for four people”.

Life loads the relevant application's tools and reads objects before changing them. The same validation, versions and history as the application interface apply. A disabled application cannot be read or changed by the assistant; re-enabling preserves its data. An explicit request can also enable or disable an application, change language or theme and manage progression preferences. Life can read levels, streaks, reward history and metrics from enabled applications.

Explicitly requested simple changes may be saved directly. Suggestions, bulk changes and destructive actions show a **preview requiring confirmation**. Cards bring small application views into the conversation: the affected object, useful values, a result or an application link. A preview is not a saved change. Confirmation rechecks permissions and versions; if the object changed, request a new preview.

## Manage Tasks in Life AI

Use text to control workspaces, subspaces, sections and tasks. **Delete** means **archive**, with restoration and preservation of dates, recurrences and history.

| Request | Result |
| --- | --- |
| “What are my tasks for today?” | A date-filtered list with clickable completion |
| “Show tasks from 1 to 7 December, including overdue tasks” | An explicit period without changing Upcoming preferences |
| “Create a Home workspace, a Maintenance section and these tasks” | Creations and a bulk import with confirmation preview |
| “Move this task, set high priority and add a label” | Changes to the actual inspected records |
| “Complete this task” or “Undo its latest completion” | The same lifecycle and progression as Tasks |
| “Delete this section”, then “Restore it” | Reversible archiving without losing history |

Life AI can also manage descriptions, colours, hierarchy, order, statuses, labels, dates/recurrences, view preferences, duplication and history through existing capabilities. It looks up references; ambiguous targets need clarification. Text-requested batches and archives remain proposals requiring confirmation.

Each answer passage is explicitly linked to its cards. A later settings read or empty result never replaces that selection; a relevant empty search can itself be displayed. In a task card, the circle completes or reopens a task. **Undo completion** compensates the last completion; for recurrence, the card shows the next due date. If the task no longer matches today's filter, it leaves the list, but undo remains available after your click. A later change may prevent undo; the server then reports a conflict.

Click the title to edit the title, description, priority, section, status, labels and schedule with recurrence. The **Actions** menu also supports moving, duplicating, selecting and archiving/restoring. Bulk actions list affected names before confirmation. The **+ Add task** button opens the same form; workspace cards offer subspace/section creation, editing and access to tasks. Archive subspaces before their parent; restore the parent before its contents.

![Task card with completion and actions.](../assets/screenshots/en/life-ai-tasks.png)
![Compact card at 320 px.](../assets/screenshots/en/life-ai-tasks-mobile.png)
![Workspace and section management inside the conversation.](../assets/screenshots/en/life-ai-spaces.png)

Read cards show a heading and a compact list; their icon opens the app. Empty and short lists reserve no height and show no unnecessary count, previous/next or expand button. Content is capped at **22 rem**. **Expand card** appears only when content actually overflows, including after loading or resizing; **Collapse card** restores the cap. Long lists scroll; beyond **20 tasks**, previous/next and a count let you change pages. These controls remain available to return from a short final page. Preview confirmation stays outside the scrolling area.

Tasks cards show the **current state**, fetched when opened, after changes and through **Refresh data**. The original chat receipt remains unchanged in the API. An old card without filters only refreshes its referenced tasks; a new search can show other results. Historical searches retain their original dates. Task actions are blocked while reading or after a failed read. A stale version or lost connection never automatically retries a write; check the refreshed state before retrying. Disabling the application or expiring the session removes interactions.

Buttons call the Tasks API directly, without another model request or an artificial message. Life AI sees changes on its next read. Editors protect drafts; Escape closes the dialog, asking first if needed. Colours, languages and keyboard/mobile behaviour follow LifeOS.

## Consultations and card details

Referenced cards appear directly below their corresponding passage. Other reads stay under **Consultations**, collapsed by default. Older messages without explicit bindings keep all reads there; no association is guessed. Every pending confirmation remains visible, and saved changes stay distinct from reads. Confirmation replaces its preview without repeating the action and retains focus.

Non-interactive receipt cards offer **View all details**: complete instructions, ingredients, exercises and set values, key results, tracking fields or preferences. The summary stays short; **Read full text** also expands long text directly in the card, inside the card’s bounded content area. Both controls can be collapsed again. Lists are no longer silently cut to three, five or eight items. Technical references remain available through the API.

In a shopping card, the list title stays separate from its items. The summary shows up to five items with their quantity on the same line when space allows; only item rows have a purchase indicator. **View all details** keeps every item in a compact layout: name and quantity, purchase status, quantity in the basket and category. Templates use the same condensed layout, without purchase indicators in the summary. Dates and other receipt information remain available. These cards are snapshots; to check off items, open the application using the card link.

Details cover the actual consulted result. When a search returns a page, the number received and the total are shown; the application link lets you continue browsing. Empty results have an explicit message. Disabled applications and unsupported card versions do not reveal their details.

Numbers, dates and units follow the account language: for example **350 g** and **1.25 g** in English, **1,25 g** in French. Redundant trailing zeroes disappear while useful small quantities (up to Recipes’ six decimal places) remain visible. Formatting does not change saved values. Model instructions distinguish concise answers from complete proposed record content; review a proposal before confirming it.

These controls support Enter/Space, shared themes and 320 px screens. Expanding the card lets its details scroll with the conversation.

## Tables in messages

Messages display Markdown tables as columns with a header row, including in saved conversations. Bold text, inline code and column alignment are preserved. On small screens, swipe horizontally inside a wide table; with a keyboard, focus the table using Tab and scroll with the arrow keys.

A table needs a header and a matching separator row, for example:

```text
| Task | Details |
| --- | --- |
| Write my profile | Career milestones and concrete examples. |
```

Use `\|` for a literal pipe inside a cell. Until a valid separator arrives during a response, the text remains visible as written. Code blocks keep their literal contents. This formatting changes only the display: it does not create tasks or modify the saved message. HTML, images and links in messages remain inert text.

## History and interruptions

Create a conversation, find it with search, rename it or archive it. Archiving preserves messages and supports restoration. Restore an archived conversation before sending another message. Deleting permanently removes the conversation and its receipts; separately choose whether to forget its sourced memories.

After deletion is confirmed and succeeds, you return to the assistant home: the conversation and its draft leave the screen. You can start a new conversation. Cancelling or a failed deletion keeps the conversation open.

Responses appear progressively. **Stop** prevents further steps; changes already committed remain visible and are not undone. After disconnection, reload the conversation to inspect its status and saved receipts before asking to continue. An interruption never automatically repeats writes. Only one response can run per account at a time.

A reply may be partial when credentials, quota, provider timeouts or business validation prevent completion. Success text without a confirmed receipt is not proof of a saved change. Cards distinguish proposals from results, and you can verify the object in its application.

## Understand and manage memory

Memory retains durable facts you communicate: your name, profession, active projects, preferences or useful personal context. A memory extracted from chat has a source conversation, message and dated excerpt. Fictional examples, application text and assumptions must not become personal facts. Sensitive facts require an explicit request to remember them; do not provide secrets in chat. Fact selection depends on the model, with conservative server checks for refusals and sensitive FR/EN patterns. These checks do not detect every wording or language: review saved memories and correct them when needed.

Open **Memory**, from chat navigation or Life AI settings, to inspect, add, correct or remove a memory, or forget everything. Disable memory in AI settings to stop injecting saved memories and automatically adding new ones. Memories and conversation history are separate; deleting a conversation without choosing to forget preserves its memories.

Corrections, forgetting and memory toggles clear derived summaries and exclude older messages from reused context. Messages remain visible in history, but an old source must not silently recreate a forgotten memory. A running reply is interrupted if its memory version becomes outdated; send your request again with useful context. Local deletion cannot retract data already sent to a provider.

## Documents, images and web pages

Attach a file, drop it into the composer or paste an image. **Add a web page** imports an explicit URL; mentioning a link in a sentence does not download it. Wait until sources are ready, then send a question or the sources alone. Remove a draft attachment, retry failed imports and find sources again in history. Admission failures preserve the draft; uncertain network failures recover saved state without automatically resending.

| Source | Support and limits |
| --- | --- |
| PDF | Text and pages through a compatible model; up to 10 MiB and 50 pages |
| PNG, JPEG, WebP | Visual analysis; 5 MiB, maximum side 8,000 pixels, 40 million pixels |
| TXT, Markdown, CSV | UTF-8 text; 10 MiB and 120,000 extracted characters |
| DOCX, XLSX, PPTX | Extracted text and available cell values; 10 MiB and 120,000 characters. No formula/macro execution or embedded image/chart analysis: export to PDF to retain visuals |
| Public page | Directly accessible HTTP/HTTPS HTML or text; no login, JavaScript or automatic link crawling |

A message accepts four sources, 20 MiB and 50 PDF pages combined. Unreadable, encrypted, oversized or unsupported active structures produce errors instead of silent truncation. The selected model must support image/PDF inputs and may impose lower limits. Selected sources are sent to the configured provider under its processing and billing terms.

Sources persist with the conversation. Unsent imports expire after 24 hours and are cleaned during source operations; the default quota is 200 MiB per account including extracted content. Two simultaneous imports, 32 drafts and 2,000 non-removed sources bound accumulation. Removing a saved source erases its content but leaves a message receipt; existing replies quoting it remain in history. Deleting the conversation also deletes its sources. Local deletion cannot retract data already received by a provider or stored in an older backup.

Every proposed mutation in a conversation containing external sources requires confirmation, including after removal. Automatic memory extraction is disabled there; use **Memory** to explicitly save a fact. Recent context includes up to ten messages; older documents remain accessible by reference within reading budgets; name the document you need in a long conversation.

## Dictate text

The microphone button requests permission and shows recording status. Stop to transcribe or cancel to discard. Capture is limited to two minutes and 10 MiB. Text is added to your draft without replacing typed content; review and edit before Send. Dictation never automatically sends a message. Microphone refusal, interruption and provider failures remain visible; typing is still available.

In dictation settings, reuse the chat’s OpenAI or Gemini provider or explicitly configure a separate provider and token. Anthropic chat requires OpenAI or Gemini for transcription. OpenAI defaults to `gpt-transcribe`; Gemini reuses the selected model. Availability depends on your account and quota. Audio is sent to the provider and remains transient on LifeOS; only messages you send are saved. The server allows one concurrent transcription and 30 requests per hour per account. Dictation requires HTTPS and audio-recording support; it does not require browser-specific speech recognition.

## Limits and accessibility

Multimodal sources follow the limits above. No unrestricted browsing, code execution or automatic third-party login. Turns have duration and call limits; text-only histories may be summarized, while conversations containing sources use recent context and bounded references. Models can make mistakes or ask for clarification. Cards are controlled LifeOS components, never generated code executed from a response.

Chat uses light/dark/system themes, FR/EN languages and shared navigation. On mobile, open navigation for history and the library. Tab and Shift+Tab move between controls, Escape closes dialogs, and system reduced-motion preferences apply. Signing out or session expiration removes private data from the interface.

All operations have an [independent API](assistant-api.md). See [settings](settings.md) and [backup rules](sauvegardes.md#migration-0015-assistant).

## Creating multiple tasks

For example, ask “Create a Portfolio workspace and prepare these ten tasks…”. The coordinator can delegate workspace creation, then pass its confirmed identifier to the Tasks specialist. Separate subtasks can start fresh instances of the same specialist; delegations run sequentially in the existing process. For multiple creations, the assistant prefers **Import tasks**: 1–100 tasks with a complete preview and confirmation. A preview creates no tasks; confirmation saves the entire batch or nothing. Do not confirm duplicate proposals.

Default budgets are 96 model calls, 200 business actions and 600 seconds per response. Each specialist has at most 24 exchanges, and the coordinator 16; administrators can lower the global budgets in configuration. These guardrails prevent loops and unbounded costs; they do not limit the number of stored tasks. A slow provider can still exceed the deadline. After interruption, committed actions remain saved and must not be recreated.

## Dashboard, activation and first message

Dashboard `/` remains an overview. Its chat card accepts up to 12,000 characters. **Let’s talk** opens Life AI and sends the text once using saved configuration. Missing configuration or rejection before admission preserves the draft; editing while settings load cancels automatic sending. After an uncertain network error, inspect history before resending. Reloading may lose an unsent draft: it is not stored in the browser.

Old `/?conversation=…` links still work and open `/ai?conversation=…`. Browser back, language changes and logout protect drafts. Active runs block internal navigation. Deactivation from another tab stops subsequent steps; committed actions keep their receipts. Re-enable Life AI to recover its data. Configure memory and dictation under **Settings → Life AI**. The provider is shared with Recipes and remains configurable in General while Life AI is disabled. Chatting awards no XP.

![Life AI: a conversation separate from Dashboard.](../assets/screenshots/en/life-ai.png){ loading=lazy }

### Keeping answers and cards together

The server checks that every referenced card belongs to the message and declared application, without duplicates. Text and bindings are published together; provisional drafts are not displayed. If the provider cannot produce valid bindings after correction, Life AI shows an error and preserves consultations and saved actions without choosing a different card.

Prose retains the context at the time of the answer. Task lists fetch current data and indicate changes since the receipt, including after completion. This binding prevents automatic widget substitution; it does not by itself guarantee the accuracy of every generated sentence. Check the card's scope and data for important decisions.

## Wealth in Life AI

Ask to read confirmed reports, accounts/debts, revisions, projections or schedules. Replacing types and saving a complete report always require preview and confirmation. Cards expand their complete structured values, including localized euros, rates, dates and categories. Confirmed writes use the same version checks, idempotency and progression as the Wealth API. [Operations and limits](wealth.md#life-ai).
