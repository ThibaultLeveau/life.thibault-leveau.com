# OKR Goals

Enable **OKR Goals** in the [application library](applications.md), then open `/okr`. Bring personal and professional goals into one direction, from a distant vision to a concrete next step. Personal content is never translated automatically.

The interface uses the **blue target** from the LifeOS library. A compact header and three indicators show objectives in progress, objectives achieved in the displayed quarter and key results reached. Objectives remain prominent on desktop and mobile, in light, dark or system theme.

## Four horizons, increasing clarity

| Horizon | Required details |
| --- | --- |
| 10 years | A title; a broad direction is enough |
| 3 years | A title and why it matters |
| Annual | The above and an expected outcome |
| Quarterly | The above, a first action, two dates and at least one measurable key result |

Choose **Personal** or **Professional**. Optionally link to a goal in the same area at the immediately longer horizon: 10 years → 3 years → annual → quarterly. Existing links to archived parents remain visible; restore a parent before linking another goal to it. Move child goals before changing their parent's area or horizon.

A quarterly goal must be achievable **within one month**, not three months. A plan starting November 16 can end no later than December 15. Starting January 31 means February 27, or February 28 in a leap year: the next month is clamped to its last day, then one day is subtracted. Shorter plans are welcome. The start date defines the planned quarter; a plan may cross a quarter boundary. Other horizons allow optional dates supplied as a pair.

![Horizons: connect a long-term direction to nearer goals.](../assets/screenshots/en/okr-horizons.png){ loading=lazy }

*Horizons: connect a long-term direction to nearer goals.*

## A compact home with list and kanban views

**Your direction** opens in **List** view. Each row shows the title, area, status and progress when measured. Open a row for the full details and actions. Long titles use at most two lines in the list; the complete text remains available in the details.

Choose **Kanban** to group the same horizon into **To prepare**, **In progress** and **Done**. Horizon and area filters stay selected when switching views. Moving, reordering and completing goals use the same controls and rules as **This quarter**, across all four horizons.

On mobile, **List** and **Kanban** become icons with accessible names, alongside the **All areas** filter. The **+** button in the header creates an objective. Controls retain 44 px touch targets and fields use text sized for mobile input. Columns stay side by side: swipe horizontally through the board to reach the next ones. With a keyboard, focus the board and use the arrow keys; tabbing to a card also reveals its column. Only the board scrolls, not the page. The layout choice is temporary: reloading returns to the list without changing your data.

![Compact OKR home list on mobile.](../assets/screenshots/en/okr-list-mobile.png){ loading=lazy }

![Home kanban: scroll horizontally through the columns on mobile.](../assets/screenshots/en/okr-kanban-mobile.png){ loading=lazy }

## See connections in the objective tree

Open **Objective tree** in the menu, or go directly to `/okr?tab=tree`. The four horizons run from the long-term vision to quarterly actions. Each branch represents the **Which objective does this support?** link, editable in the objective editor. It expresses a contribution to the parent; it does not block an objective from starting or automatically roll up progress.

On desktop and mobile down to **320 px**, the tree keeps four connected columns inside a horizontally scrollable area. Compact rectangles (188 × 58 px) show only the title, limited to two lines. Open a title to read its complete text, status, progress and dates. Progress does not aggregate child objectives. Swipe the map horizontally, or focus it and use the arrow keys. The page does not overflow horizontally. If the first objective is a standalone goal at a nearer horizon, the map reveals it when opened or filtered.

![Objective tree: quarterly actions connect to their long-term vision.](../assets/screenshots/en/okr-tree.png){ loading=lazy }

- Open a card’s title to view details, update results or edit its parent link. Saving from the tree returns you to this view.
- Collapse a branch with its **chevron**, or use **Collapse all / Expand all**. On narrow screens, the global actions become two chevron buttons alongside the area filter. Buttons work with the keyboard and touch; their accessible names identify the action or branch.
- Search titles without case or accent sensitivity, and filter by area. Parents stay visible to put results in context. Searching expands matching branches; **Clear filters** restores the complete view.
- An objective without a parent appears as a root at its own horizon. An archived parent stays visible with a dashed border when it has an active descendant; its state is announced to screen readers and shown in the details. Archives without active descendants remain in **Archives**.
- Each list of roots or children initially displays 20 cards; **Show more** reveals the next ones. Search covers all loaded active objectives, including collapsed objectives and those beyond the first 20 cards.

