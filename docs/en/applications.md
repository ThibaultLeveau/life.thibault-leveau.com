# Your LifeOS applications

After signing in, **Home** is Dashboard: enabled applications scroll in one row and a card starts a conversation with [Life AI](assistant.md). The **Library** manages activation. Carousel buttons, touch scrolling and arrows/Home/End let you browse cards.

The Dashboard menu gives access to all your enabled applications, on desktop and mobile. The Life AI menu is dedicated to conversations, memory and its settings.

## Open an application quickly

**Life AI appears first** in the catalogue and, when enabled, in Dashboard shortcuts and navigation. Select a whole tile to open its application; the compact row supports touch scrolling and arrows/Home/End.

**View all applications** opens a picker with the full names and descriptions of enabled applications. On desktop, **Ctrl+K / ⌘K** also opens it from Home when you are outside a text field or dialog. On mobile, results use a scrollable single column, even with many applications.

Type part of a name, description or identifier (for example `tasks`). Search ignores case, accents and extra whitespace; every search word must match. **Enter** after a search opens the first result; **↓ / ↑** browses results, **Tab** follows links, and **Escape** closes the picker and restores focus. **Clear search** shows every application again. With no matches, try another term or open the library to enable an application.

Search stays only in memory while the picker is open; it is not saved to your account, sent to the server or put in the URL. Disabled applications are excluded, and a catalogue refresh also updates results. Leaving Dashboard still protects a conversation draft.

![Application picker: search and full names of enabled applications.](../assets/screenshots/en/general-app-picker.png){ loading=lazy }

![Application picker on a 320 px mobile screen.](../assets/screenshots/en/general-app-picker-mobile.png){ loading=lazy }

## The LifeOS Store

The library is now **LifeOS Store**. Each app has a distinctive icon and colour, shared by the Dashboard, navigation and settings. Search matches names and descriptions, ignoring case and accents. Use **All apps**, **Enabled** and **Discover** to explore; clear the search or choose **Show all apps** to reset the view.

**Habit Tracker** replaces Tracking (French: **Habitudes**). **Cooking Planner** replaces Recipes & Shopping Lists / Cook & Shop (French: **Cuisine**). Cooking Planner includes recipes and shopping lists; it does not include a meal calendar. The `tracking` and `recipes` identifiers, URLs, data and activation preferences remain unchanged.

**Enable** and **Disable** are keyboard-accessible switches; **Open** appears after confirmed activation. When a filtered card disappears, focus returns to the selected filter. Search and filters are temporary, with no preference to save.

![LifeOS Store at 320 px in the dark theme.](../assets/screenshots/en/general-store-mobile.png){ loading=lazy }

## Sign in

1. Open LifeOS and enter the username and password supplied by your administrator. Public sign-up is not available.
2. Choose the form language if needed, then **Sign in**. Your saved account language applies after login.
3. If you forget your password, ask your administrator to reset it; this signs out existing sessions.
4. Use **Sign out** in the footer when leaving a shared device. An expired session asks you to sign in again.

![LifeOS sign-in form in English.](../assets/screenshots/en/general-login.png){ loading=lazy }

## Choose applications

1. Open **Library** in Home navigation.
2. Use the **Enable / Disable** switch on an application’s card. It also works with Tab and Space.
3. Open the application or return Home: available links and tools reflect your saved selection.

The selection belongs to your account. It survives reloads and sign-out and is available on other devices. A network error is shown without pretending that a change was saved.

Disabling an application preserves **all its data**, including archives, dates, preferences and history. It removes the application from Home and blocks its business API routes. A direct link offers to open the library. Enable it again to access the same data. Disabling does not archive or complete tasks, cancel training or reset dates.

When every application is disabled, Dashboard links to the library and invites you to enable Life AI. Sign-in, appearance and language remain available. An open tab refreshes the application list when it returns to the foreground; a disabled application’s rejected request also offers a return to the library. Changes are not pushed instantly between devices.

![Library: enable an application before opening it.](../assets/screenshots/en/general-library.png){ loading=lazy }

*Library: enable an application before opening it.*

## Available applications

**Tasks** is enabled by default, including for existing accounts. It provides [workspaces, an upcoming agenda, lists, boards and recurrence](taches.md).

