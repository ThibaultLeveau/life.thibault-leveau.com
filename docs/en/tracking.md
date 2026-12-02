<a id="tracking-habits-and-goals"></a>

# Habit Tracker: habits and goals

[Guide français](../tracking.md)

Enable **Habit Tracker** in the library, then open `/tracking`. It shares Sport’s navigation, account, language and appearance. It starts disabled; disabling preserves definitions, entries, settings and history.

## Designed for your daily rhythm

The amethyst identity and Habit Tracker logo match the LifeOS Dashboard and Store. Shared navigation stays consistent across applications. **Today** cards bring together the name, period, score and action; the ring summarises completed daily trackers. On mobile, **+** opens “Create a tracker” and compact cards keep several habits in view. Light, dark and system themes remain available.

![Today on mobile: several habits and their actions in view.](../assets/screenshots/en/tracking-today-mobile.png){ loading=lazy width="390" }

On small screens, calendar cells show the day, score and entry state. Scores are out of 10, as indicated in the legend; the denominator and completion count are not repeated in each cell. Select a day to see its score, filled fields, completion percentage and trackers below the grid. Day targets remain at least 44 px wide, including at a 320 px viewport, without horizontal page scrolling.

![Guided mobile entry: one field at a time with explicit saving.](../assets/screenshots/en/tracking-entry-mobile.png){ loading=lazy width="390" }

## Build a tracker

Choose **My trackers → Create a tracker**, a first day, a time zone and a daily, weekly, monthly or yearly frequency. Weeks start on Monday; months and years use calendar boundaries. An IANA time zone such as `Europe/Paris` handles daylight saving changes. App settings define the dashboard’s day and the default time zone of new trackers.

Add up to 30 fields: numbers with units, Yes/No, durations (hours/minutes, stored as minutes), scales, 2–20 choices, or notes up to 4,000 characters. Fields may be optional. For daily trackers, select weekdays independently for each field. Other frequencies ask for one entry per period. A day with no scheduled field is a rest day.

Goals support at least, at most, between two bounds and exactly. The distance that scores zero controls the gradient; the weight controls each goal’s contribution. For example, at least 2 litres with a zero-score distance of 2 gives 0/10 at zero, 5/10 at one litre and 10/10 at two or more. Boolean and choice goals score either zero or ten. Notes have no goal.

![Tracker editor: choose fields and goals to measure.](../assets/screenshots/en/tracking-editor.png){ loading=lazy }

*Tracker editor: choose fields and goals to measure.*

## Connect applications

Choose **From an application**, an enabled source and a searchable metric. Select the tracker’s period, or the day, week, month or year containing the selected entry date. Add supported filters, search their options and calculate a preview.

Examples include completed tasks in a workspace this week, tasks completed late, manual due-date changes for tasks changed more than three times within the selected period and filters, completed training for a program, sets of an exercise, distance, volume and body measurements. All source references belong to your account.

Current-state metrics, such as currently open tasks, cannot reconstruct past states. Missing measurements and unavailable sources remain distinct from zero. Activity statistics use recorded business actions and results; screen time, page visits and page usage duration are not collected. See the [metric catalogue](integrations.md) for calculation details.

## Enter and correct values

**Today** groups current daily, weekly, monthly and yearly periods. **Start** opens a guided entry. Save each step or save and close to resume later. Finishing requires all mandatory values and at least one answer. Zero and No are valid answers.

Automatic values are calculated on the server when first saved. Saved entries retain their source query, calculation time and value. Later changes in Tasks or Sport do not silently rewrite them. Enable **Refresh automatic values** to recalculate on the next save; this creates a history revision. A disabled source blocks new reads but preserves existing snapshots. An unavailable required value prevents completion; existing saved values remain readable without refreshing.

Errors preserve your input. Concurrent edits return a conflict: reload and apply your correction. The interface warns before leaving changed forms. Unsaved forms are temporary; business data is never stored in browser storage. Sign-out and session expiry remove private views.