The count excludes archives and parents shown only as search context; collapsing a branch does not change it. Search, area filters and expanded branches are temporary. Links, data and owner checks use the same [OKR API](okr-api.md#reconstruct-the-objective-tree) as the other views, without new storage or a migration.

![On a 320 px mobile screen, small blocks remain connected horizontally; swipe the map to see the next horizons.](../assets/screenshots/en/okr-tree-mobile.png){ loading=lazy }

In the editor, **Tips for this horizon** expands the writing guidance. On mobile, horizon and area share one row; input text remains readable and the title is accessible without scrolling past a long introduction.

## Key results and check-ins

Each goal supports up to 12 key results with a title, starting value, target, current value and optional unit. A target must differ from the starting value. Use a lower target to measure a reduction, or 0 → 1 for a binary result.

Progress is `(current − start) / (target − start)`, clamped to 0–100%. Objective progress is the equally weighted mean. A vision without key results stays at 0% until explicitly completed.

Open a card and choose **Check in** to record a value and an optional learning note. **History** preserves previous values, targets, edits and notes. Results may be added, edited or removed while the objective is open; previous snapshots survive. Reaching 100% never completes an objective automatically.

![Editor: define the expected outcome and key results.](../assets/screenshots/en/okr-editor.png){ loading=lazy }

*Editor: define the expected outcome and key results.*

![Mobile editor: grouped selectors and expandable guidance.](../assets/screenshots/en/okr-editor-mobile.png){ loading=lazy }

## Quarterly board

**This quarter** shows quarterly goals in **To prepare**, **In progress** and **Done**. Filter by area and quarter. Open goals from earlier quarters carry forward with their original quarter. Completed cards appear in their actual completion quarter.

Drag a card's handle to a column or before another card. Status selectors and up/down buttons provide equivalent keyboard and mobile controls. Order persists per horizon and status across areas and quarters. Columns remain side by side on narrow screens; scroll the board horizontally with touch or the keyboard.

**Complete objective** requires every key result to have reached its target. Completing a goal at any horizon records it in the current quarter, calculated on the server in the OKR timezone. Planned dates do not determine the accomplishment quarter.

![Quarterly plan: move objectives as work progresses.](../assets/screenshots/en/okr-board.png){ loading=lazy }

*Quarterly plan: move objectives as work progresses.*

![Quarter on mobile: compact controls and a horizontally scrolling board.](../assets/screenshots/en/okr-quarter-mobile.png){ loading=lazy }

## Accomplishments and lifecycle

**Accomplishments** lets you revisit the current quarter or any quarter with accomplishments. Each completion preserves its title, area, horizon, expected outcome and key results at that moment.

Reopen a goal to continue working on it. The earlier record remains marked **Reopened since**. Completing it again creates a new snapshot in the actual quarter, without another reward for the same objective. Habit Tracker's first-success counters still count it once.

Archiving sets a goal aside without completing it. Restore it from **Archives**. Dates, links, values, history and rewards survive archiving and disabling/re-enabling the application. There is no permanent deletion.

<a id="tracking-and-quests"></a>

## Habit Tracker and quests

[Habit Tracker](tracking.md) can use **Completed objectives**, **Key results reached** and **Key result check-ins**, with area, horizon or objective filters. Area and horizon come from event snapshots, so later edits do not rewrite past metrics. Archived goals remain counted. Disabling OKR blocks new evaluations while preserving Habit Tracker's previously confirmed snapshots.

OKR includes **60 quests**, ten titles and levels up to 100 through [shared progression](progression.md). A first objective completion earns **100 XP** and the first time each key result reaches its target earns **15 XP**, including values entered in the editor. Quest families cover completed objectives, key results, personal goals, professional goals, active days and streaks. Only first successes produce active days; edits and repeated completions do not multiply rewards. Corrections do not subtract earned XP.

The topbar badge works without Habit Tracker. When Habit Tracker is enabled, **My quests in Habit Tracker** opens the OKR quest wall. Shared progression settings control streak timezones, usage days and vacations independently of the OKR business timezone. Guidance and quests are built into the application; no external AI service processes your goals.

## Settings and limits

The default OKR timezone is `Europe/Paris`. Changing it affects future events and keeps existing accomplishment quarters intact. View filters are temporary. Theme and language use the shared account preferences API. Unsaved drafts are protected when navigating, changing language or signing out.

Limits: 5,000 objectives per account including archives, 12 key results per objective, titles up to 200 characters, finite numeric values between −10¹² and 10¹², dates from 2000 through 2100. History and accomplishments are paginated in groups of 30. A concurrent update returns a conflict; reload before applying your changes again. Network errors offer retry controls in the affected content.

All operations also use the [versioned API](okr-api.md), including ownership checks and identical validation.

Preferences are grouped in [General settings](settings.md). An application’s Settings control opens its section; the progression timezone and vacations are under General, and usage days are in each application section.

![Open Settings to adjust this application’s preferences and usage days.](../assets/screenshots/en/okr-settings.png){ loading=lazy }

*Open Settings to adjust this application’s preferences and usage days.*