**Sport** is available and disabled by default. Enable it for [exercises, programs, training, body measurements and statistics](sport.md).

Household chores and plants are future ideas, not available applications. New applications appear in the library when released and start disabled unless a documented migration requires otherwise.

## Account, language and appearance

All applications share one session and the **system / light / dark** appearance setting. The account menu also contains **Language** and **Sign out**. On mobile, open navigation to reach it. Language and appearance are independent, persistent account preferences.

**English** translates the interface and supplied exercise catalogue. Your personal text stays unchanged, including customizable labels originally created in French. Newly created Tasks workspaces receive initial statuses in the language currently selected. After signing out, the sign-in page returns to the browser’s language; signing back in restores your account preference.

An expired session returns to sign-in and removes private views. HTML pages contain no private records; the API loads them only after authentication and activation checks. All preferences and application activation are also available through the [versioned API](api.md).

![Dashboard: one-row application carousel and conversation starter.](../assets/screenshots/en/general-home.png){ loading=lazy }

*Dashboard: one-row application carousel and conversation starter.*

## Shared navigation

Tasks, Sport, Habit Tracker, OKR Goals and Recipes share the same top bar and sidebar. The breadcrumb identifies the application and current view. On mobile, **Open navigation** shows the same links and footer; **Escape** or **Close navigation** closes the menu.

The footer contains, in order, the **Application library**, **Documentation** for the current application and language, the **light / dark / system** theme, **Language**, then the user and **Sign out**. Theme and language are saved to the account through the API. Business archives and settings remain among each application's navigation links.

**Habit Tracker** is available and disabled by default. It provides custom habits, goals, Tasks/Sport data sources, guided entries, a month/year calendar, statistics and rewards. [Habit Tracker guide](tracking.md). Disabling a source blocks new integration reads while preserving saved snapshots.

![Mobile navigation: library, documentation and account preferences.](../assets/screenshots/en/general-navigation-mobile.png){ loading=lazy }

*Mobile navigation: library, documentation and account preferences.*

## OKR Goals available

**OKR Goals** starts disabled. Enable it to define personal/professional horizons, measure key results, work through a quarterly board and revisit past accomplishments. Quarterly plans fit within one month. Habit Tracker discovers its metrics and 60 quests through the shared providers. [OKR guide](okr.md).

## Recipes and shopping available

**Cooking Planner** starts disabled. Save recipes, scale servings, choose from 301 bilingual ingredients or your private catalogue, combine quantities and reuse templates or previous lists. The shopping mode, four Habit Tracker metrics and 60 quests are included. [Guide](recipes.md).

## Use documentation and keyboard controls

An application’s **Documentation** link opens only its guide in your account language. **All documentation** lets you choose another guide; **English / Français** opens the equivalent translated page without changing your account. Search stays within the current guide and language.

Use Tab/Shift+Tab to move between controls, Enter or Space to activate them, and Escape to close menus/dialogs. On mobile, open navigation to reach all links. Affected unsaved forms ask before leaving. See the [progression guide](progression.md) for levels, quests, usage days and vacations.

Preferences are grouped in [General settings](settings.md). An application’s Settings control opens its section; the progression timezone and vacations are under General, and usage days are in each application section.

## Start with Life AI

Life AI is available at `/ai`, disabled by default for new accounts. Migration preserves access for existing accounts. Enable it in the library. On Dashboard, type a message and choose **Let’s talk** or Enter (Shift+Enter adds a line). Life AI receives the draft and sends it once to the configured provider. Without configuration, it remains editable in chat. Suggested ideas only fill the field. Back/reload never resend it; drafts remain only in memory during the visit. Deactivating Life AI preserves conversations, memory, sources and settings.

## Wealth

Enable [Wealth](wealth.md) to configure accounts and debts, record balances together and track changes. Types are customizable; monthly debts have reusable schedules and editable estimates. Disabling preserves all history.


## Notes

Enable **Notes** to open the editor and pages at `/notes`. It is disabled by default; disabling preserves all pages, images and revisions. [Notes guide](notes.md).

## Calendar

The tenth application, **Calendar**, is disabled by default. It reserves one-off or repeating appointments and work blocks, with existing tasks assigned to a single occurrence. Activation is independent of Tasks; disabling either app preserves data. [Guide](agenda.md).
