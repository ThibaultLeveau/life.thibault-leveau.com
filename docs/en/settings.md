# General settings

[Guide français](../settings.md)

From Home, use **Settings** in navigation; from the library, your account menu offers **Settings** and **Sign out**. The menu supports Enter, arrow keys, Home/End and Escape. Each application’s **Settings** control opens its own section of the shared page. Older addresses such as `/sport?tab=settings` still work.

## General

**System / light / dark** appearance and **French / English** language save immediately to your account. System appearance follows your device; personal content is never translated.

The **progression calendar** contains its own IANA timezone and shared vacation periods. Choose **Save my rhythm** to keep changes. Vacation days do not break a streak or create activity and do not remove earned rewards. These settings remain accessible when Habit Tracker is disabled.


![General settings: account appearance, language, progression timezone and vacations.](../assets/screenshots/en/general-settings.png){ loading=lazy }

*General settings: account appearance, language, progression timezone and vacations.*

## AI assistant

General includes the **AI provider** card shared with Recipes: OpenAI/Anthropic/Gemini provider, model and API token. It stays accessible when Life AI is disabled. Save before **Test connection**. A blank token field preserves its value; removal is explicit. Changing provider clears the previous token and model. **Life AI** has its own section: the same shared provider, dictation settings and memory (enablement, inspection, editing and forgetting). See the [Life AI guide](assistant.md) and [API](assistant-api.md).

## Application sections

| Section | Available settings |
| --- | --- |
| Tasks | Choose Upcoming or a workspace. Upcoming includes period, 1–90 day horizon, overdue/completed visibility, search, workspace, priority and label. Workspace views include list/board, density, sorting, status and due-date filters. Configure workspace opens its name, description, parent, colour, sections, columns, labels and archives. |
| Sport | Rest between sets, from 0 to 3,600 seconds. |
| Habit Tracker | Timezone for occurrences and the calendar. |
| OKR Goals | Timezone for horizons and periods. |
| Cooking Planner | Usage calendar; portions, ingredients, recipes and lists are configured on their own items. |
| Wealth | Account/debt types and usage days. |

Every application has **usage days**, with at least one selected day and shortcuts for every day or weekdays. Save each form separately. Switching sections with unsaved changes asks for confirmation. Internal navigation, language changes and sign-out wait for pending saves. Closing or reloading the browser with unsaved work triggers its own warning.

Tasks preferences are the same preferences used in Upcoming and workspace views. Lists still hide completed tasks until explicitly shown during the current visit. Workspace structure remains contextual.

## Disabled applications and errors

All catalogue applications remain listed. Disabled applications show their status and a library link; their business forms are not loaded. Their data and preferences are preserved, and their usage days remain configurable. Re-enable an application to recover its business preferences.

Failed reads offer **Try again**. Failed saves retain your input and show an error. OKR/progression version conflicts never silently overwrite newer data: **Reload saved values** discards the draft after confirmation. Other settings retain their existing last-write-wins behaviour. Sign-out and expired sessions unmount private data.

## API and storage

The page composes versioned APIs: `/preferences`, `/progression/settings`, `/agenda/view`, `/workspaces/{id}/view`, `/sport/settings`, `/tracking/settings`, `/okr/settings` and `/assistant/provider-settings`, all under `/api/v1`, with GET and PUT. `POST /assistant/provider-settings/test` checks the provider. Account preference updates accept partial fields; progression and OKR updates require `expected_version`. See [API examples](api.md) and [Assistant API](assistant-api.md).

Writes require the existing session, allowed origin and CSRF token. Business settings enforce application activation and ownership. Dumps preserve preferences; `0015_assistant` adds AI settings whose encryption keyring needs a separate backup. No browser business storage or deployment service is added; see [backup and restore](sauvegardes.md).

![Sport settings: rest between sets and usage days.](../assets/screenshots/en/sport-settings.png){ loading=lazy }

*Sport settings: rest between sets and usage days.*

Life AI has no dedicated calendar or quests. Its disabled settings section shows only its state and library link; no conversation, memory or dictation data is loaded.

## Wealth

**Wealth** provides account/debt type editing and the shared usage-day calendar. Types use `GET /api/v1/wealth/state` and `PUT /api/v1/wealth/types` with `expected_version`. A conflict preserves the draft. Usage days use the versioned progression API; the timezone and vacations remain under General. Each form saves separately. [Wealth guide](wealth.md#tracking-quests-and-settings).


## Notes

The Notes section sets typography and width for new pages and page-tree sorting. Individual page settings remain contextual. Preferences are stored through the API and unsaved changes are protected. [Guide](notes.md).
