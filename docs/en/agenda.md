# Calendar

Calendar reserves time for appointments and focused work at `/agenda`. Enable **Calendar** in the application library. It is off by default; disabling it preserves every series, exception and assignment. Tasks’ **Upcoming** view continues to show due dates.

**Settings** opens Calendar’s section of the shared settings. Calendar uses general preferences and does not award progress; the time zone is chosen for each entry.

## Week or day

**Week** displays seven hourly columns. **Day** is selected on the first mobile visit. Pick a date, use the arrows or **Today**. A day heading opens that day. Scroll the grid vertically; a week can also scroll horizontally on small screens.

![Week view with appointments and a work block, synthetic account](../assets/screenshots/en/agenda-week.png)

**Add**, or an empty grid slot, opens an entry. Set its title, type, date, start/end times and IANA time zone, such as `Europe/Paris`. Entries stay within one day, with minute precision and an end after the start. Times are displayed in each entry’s own time zone, shown in its details, without conversion to the phone’s time zone. Overlaps are allowed and displayed side by side.

## Appointments and work blocks

An **appointment** reserves a slot. A **work block** can also contain existing tasks. Open it to search tasks across active workspaces, assign them, open them in Tasks, complete them or remove their links. Titles, workspaces and states are read from Tasks whenever data is loaded; returning to the tab refreshes them too.

![Tasks assigned to one occurrence, synthetic account](../assets/screenshots/en/agenda-block.png)

Completion uses Tasks’ own lifecycle, history and progress rules. A recurring task advances to its next due date according to its rule: a message explains this, and the reference may therefore appear open again. Removing a link does not change the task. Deleting a block never deletes tasks.

From a task’s details or menu, **Schedule** opens Calendar with that reference. Select an existing block or **New block**. A new entry and its initial assignment are saved atomically. This action is available when Calendar is enabled. No title or private draft is placed in the URL.

## Repetition and scope

Choose **Every day**, **Every week** on selected weekdays, or **Every month** on the same day number, optionally with an inclusive end date. For weekly rules, the start weekday must be selected. Months without that day are skipped: 31 January is followed by 31 March.

A “Monday, 09:00–11:00, Europe/Paris” series keeps 09:00–11:00 across daylight saving changes. A nonexistent spring time is rejected for explicit entry; a recurring occurrence at that time is skipped. A repeated autumn time uses its first occurrence.

**Tasks belong to a specific occurrence.** Two tasks assigned to Monday 23 March remain on that slot; the following Monday is empty. Repeating a block never copies tasks or their links.

When editing or deleting a repeating entry, choose **This occurrence** or **Entire series**. An individual edit preserves its original date and links even when moved to another date or time. Moving the series shifts customized occurrences and links by the same number of days. Fields changed on the series apply to exceptions; other customizations are retained. Changing the cadence or end date preserves customized or assigned occurrences outside the new rule as exceptions. These remain individually editable and removable even after repetition stops. Cancelled occurrences do not reappear.

## Mobile, errors and preservation

![Mobile day view in dark theme, synthetic account](../assets/screenshots/en/agenda-mobile.png)

Navigation, footer, FR/EN documentation and light/dark/system preferences are shared with other apps. Dialogs support keyboard navigation and focus return. Unsaved drafts are protected on closing, browser back, language changes and sign-out. Errors retain form values; **Retry** or **Refresh this block** reloads the relevant resource. Version conflicts require reloading before reapplying a change.

When Tasks is disabled, Calendar keeps the references but hides their content and prevents searching or completing tasks. Re-enabling Tasks restores their current states. Already linked archived tasks remain readable, but cannot be newly assigned or completed. No business data is stored persistently in the browser.

## Available limits

Per account: 1,000 entries/series, 10,000 materialized occurrences (customizations, cancellations or assignments), 100 tasks per occurrence. The API accepts 1–62 local days and at most 2,000 returned occurrences; the interface uses one day or one week. Dates range from 1900 to 9998. Endless series are expanded on demand without creating all occurrences.

This version has no Google/Outlook sync, notifications, ICS import, drag-to-move, overnight blocks or automatic AI planning. Manual Life AI operations require confirmation before writing. Reserving time does not award points.

See the [API](agenda-api.md), [data model](donnees.md#calendar) and [backup/restore](sauvegardes.md#calendar).