![Today: start or resume entries for scheduled periods.](../assets/screenshots/en/tracking-today.png){ loading=lazy }

*Today: start or resume entries for scheduled periods.*

## Calendar, statistics and rewards

The month grid shows goal scores from red through amber to green, independently of the completion check and completed-tracker count. **A fully entered day may score 0/10.** Dashed days have no entry; partial days, rest days and future days have distinct states. Select a day to view or amend entries; arrow keys and Home/End navigate the grid. Focus stays on the selected day when crossing into another month. The year view shows twelve mini-calendars. On mobile, day details appear below the grid. Archived trackers remain available in the filter.

Both **Month** and **Year** grids include **all four frequencies**. Each date combines the daily trackers scheduled that day with the weekly, monthly and yearly periods covering it, starting on the tracker’s first day. Filters apply to every frequency, including archived trackers.

For example, the **16–22 November** weekly entry appears on all seven dates; **30 November–6 December** appears in both months. Day details show each tracker’s name, frequency, full date range, score and action. Every date in a period opens **the same entry**, so a correction updates the whole period. Its displayed score describes the saved period, not separate activity on every day.

Future periods remain visible, with entry disabled until they begin in the tracker’s time zone. A future date within an already started period opens that period at today’s local date. Dates before the tracker’s first day stay empty. Statistics count each period once; the display does not multiply entries, points or streaks.

A cell’s score combines the weighted goals of every tracker covering that date. With no scored answer, the score is unknown. Missing required answers contribute a provisional zero; optional unanswered goals are excluded. Ten is reserved for goals actually achieved.

Statistics show numeric/boolean trends and a data table, with an average across scored entries and a completion rate across all four frequencies. The selected period includes unfinished current periods. You can explore a Tasks or Sport activity metric for the same date range.

On mobile, Achievements uses a horizontally scrolling application picker, a compact level card and side-by-side streak counters to bring the quest wall closer.

Achievements provide 60 quests per application, increasing level costs up to 100, ten titles and an immutable points journal. The shared badge shows your level, title and streak. Choose usage days for each application and global vacation periods in Settings. See the [complete achievements guide](progression.md) for scoring, corrections and historical imports.

![Year: all twelve months include trackers of every frequency.](../assets/screenshots/en/tracking-calendar-year.png){ loading=lazy }

![Calendar: colors and scores distinguish recorded periods.](../assets/screenshots/en/tracking-calendar.png){ loading=lazy }

*Calendar: colors and scores distinguish recorded periods.*

## Lifecycle and limits

Existing entries keep their original goals and definition. Edits apply to new periods, no earlier than the local edit date; an already-started longer period keeps its earlier definition. Frequency, first day and time zone are fixed after creation. Changing a field’s type or unit starts a separate measurement series.

Archive removes a tracker from current entry lists and preserves history. Restore it from Archives. Past calendar periods and started longer periods remain; new periods follow archive/restore dates. Reorder active trackers with Up/Down. Up to 50 trackers may be active. Permanent deletion is not offered.

The calendar and trends allow up to 367 days per request. Queries and entry histories used for calculation are bounded at 20,000 records. All persistent operations have a [versioned API](tracking-api.md). PostgreSQL backups contain definitions, values, source snapshots and immutable revision histories; see [backup procedures](sauvegardes.md#migration-0009-suivi).

![Statistics: select a tracker to read its trends.](../assets/screenshots/en/tracking-statistics.png){ loading=lazy }

*Statistics: select a tracker to read its trends.*

![On mobile, select a day and read its details below the calendar.](../assets/screenshots/en/tracking-calendar-mobile.png){ loading=lazy width="390" }

*On mobile, select a day and read its details below the calendar.*

Preferences are grouped in [General settings](settings.md). An application’s Settings control opens its section; the progression timezone and vacations are under General, and usage days are in each application section.

![Open Settings to adjust this application’s preferences and usage days.](../assets/screenshots/en/tracking-settings.png){ loading=lazy }

*Open Settings to adjust this application’s preferences and usage days.*
